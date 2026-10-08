// Wave 6 shortcuts left by the turn-power / volatile commits: the turn preview shows this turn's power boosts and Follow
// Me redirection; a waiting Pledge spends PP; a turn lost to paralysis / flinch counts toward an Outrage lock.
// L50, base 100 everywhere (120): neutral, no STAB, damage = floor(22 * BP / 50) + 2 (rolls default to max).
import { describe, it, expect } from 'vitest';
import { calculateTurnPreview } from '../TurnPreviewCalculator';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const special = (name: string, type: string, power: number) => ({ name, type, category: 'special', power, accuracy: 100, pp: 10 });
const moves: Record<string, any> = {
  'Echoed Voice': special('Echoed Voice', 'normal', 40),
  'Fusion Flare': special('Fusion Flare', 'fire', 100),
  'Fusion Bolt': { name: 'Fusion Bolt', type: 'electric', category: 'physical', power: 100, accuracy: 100, pp: 5 },
  Round: special('Round', 'normal', 60),
  'Fire Pledge': special('Fire Pledge', 'fire', 80),
  'Grass Pledge': special('Grass Pledge', 'grass', 80),
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100, pp: 35 },
  Outrage: { name: 'Outrage', type: 'dragon', category: 'physical', power: 120, accuracy: 100, pp: 10 },
  'Follow Me': { name: 'Follow Me', type: 'normal', category: 'status', power: 0, accuracy: null, pp: 20 },
  Splash: { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null, pp: 40 }
};
const mon = (id: string, side: string, speed: number, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['water'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed }, stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: JSON.parse(JSON.stringify(moves)), ...extra
});
/** a (fast) and b (slow) on the player side, f (Normal type) on the other; each plan entry is [move, target]. */
const team = (extra: Record<string, any> = {}) =>
  [mon('a', 'player', 150, extra.a), mon('b', 'player', 50, extra.b), mon('f', 'opponent', 100, { types: ['normal'], ...extra.f })];
const queue = (plan: Record<string, [string, string]>) =>
  Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT' as const, moveName, targetIds: [t] }]));
const preview = (plan: Record<string, [string, string]>, opts: { extra?: Record<string, any>; session?: any } = {}) => {
  const active = team(opts.extra);
  const res = calculateTurnPreview(active, queue(plan), false, {}, { active_pokemon_ids: ['a', 'b', 'f'], ...opts.session }, active);
  const of = (id: string) => res.previewActions.find(p => p.pokemonId === id)!;
  return { res, of, order: res.previewActions.map(p => p.pokemonId) };
};
const hb = (name: string, type: string, power: number, rules: any[], category = 'special') =>
  ({ name, type, category, power, accuracy: 100, pp: 10, id: name.toLowerCase(), custom: true, priority: 0, flags: ['protect'], triggers: rules });
const passive = (conditions: any[], actions: any[]) => ({ event: { id: 'passive', parameters: {} }, conditions, actions });

describe('Turn preview: this turn\'s boosts (PS echoedvoice / fusionbolt / round) and Follow Me (followme onFoeRedirectTarget)', () => {
  it('official: Fusion Bolt after an ally\'s Fusion Flare previews 200 BP = 90; a second Round moves up and previews 120 BP = 54', () => {
    expect(preview({ a: ['Fusion Flare', 'f'], b: ['Fusion Bolt', 'f'] }).of('b').targetResolutions[0].expectedDamage).toBe(90);
    const round = preview({ a: ['Round', 'f'], b: ['Round', 'f'], f: ['Splash', 'f'] });
    expect(round.order).toEqual(['a', 'b', 'f']);
    expect(round.of('b').targetResolutions[0].expectedDamage).toBe(54);
  });
  it('official: Echoed Voice previews the next step of the counter (x1 last turn -> 80 BP = 37)', () => {
    const t = preview({ a: ['Echoed Voice', 'f'] }, { session: { field_effects: { counters: { echoed_voice: { value: 1, fresh: false } } } } });
    expect(t.of('a').targetResolutions[0].expectedDamage).toBe(37);
  });
  it('official: the foe\'s Tackle at b is drawn to a after a\'s Follow Me (priority +2)', () => {
    const t = preview({ a: ['Follow Me', 'a'], b: ['Splash', 'b'], f: ['Tackle', 'b'] });
    expect(t.of('f').targetResolutions[0].targetId).toBe('a');
  });
  it('homebrew: a custom counter move and a custom move giving its user Follow Me', () => {
    const Chant = hb('Chant', 'normal', 20, [
      passive([], [{ id: 'field_counter', parameters: { name: 'chant', max: 3 } }]),
      passive([], [{ id: 'move_override', parameters: { base_power: '[move.base_power] * max(1, [field.chant])' } }])
    ]);
    const chant = preview({ a: ['Chant', 'f'] }, { extra: { a: { moves_details: { ...moves, Chant } } }, session: { field_effects: { counters: { chant: { value: 1, fresh: false } } } } });
    expect(chant.of('a').targetResolutions[0].expectedDamage).toBe(19); // 40 BP
    const Lure = { ...hb('Lure', 'normal', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Follow Me' } }] }], 'status'), priority: 2 };
    const lure = preview({ a: ['Lure', 'a'], f: ['Tackle', 'b'] }, { extra: { a: { moves_details: { ...moves, Lure } } } });
    expect(lure.of('f').targetResolutions[0].targetId).toBe('a');
  });
});

const run = (active: any[], plan: Record<string, [string, string]>, dmOverrides: Record<string, any> = {}) =>
  resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions: queue(plan) }, dmOverrides);
const after = (res: any, id: string) => res.updatedCombatants.find((c: any) => c.id === id);

describe('A Pledge waiting for its partner spends PP (PS sim/battle-actions.ts runMove deductPP before firepledge.onPrepareHit)', () => {
  it('official: Fire Pledge waits for the slower ally\'s Grass Pledge and still loses 1 PP', () => {
    const res = run(team(), { a: ['Fire Pledge', 'f'], b: ['Grass Pledge', 'f'] });
    expect(after(res, 'a').moves_details['Fire Pledge'].pp).toBe(9);
    expect(after(res, 'b').moves_details['Grass Pledge'].pp).toBe(9);
  });
  it('homebrew: a custom combo move that waits loses its PP too', () => {
    const Spark = hb('Spark Link', 'electric', 60, [passive([], [{ id: 'combo_move', parameters: { partners: 'Spark Link' } }])]);
    const res = run(team({ a: { moves_details: { ...moves, 'Spark Link': Spark } }, b: { moves_details: { ...moves, 'Spark Link': Spark } } }), { a: ['Spark Link', 'f'], b: ['Spark Link', 'f'] });
    expect(after(res, 'a').moves_details['Spark Link'].pp).toBe(9);
  });
});

describe('A turn lost while locked into Outrage (PS conditions.ts lockedmove: duration 2 runs out without onRestart; onEnd confuses only if trueDuration <= 1)', () => {
  const locked = (usesLeft: number, extra: Record<string, any> = {}) => {
    const a = mon('a', 'player', 150, { status_conditions: [{ type: 'Locked Move', is_volatile: true, move: 'Outrage', uses_left: usesLeft, hits: 1, target_id: 'f' }, { type: 'Flinch', is_volatile: true }], ...extra });
    return [a, mon('f', 'opponent', 100, { types: ['normal'] })];
  };
  it('official: a flinch on the last scheduled turn ends the lock with confusion; one with a turn still to go ends it without', () => {
    const last = after(run(locked(1), { a: ['Outrage', 'f'], f: ['Splash', 'f'] }), 'a');
    expect(last.status_conditions.some((s: any) => s.type === 'Locked Move')).toBe(false);
    expect(last.status_conditions.some((s: any) => /confus/i.test(s.type))).toBe(true);
    const early = after(run(locked(2), { a: ['Outrage', 'f'], f: ['Splash', 'f'] }), 'a');
    expect(early.status_conditions.some((s: any) => s.type === 'Locked Move')).toBe(false);
    expect(early.status_conditions.some((s: any) => /confus/i.test(s.type))).toBe(false);
  });
  it('homebrew: a custom lock_move move without confuse_after just ends', () => {
    const Rampage = hb('Rampage', 'normal', 90, [passive([], [{ id: 'lock_move', parameters: { min_turns: 2, max_turns: 3 } }])], 'physical');
    const [a, f] = locked(1, { moves_details: { ...moves, Rampage } });
    a.status_conditions[0].move = 'Rampage';
    const out = after(run([a, f], { a: ['Rampage', 'f'], f: ['Splash', 'f'] }), 'a');
    expect(out.status_conditions.some((s: any) => s.type === 'Locked Move')).toBe(false);
    expect(out.status_conditions.some((s: any) => /confus/i.test(s.type))).toBe(false);
  });
});
