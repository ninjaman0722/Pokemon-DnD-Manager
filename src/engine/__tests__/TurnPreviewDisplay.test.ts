// The turn preview's displays (TurnResolutionModal), pinned before the preview's own simulation was cut
// (CLEANUP_PLAN 4.8 part 3): damage ranges, misses, crits, faints, fizzles, delayed attacks, weather failures,
// Follow Me, immobilisation, switches / items / running, the order and Speed, and the rolls asked for.
// L50, base 100 everywhere (stat 120), Water types: Tackle 40 BP, no STAB = floor(22 * 40 / 50) + 2 = 19 at roll 100,
// floor(19 * 85 / 100) = 16 at roll 85 (PS sim/battle-actions.ts getDamage, sim/battle.ts randomizer).
import { describe, it, expect } from 'vitest';
import { previewTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100) => ({ name, type, category, power, accuracy, pp: 10 });
const moves: Record<string, any> = {
  Tackle: mv('Tackle', 'normal', 'physical', 40),
  'Double Kick': mv('Double Kick', 'fighting', 'physical', 30),
  'Future Sight': mv('Future Sight', 'psychic', 'special', 120),
  Ember: mv('Ember', 'fire', 'special', 40),
  'Flame Wheel': mv('Flame Wheel', 'fire', 'physical', 60),
  'Follow Me': mv('Follow Me', 'normal', 'status', 0, null),
  Outrage: mv('Outrage', 'dragon', 'physical', 120),
  Protect: mv('Protect', 'normal', 'status', 0, null),
  'Low Sweep': mv('Low Sweep', 'fighting', 'physical', 65),
  Splash: mv('Splash', 'normal', 'status', 0, null)
};
const mon = (id: string, side: string, speed: number, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['water'], current_hp: 200, max_hp: 200, ability_id: 'none', held_item_id: null,
  base_stats: { ...stats, speed }, stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: JSON.parse(JSON.stringify(moves)), ...extra
});
type Plan = Record<string, [string, string] | { type: 'SWITCH' | 'ITEM' | 'RUN'; newPokemonId?: string; itemKey?: string }>;
const queue = (plan: Plan) => Object.fromEntries(Object.entries(plan).map(([id, p]) => [id, Array.isArray(p)
  ? { pokemonId: id, type: 'FIGHT', moveName: p[0], targetIds: [p[1]] } : { pokemonId: id, ...p }]));

/** What the modal is given: the previewed actions and the rolls the turn needs. */
function show(active: any[], plan: Plan, overrides: Record<string, any> = {}, field: Record<string, any> = {}, bench: any[] = []) {
  const session = { queued_actions: queue(plan), active_pokemon_ids: active.map(c => c.id), round: 1, field_effects: { weather: 'Clear', ...field } };
  const { actions, rolls } = previewTurn(active, [...active, ...bench], session, overrides);
  const of = (id: string) => actions.find(a => a.pokemonId === id)! as any;
  return { actions, of, rolls };
}
const hits = (a: any) => a.targetResolutions.map((r: any) => [r.targetId, r.minDamage, r.expectedDamage, r.resolutionText]);

describe('turn preview displays (pinned)', () => {
  const duo = (aExtra: Record<string, any> = {}, fExtra: Record<string, any> = {}) => [mon('a', 'player', 150, aExtra), mon('f', 'opponent', 100, fExtra)];

  it('order, Speed, move type and the damage range 16-19 with its damage roll asked for', () => {
    const { actions, of, rolls } = show(duo(), { a: ['Tackle', 'f'], f: ['Tackle', 'a'] });
    expect(actions.map(a => a.pokemonId)).toEqual(['a', 'f']);
    // base 150: floor(331 / 2) + 5 = 170; base 100: 120
    expect([of('a').speed, of('f').speed]).toEqual([170, 120]);
    expect(of('a').moveType).toBe('normal');
    expect(of('a').targetResolutions[0]).toMatchObject({ targetId: 'f', targetName: 'f', minDamage: 16, expectedDamage: 19, multiplier: 1, isCrit: false });
    expect(of('a').targetResolutions[0].isStab).toBeFalsy();
    expect(of('a').resolutionText).toBeUndefined();
    expect(rolls.map(r => r.key)).toEqual(expect.arrayContaining(['damageRoll_a_with_Tackle_on_f', 'isCrit_a_with_Tackle_on_f', 'damageRoll_f_with_Tackle_on_a']));
  });

  it('an answered damage roll (90: floor(19 * 0.9) = 17) and DM-typed damage show one number', () => {
    expect(hits(show(duo(), { a: ['Tackle', 'f'] }, { damageRoll_a_with_Tackle_on_f: 90 }).of('a'))).toEqual([['f', 17, 17, undefined]]);
    expect(hits(show(duo(), { a: ['Tackle', 'f'] }, { expectedDamage_a_Tackle_f: 50 }).of('a'))).toEqual([['f', 50, 50, undefined]]);
  });

  it('a miss shows no damage; a crit 23-28 (PS: floor(19 * 1.5) = 28, then the roll)', () => {
    expect(hits(show(duo(), { a: ['Tackle', 'f'] }, { willHit_a_with_Tackle_on_f: false }).of('a'))).toEqual([['f', 0, 0, '❌ Missed!']]);
    const crit = show(duo(), { a: ['Tackle', 'f'] }, { isCrit_a_with_Tackle_on_f: true }).of('a').targetResolutions[0];
    expect([crit.minDamage, crit.expectedDamage, crit.isCrit, crit.resolutionText]).toEqual([23, 28, true, '✨ Critical Hit!']);
  });

  it('a hit that knocks out shows FAINTED; the next hit of a multi-hit move on it fizzles', () => {
    expect(hits(show(duo({}, { current_hp: 10 }), { a: ['Tackle', 'f'] }).of('a'))[0][3]).toBe('💥 FAINTED!');
    const kick = show(duo({}, { current_hp: 10 }), { a: ['Double Kick', 'f'] }).of('a');
    expect(kick.targetResolutions.map((r: any) => r.resolutionText)).toEqual(['💥 FAINTED!', '💨 Fizzles (fainted)']);
    expect(kick.multiHit).toMatchObject({ hits: 2, allocation: { f: 2 }, key: 'hitAllocation_a_Double_Kick' });
  });

  it('a hit that meets or passes the target\'s HP shows the HP it takes (as the log does) and KO; a range that KOs only at high rolls says so', () => {
    // 10 HP left: 16-19 at every roll -> 10, always a KO
    const sure = show(duo({}, { current_hp: 10 }), { a: ['Tackle', 'f'] }).of('a').targetResolutions[0];
    expect([sure.minDamage, sure.expectedDamage, sure.rawDamage, sure.ko]).toEqual([10, 10, 19, 'always']);
    // 18 HP left: 16 at roll 85 (survives), 19 -> 18 at roll 100 (KO)
    const maybe = show(duo({}, { current_hp: 18 }), { a: ['Tackle', 'f'] }).of('a').targetResolutions[0];
    expect([maybe.minDamage, maybe.expectedDamage, maybe.ko]).toEqual([16, 18, 'possible']);
    // the full 200 HP: no cap, no KO
    const plain = show(duo(), { a: ['Tackle', 'f'] }).of('a').targetResolutions[0];
    expect([plain.minDamage, plain.expectedDamage, plain.ko]).toEqual([16, 19, undefined]);
  });

  it('a delayed attack hits the slot later; extreme weather stops the move', () => {
    expect(hits(show(duo(), { a: ['Future Sight', 'f'] }).of('a'))).toEqual([['f', 0, 0, '🔮 Hits this slot in 2 turns']]);
    const ember = show(duo(), { a: ['Ember', 'f'] }, {}, { weather: 'Heavy Rain' }).of('a').targetResolutions[0];
    expect([ember.expectedDamage, ember.minDamage]).toEqual([0, 0]);
    expect(ember.resolutionText).toContain('fizzled out in the heavy rain');
  });

  it('Follow Me draws the foe\'s move', () => {
    const team = [mon('a', 'player', 150), mon('b', 'player', 50), mon('f', 'opponent', 100)];
    const f = show(team, { a: ['Follow Me', 'a'], b: ['Splash', 'b'], f: ['Tackle', 'b'] }).of('f');
    expect(f.targetResolutions[0].targetId).toBe('a');
    expect(f.targetResolutions[0].resolutionText).toBe('🎯 Drawn by a');
  });

  it('immobilisation: asleep, fully paralysed, frozen (a roll or a defrost move thaws), in love, flinched', () => {
    const lost = (status: any, overrides: Record<string, any> = {}, move = 'Tackle') => show(duo({ status_conditions: [status] }), { a: [move, 'f'] }, overrides).of('a');
    expect(lost({ type: 'Asleep', turns_left: 3 })).toMatchObject({ resolutionText: '💤 Fast asleep!', targetResolutions: [] });
    expect(lost({ type: 'Paralyzed' }, { isFullyParalyzed_a: true }).resolutionText).toBe('⚡ Fully paralyzed!');
    expect(lost({ type: 'Paralyzed' }).resolutionText).toBeUndefined();
    expect(lost({ type: 'Frozen' }).resolutionText).toBe('❄️ Frozen solid!');
    expect(lost({ type: 'Frozen' }, { willThaw_a: true }).targetResolutions).toHaveLength(1);
    expect(lost({ type: 'Frozen' }, {}, 'Flame Wheel').targetResolutions).toHaveLength(1);
    expect(lost({ type: 'Infatuated', source_id: 'f', is_volatile: true }, { isImmobilizedByLove_a: true }).resolutionText).toBe('💖 Immobilized by love!');
    expect(lost({ type: 'Flinch', is_volatile: true }).resolutionText).toBe('😖 Flinched!');
  });

  it('a switch, a bag item and running away', () => {
    const benched = mon('s', 'player', 10);
    expect(show(duo(), { a: { type: 'SWITCH', newPokemonId: 's' } }, {}, {}, [benched]).of('a').resolutionText).toBe('🏃 Switching in s');
    // the item's own rules run in the dry run (engine/bagItems.ts; BagItems.test.ts): a Potion at full HP does nothing
    expect(show(duo(), { a: { type: 'ITEM', itemKey: 'potion' } }).of('a').resolutionText).toBe("🎒 potion on a: it won't have any effect");
    expect(show(duo(), { a: { type: 'RUN' } }).of('a').resolutionText).toBe('🏃 Attempting to flee!');
  });

  // Shown since the preview became a dry run of the resolver (it used to show the queued move and full damage)
  it('a locked Pokémon shows the move it is locked into (PS lockedmove onLockMove)', () => {
    const locked = { type: 'Locked Move', is_volatile: true, move: 'Outrage', uses_left: 2, target_id: 'f' };
    const a = show(duo({ status_conditions: [locked] }), { a: ['Tackle', 'f'] }).of('a');
    expect(a.actionDetails.moveName).toBe('Outrage');
    expect(a.moveType).toBe('dragon');
    // 120 BP, neutral, no STAB: floor(22 * 120 / 50) + 2 = 54; at 85: floor(54 * 85 / 100) = 45
    expect(hits(a)).toEqual([['f', 45, 54, undefined]]);
  });

  it('a protected target takes nothing, and the preview says why', () => {
    const a = show(duo(), { a: ['Tackle', 'f'], f: ['Protect', 'f'] }).of('a');
    expect(a.targetResolutions[0].expectedDamage).toBe(0);
    expect(a.targetResolutions[0].resolutionText).toMatch(/protect/i);
  });

  it('the order is the resolver\'s, re-sorted by Speed as the turn goes (gen 8+: Low Sweep slows the target)', () => {
    const team = [mon('a', 'player', 150), mon('b', 'opponent', 110), mon('c', 'opponent', 100)];
    // b 130 -> floor(130 * 2 / 3) = 86 < c 120
    expect(show(team, { a: ['Low Sweep', 'b'], b: ['Tackle', 'a'], c: ['Tackle', 'a'] }).actions.map(x => x.pokemonId)).toEqual(['a', 'c', 'b']);
  });
});
