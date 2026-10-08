// Wave 6 volatile moves: Destiny Bond and Helping Hand (PS data/moves.ts destinybond / helpinghand conditions).
// L50, base 100 everywhere (120), Water types: damage = floor(22 * BP / 50) + 2 with no STAB.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const status = (name: string, type = 'normal') => ({ name, type, category: 'status', power: 0, accuracy: null });
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  'Destiny Bond': status('Destiny Bond', 'ghost'),
  'Helping Hand': status('Helping Hand'),
  Splash: status('Splash')
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['water'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const turn = (active: any[], plan: Record<string, [string, string]>) => {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions }, {});
  return (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
};

describe('Destiny Bond (PS data/moves.ts destinybond.condition.onFaint, onBeforeMove removes it)', () => {
  it('official: the faster user sets it; the foe that KOs it faints too', () => {
    const get = turn([mon('d', 'player', { current_hp: 10, base_stats: { ...stats, speed: 150 } }), mon('f', 'opponent')], { d: ['Destiny Bond', 'd'], f: ['Tackle', 'd'] });
    expect(get('d').current_hp).toBe(0);
    expect(get('f').current_hp).toBe(0);
  });
  it('official: it does nothing if the holder survives, and is gone once the holder moves again', () => {
    const get = turn([mon('d', 'player', { base_stats: { ...stats, speed: 150 }, status_conditions: [{ type: 'Destiny Bond', is_volatile: true }] }), mon('f', 'opponent')], { d: ['Splash', 'd'], f: ['Tackle', 'd'] });
    expect(get('f').current_hp).toBe(200);
    expect(get('d').status_conditions.some((s: any) => /destiny/i.test(s.type))).toBe(false);
  });
  it('homebrew: a custom move applying Destiny Bond works the same', () => {
    const Curse = { ...status('Last Curse', 'ghost'), id: 'last-curse', custom: true, priority: 1, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Destiny Bond' } }] }] };
    const get = turn([mon('d', 'player', { current_hp: 10, moves_details: { ...moves, 'Last Curse': Curse } }), mon('f', 'opponent')], { d: ['Last Curse', 'd'], f: ['Tackle', 'd'] });
    expect(get('f').current_hp).toBe(0);
  });
});

describe('Helping Hand powers up the ally\'s move this turn (PS data/moves.ts helpinghand: priority +5, onBasePower chainModify([6144, 4096]))', () => {
  it('official: Tackle 40 BP = 19; helped 60 BP = floor(22 * 60 / 50) + 2 = 28', () => {
    const plain = turn([mon('a', 'player'), mon('b', 'player'), mon('f', 'opponent')], { a: ['Tackle', 'f'], b: ['Splash', 'b'], f: ['Splash', 'f'] });
    expect(200 - plain('f').current_hp).toBe(19);
    const helped = turn([mon('a', 'player'), mon('b', 'player'), mon('f', 'opponent')], { a: ['Tackle', 'f'], b: ['Helping Hand', 'a'], f: ['Splash', 'f'] });
    expect(200 - helped('f').current_hp).toBe(28);
    expect(helped('a').status_conditions.some((s: any) => /helping/i.test(s.type))).toBe(false); // duration 1
  });
  it('homebrew: a custom support move applying Helping Hand', () => {
    const Cheer = { ...status('Cheer On'), id: 'cheer-on', custom: true, priority: 5, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'Helping Hand' } }] }] };
    const get = turn([mon('a', 'player'), mon('b', 'player', { moves_details: { ...moves, 'Cheer On': Cheer } }), mon('f', 'opponent')], { a: ['Tackle', 'f'], b: ['Cheer On', 'a'], f: ['Splash', 'f'] });
    expect(200 - get('f').current_hp).toBe(28);
  });
});
