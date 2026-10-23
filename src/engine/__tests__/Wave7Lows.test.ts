// Wave 7: LOW findings (DOCS/ps-audit, grouped by root cause). L50, base 100 everywhere (120): a Water user vs a
// Normal target, no STAB, neutral: damage = floor(22 * BP / 50) + 2 (unanswered rolls take the max).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { StatusMechanics } from '../data/statuses';
import { checkAndTriggerHPMilestones } from '../turn/TurnShared';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100) => ({ name, type, category, power, accuracy, pp: 10 });
export const moves: Record<string, any> = {
  Splash: mv('Splash', 'normal', 'status', 0, null), Tackle: mv('Tackle', 'normal', 'physical', 40), Gust: mv('Gust', 'flying', 'special', 40),
  Twister: mv('Twister', 'dragon', 'special', 40), Earthquake: mv('Earthquake', 'ground', 'physical', 100), Surf: mv('Surf', 'water', 'special', 90),
  'Solar Beam': mv('Solar Beam', 'grass', 'special', 120), 'Misty Explosion': mv('Misty Explosion', 'fairy', 'special', 100),
  Charge: mv('Charge', 'electric', 'status', 0, null), Thunderbolt: mv('Thunderbolt', 'electric', 'special', 90), 'Hydro Steam': mv('Hydro Steam', 'water', 'special', 80),
  'Skull Bash': mv('Skull Bash', 'normal', 'physical', 130), 'Thunder Wave': mv('Thunder Wave', 'electric', 'status', 0, 90),
  'Simple Beam': mv('Simple Beam', 'normal', 'status', 0), 'Skill Swap': mv('Skill Swap', 'psychic', 'status', 0, null)
};
export const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const selfMoves = ['Charge', 'Splash'];
export const turn = (move: string, user: Record<string, any> = {}, foe: Record<string, any> = {}, session: any = {}) => {
  const a = mon('a', 'player', user), f = mon('f', 'opponent', foe);
  const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], ...session,
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [selfMoves.includes(move) ? 'a' : 'f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { res, a: get('a'), f: get('f'), dealt: 200 - get('f').current_hp, taken: 200 - get('a').current_hp, logs: res.logs as string[] };
};
const semi = (k: string) => ({ status_conditions: [{ type: `semi_invulnerable_${k}`, is_volatile: true }] });
const hb = (name: string, type: string, power: number, rules: any[], category = 'special') =>
  ({ ...mv(name, type, category, power), id: name.toLowerCase(), custom: true, priority: 0, flags: ['protect'], triggers: rules });

describe('Move power / damage modifiers (PS data/moves.ts onBasePower, the fly / dig / dive conditions, sunnyday)', () => {
  it('official: Gust / Twister x2 on a Flying (Fly / Bounce) target, Earthquake on a digging one, Surf on a diving one (fly / dig / dive condition.onSourceModifyDamage)', () => {
    expect([turn('Gust').dealt, turn('Gust', {}, semi('flying')).dealt]).toEqual([19, 38]);
    expect(turn('Twister', {}, semi('flying')).dealt).toBe(38);
    expect([turn('Earthquake').dealt, turn('Earthquake', {}, semi('underground')).dealt]).toEqual([46, 92]);
    // Surf (Water user: STAB) 41 -> psModify(41, 1.5) = 61, x2 = 122
    expect([turn('Surf').dealt, turn('Surf', {}, semi('underwater')).dealt]).toEqual([61, 122]);
  });
  it('official: Solar Beam at half power in rain (solarbeam.onBasePower: 60 BP -> 28); Misty Explosion 1.5x on Misty Terrain (150 BP -> 68)', () => {
    const herb = { held_item_id: 'power-herb' };
    expect([turn('Solar Beam', herb).dealt, turn('Solar Beam', herb, {}, { field_effects: { weather: 'Rain' } }).dealt]).toEqual([54, 28]);
    // sandstorm: 28 + the Normal target's sand chip floor(200 / 16) = 12
    expect(turn('Solar Beam', herb, {}, { field_effects: { weather: 'Sandstorm' } }).dealt).toBe(40);
    expect([turn('Misty Explosion').dealt, turn('Misty Explosion', {}, {}, { field_effects: { terrain: 'Misty' }, terrain: 'Misty' }).dealt]).toEqual([46, 68]);
  });
  it('official: Charge gives Charged (PS volatile charge), which doubles the next Electric move (180 BP -> 81) and is used up', () => {
    expect(turn('Charge').a.status_conditions.map((s: any) => s.type)).toEqual(['Charged']);
    const bolt = turn('Thunderbolt', { status_conditions: [{ type: 'Charged', is_volatile: true }] });
    expect([turn('Thunderbolt').dealt, bolt.dealt, bolt.a.status_conditions.length]).toEqual([41, 81, 0]);
  });
  it('official: Hydro Steam is boosted 1.5x in sun, not weakened (sunnyday.onWeatherModifyDamage): 37 -> 55 -> STAB 82', () => {
    expect([turn('Hydro Steam').dealt, turn('Hydro Steam', {}, {}, { field_effects: { weather: 'Sun' } }).dealt]).toEqual([55, 82]);
  });
  it('official: Skull Bash raises Defense once, on the charge turn (skullbash.onTryMove), not again on the hit', () => {
    expect(turn('Skull Bash', { held_item_id: 'power-herb' }).a.stat_stages.defense).toBe(1);
  });
  it('homebrew: a custom move doubling damage on a target in a state, and a custom status powering a type up', () => {
    const Updraft = hb('Updraft', 'normal', 40, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'bypass_semi_invulnerability', parameters: { bypasses: 'flying' } }] },
      { event: { id: 'passive', parameters: {} },
      conditions: [{ id: 'check_status', parameters: { target: 'target', operator: 'Specific Status', status_value: 'semi_invulnerable_flying' } }],
      actions: [{ id: 'multiply_damage', parameters: { multiplier: 2 } }] }]);
    const md = { moves_details: { ...moves, Updraft } };
    expect([turn('Updraft', md).dealt, turn('Updraft', md, semi('flying')).dealt]).toEqual([19, 38]);
    StatusMechanics['kindled'] = [{ event: { id: 'passive', parameters: { owner: 'Attacker' } }, conditions: [{ id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Electric' } }],
      actions: [{ id: 'multiply_base_power', parameters: { multiplier: 2 } }] }] as any;
    expect(turn('Thunderbolt', { status_conditions: [{ type: 'Kindled', is_volatile: true }] }).dealt).toBe(81);
    delete StatusMechanics['kindled'];
  });
});

describe('Badge-only abilities, wired (PS data/abilities.ts)', () => {
  /** g (opponent, `foeExtra`) switches in for f while a uses `move` (at f, then g); returns the result. */
  const switchIn = (gExtra: Record<string, any>, aExtra: Record<string, any> = {}, session: any = {}, bench: any[] = []) => {
    const a = mon('a', 'player', aExtra), f = mon('f', 'opponent'), g = mon('g', 'opponent', gExtra);
    const res = resolveTurn([a, f], [a, f, g, ...bench], { active_pokemon_ids: ['a', 'f'], ...session,
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Splash', targetIds: ['a'] }, f: { pokemonId: 'f', type: 'SWITCH', newPokemonId: 'g' } } }, {});
    return { res, get: (id: string) => res.updatedCombatants!.find((c: any) => c.id === id) };
  };
  it('official: Hydration cures a burn in rain before the burn hurts (hydration.onResidual order 5.3 < brn 10)', () => {
    const burned = { ability_id: 'hydration', status_conditions: [{ type: 'Burned' }] };
    expect(turn('Splash', burned, {}, { field_effects: { weather: 'Rain' } }).a).toMatchObject({ current_hp: 200, status_conditions: [] });
    expect(turn('Splash', burned).a.current_hp).toBe(188);
  });
  it('official: Leaf Guard blocks a status in sun only (leafguard.onSetStatus)', () => {
    const para = (session: any) => turn('Thunder Wave', {}, { ability_id: 'leaf-guard' }, session).f.status_conditions.length;
    expect([para({ field_effects: { weather: 'Sun' } }), para({})]).toEqual([0, 1]);
  });
  it('official: Screen Cleaner ends Reflect / Light Screen / Aurora Veil on both sides as it enters', () => {
    const r = switchIn({ ability_id: 'screen-cleaner' }, {}, { field_effects: { playerSideConditions: { Reflect: 3 }, opponentSideConditions: { 'Light Screen': 2 } } });
    expect([r.res.sessionUpdates.field_effects.playerSideConditions, r.res.sessionUpdates.field_effects.opponentSideConditions]).toEqual([{}, {}]);
  });
  it('official: Sand Spit sets a sandstorm, Seed Sower Grassy Terrain, when hit (onDamagingHit)', () => {
    expect(turn('Tackle', {}, { ability_id: 'sand-spit' }).res.sessionUpdates.field_effects.weather).toMatch(/sand/i);
    expect(turn('Tackle', {}, { ability_id: 'seed-sower' }).res.sessionUpdates.field_effects.terrain).toMatch(/grassy/i);
  });
  it('official: Supersweet Syrup lowers the foes\' evasion by 1 on entry (supersweetsyrup.onStart)', () => {
    expect(switchIn({ ability_id: 'supersweet-syrup' }).get('a').stat_stages.evasion).toBe(-1);
  });
  it('official: Wind Power: a wind move (Gust) gives the holder Charged (windpower.onDamagingHit)', () => {
    expect(turn('Gust', {}, { ability_id: 'wind-power' }).f.status_conditions.map((s: any) => s.type)).toEqual(['Charged']);
    expect(turn('Tackle', {}, { ability_id: 'wind-power' }).f.status_conditions).toEqual([]);
  });
  it('official: Hospitality heals the ally floor(200 / 4) = 50 on entry (hospitality.onStart)', () => {
    const a = mon('a', 'player'), b = mon('b', 'player', { current_hp: 100 }), c = mon('c', 'player', { ability_id: 'hospitality' }), f = mon('f', 'opponent');
    const res = resolveTurn([a, b, f], [a, b, c, f], { active_pokemon_ids: ['a', 'b', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'c' } } }, {});
    expect(res.updatedCombatants!.find((x: any) => x.id === 'b').current_hp).toBe(150);
  });
  it('homebrew: a custom ability that sets a terrain when hit and cures its status in a weather', () => {
    const custom_ability = { name: 'Bloom', triggers: [
      { event: { id: 'on_damage_taken', parameters: {} }, conditions: [], actions: [{ id: 'set_terrain', parameters: { terrain_name: 'Misty' } }] },
      { event: { id: 'on_turn_end', parameters: { residual_order: 5 } }, conditions: [{ id: 'check_weather', parameters: { target: 'self', operator: 'Equal To', value: 'Sun' } }],
        actions: [{ id: 'cure_status', parameters: { target: 'self', status_name: 'major' } }] }] };
    expect(turn('Tackle', {}, { custom_ability }).res.sessionUpdates.field_effects.terrain).toMatch(/misty/i);
    expect(turn('Splash', { custom_ability, status_conditions: [{ type: 'Burned' }] }, {}, { field_effects: { weather: 'Sun' } }).a.current_hp).toBe(200);
  });
});

describe('Heal rounding (PS heal(baseMaxhp / 3) truncates; ours used floor(maxhp * 0.33))', () => {
  const switchOut = (aExtra: Record<string, any>) => {
    const a = mon('a', 'player', { max_hp: 300, current_hp: 100, ...aExtra }), b = mon('b', 'player'), f = mon('f', 'opponent');
    const res = resolveTurn([a, f], [a, b, f], { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'b' } } }, {});
    return res.updatedCombatants!.find((c: any) => c.id === 'a') || {};
  };
  it('official: Regenerator heals 300 / 3 = 100 on switching out (regenerator.onSwitchOut), not 99', () => {
    expect(switchOut({ ability_id: 'regenerator' }).current_hp).toBe(200);
  });
  it('official: Cheek Pouch adds 300 / 3 = 100 to a Berry (cheekpouch.onEatItem): Oran 10 + 100', () => {
    const a = mon('a', 'player', { max_hp: 300, current_hp: 140, ability_id: 'cheek-pouch', held_item_id: 'oran-berry' });
    checkAndTriggerHPMilestones(a, [a], { field_effects: {} }, {}, {}, {}, [], 160);
    expect(a.current_hp).toBe(250);
  });
  it('homebrew: a custom switch-out heal of floor(max HP / 3)', () => {
    const custom_ability = { name: 'Rest Up', triggers: [{ event: { id: 'on_switch_out', parameters: {} }, conditions: [],
      actions: [{ id: 'restore_hp', parameters: { target: 'self', heal_type: 'Flat HP', amount: 'floor([target.max_hp] / 3)' } }] }] };
    expect(switchOut({ custom_ability }).current_hp).toBe(200);
  });
});

describe('Form abilities can\'t be suppressed or copied (PS flags cantsuppress / failroleplay / failskillswap / notrace)', () => {
  it('official: Simple Beam fails on Stance Change / Multitype / RKS System / Power Construct / Zero to Hero; Skill Swap fails with them', () => {
    for (const ability_id of ['stance-change', 'multitype', 'rks-system', 'power-construct', 'zero-to-hero']) {
      expect(turn('Simple Beam', {}, { ability_id }).f.ability_id).toBe(ability_id);
      expect(turn('Skill Swap', {}, { ability_id }).a.ability_id).toBe('none');
    }
    expect(turn('Simple Beam', {}, { ability_id: 'blaze' }).f.ability_id).toBe('simple');
  });
  it('homebrew: a custom ability with unsuppressable + cannot_be_copied', () => {
    const custom_ability = { name: 'Core', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'unsuppressable', parameters: {} }, { id: 'cannot_be_copied', parameters: {} }] }] };
    expect(turn('Skill Swap', {}, { ability_id: 'core', custom_ability }).a.ability_id).toBe('none');
  });
});

describe('Moves that KO trigger Beast Boost / Moxie / Chilling and Grim Neigh / As One; other faints don\'t (PS onSourceAfterFaint: effect.effectType === \'Move\')', () => {
  const ko = (aExtra: Record<string, any>, aMove: string, fMove: string, fExtra: Record<string, any> = {}) => {
    const a = mon('a', 'player', aExtra), f = mon('f', 'opponent', { current_hp: 1, ...fExtra });
    const res = resolveTurn([a, f], [a, f, mon('g', 'opponent')], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: aMove, targetIds: [aMove === 'Splash' ? 'a' : 'f'] },
        f: { pokemonId: 'f', type: 'FIGHT', moveName: fMove, targetIds: [fMove === 'Splash' ? 'f' : 'a'] } } }, {});
    return res.updatedCombatants!.find((c: any) => c.id === 'a').stat_stages;
  };
  const slow = { ...stats, speed: 50 };
  it('official: a Tackle KO boosts; a KO by the holder\'s Rocky Helmet or by poison does not (already: on_fainting runs only for a move KO)', () => {
    expect(ko({ ability_id: 'beast-boost' }, 'Tackle', 'Splash')).toEqual({ speed: 1 });
    expect(ko({ ability_id: 'moxie' }, 'Tackle', 'Splash')).toEqual({ attack: 1 });
    for (const ability_id of ['beast-boost', 'moxie', 'chilling-neigh', 'grim-neigh', 'as-one-glastrier']) {
      expect(ko({ ability_id, held_item_id: 'rocky-helmet', base_stats: slow }, 'Splash', 'Tackle')).toEqual({});
      expect(ko({ ability_id }, 'Splash', 'Splash', { current_hp: 5, status_conditions: [{ type: 'Poisoned' }] })).toEqual({});
    }
  });
  it('homebrew: a custom KO ability (on_fainting + check_is_attacker) behaves the same', () => {
    const custom_ability = { name: 'Trophy', triggers: [{ event: { id: 'on_fainting', parameters: {} }, conditions: [{ id: 'check_is_attacker', parameters: {} }],
      actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Defense', stages: 1 } }] }] };
    expect(ko({ custom_ability }, 'Tackle', 'Splash')).toEqual({ defense: 1 });
    expect(ko({ custom_ability, held_item_id: 'rocky-helmet', base_stats: slow }, 'Splash', 'Tackle')).toEqual({});
  });
});

describe('Berserk / Anger Shell: not under Sheer Force, and healing berries wait for them (PS angershell / berserk onDamage, onTryEatItem, onAfterMoveSecondary; sim/battle-actions.ts useMoveInner skips AfterMoveSecondary when suppressingSecondaries)', () => {
  it('official: Thunderbolt (10% paralysis secondary) from a Sheer Force user doesn\'t trigger Berserk / Anger Shell; from anyone else it does', () => {
    // Thunderbolt 41 (no STAB), Sheer Force x1.3 at Base Power (117 BP): floor(22 * 117 * 120 / 120 / 50) + 2 = 53
    expect(turn('Thunderbolt', {}, { ability_id: 'berserk', current_hp: 120 }).f.stat_stages).toEqual({ 'special-attack': 1 });
    const sf = turn('Thunderbolt', { ability_id: 'sheer-force' }, { ability_id: 'berserk', current_hp: 120 });
    expect([sf.f.current_hp, sf.f.stat_stages]).toEqual([67, {}]);
    expect(turn('Thunderbolt', { ability_id: 'sheer-force' }, { ability_id: 'anger-shell', current_hp: 120 }).f.stat_stages).toEqual({});
    // Tackle has no secondaries: Sheer Force doesn't suppress anything
    expect(turn('Tackle', { ability_id: 'sheer-force' }, { ability_id: 'berserk', current_hp: 110 }).f.stat_stages).toEqual({ 'special-attack': 1 });
  });
  it('official: Berserk checks before the Sitrus Berry is eaten: 110 - 19 = 91 (+1 Sp. Atk), then + 50 = 141; under Sheer Force the berry is eaten at once', () => {
    const r = turn('Tackle', {}, { ability_id: 'berserk', current_hp: 110, held_item_id: 'sitrus-berry' });
    expect([r.f.current_hp, r.f.stat_stages]).toEqual([141, { 'special-attack': 1 }]);
    // Thunderbolt under Sheer Force: 120 - 53 = 67, Sitrus + 50 = 117, no Berserk
    const s = turn('Thunderbolt', { ability_id: 'sheer-force' }, { ability_id: 'berserk', current_hp: 120, held_item_id: 'sitrus-berry' });
    expect([s.f.current_hp, s.f.stat_stages]).toEqual([117, {}]);
  });
  it('homebrew: a custom after-the-move half-HP ability (on_hp_drops_below defer_until_move_ends) gets the same Sheer Force exception and berry order', () => {
    const custom_ability = { name: 'Last Stand', triggers: [{ event: { id: 'on_hp_drops_below', parameters: { threshold: 50, defer_until_move_ends: 'True' } }, conditions: [],
      actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Defense', stages: 1 } }] }] };
    expect(turn('Thunderbolt', { ability_id: 'sheer-force' }, { custom_ability, current_hp: 120 }).f.stat_stages).toEqual({});
    const r = turn('Tackle', {}, { custom_ability, current_hp: 110, held_item_id: 'sitrus-berry' });
    expect([r.f.current_hp, r.f.stat_stages]).toEqual([141, { defense: 1 }]);
  });
});

describe('Pinch berries at exactly half HP (PS data/items.ts oranberry / sitrusberry onUpdate: hp <= maxhp / 2)', () => {
  it('official: a Tackle (19) from 119 leaves 100 / 200: the Oran Berry heals 10, the Sitrus Berry 50', () => {
    expect(turn('Tackle', {}, { current_hp: 119, held_item_id: 'oran-berry' }).f.current_hp).toBe(110);
    expect(turn('Tackle', {}, { current_hp: 119, held_item_id: 'sitrus-berry' }).f.current_hp).toBe(150);
    expect(turn('Tackle', {}, { current_hp: 120, held_item_id: 'sitrus-berry' }).f.current_hp).toBe(101);
  });
  it('homebrew: a custom berry at <= 50% (homebrew could already say Less Than or Equal To)', () => {
    const custom_held_item = { name: 'Plum Berry', triggers: [{ event: { id: 'on_hp_drops_below', parameters: { threshold: 50 } },
      conditions: [{ id: 'check_hp_percent', parameters: { target: 'self', operator: 'Less Than or Equal To', threshold: 50 } }],
      actions: [{ id: 'restore_hp', parameters: { target: 'self', heal_type: 'Flat HP', amount: '20' } }, { id: 'consume_held_item', parameters: { target: 'self' } }] }] };
    expect(turn('Tackle', {}, { current_hp: 119, held_item_id: 'plum-berry', custom_held_item }).f.current_hp).toBe(120);
  });
});

describe('Sticky Web counts as a foe\'s drop (PS stickyweb.condition.onSwitchIn boosts with source = pokemon.side.foe.active[0]; defiant / competitive onAfterEachBoost)', () => {
  const enter = (gExtra: Record<string, any>) => {
    const a = mon('a', 'player'), f = mon('f', 'opponent'), g = mon('g', 'opponent', gExtra);
    const res = resolveTurn([a, f], [a, f, g], { active_pokemon_ids: ['a', 'f'], field_effects: { opponentHazards: { 'Sticky Web': 1 } },
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Splash', targetIds: ['a'] }, f: { pokemonId: 'f', type: 'SWITCH', newPokemonId: 'g' } } }, {});
    return res.updatedCombatants!.find((c: any) => c.id === 'g').stat_stages;
  };
  it('official: a Defiant entrant gets -1 Speed and +2 Attack, a Competitive one +2 Sp. Atk (already: hazard drops are foeCaused since Wave 5 X6)', () => {
    expect(enter({ ability_id: 'defiant' })).toEqual({ speed: -1, attack: 2 });
    expect(enter({ ability_id: 'competitive' })).toEqual({ speed: -1, 'special-attack': 2 });
  });
  it('homebrew: a custom drop-punishing ability (on_stat_drop rule) reacts to Sticky Web too', () => {
    const custom_ability = { name: 'Spite Web', triggers: [{ event: { id: 'on_stat_drop', parameters: {} }, conditions: [], actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Attack', stages: 2 } }] }] };
    expect(enter({ custom_ability })).toEqual({ speed: -1, attack: 2 });
  });
});

describe('Stockpile, Spit Up, Swallow (PS data/moves.ts stockpile / spitup / swallow)', () => {
  const extra: Record<string, any> = { Stockpile: mv('Stockpile', 'normal', 'status', 0, null), 'Spit Up': mv('Spit Up', 'normal', 'special', 0), Swallow: mv('Swallow', 'normal', 'status', 0, null) };
  const use = (move: string, user: Record<string, any> = {}, target = move === 'Spit Up' ? 'f' : 'a') => {
    const a = mon('a', 'player', user);
    a.moves_details = { ...moves, ...extra, ...(user.moves_details || {}) };
    const f = mon('f', 'opponent');
    const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [target] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
    const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
    const pile = (get('a').status_conditions || []).find((s: any) => s.type === 'Stockpile');
    return { a: get('a'), f: get('f'), layers: pile ? pile.layers : 0 };
  };
  const piled = (layers: number, more: Record<string, any> = {}) => ({ status_conditions: [{ type: 'Stockpile', is_volatile: true, layers }],
    stat_stages: { defense: layers, 'special-defense': layers }, ...more });
  it('official: Stockpile adds a layer and +1 Def / Sp. Def each time, and fails at 3 layers (onTry, condition.onStart / onRestart)', () => {
    const one = use('Stockpile');
    expect([one.layers, one.a.stat_stages]).toEqual([1, { defense: 1, 'special-defense': 1 }]);
    const three = use('Stockpile', piled(2));
    expect([three.layers, three.a.stat_stages]).toEqual([3, { defense: 3, 'special-defense': 3 }]);
    const full = use('Stockpile', piled(3));
    expect([full.layers, full.a.stat_stages]).toEqual([3, { defense: 3, 'special-defense': 3 }]);
  });
  it('official: Spit Up has 100 BP per layer (2 layers: 200 BP -> floor(22 * 200 / 50) + 2 = 90), then the stockpile and its boosts go; it fails without one', () => {
    const r = use('Spit Up', piled(2));
    expect([200 - r.f.current_hp, r.layers, r.a.stat_stages]).toEqual([90, 0, { defense: 0, 'special-defense': 0 }]);
    expect(200 - use('Spit Up').f.current_hp).toBe(0);
  });
  it('official: Swallow heals modify(maxhp, 1/4 | 1/2 | 1) by layers (202 / 4 = 50.5 rounds down to 50), then the stockpile goes; it fails without one', () => {
    const r = use('Swallow', piled(1, { max_hp: 202, current_hp: 100 }));
    expect([r.a.current_hp, r.layers, r.a.stat_stages]).toEqual([150, 0, { defense: 0, 'special-defense': 0 }]);
    expect(use('Swallow', piled(2, { current_hp: 50 })).a.current_hp).toBe(150);
    expect(use('Swallow', piled(3, { current_hp: 50 })).a.current_hp).toBe(200);
    expect(use('Swallow', { current_hp: 50 }).a.current_hp).toBe(50);
  });
  it('homebrew: a custom stacking status (apply_status max_layers) and a move powered by [user.status.<name>.layers]', () => {
    const Gather = { ...hb('Gather', 'normal', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [],
      actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Gathered', max_layers: 2 } }] }], 'status'), accuracy: null };
    const Release = hb('Release', 'normal', 1, [{ event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_status_value', parameters: { target: 'self', status_value: 'Gathered', field: 'layers', operator: 'Equal To', value: 0 } }],
      actions: [{ id: 'move_fails', parameters: {} }] }, { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'move_override', parameters: { base_power: '40 * [user.status.gathered.layers]' } }] }]);
    const md = { moves_details: { Gather, Release } };
    const layersOf = (r: any) => r.a.status_conditions.find((s: any) => s.type === 'Gathered')?.layers;
    expect(layersOf(use('Gather', md))).toBe(1);
    expect(layersOf(use('Gather', { ...md, status_conditions: [{ type: 'Gathered', is_volatile: true, layers: 1 }] }))).toBe(2);
    expect(layersOf(use('Gather', { ...md, status_conditions: [{ type: 'Gathered', is_volatile: true, layers: 2 }] }))).toBe(2);
    // 80 BP: floor(22 * 80 / 50) + 2 = 37
    expect(200 - use('Release', { ...md, status_conditions: [{ type: 'Gathered', is_volatile: true, layers: 2 }] }, 'f').f.current_hp).toBe(37);
    expect(200 - use('Release', md, 'f').f.current_hp).toBe(0);
  });
});

describe('Tar Shot (PS data/moves.ts tarshot: volatile tarshot, condition.onEffectiveness typeMod + 1 for Fire moves; boosts spe -1)', () => {
  const md = { moves_details: { ...moves, Ember: mv('Ember', 'fire', 'special', 40), 'Tar Shot': mv('Tar Shot', 'rock', 'status', 0, 100) } };
  const tarred = { status_conditions: [{ type: 'Tar Shot', is_volatile: true }] };
  it('official: Tar Shot leaves the target Tar Shot and at -1 Speed; an Ember then does 19 x 2 = 38 (on a Water type: x0.5 x2 = 19)', () => {
    const r = turn('Tar Shot', md);
    expect([r.f.status_conditions.map((s: any) => s.type), r.f.stat_stages]).toEqual([['Tar Shot'], { speed: -1 }]);
    expect([turn('Ember', md).dealt, turn('Ember', md, tarred).dealt]).toEqual([19, 38]);
    expect(turn('Ember', md, { ...tarred, types: ['water'] }).dealt).toBe(19);
    expect(turn('Tackle', md, tarred).dealt).toBe(19);
  });
  it('homebrew: a custom status with extra_weakness (Electric)', () => {
    StatusMechanics['soaked'] = [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'extra_weakness', parameters: { move_type: 'Electric' } }] }] as any;
    expect(turn('Thunderbolt', {}, { status_conditions: [{ type: 'Soaked', is_volatile: true }] }).dealt).toBe(82);
    delete StatusMechanics['soaked'];
  });
});

describe('Badge-only abilities, wired 2 (PS data/abilities.ts stakeout, rivalry, liquidvoice, stench, toxicdebris, wonderskin)', () => {
  const md = { moves_details: { ...moves, 'Hyper Voice': mv('Hyper Voice', 'normal', 'special', 90), Bite: mv('Bite', 'dark', 'physical', 60) } };
  const flinchRolls = (r: any) => r.res.rolls.filter((x: any) => /flinch/i.test(x.label)).map((x: any) => x.chance);
  it('official: Stakeout doubles Attack on a target that came in this turn: floor(floor(22 * 40 * 240 / 120) / 50) + 2 = 37', () => {
    expect([turn('Tackle', { ability_id: 'stakeout' }).dealt, turn('Tackle', { ability_id: 'stakeout' }, { turns_on_field: 0 }).dealt]).toEqual([19, 37]);
  });
  it('official: Rivalry: 40 BP x1.25 = 50 on the same gender (24), x0.75 = 30 on the opposite (15), unchanged if genderless (19)', () => {
    const riv = { ability_id: 'rivalry', gender: 'male' };
    expect([turn('Tackle', riv, { gender: 'male' }).dealt, turn('Tackle', riv, { gender: 'female' }).dealt, turn('Tackle', riv).dealt]).toEqual([24, 15, 19]);
  });
  it('official: Liquid Voice makes sound moves Water (Hyper Voice from a Water type: STAB, 41 -> 61)', () => {
    expect([turn('Hyper Voice', md).dealt, turn('Hyper Voice', { ...md, ability_id: 'liquid-voice' }).dealt]).toEqual([41, 61]);
  });
  it('official: Stench adds a 10% flinch to a damaging move, not to one that already flinches (Bite keeps its 30%)', () => {
    expect(flinchRolls(turn('Tackle', { ...md, ability_id: 'stench' }))).toEqual([10]);
    expect(flinchRolls(turn('Tackle', md))).toEqual([]);
    expect(flinchRolls(turn('Bite', { ...md, ability_id: 'stench' }))).toEqual([30]);
  });
  it('official: Toxic Debris lays Toxic Spikes on the attacker\'s side when hit by a physical move, up to 2 layers', () => {
    const hz = (move: string, session: any = {}) => turn(move, {}, { ability_id: 'toxic-debris' }, session).res.sessionUpdates.field_effects?.playerHazards?.['Toxic Spikes'];
    expect([hz('Tackle'), hz('Gust'), hz('Tackle', { field_effects: { playerHazards: { 'Toxic Spikes': 1 } } }), hz('Tackle', { field_effects: { playerHazards: { 'Toxic Spikes': 2 } } })]).toEqual([1, undefined, 2, 2]);
  });
  it('official: Wonder Skin makes Thunder Wave 50% (not 90%); a Mold Breaker user ignores it', () => {
    const acc = (user: any) => turn('Thunder Wave', user, { ability_id: 'wonder-skin' }).res.rolls.find((x: any) => x.key.startsWith('willHit_a'))?.chance;
    expect([acc({}), acc({ ability_id: 'mold-breaker' })]).toEqual([50, 90]);
  });
  it('homebrew: custom abilities with check_same_gender, add_hazard and a holder set_accuracy', () => {
    const rival = { name: 'Grudge Match', triggers: [{ event: { id: 'passive', parameters: { owner: 'Attacker' } }, conditions: [{ id: 'check_same_gender', parameters: { operator: 'Equal To' } }], actions: [{ id: 'multiply_damage', parameters: { multiplier: 2, step: 'Base Power' } }] }] };
    expect(turn('Tackle', { custom_ability: rival, gender: 'female' }, { gender: 'female' }).dealt).toBe(37);
    const thorns = { name: 'Thorns', triggers: [{ event: { id: 'on_damage_taken', parameters: {} }, conditions: [], actions: [{ id: 'add_hazard', parameters: { hazard: 'Spikes', max_layers: 3 } }] }] };
    expect(turn('Gust', {}, { custom_ability: thorns }).res.sessionUpdates.field_effects.playerHazards.Spikes).toBe(1);
    const fog = { name: 'Fog', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'set_accuracy', parameters: { accuracy: 30 } }] }] };
    expect(turn('Tackle', {}, { custom_ability: fog }).res.rolls.find((x: any) => x.key.startsWith('willHit_a'))?.chance).toBe(30);
  });
});

describe('Form and disguise abilities (PS data/abilities.ts illusion, forecast, hungerswitch)', () => {
  it('official: Illusion disguises the entrant as the last healthy party member; a damaging hit breaks it', () => {
    const a = mon('a', 'player'), f = mon('f', 'opponent'), g = mon('g', 'opponent', { ability_id: 'illusion' }), h = mon('h', 'opponent', { name: 'Zoroark Bait' });
    const res = resolveTurn([a, f], [a, f, g, h], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Splash', targetIds: ['a'] }, f: { pokemonId: 'f', type: 'SWITCH', newPokemonId: 'g' } } }, {});
    expect(res.updatedCombatants!.find((c: any) => c.id === 'g')).toMatchObject({ illusion_active: true, illusion_target_id: 'h' });
    const hit = turn('Tackle', {}, { ability_id: 'illusion', illusion_active: true });
    expect([hit.f.illusion_active, hit.logs.some(l => /Illusion was broken/.test(l))]).toEqual([false, true]);
  });
  it('official: Forecast: Castform turns Fire in sun, Water in rain, Ice in snow, and back to Normal when the weather ends', () => {
    const cast = (session: any, extra: Record<string, any> = {}) => turn('Splash', {}, { name: 'Castform', species_id: 'castform', ability_id: 'forecast', ...extra }, session).f;
    expect([cast({ field_effects: { weather: 'Sun' } }), cast({ field_effects: { weather: 'Rain' } }), cast({ field_effects: { weather: 'Snow' } })].map(c => [c.species_id, c.types]))
      .toEqual([['castform-sunny', ['fire']], ['castform-rainy', ['water']], ['castform-snowy', ['ice']]]);
    const back = cast({}, { species_id: 'castform-rainy', types: ['water'], form_base: { species_id: 'castform', types: ['normal'], base_stats: null, stats: null } });
    expect([back.species_id, back.types]).toEqual(['castform', ['normal']]);
  });
  it('official: Hunger Switch swaps Morpeko and Morpeko-Hangry at every end of turn (onResidual order 29)', () => {
    const one = turn('Splash', { name: 'Morpeko', species_id: 'morpeko', ability_id: 'hunger-switch' }).a;
    expect(one.species_id).toBe('morpeko-hangry');
    const two = turn('Splash', { name: 'Morpeko', species_id: 'morpeko-hangry', ability_id: 'hunger-switch', form_base: one.form_base }).a;
    expect(two.species_id).toBe('morpeko');
  });
  it('homebrew: a custom ability toggling a form each turn (change_form toggle)', () => {
    const custom_ability = { name: 'Moody Moon', triggers: [{ event: { id: 'on_turn_end', parameters: {} }, conditions: [],
      actions: [{ id: 'change_form', parameters: { target: 'self', species_id: 'lunar-new', types: ['dark'], toggle: true } }] }] };
    const one = turn('Splash', { custom_ability, species_id: 'lunar' }).a;
    expect([one.species_id, one.types]).toEqual(['lunar-new', ['dark']]);
    expect(turn('Splash', { custom_ability, species_id: 'lunar-new', types: ['dark'], form_base: one.form_base }).a.species_id).toBe('lunar');
  });
});

describe('Doubles ally abilities (PS data/abilities.ts powerspot, receiver / powerofalchemy, telepathy, symbiosis)', () => {
  const dbl = (aExtra: Record<string, any>, bExtra: Record<string, any>, fExtra: Record<string, any>, q: Record<string, [string, string]>) => {
    const a = mon('a', 'player', aExtra), b = mon('b', 'player', bExtra), f = mon('f', 'opponent', fExtra), g = mon('g', 'opponent');
    const act = (id: string) => ({ pokemonId: id, type: 'FIGHT', moveName: q[id]?.[0] || 'Splash', targetIds: [q[id]?.[1] || id] });
    const res = resolveTurn([a, b, f], [a, b, f, g], { active_pokemon_ids: ['a', 'b', 'f'], queued_actions: { a: act('a'), b: act('b'), f: act('f') } }, {});
    const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
    return { a: get('a'), b: get('b'), f: get('f'), res };
  };
  it('official: Power Spot powers up the ally\'s Tackle (40 x 5325/4096 = 52 BP: 24), not the holder\'s own (19)', () => {
    expect(200 - dbl({}, { ability_id: 'power-spot' }, {}, { a: ['Tackle', 'f'] }).f.current_hp).toBe(24);
    expect(200 - dbl({}, { ability_id: 'power-spot' }, {}, { b: ['Tackle', 'f'] }).f.current_hp).toBe(19);
  });
  it('official: Receiver / Power of Alchemy take a fainted ally\'s ability (a move KO or poison), not a noreceiver one (Illusion)', () => {
    expect(dbl({ ability_id: 'blaze', current_hp: 1 }, { ability_id: 'receiver' }, {}, { f: ['Tackle', 'a'] }).b.ability_id).toBe('blaze');
    expect(dbl({ ability_id: 'torrent', current_hp: 5, status_conditions: [{ type: 'Poisoned' }] }, { ability_id: 'power-of-alchemy' }, {}, {}).b.ability_id).toBe('torrent');
    expect(dbl({ ability_id: 'illusion', current_hp: 1 }, { ability_id: 'receiver' }, {}, { f: ['Tackle', 'a'] }).b.ability_id).toBe('receiver');
  });
  it('official: Telepathy: the ally\'s Tackle doesn\'t touch the holder', () => {
    expect(dbl({}, { ability_id: 'telepathy' }, {}, { a: ['Tackle', 'b'] }).b.current_hp).toBe(200);
    expect(dbl({}, {}, {}, { a: ['Tackle', 'b'] }).b.current_hp).toBe(181);
  });
  it('official: Symbiosis passes the holder\'s Leftovers to the ally that just ate its Sitrus Berry', () => {
    const r = dbl({ held_item_id: 'sitrus-berry', current_hp: 119 }, { ability_id: 'symbiosis', held_item_id: 'leftovers' }, {}, { f: ['Tackle', 'a'] });
    expect([r.a.held_item_id, r.b.held_item_id || null]).toEqual(['leftovers', null]);
  });
  it('homebrew: custom abilities on on_ally_faint (set_ability from the fainted ally) and give_item_to_ally', () => {
    const heir = { name: 'Heir', triggers: [{ event: { id: 'on_ally_faint', parameters: {} }, conditions: [], actions: [{ id: 'set_ability', parameters: { target: 'self', from: 'target' } }] }] };
    expect(dbl({ ability_id: 'blaze', current_hp: 1 }, { ability_id: 'heir', custom_ability: heir }, {}, { f: ['Tackle', 'a'] }).b.ability_id).toBe('blaze');
    const sharer = { name: 'Sharer', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'give_item_to_ally', parameters: {} }] }] };
    const r = dbl({ held_item_id: 'sitrus-berry', current_hp: 119 }, { ability_id: 'sharer', custom_ability: sharer, held_item_id: 'leftovers' }, {}, { f: ['Tackle', 'a'] });
    expect(r.a.held_item_id).toBe('leftovers');
  });
});

describe('Stalwart / Propeller Tail ignore redirection (PS stalwart / propellertail onModifyMove tracksTarget)', () => {
  const fm = (aExtra: Record<string, any>) => {
    const a = mon('a', 'player', { ...aExtra, moves_details: { ...moves, 'Follow Me': mv('Follow Me', 'normal', 'status', 0, null) } });
    const f = mon('f', 'opponent'), g = mon('g', 'opponent', { moves_details: { ...moves, 'Follow Me': mv('Follow Me', 'normal', 'status', 0, null) } });
    const res = resolveTurn([a, f, g], [a, f, g], { active_pokemon_ids: ['a', 'f', 'g'], queued_actions: {
      a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Tackle', targetIds: ['f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] },
      g: { pokemonId: 'g', type: 'FIGHT', moveName: 'Follow Me', targetIds: ['g'] } } }, {});
    return ['f', 'g'].map(id => res.updatedCombatants!.find((c: any) => c.id === id).current_hp);
  };
  it('official: Follow Me draws a Tackle, but not one from a Stalwart / Propeller Tail user (already: track_target since Wave 6)', () => {
    expect([fm({}), fm({ ability_id: 'stalwart' }), fm({ ability_id: 'propeller-tail' })]).toEqual([[200, 181], [181, 200], [181, 200]]);
  });
  it('homebrew: a custom ability with track_target', () => {
    const custom_ability = { name: 'Focus', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'track_target', parameters: {} }] }] };
    expect(fm({ custom_ability })).toEqual([181, 200]);
  });
});

describe('Cheek Pouch vs Heal Block (PS cheekpouch.onEatItem this.heal(); healblock.onTryHeal)', () => {
  const eat = (extra: Record<string, any>) => {
    const a = mon('a', 'player', { max_hp: 300, current_hp: 140, held_item_id: 'oran-berry', status_conditions: [{ type: 'Heal Block', is_volatile: true }], ...extra });
    checkAndTriggerHPMilestones(a, [a], { field_effects: {} }, {}, {}, {}, [], 160);
    return a.current_hp;
  };
  it('official: under Heal Block neither the Oran Berry nor Cheek Pouch heals', () => {
    expect(eat({ ability_id: 'cheek-pouch' })).toBe(140);
  });
  it('homebrew: a custom ability with cheek_pouch_active is blocked too', () => {
    const custom_ability = { name: 'Snack Pouch', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'cheek_pouch_active', parameters: {} }] }] };
    expect(eat({ ability_id: 'snack-pouch', custom_ability })).toBe(140);
  });
});

describe('Wild Charge recoil comes from PS recoil [1, 4] only (the dead recoil_damage action is gone)', () => {
  it('official: Wild Charge deals 41 and its user takes round(41 / 4) = 10 (PS data/moves.ts wildcharge recoil [1, 4])', () => {
    const r = turn('Wild Charge', { moves_details: { ...moves, 'Wild Charge': mv('Wild Charge', 'electric', 'physical', 90) } });
    expect([r.dealt, r.taken]).toEqual([41, 10]);
  });
  it('data: no MoveMechanics entry carries the dead recoil_damage action (homebrew recoil goes through its own rules, unchanged)', async () => {
    const { MoveMechanics } = await import('../data/MoveMechanics');
    expect(JSON.stringify(MoveMechanics).includes('recoil_damage')).toBe(false);
  });
});

describe('Metal Powder / Quick Powder only for an untransformed Ditto (PS data/items.ts metalpowder / quickpowder: !pokemon.transformed)', () => {
  const ditto = { name: 'Ditto', species_id: 'ditto', held_item_id: 'metal-powder' };
  it('official: Metal Powder doubles Ditto\'s Defense (Tackle 19 -> floor(floor(22 * 40 * 120 / 240) / 50) + 2 = 10), not once it has transformed', () => {
    expect([turn('Tackle', {}, ditto).dealt, turn('Tackle', {}, { ...ditto, transformed: true }).dealt]).toEqual([10, 19]);
  });
  it('homebrew: a custom item gated on check_combatant_field transformed False (homebrew could already say this)', () => {
    const custom_held_item = { name: 'Shell Dust', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_combatant_field', parameters: { target: 'self', field: 'transformed', operator: 'False' } }],
      actions: [{ id: 'multiply_stat', parameters: { stat: 'Defense', multiplier: 2 } }] }] };
    expect([turn('Tackle', {}, { custom_held_item, held_item_id: 'shell-dust' }).dealt, turn('Tackle', {}, { custom_held_item, held_item_id: 'shell-dust', transformed: true }).dealt]).toEqual([10, 19]);
  });
});

describe('Re-checked: Toxic cap and Pixilate exclusions (already fixed)', () => {
  it('official: bad poison stops growing at 15/16 (PS conditions.ts tox.onResidual: stage < 15): 400 HP -> 25 x 15 = 375', () => {
    expect(turn('Splash', { max_hp: 400, current_hp: 400, status_conditions: [{ type: 'Badly Poisoned', turns_active: 30 }] }).a.current_hp).toBe(25);
  });
  it('official: Pixilate leaves Weather Ball alone (PS pixilate.onModifyType noModifyType list): 50 BP Normal = 24, not 60 BP Fairy = 28', () => {
    expect(turn('Weather Ball', { ability_id: 'pixilate', moves_details: { ...moves, 'Weather Ball': mv('Weather Ball', 'normal', 'special', 50) } }).dealt).toBe(24);
  });
  it('homebrew: a custom status tick capped with min() (homebrew could already)', () => {
    StatusMechanics['festering'] = [{ event: { id: 'on_turn_end', parameters: {} }, conditions: [], actions: [{ id: 'deal_damage', parameters: { target: 'self', damage_type: 'Flat HP', amount: 'floor([user.max_hp] / 16) * min([status.turns_active], 2)' } }] }] as any;
    expect(turn('Splash', { status_conditions: [{ type: 'Festering', is_volatile: true, turns_active: 9 }] }).a.current_hp).toBe(176);
    delete StatusMechanics['festering'];
  });
});

describe('Color Change keeps a type it already has; Sand Rush ignores sandstorm chip', () => {
  it('official: a Normal / Flying Color Change holder hit by Tackle stays Normal / Flying (PS colorchange !target.hasType); Ember makes it Fire', () => {
    const md = { moves_details: { ...moves, Ember: mv('Ember', 'fire', 'special', 40) } };
    expect(turn('Tackle', md, { ability_id: 'color-change', types: ['normal', 'flying'] }).f.types).toEqual(['normal', 'flying']);
    expect(turn('Ember', md, { ability_id: 'color-change', types: ['normal', 'flying'] }).f.types).toEqual(['fire']);
  });
  it('official: Sand Rush takes no sandstorm damage (PS sandrush.onImmunity; already: immunity Sandstorm Damage)', () => {
    const sand = { field_effects: { weather: 'Sandstorm' } };
    expect([turn('Splash', { ability_id: 'sand-rush', types: ['normal'] }, {}, sand).a.current_hp, turn('Splash', { types: ['normal'] }, {}, sand).a.current_hp]).toEqual([200, 188]);
  });
  it('homebrew: a custom color_change_on_hit ability keeps a type it already has', () => {
    const custom_ability = { name: 'Chameleon', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'color_change_on_hit', parameters: {} }] }] };
    expect(turn('Tackle', {}, { custom_ability, types: ['normal', 'flying'] }).f.types).toEqual(['normal', 'flying']);
  });
});
