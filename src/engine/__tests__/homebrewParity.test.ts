import { describe, it, expect, vi, afterEach } from 'vitest';
import { runRules } from '../rules/RuleEvaluator';
import type { Rule } from '../rules/ruleBasics';
import { getDamageModifiers, getPassiveStatModifiers } from '../damageModifiers';
import { checkDynamicProperty } from '../CombatantProperties';
import { getCritChance, getModifiedMovePriority, isTargetImmuneToPriority } from '../priorityCrit';
import { isImmuneToStatus, evaluateStatStageReduction } from '../immunity';
import { mergeMoveRules, showdownMoveRules, withInflictedTurns } from '../ShowdownMoveRules';
import { MoveMechanics } from '../data/MoveMechanics';
import { ItemMechanics } from '../data/items';
import { pivotPasses } from '../rules/ruleHelpers';
import { getHitAccuracy } from '../accuracy';
import { getAbilityTriggers } from '../rules/triggers';
import { TypeEffectiveness } from '../TypeDictionary';
import { weatherMatches } from '../rules/ruleHelpers';
import { abilityHas } from '../rules/triggers';
import { getFractionalPriority } from '../turnOrder';
import { getMultiHitRange } from '../battleSetup';
import { WeatherMechanics, SideConditionMechanics } from '../data/fields';
import { StatusMechanics } from '../data/statuses';
import { AbilityMechanics } from '../data/abilities';
import { resolveTurn } from '../TurnResolver';
import { checkAndTriggerHPMilestones, handleFaintAbilities, revertCombatantState, triggerEmergencyExit } from '../turn/TurnShared';

// PROJECT_STANDARDS §2: a homebrew ability built only from a property behaves like the official one.
const mon = (id: string, extra: Record<string, any> = {}): any => ({
  id, name: id, species_id: id, side: 'player', types: ['Normal'], level: 50,
  current_hp: 100, max_hp: 100, stat_stages: {}, status_conditions: [],
  base_stats: { hp: 80, attack: 80, defense: 80, 'special-attack': 80, 'special-defense': 80, speed: 80 },
  ...extra
});
const passive = (id: string, parameters: Record<string, any> = {}): Rule => ({ event: { id: 'passive' }, conditions: [], actions: [{ id, parameters }] });
const homebrew = (...rules: Rule[]) => ({ id: 'homebrew', name: 'Homebrew', triggers: rules });

describe('homebrew parity for engine properties', () => {
  afterEach(() => vi.restoreAllMocks());

  describe('cannot_be_copied', () => {
    const trace = (opponent: any) => {
      const tracer = mon('tracer', { ability_id: 'trace' });
      runRules('on_enter_field', [{ event: { id: 'on_enter_field' }, actions: [{ id: 'copy_ability', parameters: { target_selector: 'opponent' } }] }],
        { attacker: tracer, activeCombatants: [tracer, opponent], session: {} });
      return tracer.ability_id;
    };

    it('official: Trace cannot copy Trace or Battle Bond', () => {
      expect(trace(mon('foe', { side: 'opponent', ability_id: 'trace' }))).toBe('trace');
      expect(trace(mon('foe', { side: 'opponent', ability_id: 'battle-bond' }))).toBe('trace');
    });

    it('homebrew: an ability with only cannot_be_copied is skipped too; one without it is copied', () => {
      expect(trace(mon('foe', { side: 'opponent', ability_id: 'homebrew', custom_ability: homebrew(passive('cannot_be_copied')) }))).toBe('trace');
      expect(trace(mon('foe', { side: 'opponent', ability_id: 'blaze' }))).toBe('blaze');
    });
  });

  describe('choice_lock', () => {
    it('official Choice items and Gorilla Tactics lock, and so does a homebrew item built only from choice_lock', () => {
      expect(checkDynamicProperty(mon('a', { held_item_id: 'choice-scarf' }), null, 'choice_lock')).toBe(true);
      expect(checkDynamicProperty(mon('a', { ability_id: 'gorilla-tactics' }), null, 'choice_lock')).toBe(true);
      expect(checkDynamicProperty(mon('a', { held_item_id: 'homebrew', custom_held_item: homebrew(passive('choice_lock')) }), null, 'choice_lock')).toBe(true);
      expect(checkDynamicProperty(mon('a', { held_item_id: 'leftovers' }), null, 'choice_lock')).toBe(false);
    });
  });

  describe('weather counts_as', () => {
    afterEach(() => { delete WeatherMechanics['scorching sun']; });
    it('official Sunshine counts as sun, and so does a homebrew weather built only from counts_as', () => {
      expect(weatherMatches('Sunshine', 'sun')).toBe(true);
      expect(weatherMatches('Snow', 'hail')).toBe(true);
      expect(weatherMatches('Scorching Sun', 'sun')).toBe(false);
      WeatherMechanics['scorching sun'] = [passive('counts_as', { weather: 'sun' })];
      expect(weatherMatches('Scorching Sun', 'sun')).toBe(true);
      const c = mon('a', { ability_id: 'dry-skin', current_hp: 100 });
      runRules('on_turn_end', AbilityMechanics['dry-skin'], { attacker: c, activeCombatants: [c], session: { field_effects: { weather: 'Scorching Sun' } } });
      expect(c.current_hp).toBe(88);
    });
  });

  describe('ability suppression', () => {
    // Sheer Force's suppress_secondary_effects property shows whether the ability still runs
    const runsAbility = (c: any, others: any[] = []) =>
      checkDynamicProperty(c, { battleEngine: { combatants: [c, ...others] } }, 'suppress_secondary_effects');
    const gas = (ability_id: string, custom?: any) => mon('gas', { side: 'opponent', ability_id, custom_ability: custom });

    it('suppress_field_abilities: official Neutralizing Gas and a homebrew copy both silence others', () => {
      expect(runsAbility(mon('a', { ability_id: 'sheer-force' }))).toBe(true);
      expect(runsAbility(mon('a', { ability_id: 'sheer-force' }), [gas('neutralizing-gas')])).toBe(false);
      expect(runsAbility(mon('a', { ability_id: 'sheer-force' }), [gas('homebrew', homebrew(passive('suppress_field_abilities')))])).toBe(false);
    });

    it('unsuppressable: official Battle Bond and a homebrew copy both ignore suppression', () => {
      const homebrewBond = homebrew(passive('unsuppressable'), passive('suppress_secondary_effects'));
      expect(runsAbility(mon('a', { ability_id: 'homebrew', custom_ability: homebrewBond }), [gas('neutralizing-gas')])).toBe(true);
      expect(runsAbility(mon('a', { ability_id: 'homebrew', custom_ability: homebrewBond, status_conditions: [{ type: 'gastro-acid' }] }))).toBe(true);
      expect(abilityHas(mon('a', { ability_id: 'battle-bond' }), 'unsuppressable')).toBe(true);
    });

    it('suppress_ability on a status (Gastro Acid) silences the holder', () => {
      expect(runsAbility(mon('a', { ability_id: 'sheer-force', status_conditions: [{ type: 'gastro-acid' }] }))).toBe(false);
    });
  });

  describe('priority', () => {
    const full = { current_hp: 100, max_hp: 100 };
    it('official Prankster/Triage and homebrew abilities built only from prankster_active / triage_active match', () => {
      const status = { name: 'Thunder Wave', category: 'status', priority: 0 };
      const heal = { name: 'Recover', category: 'physical', priority: 0 }; // non-status so only Triage applies
      expect(getModifiedMovePriority(mon('a', { ability_id: 'prankster' }), status)).toBe(1);
      expect(getModifiedMovePriority(mon('a', { ability_id: 'homebrew', custom_ability: homebrew(passive('prankster_active')) }), status)).toBe(1);
      expect(getModifiedMovePriority(mon('a', { ability_id: 'triage' }), heal)).toBe(3);
      expect(getModifiedMovePriority(mon('a', { ability_id: 'homebrew', custom_ability: homebrew(passive('triage_active')) }), heal)).toBe(3);
      expect(getModifiedMovePriority(mon('a', { ...full, ability_id: 'gale-wings' }), { name: 'Brave Bird', type: 'Flying', priority: 0 })).toBe(1);
    });

    it('modify_priority: Grassy Glide in grassy terrain, and a homebrew move with the same rule', () => {
      const grassy = { session: { field_effects: { terrain: 'Grassy' } } };
      const user = mon('a');
      expect(getModifiedMovePriority(user, { name: 'Grassy Glide', priority: 0 }, grassy)).toBe(1);
      expect(getModifiedMovePriority(user, { name: 'Grassy Glide', priority: 0 }, { session: { field_effects: {} } })).toBe(0);
      const homebrewMove = { name: 'Vine Dash', priority: 0, triggers: [{ ...passive('modify_priority', { amount: 1 }), conditions: [{ id: 'check_terrain', parameters: { value: 'Grassy' } }] }] };
      expect(getModifiedMovePriority(user, homebrewMove, grassy)).toBe(1);
    });
  });

  describe('turn order, phazing, Mold Breaker', () => {
    it('moves_last: official Stall and a homebrew ability built only from it both act last', () => {
      for (const c of [mon('a', { ability_id: 'stall' }), mon('a', { ability_id: 'homebrew', custom_ability: homebrew(passive('moves_last')) })]) {
        // PS stall onFractionalPriority -0.1
        expect(getFractionalPriority(c, { name: 'Tackle', category: 'physical' }, {}).value).toBe(-0.1);
      }
    });

    it('suction_cups_anchored: official Guard Dog and a homebrew copy are anchored', () => {
      expect(checkDynamicProperty(mon('a', { ability_id: 'guard-dog' }), null, 'suction_cups_anchored')).toBe(true);
      expect(checkDynamicProperty(mon('a', { ability_id: 'homebrew', custom_ability: homebrew(passive('suction_cups_anchored')) }), null, 'suction_cups_anchored')).toBe(true);
    });

    it('mold_breaker_immune: set on the official auras and readable on a homebrew ability', () => {
      expect(abilityHas(mon('a', { ability_id: 'fairy-aura' }), 'mold_breaker_immune')).toBe(true);
      expect(abilityHas(mon('a', { ability_id: 'homebrew', custom_ability: homebrew(passive('mold_breaker_immune')) }), 'mold_breaker_immune')).toBe(true);
    });
  });

  describe('move overrides', () => {
    it('move_override: Water Shuriken hits 3 times only as Ash-Greninja (conditions gate the override)', () => {
      expect(getMultiHitRange('water-shuriken', mon('a', { species_id: 'greninja-ash', ability_id: 'battle-bond' })).maxHits).toBe(3);
      expect(getMultiHitRange('water-shuriken', mon('a', { species_id: 'greninja' })).maxHits).toBe(5);
    });

    it('multi_hit_min: official Loaded Dice and a homebrew item built only from it raise the floor to 4', () => {
      expect(getMultiHitRange('bullet-seed', mon('a', { held_item_id: 'loaded-dice' })).minHits).toBe(4);
      expect(getMultiHitRange('bullet-seed', mon('a', { held_item_id: 'homebrew', custom_held_item: homebrew(passive('multi_hit_min', { min_hits: 4 })) })).minHits).toBe(4);
      expect(getMultiHitRange('bullet-seed', mon('a')).minHits).toBe(2);
    });

    // PS data/abilities.ts skilllink.onModifyMove: `move.multihit = move.multihit[1]` (then Loaded Dice's
    // `targetHits < 4` branch in sim/battle-actions.ts hitStepMoveHitLoop never runs: the move is no longer a range)
    const hits = (move: string, a: any) => { const r = getMultiHitRange(move, a); return [r.minHits, r.maxHits]; };
    it('multi_hit_max: Skill Link makes 2-5 hit moves hit 5 times (no hit-count roll), even with Loaded Dice', () => {
      expect(hits('bullet-seed', mon('a', { ability_id: 'skill-link' }))).toEqual([5, 5]);
      expect(hits('bullet-seed', mon('a', { ability_id: 'skill-link', held_item_id: 'loaded-dice' }))).toEqual([5, 5]);
      // Fixed-count moves are unchanged (PS: multihit isn't an array)
      expect(hits('double-kick', mon('a', { ability_id: 'skill-link' }))).toEqual([2, 2]);
      expect(hits('population-bomb', mon('a', { ability_id: 'skill-link' }))).toEqual([10, 10]);
    });

    it('multi_hit_max: a homebrew ability built only from it does the same', () => {
      expect(hits('rock-blast', mon('a', { ability_id: 'homebrew', custom_ability: homebrew(passive('multi_hit_max')) }))).toEqual([5, 5]);
    });

    it('multi_hit_min: Loaded Dice makes Population Bomb hit 4-10 times (PS `targetHits -= random(7)`)', () => {
      expect(hits('population-bomb', mon('a', { held_item_id: 'loaded-dice' }))).toEqual([4, 10]);
      expect(hits('population-bomb', mon('a'))).toEqual([10, 10]);
    });
  });

  describe('type status immunities', () => {
    afterEach(() => { delete TypeEffectiveness['magma']; });
    it('official Fire types resist burns; a homebrew type built only from status_immunities does too', () => {
      expect(isImmuneToStatus(mon('a', { types: ['Fire'] }), 'Burned')).toBe(true);
      expect(isImmuneToStatus(mon('a', { types: ['Steel'] }), 'badly poisoned')).toBe(true);
      expect(isImmuneToStatus(mon('a', { types: ['Magma'] }), 'Burned')).toBe(false);
      TypeEffectiveness['magma'] = { weak_to: [], resistant_to: [], immune_to: [], status_immunities: ['burn'] };
      expect(isImmuneToStatus(mon('a', { types: ['Magma'] }), 'Burned')).toBe(true);
    });
    it('a homebrew type can be immune to sleep (status name "asleep")', () => {
      TypeEffectiveness['magma'] = { weak_to: [], resistant_to: [], immune_to: [], status_immunities: ['sleep'] };
      expect(isImmuneToStatus(mon('a', { types: ['Magma'] }), 'Asleep')).toBe(true);
    });
  });

  describe('secondary effects', () => {
    const poisonOnHit = (owner: any, foe: any, chance = 100) => runRules('on_attack_hit', [{
      event: { id: 'on_attack_hit' },
      actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'poisoned', chance, is_secondary: true } }]
    }], { attacker: owner, target: foe, activeCombatants: [owner, foe], session: {} });

    it('suppress_secondary_effects: official Sheer Force and a homebrew copy both drop secondary effects', () => {
      for (const owner of [mon('a', { ability_id: 'sheer-force' }), mon('a', { ability_id: 'homebrew', custom_ability: homebrew(passive('suppress_secondary_effects')) })]) {
        const foe = mon('foe', { side: 'opponent' });
        poisonOnHit(owner, foe);
        expect(foe.status_conditions).toEqual([]);
      }
      const foe = mon('foe', { side: 'opponent' });
      poisonOnHit(mon('a'), foe);
      expect(foe.status_conditions.map((s: any) => s.type)).toEqual(['Poisoned']);
    });

    it('secondary_chance_multiplier: official Serene Grace and a homebrew copy both double the chance', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.7); // a 70 roll: misses 50%, hits 100%
      for (const owner of [mon('a', { ability_id: 'serene-grace' }), mon('a', { ability_id: 'homebrew', custom_ability: homebrew(passive('secondary_chance_multiplier', { multiplier: 2 })) })]) {
        const foe = mon('foe', { side: 'opponent' });
        poisonOnHit(owner, foe, 50);
        expect(foe.status_conditions.map((s: any) => s.type)).toEqual(['Poisoned']);
      }
      const foe = mon('foe', { side: 'opponent' });
      poisonOnHit(mon('a'), foe, 50);
      expect(foe.status_conditions).toEqual([]);
    });
  });

  describe('change_form (form changes are rules, not species names)', () => {
    const slash = { Slash: { name: 'Slash', type: 'normal', category: 'physical', power: 70, base_power: 70, accuracy: 100 } };
    const hit = (defender: any) => {
      const attacker = mon('attacker', { moves_details: slash });
      const session = {
        queued_actions: { attacker: { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: [defender.id] } },
        active_pokemon_ids: ['attacker', defender.id]
      };
      const res = resolveTurn([attacker, defender], [attacker, defender], session, {});
      return res.updatedCombatants!.find((c: any) => c.id === defender.id);
    };
    const formRule = (event: string, conditions: any[], parameters: Record<string, any>, eventParameters: Record<string, any> = {}, once = false): Rule =>
      ({ event: { id: event, parameters: eventParameters }, conditions, actions: [{ id: 'change_form', parameters: { target: 'self', ...parameters } }], ...(once ? { once } : {}) });
    const notTorn = { id: 'check_form', parameters: { target: 'self', operator: 'Not Equal To', form_suffix: '-torn' } };

    it('Disguise: official Mimikyu and a homebrew scarecrow both block the first hit, pay 1/8 HP and change form', () => {
      const mimikyu = hit(mon('mimikyu', { side: 'opponent', ability_id: 'disguise' }));
      expect(mimikyu.species_id).toBe('mimikyu-busted');
      expect(mimikyu.current_hp).toBe(88);

      const scarecrow = mon('scarecrow', {
        side: 'opponent', ability_id: 'homebrew', sprite_url: 'scarecrow.png',
        form_stats: { 'scarecrow-torn': { base_stats: { hp: 80, attack: 120, defense: 60, 'special-attack': 50, 'special-defense': 60, speed: 90 }, types: ['Grass'], sprite_url: 'torn.png' } },
        custom_ability: homebrew(
          { event: { id: 'passive' }, conditions: [notTorn], actions: [{ id: 'damage_shield', parameters: { recoil_percent: 0 } }] },
          formRule('on_hit_taken', [], { form_suffix: '-torn', hp_cost_percent: 12.5 }, { hit_result: 'Blocked' })
        )
      });
      const torn = hit(scarecrow);
      expect(torn.species_id).toBe('scarecrow-torn');
      expect(torn.current_hp).toBe(88);
      expect(torn.types).toEqual(['Grass']);
      expect(torn.base_stats.attack).toBe(120);
      expect(torn.sprite_url).toBe('torn.png');

      // The shield is gone in the torn form: the next hit does damage and the form stays
      const again = hit(torn);
      expect(again.current_hp).toBeLessThan(88);
      expect(again.species_id).toBe('scarecrow-torn');
    });

    it('a form change during a hit (homebrew on_damage_taken) keeps the target\'s pre-hit name in that hit\'s damage log', () => {
      // executeMoveAction takes the target's log name once per hit, before the damage (regression: the split into
      // move phases re-read it after the on_damage_taken rules had changed species_id)
      const attacker = mon('attacker', { moves_details: slash });
      const scarecrow = mon('scarecrow', { side: 'opponent', name: undefined, ability_id: 'homebrew',
        custom_ability: homebrew(formRule('on_damage_taken', [], { form_suffix: '-torn' })) });
      const res = resolveTurn([attacker, scarecrow], [attacker, scarecrow], {
        queued_actions: { attacker: { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['scarecrow'] } },
        active_pokemon_ids: ['attacker', 'scarecrow']
      }, {});
      expect(res.updatedCombatants!.find((c: any) => c.id === 'scarecrow').species_id).toBe('scarecrow-torn');
      expect(res.logs.some((l: string) => /^💥 scarecrow took \d+ damage\.$/.test(l))).toBe(true);
    });

    // Official Battle Bond is the Gen 9 stat boost now (Wave5Finish.test.ts); the Gen 7 form change stays a homebrew option
    it('a homebrew on_foe_ko form change (Gen 7 Battle Bond style) transforms on a KO, reverts on faint, and only once', () => {
      const move = { name: 'Slash', category: 'physical', type: 'normal' };
      const run = (koer: any, bonded: string) => {
        koer.form_stats = { [bonded]: { base_stats: { ...koer.base_stats, attack: 145 }, types: ['Water', 'Dark'], sprite_url: 'bonded.png' } };
        const bench = mon('bench', { side: 'opponent' });
        const ko = (id: string) => handleFaintAbilities(koer, mon(id, { side: 'opponent', current_hp: 0 }), [koer], {}, [], 10, {}, move, [koer, bench]);
        ko('foe1');
        const transformed = [koer.species_id, koer.base_stats.attack, koer.sprite_url];
        koer.current_hp = 0;
        handleFaintAbilities(null, koer, [koer], {}, [], 100, {}, null, [koer]);
        const reverted = [koer.species_id, koer.base_stats.attack];
        koer.current_hp = 100;
        ko('foe2');
        return { transformed, reverted, afterSecondKo: koer.species_id };
      };

      const duelistAbility = homebrew(formRule('on_foe_ko', [], { species_id: 'duelist-bonded', revert_on: 'Faint' }, {}, true));
      expect(run(mon('duelist', { ability_id: 'homebrew', custom_ability: duelistAbility }), 'duelist-bonded')).toEqual({
        transformed: ['duelist-bonded', 145, 'bonded.png'], reverted: ['duelist', 80], afterSecondKo: 'duelist'
      });
    });

    it('revert_on Switch Out: a homebrew form reverts when it leaves the field; one without it stays', () => {
      const shifter = (revertOn?: string) => {
        const c = mon('shifter', { ability_id: 'homebrew', custom_ability: homebrew(formRule('on_turn_start', [], { form_suffix: '-charged', revert_on: revertOn })) });
        runRules('on_turn_start', c.custom_ability.triggers, { attacker: c, activeCombatants: [c], session: {} });
        expect(c.species_id).toBe('shifter-charged');
        revertCombatantState(c);
        return c.species_id;
      };
      expect(shifter('Switch Out')).toBe('shifter');
      expect(shifter('Faint')).toBe('shifter-charged');
    });
  });

  describe('one rule path for homebrew and official abilities (CLEANUP_PLAN 3.1, Kendon answer 1)', () => {
    // What the Ability editor used to save: the triggers plus flat flags derived from them, flags that ignored the
    // rule's conditions (a rain-only Magic Guard was always on)
    const rainOnly = (action: string, parameters: Record<string, any> = {}): Rule =>
      ({ event: { id: 'passive' }, conditions: [{ id: 'check_weather', parameters: { weather_value: 'Rain' } }], actions: [{ id: action, parameters }] });
    const state = (weather: string) => ({ session: { field_effects: { weather } }, battleEngine: { weather, combatants: [] } });
    const savedDoc = (rule: Rule, flags: Record<string, any>) => ({ ...homebrew(rule), ...flags });

    it('a conditional homebrew passive respects its condition, like an official one', () => {
      const guard = mon('a', { ability_id: 'homebrew', custom_ability: savedDoc(rainOnly('magic_guard'), { magic_guard: true }) });
      expect(checkDynamicProperty(guard, state('Rain'), 'magic_guard')).toBe(true);
      expect(checkDynamicProperty(guard, state('Clear'), 'magic_guard')).toBe(false);
      // An official passive (Battle Armor's crit immunity) has no condition, so it is on in any weather; a homebrew copy
      // gated to rain follows its gate
      expect(checkDynamicProperty(mon('b', { ability_id: 'battle-armor' }), state('Clear'), 'critical_immunity')).toBe(true);
      const armor = mon('c', { ability_id: 'homebrew', custom_ability: savedDoc(rainOnly('immunity', { immunity_type: 'Critical Hits' }), { critical_immunity: true }) });
      expect(checkDynamicProperty(armor, state('Clear'), 'critical_immunity')).toBe(false);
      expect(checkDynamicProperty(armor, state('Rain'), 'critical_immunity')).toBe(true);
    });

    it('status immunities, stat-drop immunities and Intimidate blocks follow the rule, not saved flag lists', () => {
      const veil = mon('a', { ability_id: 'homebrew', custom_ability: savedDoc(rainOnly('block_status', { status: 'burn' }), { status_immunities: ['burn'] }) });
      expect(checkDynamicProperty(veil, state('Rain'), 'status_immunity_burn')).toBe(true);
      expect(checkDynamicProperty(veil, state('Clear'), 'status_immunity_burn')).toBe(false);
      const body = mon('a', { ability_id: 'homebrew', custom_ability: savedDoc(rainOnly('ignore_stat_drops', { stat: 'all' }), { stat_drop_immunity: ['attack'] }) });
      expect(checkDynamicProperty(body, state('Clear'), 'stat_drop_immunity_attack')).toBe(false);
      expect(checkDynamicProperty(body, state('Rain'), 'stat_drop_immunity_attack')).toBe(true);
      const owntempo = mon('a', { ability_id: 'homebrew', custom_ability: savedDoc(rainOnly('immunity', { immunity_type: 'Intimidate' }), { block_intimidate: true }) });
      expect(checkDynamicProperty(owntempo, state('Clear'), 'block_intimidate')).toBe(false);
      expect(checkDynamicProperty(owntempo, state('Rain'), 'block_intimidate')).toBe(true);
    });

    it('a flag with no rule behind it does nothing (only rules count, as for official data)', () => {
      expect(checkDynamicProperty(mon('a', { ability_id: 'homebrew', custom_ability: { id: 'homebrew', magic_guard: true, triggers: [] } }), null, 'magic_guard')).toBe(false);
    });

    it('the rule-id aliases still work: suppresses_weather, sturdy_survival, trap_opponents, choice_lock_active', () => {
      const has = (action: string, query: string) => checkDynamicProperty(mon('a', { ability_id: 'homebrew', custom_ability: homebrew(passive(action)) }), null, query);
      expect(has('suppresses_weather', 'suppress_weather')).toBe(true);
      expect(has('sturdy_survival', 'survive_fatal_hit')).toBe(true);
      expect(has('trap_opponents', 'shadow_tag_trap')).toBe(true);
      expect(has('choice_lock_active', 'choice_lock')).toBe(true);
    });
  });

  describe('Protect variants are status data (CLEANUP_PLAN 3.2; PS data/moves.ts spikyshield / kingsshield ... onTryHit)', () => {
    const fighter = (id: string, side: 'player' | 'opponent', extra: Record<string, any> = {}) => mon(id, {
      side, name: id.toUpperCase(), types: ['normal'], ability_id: 'none', current_hp: 200, max_hp: 200,
      base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
      stat_stages: { attack: 0, defense: 0, speed: 0 }, ...extra
    });
    const mv = (id: string, category: string, power: number | null, extra: Record<string, any> = {}) =>
      ({ [id]: { id, name: id.replace(/-/g, ' '), type: 'normal', category, power, accuracy: 100, ...extra } });
    const moves = { ...mv('tackle', 'physical', 40), ...mv('growl', 'status', null), ...mv('swift', 'special', 60), ...mv('feint', 'physical', 30) };
    const play = (shield: string, moveName: string, attackerExtra: Record<string, any> = {}, field: any = {}) => {
      const a = fighter('a', 'player', { moves_details: moves, ...attackerExtra });
      const t = fighter('t', 'opponent', { status_conditions: shield ? [{ type: shield, turns_active: 0, is_volatile: true }] : [] });
      const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], field_effects: field, queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName, targetIds: ['t'] } } }, {});
      const of = (id: string) => (res.updatedCombatants || []).find((c: any) => c.id === id);
      return { res, a: of('a'), t: of('t') };
    };
    afterEach(() => { delete StatusMechanics['thorn shield protected']; delete SideConditionMechanics['thorn wall']; });

    it('official: Spiky Shield takes 1/8, King\'s Shield lets Growl through and drops a contact attacker\'s Attack', () => {
      const spiky = play('Spiky Shield Protected', 'tackle');
      expect(spiky.t.current_hp).toBe(200);
      expect(spiky.a.current_hp).toBe(175);
      expect(spiky.res.logs).toContain('💥 A was hurt by Spiky Shield! (-25 HP)');
      expect(play('Spiky Shield Protected', 'swift').a.current_hp).toBe(200); // no contact
      expect(play("King's Shield Protected", 'growl').t.stat_stages.attack).toBe(-1);
      expect(play('Spiky Shield Protected', 'growl').t.stat_stages.attack).toBe(0);
      const kings = play("King's Shield Protected", 'tackle');
      expect(kings.a.stat_stages.attack).toBe(-1);
      expect(kings.res.logs).toContain("📉 A's Attack fell from King's Shield!");
    });

    it('official, now PS-correct: Protective Pads, Magic Guard and Clear Body stop the punishment (bug fix)', () => {
      // PS checkMoveMakesContact (protectivepads), magicguard.onDamage, clearbody.onTryBoost
      expect(play('Spiky Shield Protected', 'tackle', { held_item_id: 'protective-pads' }).a.current_hp).toBe(200);
      expect(play('Spiky Shield Protected', 'tackle', { ability_id: 'magic-guard' }).a.current_hp).toBe(200);
      expect(play("King's Shield Protected", 'tackle', { ability_id: 'clear-body' }).a.stat_stages.attack).toBe(0);
    });

    it('homebrew: a DM-built "Thorn Shield" (status rules only) lets status moves through and punishes contact', () => {
      StatusMechanics['thorn shield protected'] = [
        { event: { id: 'passive' }, conditions: [], actions: [{ id: 'lets_status_moves_through', parameters: {} }] },
        { event: { id: 'on_protect_hit' }, conditions: [{ id: 'check_move_flag', parameters: { operator: 'Equal To', flag_value: 'contact' } }], actions: [
          { id: 'deal_damage', parameters: { target: 'target', damage_type: 'Percent Max HP', amount: '1/4', log_text: '🌵 [name] hit the thorns! (-[amount] HP)' } },
          { id: 'modify_stat', parameters: { target: 'target', stat: 'Speed', stages: -1 } }
        ] }
      ];
      const hit = play('Thorn Shield Protected', 'tackle');
      expect(hit.t.current_hp).toBe(200);
      expect(hit.a.current_hp).toBe(150);
      expect(hit.a.stat_stages.speed).toBe(-1);
      expect(hit.res.logs).toContain('🌵 A hit the thorns! (-50 HP)');
      expect(play('Thorn Shield Protected', 'growl').t.stat_stages.attack).toBe(-1);
      expect(play('Thorn Shield Protected', 'swift').a.current_hp).toBe(200);
    });

    it('a breaksProtect move removes side guards marked broken_by_feint: official Quick Guard and a homebrew one', () => {
      expect(play('', 'feint', {}, { opponentSideConditions: { 'Quick Guard': 1 } }).res.logs.some((l: string) => l.includes('broke through Quick Guard'))).toBe(true);
      SideConditionMechanics['thorn wall'] = [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'broken_by_feint', parameters: {} }] }];
      expect(play('', 'feint', {}, { opponentSideConditions: { 'Thorn Wall': 1 } }).res.logs.some((l: string) => l.includes('broke through Thorn Wall'))).toBe(true);
      expect(play('', 'feint', {}, { opponentSideConditions: { Tailwind: 3 } }).res.logs.some((l: string) => l.includes('broke through'))).toBe(false);
    });
  });

  describe('Move editor reaches the PS-only move fields (CLEANUP_PLAN 3.3)', () => {
    const custom = (extra: Record<string, any>) => ({ id: 'homebrew-move', name: 'Homebrew Move', custom: true, type: 'normal', category: 'physical', power: 40, accuracy: 100, flags: ['contact', 'protect'], triggers: [], ...extra });
    const fighter = (id: string, side: 'player' | 'opponent', extra: Record<string, any> = {}) => mon(id, {
      side, name: id.toUpperCase(), ability_id: 'none', current_hp: 200, max_hp: 200, stat_stages: {},
      base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 }, ...extra
    });
    const play = (moveDetails: any, targetExtra: Record<string, any> = {}, attackerExtra: Record<string, any> = {}, field: any = {}) => {
      const a = fighter('a', 'player', { moves_details: { [moveDetails.name]: moveDetails }, ...attackerExtra });
      const t = fighter('t', 'opponent', targetExtra);
      const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], field_effects: field, queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: moveDetails.name, targetIds: ['t'] } } }, {});
      return { res, t: (res.updatedCombatants || []).find((c: any) => c.id === 't') };
    };

    it('critRatio / willCrit: official Stone Edge and Wicked Blow, and homebrew moves with the same fields', () => {
      const a = mon('a'); const t = mon('t', { side: 'opponent' });
      expect(getCritChance(a, t, { name: 'stone-edge' })).toBe(12.5);
      expect(getCritChance(a, t, { name: 'wicked-blow' })).toBe(100);
      expect(getCritChance(a, t, custom({}))).toBeCloseTo(100 / 24);
      expect(getCritChance(a, t, custom({ critRatio: 2 }))).toBe(12.5);
      expect(getCritChance(a, t, custom({ willCrit: true }))).toBe(100);
    });

    it('breaksProtect: a homebrew move with it (and no protect flag, as PS feint) lifts Protect and Quick Guard', () => {
      const prot = { status_conditions: [{ type: 'Protected', turns_active: 0, is_volatile: true }] };
      expect(play(custom({}), prot).t.current_hp).toBe(200);
      expect(play(custom({ flags: ['contact'] }), prot).res.logs.some((l: string) => l.includes('fell for the feint'))).toBe(false);
      const feinted = play(custom({ flags: ['contact'], breaksProtect: true }), prot);
      expect(feinted.t.current_hp).toBeLessThan(200);
      expect(feinted.res.logs.some((l: string) => l.includes('fell for the feint'))).toBe(true);
      expect(play(custom({ flags: ['contact'], breaksProtect: true }), {}, {}, { opponentSideConditions: { 'Quick Guard': 1 } }).res.logs.some((l: string) => l.includes('broke through Quick Guard'))).toBe(true);
    });

    it("stallingMove: a homebrew Protect used again in a row asks for Protect's stall roll (PS stall counter)", () => {
      const thorn = custom({ category: 'status', power: 0, flags: [], stallingMove: true, triggers: [] });
      const t = fighter('t', 'opponent', { moves_details: { tackle: { name: 'tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 } } });
      const a = fighter('a', 'player', { moves_details: { 'Homebrew Move': thorn }, status_conditions: [{ type: 'stall', counter: 3, turns_left: 2 }] });
      const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], queued_actions: {
        a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Homebrew Move', targetIds: ['a'] }, t: { pokemonId: 't', type: 'FIGHT', moveName: 'tackle', targetIds: ['a'] } } }, {});
      expect((res.rolls || []).some((r: any) => r.key === 'stall_a')).toBe(true);
      const plain = { ...a, moves_details: { 'Homebrew Move': { ...thorn, stallingMove: false } } };
      const res2 = resolveTurn([plain, t], [plain, t], { active_pokemon_ids: ['a', 't'], queued_actions: {
        a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Homebrew Move', targetIds: ['a'] }, t: { pokemonId: 't', type: 'FIGHT', moveName: 'tackle', targetIds: ['a'] } } }, {});
      expect((res2.rolls || []).some((r: any) => r.key === 'stall_a')).toBe(false);
    });

    it('moveGroups flags: official Skill Swap and a homebrew move flagged ability_swap both fail on an uncopyable ability', () => {
      const locked = { ability_id: 'battle-bond' };
      const swap = play({ name: 'skill-swap', type: 'psychic', category: 'status', power: 0, accuracy: null }, locked);
      expect(swap.res.logs.some((l: string) => l.includes('failed due to'))).toBe(true);
      const brew = play(custom({ category: 'status', power: 0, flags: ['ability_swap'] }), locked);
      expect(brew.res.logs.some((l: string) => l.includes('failed due to'))).toBe(true);
      expect(play(custom({ category: 'status', power: 0, flags: [] }), locked).res.logs.some((l: string) => l.includes('failed due to'))).toBe(false);
    });
  });

  describe('end-of-turn abilities are rules (CLEANUP_PLAN 3.4; PS harvest / healer / pickup / cheekpouch / cudchew)', () => {
    const p = (id: string, side: 'player' | 'opponent', extra: Record<string, any> = {}) => mon(id, { side, name: id.toUpperCase(), current_hp: 100, max_hp: 100, ability_id: 'none', ...extra });
    const endTurn = (team: any[], answers: Record<string, any> = {}, field: any = {}) => {
      const res = resolveTurn(team, team, { round: 1, active_pokemon_ids: team.map(c => c.id), field_effects: field, queued_actions: {} }, answers);
      return { res, of: (id: string) => (res.updatedCombatants || []).find((c: any) => c.id === id), asked: (key: string) => (res.rolls || []).some((r: any) => r.key === key) };
    };
    const brew = (...rules: Rule[]) => ({ ability_id: 'homebrew', custom_ability: homebrew(...rules) });
    const eaten = { held_item_id: 'sitrus-berry', held_item_consumed: true };

    it('Harvest: official is sure in sun and a roll otherwise; a homebrew "Harvest in rain" is sure in rain', () => {
      expect(endTurn([p('h', 'player', { ability_id: 'harvest', ...eaten })], {}, { weather: 'Sunshine' }).of('h').held_item_consumed).toBe(false);
      const clear = endTurn([p('h', 'player', { ability_id: 'harvest', ...eaten })], { harvest_h: false });
      expect(clear.asked('harvest_h')).toBe(true);
      expect(clear.of('h').held_item_consumed).toBe(true);
      expect(endTurn([p('h', 'player', { ability_id: 'harvest', held_item_id: 'leftovers' })]).asked('harvest_h')).toBe(false);
      const rainHarvest = brew({ event: { id: 'on_turn_end', parameters: { residual_order: 28, residual_sub: 2 } }, conditions: [
        { id: 'check_held_item', parameters: { target: 'self', operator: 'Used Up a Berry' } },
        { id: 'check_weather', parameters: { operator: 'Equal To', weather_value: 'rain', target: 'field' } }
      ], actions: [{ id: 'restore_item', parameters: { target: 'self' } }] });
      expect(endTurn([p('h', 'player', { ...rainHarvest, ...eaten })], {}, { weather: 'Rain' }).of('h').held_item_consumed).toBe(false);
      expect(endTurn([p('h', 'player', { ...rainHarvest, ...eaten })]).of('h').held_item_consumed).toBe(true);
    });

    it('Healer: official cures an ally on the 30% roll; a homebrew "Healer 50%" asks a 50% roll and cures the same way', () => {
      const team = (healer: any) => [p('h', 'player', healer), p('ally', 'player', { status_conditions: [{ type: 'Burned' }] })];
      const off = endTurn(team({ ability_id: 'healer' }), { healer_h: true });
      expect(off.of('ally').status_conditions).toEqual([]);
      expect(off.res.logs).toContain("💖 H's Healer cured ALLY's Burned!");
      expect(endTurn(team({ ability_id: 'healer' }), { healer_h: false }).of('ally').status_conditions).toHaveLength(1);
      const healer50 = brew({ event: { id: 'on_turn_end', parameters: { residual_order: 5, residual_sub: 3 } }, conditions: [
        { id: 'check_status', parameters: { target: 'other_allies', operator: 'Any Status' } },
        { id: 'check_chance', parameters: { chance: 50, override_key: 'healer' } }
      ], actions: [{ id: 'cure_status', parameters: { target: 'other_allies', status_name: 'major' } }] });
      const hb = endTurn(team(healer50), { healer_h: true });
      expect(hb.res.rolls?.find((r: any) => r.key === 'healer_h')?.chance).toBe(50);
      expect(hb.of('ally').status_conditions).toEqual([]);
    });

    it('Pickup: official and a homebrew take_used_item rule both pick up the item a foe used up this turn', () => {
      for (const picker of [{ ability_id: 'pickup' }, brew({ event: { id: 'on_turn_end' }, conditions: [], actions: [{ id: 'take_used_item', parameters: {} }] })]) {
        const r = endTurn([p('h', 'player', picker), p('foe', 'opponent', { held_item_id: null, last_item: 'sitrus-berry', used_item_this_turn: true })]);
        expect(r.of('h').held_item_id).toBe('sitrus-berry');
      }
    });

    it('Cheek Pouch and Cud Chew are on_eat_berry rules: official, and a homebrew "Big Cheeks" healing 1/2', () => {
      const eatAt = (ability: any) => {
        const c = p('c', 'player', { held_item_id: 'sitrus-berry', current_hp: 40, ...ability });
        const hp: any = {}; const logs: string[] = [];
        checkAndTriggerHPMilestones(c, [c], { round: 1 }, hp, {}, {}, logs, 60);
        return { c, logs };
      };
      expect(eatAt({ ability_id: 'cheek-pouch' }).c.current_hp).toBe(40 + 25 + 33);
      const big = brew({ event: { id: 'on_eat_berry' }, conditions: [], actions: [{ id: 'restore_hp', parameters: { target: 'self', heal_type: 'Percent Max HP', amount: '1/2' } }] });
      expect(eatAt({ ...big, current_hp: 20 }).c.current_hp).toBe(20 + 25 + 50);
      expect(eatAt({ ability_id: 'cud-chew' }).c.saved_berry).toMatchObject({ item: 'sitrus-berry', round: 2 });
      const chew = brew({ event: { id: 'on_eat_berry' }, conditions: [], actions: [{ id: 'eat_berry_later', parameters: { residual_order: 28, residual_sub: 2 } }] });
      expect(eatAt(chew).c.saved_berry).toMatchObject({ item: 'sitrus-berry', round: 2 });
    });

    it('older homebrew abilities saved with the removed flags (harvest_active, cheek_pouch...) keep working', () => {
      expect(endTurn([p('h', 'player', { ...brew(passive('harvest_active')), ...eaten })], {}, { weather: 'Sunshine' }).of('h').held_item_consumed).toBe(false);
    });

    it('a suppressed ability has no end-of-turn rules (PS Neutralizing Gas: Harvest does nothing; bug fix for all)', () => {
      const gas = p('gas', 'opponent', { ability_id: 'neutralizing-gas' });
      expect(endTurn([p('h', 'player', { ability_id: 'harvest', ...eaten }), gas], {}, { weather: 'Sunshine' }).of('h').held_item_consumed).toBe(true);
      expect(endTurn([p('s', 'player', { ability_id: 'speed-boost', turns_on_field: 2 }), gas]).of('s').stat_stages.speed ?? 0).toBe(0);
    });
  });

  describe('priority bonuses are modify_priority rules (CLEANUP_PLAN 3.5; PS prankster / galewings / triage onModifyPriority)', () => {
    const rule = (conditions: any[], parameters: Record<string, any>): Rule => ({ event: { id: 'passive' }, conditions, actions: [{ id: 'modify_priority', parameters }] });
    const bird = { name: 'Brave Bird', type: 'Flying', category: 'physical', priority: 0 };

    it('Gale Wings: official only at full HP; a homebrew "Gale Wings for Fire moves" built the same way', () => {
      expect(getModifiedMovePriority(mon('a', { ability_id: 'gale-wings', current_hp: 100 }), bird)).toBe(1);
      expect(getModifiedMovePriority(mon('a', { ability_id: 'gale-wings', current_hp: 99 }), bird)).toBe(0);
      const fireWings = homebrew(rule([
        { id: 'check_original_move_type', parameters: { operator: 'Equal To', value: 'fire' } },
        { id: 'check_hp_percent', parameters: { target: 'self', operator: 'Equal To', threshold: 100 } }
      ], { amount: 1 }));
      expect(getModifiedMovePriority(mon('a', { ability_id: 'homebrew', custom_ability: fireWings }), { name: 'Flamethrower', type: 'Fire', category: 'special', priority: 0 })).toBe(1);
      expect(getModifiedMovePriority(mon('a', { ability_id: 'homebrew', custom_ability: fireWings }), bird)).toBe(0);
    });

    it('a suppressed ability gives no priority (PS Gastro Acid; was already so for the flags)', () => {
      expect(getModifiedMovePriority(mon('a', { ability_id: 'prankster', status_conditions: [{ type: 'gastro-acid' }] }), { name: 'Thunder Wave', category: 'status', priority: 0 })).toBe(0);
    });

    it('Prankster: official and a homebrew boost with immune_type Dark both fail on a Dark foe; without it they hit', () => {
      const play = (attacker: any) => {
        const a = mon('a', { name: 'A', ...attacker, moves_details: { growl: { name: 'growl', type: 'normal', category: 'status', power: null, accuracy: 100 } } });
        const t = mon('t', { name: 'T', side: 'opponent', types: ['Dark'], stat_stages: { attack: 0 } });
        const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'growl', targetIds: ['t'] } } }, {});
        return (res.updatedCombatants || []).find((c: any) => c.id === 't').stat_stages.attack;
      };
      const statusMove = [{ id: 'check_move_category', parameters: { operator: 'Equal To', value: 'status' } }];
      expect(play({ ability_id: 'prankster' })).toBe(0);
      expect(play({ ability_id: 'homebrew', custom_ability: homebrew(rule(statusMove, { amount: 1, immune_type: 'dark' })) })).toBe(0);
      expect(play({ ability_id: 'homebrew', custom_ability: homebrew(rule(statusMove, { amount: 1 })) })).toBe(-1);
      expect(play({ ability_id: 'none' })).toBe(-1);
    });
  });

  describe('crit-raising statuses are status data (CLEANUP_PLAN 3.6; PS focusenergy / dragoncheer onModifyCritRatio)', () => {
    afterEach(() => { delete StatusMechanics['sharpened']; });
    const hit = { name: 'tackle', type: 'normal', category: 'physical', power: 40 };
    const crit = (statuses: string[], extra: Record<string, any> = {}) =>
      getCritChance(mon('a', { status_conditions: statuses.map(type => ({ type })), ...extra }), mon('t', { side: 'opponent' }), hit);

    it('official Focus Energy (+2) and Dragon Cheer (+1, +2 for Dragons); a homebrew "Sharpened" status (+1) the same way', () => {
      expect(crit([])).toBeCloseTo(100 / 24);
      expect(crit(['Focus Energy'])).toBe(50);
      expect(crit(['Dragon Cheer'])).toBe(12.5);
      expect(crit(['Dragon Cheer'], { types: ['Dragon'] })).toBe(50);
      StatusMechanics['sharpened'] = [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'boost_critical_stage', parameters: { stages: 1 } }, { id: 'copied_with_boosts', parameters: {} }] }];
      expect(crit(['Sharpened'])).toBe(12.5);
    });

    it('Psych Up copies statuses marked copied_with_boosts: official Focus Energy and the homebrew one, not others', () => {
      StatusMechanics['sharpened'] = [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'copied_with_boosts', parameters: {} }] }];
      const user = mon('u', { status_conditions: [] });
      const from = mon('f', { side: 'opponent', stat_stages: { attack: 2 }, status_conditions: [{ type: 'Focus Energy' }, { type: 'Sharpened' }, { type: 'Confused' }] });
      runRules('on_attack_hit', [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'copy_stat_stages', parameters: {} }] }], { attacker: user, target: from, activeCombatants: [user, from], session: {} });
      expect(user.status_conditions.map((s: any) => s.type)).toEqual(['Focus Energy', 'Sharpened']);
    });
  });

  describe('single-ability flags become generic rules (CLEANUP_PLAN 3.7: Good as Gold, Electromorphosis)', () => {
    const play = (target: any, moveName: string, moveData: any) => {
      const a = mon('a', { name: 'A', moves_details: { [moveName]: moveData } });
      const t = mon('t', { name: 'T', side: 'opponent', current_hp: 100, stat_stages: { attack: 0 }, ...target });
      const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName, targetIds: ['t'] } } }, {});
      return { res, t: (res.updatedCombatants || []).find((c: any) => c.id === 't') };
    };
    const growl = { name: 'growl', type: 'normal', category: 'status', power: null, accuracy: 100 };
    const tackle = { name: 'tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 };

    it('Good as Gold is an Immunity (Opponent Status Moves) rule; a homebrew copy blocks Growl the same way', () => {
      expect(play({ ability_id: 'good-as-gold' }, 'growl', growl).t.stat_stages.attack).toBe(0);
      expect(play({ ability_id: 'homebrew', custom_ability: homebrew(passive('immunity', { immunity_type: 'Opponent Status Moves' })) }, 'growl', growl).t.stat_stages.attack).toBe(0);
      expect(play({}, 'growl', growl).t.stat_stages.attack).toBe(-1);
    });

    it('Electromorphosis is on_damage_taken -> apply_status Charged; a homebrew "Charged by Hits" too', () => {
      const official = play({ ability_id: 'electromorphosis' }, 'tackle', tackle);
      expect(official.t.status_conditions.map((s: any) => s.type)).toContain('Charged');
      expect(official.res.logs).toContain("⚡ T's Electromorphosis made it Charged!");
      const brew = homebrew({ event: { id: 'on_damage_taken' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Charged' } }] });
      expect(play({ ability_id: 'homebrew', custom_ability: brew }, 'tackle', tackle).t.status_conditions.map((s: any) => s.type)).toContain('Charged');
    });
  });

  describe('more single-ability flags become generic rules (CLEANUP_PLAN 3.7: Corrosion ... Flower Gift)', () => {
    const brew = (action: string, params: Record<string, any> = {}, extra: Record<string, any> = {}) =>
      mon('h', { ability_id: 'homebrew', custom_ability: homebrew(passive(action, params)), ...extra });

    it('bypass_status_immunity (PS sim/pokemon.ts setStatus: Corrosion): official poisons Steel; a homebrew "Scorch" burns Fire types', () => {
      const steel = mon('t', { side: 'opponent', types: ['Steel'] }), fire = mon('t', { side: 'opponent', types: ['Fire'] });
      expect(isImmuneToStatus(steel, 'poison', { attacker: mon('a') })).toBe(true);
      expect(isImmuneToStatus(steel, 'poison', { attacker: mon('a', { ability_id: 'corrosion' }) })).toBe(false);
      expect(isImmuneToStatus(fire, 'burn', { attacker: mon('a', { ability_id: 'corrosion' }) })).toBe(true);
      expect(isImmuneToStatus(fire, 'burn', { attacker: brew('bypass_status_immunity', { status: 'burn', bypass_type: ['fire'] }) })).toBe(false);
    });

    it('status_countdown_multiplier (PS slp.onBeforeMove: Early Bird time--): official sleep x2; a homebrew "Clear Head" for confusion', () => {
      const sleeper = (extra: Record<string, any>, status: any) => {
        const a = mon('a', { name: 'A', status_conditions: [status], moves_details: { tackle: { name: 'tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 } }, ...extra });
        const t = mon('t', { name: 'T', side: 'opponent' });
        const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'tackle', targetIds: ['t'] } } }, {});
        return (res.updatedCombatants || []).find((c: any) => c.id === 'a').status_conditions.map((s: any) => s.type);
      };
      expect(sleeper({}, { type: 'Asleep', turns_left: 2 })).toEqual(['Asleep']);
      expect(sleeper({ ability_id: 'early-bird' }, { type: 'Asleep', turns_left: 2 })).toEqual([]);
      const clearHead = { ability_id: 'homebrew', custom_ability: homebrew(passive('status_countdown_multiplier', { status: 'confusion', multiplier: 2 })) };
      expect(sleeper({}, { type: 'Confused', turns_left: 2 })).toEqual(['Confused']);
      expect(sleeper(clearHead, { type: 'Confused', turns_left: 2 })).toEqual([]);
    });

    it('switch_out_below_hp (PS emergencyexit.onEmergencyExit): official at half; a homebrew "Skittish" at 75%', () => {
      const exits = (c: any, hp: number) => {
        const pivots: any[] = [];
        triggerEmergencyExit({ ...c, current_hp: hp }, 100, pivots, [], { battleEngine: { combatants: [] } });
        return pivots.length === 1;
      };
      expect([exits(mon('e', { ability_id: 'emergency-exit' }), 60), exits(mon('e', { ability_id: 'emergency-exit' }), 50)]).toEqual([false, true]);
      const skittish = brew('switch_out_below_hp', { threshold: 75 });
      expect([exits(skittish, 80), exits(skittish, 70), exits(mon('e'), 10)]).toEqual([false, true, false]);
    });

    it("cannot_miss (PS noguard.onAnyAccuracy): official both ways; a homebrew \"Sure Shot\" only for its own moves", () => {
      const focusBlast = { name: 'Focus Blast', type: 'fighting', category: 'special', power: 120, accuracy: 70 };
      const foe = mon('t', { side: 'opponent' });
      expect(getHitAccuracy(mon('a'), foe, focusBlast, {})).toBe(70);
      expect(getHitAccuracy(mon('a', { ability_id: 'no-guard' }), foe, focusBlast, {})).toBe(true);
      expect(getHitAccuracy(mon('a'), mon('t', { side: 'opponent', ability_id: 'no-guard' }), focusBlast, {})).toBe(true);
      const sure = { ability_id: 'homebrew', custom_ability: homebrew(passive('cannot_miss', { applies_to: 'Own Moves' })) };
      expect(getHitAccuracy(mon('a', sure), foe, focusBlast, {})).toBe(true);
      expect(getHitAccuracy(mon('a'), mon('t', { side: 'opponent', ...sure }), focusBlast, {})).toBe(70);
    });

    it('type_guard (PS flowerveil): official shields Grass allies from drops, major statuses and Yawn (not confusion: bug fix); a homebrew "Tide Veil" for Water', () => {
      const grass = mon('g', { types: ['Grass'] }), veil = mon('v', { ability_id: 'flower-veil', types: ['Fairy'] });
      const st = { battleEngine: { combatants: [grass, veil] } };
      expect([isImmuneToStatus(grass, 'burn', st), isImmuneToStatus(grass, 'yawn', st), isImmuneToStatus(grass, 'confusion', st)]).toEqual([true, true, false]);
      expect(evaluateStatStageReduction(grass, 'attack', false, st).isBlocked).toBe(true);
      expect(isImmuneToStatus(veil, 'burn', st)).toBe(false);
      const water = mon('w', { types: ['Water'] }), tide = brew('type_guard', { type: 'Water', stat_drops: false, statuses: true });
      const st2 = { battleEngine: { combatants: [water, tide] } };
      expect(isImmuneToStatus(water, 'paralysis', st2)).toBe(true);
      expect(evaluateStatStageReduction(water, 'attack', false, st2).isBlocked).toBe(false);
    });

    it("side_stat_multiplier (PS flowergift.onAllyModifyAtk): official Cherrim in sun; a homebrew \"Rain Dancer\" doubling allies' Speed in rain", () => {
      const ally = mon('b'), cherrim = mon('c', { ability_id: 'flower-gift', species_id: 'cherrim' });
      const st = (weather: string, holder: any) => ({ battleEngine: { weather, combatants: [ally, holder] } });
      expect(getPassiveStatModifiers(ally, st('Sun', cherrim), 'attack')).toEqual([1.5]);
      expect(getPassiveStatModifiers(ally, st('Rain', cherrim), 'attack')).toEqual([]);
      const rainDancer = brew('side_stat_multiplier', { stat: 'Speed', multiplier: 2, weather: 'Rain' });
      expect(getPassiveStatModifiers(ally, st('Rain', rainDancer), 'speed')).toEqual([2]);
      expect(getPassiveStatModifiers(rainDancer, st('Rain', rainDancer), 'speed')).toEqual([2]);
      expect(getPassiveStatModifiers(ally, st('Sun', rainDancer), 'speed')).toEqual([]);
    });

    it('saved homebrew abilities with the removed flags keep their own conditions and get the new actions', () => {
      const old = (flag: string) => getAbilityTriggers({ custom_ability: { triggers: [{ event: { id: 'passive' }, conditions: [{ id: 'check_weather' }], actions: [{ id: flag }] }] } });
      expect(old('no_guard_active')[0].actions.map((a: any) => a.id)).toEqual(['cannot_miss']);
      expect(old('flower_gift_active')[0].conditions).toEqual([{ id: 'check_weather' }]);
      expect(old('flower_gift_active')[0].actions.map((a: any) => a.id)).toEqual(['side_stat_multiplier', 'side_stat_multiplier']);
      expect(old('corrosion')[0].actions.map((a: any) => a.id)).toEqual(['bypass_status_immunity']);
    });
  });

  describe('moves and items by id become data (CLEANUP_PLAN 3.8)', () => {
    const L = (name: string, type: string, category: string, power: number | null, accuracy: number | null = 100, extra: Record<string, any> = {}) =>
      ({ name, type, category, power, accuracy, pp: 10, ...extra });
    const moves: Record<string, any> = {
      'Solar Beam': L('Solar Beam', 'grass', 'special', 120), Toxic: L('Toxic', 'poison', 'status', null, 90), Splash: L('Splash', 'normal', 'status', null, null)
    };
    const fighter = (id: string, side: string, extra: Record<string, any> = {}) => mon(id, { name: id.toUpperCase(), side, types: ['Water'], ability_id: 'none',
      current_hp: 200, max_hp: 200, moves_details: moves, base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 }, ...extra });
    const play = (moveName: string, user: Record<string, any>, foe: Record<string, any> = {}) => {
      const a = fighter('a', 'player', user), f = fighter('f', 'opponent', foe);
      const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName, targetIds: ['f'] } } }, {});
      const get = (id: string) => (res.updatedCombatants || []).find((c: any) => c.id === id);
      return { res, a: get('a'), f: get('f') };
    };

    it('skip_charge_turn (PS powerherb.onChargeMove useItem): official Power Herb, not under Klutz (bug fix); a homebrew "Impatient" ability keeps no item', () => {
      const herb = play('Solar Beam', { held_item_id: 'power-herb' });
      expect([herb.f.current_hp < 200, herb.a.held_item_id]).toEqual([true, null]);
      expect(herb.res.logs).toContain('✨ A consumed its Power Herb to attack instantly!');
      const klutz = play('Solar Beam', { held_item_id: 'power-herb', ability_id: 'klutz' });
      expect([klutz.f.current_hp, klutz.a.held_item_id]).toEqual([200, 'power-herb']);
      const impatient = play('Solar Beam', { ability_id: 'homebrew', custom_ability: homebrew(passive('skip_charge_turn')), held_item_id: 'leftovers' });
      expect([impatient.f.current_hp < 200, impatient.a.held_item_id]).toEqual([true, 'leftovers']);
    });

    it('cannot_miss on a move (PS hitStepAccuracy / hitStepInvulnerabilityEvent): Toxic from a Poison type, even at a flyer (bug fix); a homebrew move for Fire users', () => {
      const asked = (r: any) => r.res.rolls.some((x: any) => x.key.startsWith('willHit_a_with_Toxic'));
      expect(asked(play('Toxic', {}))).toBe(true);
      expect(asked(play('Toxic', { types: ['Poison'] }))).toBe(false);
      const flyer = { status_conditions: [{ type: 'semi_invulnerable_flying', is_volatile: true }] };
      expect(play('Toxic', { types: ['Poison'] }, flyer).f.status_conditions.map((s: any) => s.type)).toContain('Badly Poisoned');
      expect(play('Toxic', {}, flyer).f.status_conditions.map((s: any) => s.type)).not.toContain('Badly Poisoned');
      const flare = L('Flare', 'fire', 'special', 40, 50, { custom: true, priority: 0, flags: ['protect'], triggers: [
        { event: { id: 'passive' }, conditions: [{ id: 'check_type', parameters: { target: 'self', operator: 'Equal To', type_value: 'Fire' } }], actions: [{ id: 'cannot_miss' }] }] });
      const flareAsked = (types: string[]) => play('Flare', { types, moves_details: { ...moves, Flare: flare } }).res.rolls.some((x: any) => x.key.startsWith('willHit_a_with_Flare'));
      expect([flareAsked(['Water']), flareAsked(['Fire'])]).toEqual([true, false]);
    });

    it('inflicted_status_turns: official Axe Kick confusion 3-5 and Psychic Noise Heal Block 2; a homebrew move burning for 2 turns', () => {
      const rulesOf = (id: string) => withInflictedTurns(mergeMoveRules(showdownMoveRules({ name: id }), MoveMechanics[id] || []));
      const status = (rules: Rule[], name: string) => rules.flatMap(r => r.actions || []).find((a: any) => a.id === 'apply_status' && a.parameters.status_name === name)?.parameters;
      expect(status(rulesOf('axe-kick'), 'Confused')).toMatchObject({ duration_min: 3, duration_max: 5 });
      expect(status(rulesOf('psychic-noise'), 'Heal Block')).toMatchObject({ duration: 2 });
      expect(status(rulesOf('confusion'), 'Confused')?.duration_min).toBeUndefined();
      const brew = withInflictedTurns([passive('inflicted_status_turns', { status: 'burn', duration: 2 }),
        { event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'Burned' } }] }]);
      expect(status(brew, 'Burned')).toMatchObject({ duration: 2 });
    });

    it('priority_blockable_field_move (PS dazzling.onFoeTryMove): Perish Song is blocked, Haze is not; a homebrew whole-field move with the group', () => {
      const foe = fighter('opp', 'opponent', { ability_id: 'prankster' }), holder = fighter('holder', 'player', { ability_id: 'dazzling' });
      const state = { battleEngine: { combatants: [foe, holder] } };
      const official = (name: string) => ({ id: name, name, type: 'normal', category: 'status', power: null, accuracy: null });
      expect(isTargetImmuneToPriority(foe, holder, official('perish-song'), state)).toBe(true);
      expect(isTargetImmuneToPriority(foe, holder, official('haze'), state)).toBe(false);
      const field = (flags: string[]) => ({ name: 'Doom Chant', type: 'normal', category: 'status', power: null, accuracy: null, custom: true, priority: 0, target: 'entire-field', flags });
      expect(isTargetImmuneToPriority(foe, holder, field(['priority_blockable_field_move']), state)).toBe(true);
      expect(isTargetImmuneToPriority(foe, holder, field([]), state)).toBe(false);
    });
  });

  describe('rule parameters instead of names (CLEANUP_PLAN 3.9)', () => {
    const eat = (holder: any, rules: Rule[]) => {
      runRules('on_hp_drops_below', rules, { attacker: holder, activeCombatants: [holder], session: {} });
      return holder.current_hp;
    };
    const low = (extra: Record<string, any> = {}) => mon('h', { current_hp: 50, max_hp: 200, held_item_id: 'sitrus-berry', ...extra });

    it('berry_effect_multiplier (PS ripen.onTryHeal): official Ripen doubles Sitrus; a homebrew "Overripe" triples it', () => {
      expect(eat(low(), ItemMechanics['sitrus-berry'])).toBe(100);
      expect(eat(low({ ability_id: 'ripen' }), ItemMechanics['sitrus-berry'])).toBe(150);
      expect(eat(low({ ability_id: 'homebrew', custom_ability: homebrew(passive('berry_effect_multiplier', { multiplier: 3 })) }), ItemMechanics['sitrus-berry'])).toBe(200);
    });

    it('a homebrew berry marked berry_effect is scaled by Ripen; an unmarked heal is not', () => {
      const berry = (berry_effect: boolean): Rule[] => [{ event: { id: 'on_hp_drops_below' }, conditions: [],
        actions: [{ id: 'restore_hp', parameters: { target: 'self', heal_type: 'Flat HP', amount: '10', berry_effect } }] }];
      expect(eat(low({ ability_id: 'ripen' }), berry(true))).toBe(70);
      expect(eat(low({ ability_id: 'ripen' }), berry(false))).toBe(60);
    });

    it('pivot_move reads pass_stat_stages / pass_substitute; saved pivot_type strings still mean the same', () => {
      expect(pivotPasses({ pass_stat_stages: true, pass_substitute: true })).toEqual({ stages: true, substitute: true });
      expect(pivotPasses({ pass_substitute: 'true' })).toEqual({ stages: false, substitute: true });
      expect(pivotPasses({ pivot_type: 'baton-pass' })).toEqual({ stages: true, substitute: true });
      expect(pivotPasses({ pivot_type: 'shed-tail' })).toEqual({ stages: false, substitute: true });
      expect(pivotPasses({ pivot_type: 'standard' })).toEqual({ stages: false, substitute: false });
    });
  });

  describe('magic numbers are data (CLEANUP_PLAN 3.12)', () => {
    const fairyMove = { name: 'moonblast', type: 'fairy', category: 'special', power: 95 };
    const mods = (holders: any[]) => {
      const a = mon('a'), t = mon('t', { side: 'opponent' });
      const state = { battleEngine: { combatants: [a, t, ...holders] } };
      return getDamageModifiers(a, t, fairyMove, state, 'base_power' as any).filter(m => m !== 1);
    };
    it('auras: official Fairy Aura 5448/4096 and Aura Break 3072/4096 come from their data; a homebrew aura and break use their own numbers', () => {
      expect(mods([mon('x', { ability_id: 'fairy-aura' })])).toEqual([5448 / 4096]);
      expect(mods([mon('x', { ability_id: 'fairy-aura' }), mon('y', { ability_id: 'aura-break' })])).toEqual([3072 / 4096]);
      const aura = mon('x', { ability_id: 'homebrew', custom_ability: homebrew(passive('apply_aura', { move_type: 'fairy', multiplier: '3/2' })) });
      expect(mods([aura])).toEqual([1.5]);
      const brk = mon('y', { ability_id: 'homebrew2', custom_ability: homebrew(passive('aura_break', { target_aura_type: 'all', effect: 'Invert', multiplier: '1/2' })) });
      expect(mods([aura, brk])).toEqual([0.5]);
    });
  });
});
