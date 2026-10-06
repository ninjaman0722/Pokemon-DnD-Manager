import { describe, it, expect, vi, afterEach } from 'vitest';
import { runRules, type Rule } from '../rules/RuleEvaluator';
import { checkDynamicProperty, getModifiedMovePriority, isImmuneToStatus } from '../CombatantProperties';
import { TypeEffectiveness } from '../TypeDictionary';
import { weatherMatches } from '../rules/ruleHelpers';
import { abilityHas } from '../rules/triggers';
import { getInitiativeScore } from '../turnOrder';
import { getMultiHitRange } from '../battleSetup';
import { WeatherMechanics } from '../data/fields';
import { AbilityMechanics } from '../data/abilities';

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
        expect(getInitiativeScore(c)).toBeLessThan(getInitiativeScore(mon('b')));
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
      expect(getMultiHitRange('water-shuriken', mon('a', { species_id: 'greninja-ash' })).maxHits).toBe(3);
      expect(getMultiHitRange('water-shuriken', mon('a', { species_id: 'greninja' })).maxHits).toBe(5);
    });

    it('multi_hit_min: official Loaded Dice and a homebrew item built only from it raise the floor to 4', () => {
      expect(getMultiHitRange('bullet-seed', mon('a', { held_item_id: 'loaded-dice' })).minHits).toBe(4);
      expect(getMultiHitRange('bullet-seed', mon('a', { held_item_id: 'homebrew', custom_held_item: homebrew(passive('multi_hit_min', { min_hits: 4 })) })).minHits).toBe(4);
      expect(getMultiHitRange('bullet-seed', mon('a')).minHits).toBe(2);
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
      expect(foe.status_conditions.map((s: any) => s.type)).toEqual(['poisoned']);
    });

    it('secondary_chance_multiplier: official Serene Grace and a homebrew copy both double the chance', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.7); // a 70 roll: misses 50%, hits 100%
      for (const owner of [mon('a', { ability_id: 'serene-grace' }), mon('a', { ability_id: 'homebrew', custom_ability: homebrew(passive('secondary_chance_multiplier', { multiplier: 2 })) })]) {
        const foe = mon('foe', { side: 'opponent' });
        poisonOnHit(owner, foe, 50);
        expect(foe.status_conditions.map((s: any) => s.type)).toEqual(['poisoned']);
      }
      const foe = mon('foe', { side: 'opponent' });
      poisonOnHit(mon('a'), foe, 50);
      expect(foe.status_conditions).toEqual([]);
    });
  });
});
