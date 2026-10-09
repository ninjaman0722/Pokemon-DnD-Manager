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
