// Wave 6 volatile moves, part 2: Follow Me / Rage Powder (with Stalwart / Propeller Tail / Snipe Shot), Imprison,
// Minimize, Glaive Rush, Double Shock and Destiny Bond used twice in a row (PS data/moves.ts). L50, base 100 everywhere
// (120), Water types: Tackle (40 BP) = floor(22 * 40 / 50) + 2 = 19.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const status = (name: string, type = 'normal') => ({ name, type, category: 'status', power: 0, accuracy: null });
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  Stomp: { name: 'Stomp', type: 'normal', category: 'physical', power: 65, accuracy: 100 },
  'Snipe Shot': { name: 'Snipe Shot', type: 'water', category: 'special', power: 80, accuracy: 100 },
  'Glaive Rush': { name: 'Glaive Rush', type: 'dragon', category: 'physical', power: 120, accuracy: 100 },
  'Double Shock': { name: 'Double Shock', type: 'electric', category: 'physical', power: 120, accuracy: 100 },
  'Follow Me': status('Follow Me'), 'Rage Powder': status('Rage Powder', 'bug'), Imprison: status('Imprison', 'psychic'),
  Minimize: status('Minimize'), 'Destiny Bond': status('Destiny Bond', 'ghost'), Splash: status('Splash')
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['water'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const turn = (active: any[], plan: Record<string, [string, string]>, answers: Record<string, any> = {}) => {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions }, answers);
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { get, lost: (id: string) => 200 - get(id).current_hp, res };
};
const fast = { base_stats: { ...stats, speed: 150 } };
const has = (c: any, re: RegExp) => (c.status_conditions || []).some((s: any) => re.test(s.type));

describe('Follow Me / Rage Powder draw the foes\' single-target moves (PS followme / ragepowder onFoeRedirectTarget, onTry activePerHalf > 1)', () => {
  const doubles = (move: string, foe: Record<string, any> = {}, foeMove = 'Tackle') =>
    turn([mon('a', 'player'), mon('b', 'player'), mon('f', 'opponent', foe)], { a: [move, 'a'], b: ['Splash', 'b'], f: [foeMove, 'b'] });
  it('official: the foe\'s Tackle at b hits a instead (19)', () => {
    const { lost } = doubles('Follow Me');
    expect(lost('a')).toBe(19);
    expect(lost('b')).toBe(0);
  });
  it('official: Rage Powder doesn\'t draw a Grass type (powder immunity); Snipe Shot and Stalwart ignore both', () => {
    expect(doubles('Rage Powder').lost('a')).toBe(19);
    expect(doubles('Rage Powder', { types: ['grass'] }).lost('b')).toBe(19);
    expect(doubles('Follow Me', {}, 'Snipe Shot').lost('a')).toBe(0);
    expect(doubles('Follow Me', { ability_id: 'stalwart' }).lost('b')).toBe(19);
  });
  it('official: it fails in a single battle', () => {
    const { get } = turn([mon('a', 'player'), mon('f', 'opponent')], { a: ['Follow Me', 'a'], f: ['Splash', 'f'] });
    expect(has(get('a'), /follow me/i)).toBe(false);
  });
  it('homebrew: an ability that draws attacks (redirect_moves)', () => {
    const custom_ability = { triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'redirect_moves', parameters: {} }] }] };
    const { lost } = turn([mon('a', 'player', { custom_ability }), mon('b', 'player'), mon('f', 'opponent')], { a: ['Splash', 'a'], b: ['Splash', 'b'], f: ['Tackle', 'b'] });
    expect(lost('a')).toBe(19);
  });
});

describe('Imprison seals the moves the user knows (PS imprison.condition.onFoeBeforeMove)', () => {
  it('official: the slower foe can\'t use Tackle, which the user also knows', () => {
    const { lost, res } = turn([mon('a', 'player', fast), mon('f', 'opponent')], { a: ['Imprison', 'a'], f: ['Tackle', 'a'] });
    expect(lost('a')).toBe(0);
    expect(res.logs.some((l: string) => l.includes('sealed'))).toBe(true);
  });
  it('homebrew: an ability with imprison_moves', () => {
    const custom_ability = { triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'imprison_moves', parameters: {} }] }] };
    expect(turn([mon('a', 'player', { custom_ability }), mon('f', 'opponent')], { a: ['Splash', 'a'], f: ['Tackle', 'a'] }).lost('a')).toBe(0);
  });
});

describe('Minimize: +2 evasion; Stomp & co. double and never miss it (PS minimize.condition onSourceModifyDamage / onAccuracy, flags.minimize)', () => {
  it('official: Minimize leaves the volatile; Stomp on it 30 x 2 = 60 with no hit roll at +6 evasion; Tackle stays 19', () => {
    const min = turn([mon('a', 'player'), mon('f', 'opponent')], { a: ['Minimize', 'a'], f: ['Splash', 'f'] }).get('a');
    expect(min.stat_stages.evasion).toBe(2);
    expect(has(min, /minimize/i)).toBe(true);
    const minimized = { status_conditions: [{ type: 'Minimize', is_volatile: true }], stat_stages: { evasion: 6 } };
    const stomp = turn([mon('a', 'player'), mon('f', 'opponent', minimized)], { a: ['Stomp', 'f'], f: ['Splash', 'f'] });
    expect(stomp.lost('f')).toBe(60);
    expect(stomp.res.rolls.some((r: any) => r.key.startsWith('willHit_a'))).toBe(false);
    expect(turn([mon('a', 'player'), mon('f', 'opponent', { status_conditions: [{ type: 'Minimize', is_volatile: true }] })], { a: ['Tackle', 'f'], f: ['Splash', 'f'] }).lost('f')).toBe(19);
  });
  it('homebrew: an ability that makes every move hit and double on the holder (always_hit + Target multiply_damage)', () => {
    const custom_ability = { triggers: [{ event: { id: 'passive', parameters: { owner: 'Target' } }, conditions: [], actions: [{ id: 'always_hit', parameters: {} }] }] };
    const r = turn([mon('a', 'player'), mon('f', 'opponent', { custom_ability, stat_stages: { evasion: 6 } })], { a: ['Tackle', 'f'], f: ['Splash', 'f'] });
    expect(r.res.rolls.some((x: any) => x.key.startsWith('willHit_a'))).toBe(false);
  });
});

describe('Glaive Rush: until its next move the user takes double damage from moves that can\'t miss (PS glaiverush.condition)', () => {
  it('official: the slower foe\'s Tackle does 38; it is gone once the user moves again', () => {
    const t1 = turn([mon('a', 'player', fast), mon('f', 'opponent', { current_hp: 999, max_hp: 999 })], { a: ['Glaive Rush', 'f'], f: ['Tackle', 'a'] });
    expect(t1.lost('a')).toBe(38);
    const t2 = turn([t1.get('a'), t1.get('f')], { a: ['Splash', 'a'], f: ['Tackle', 'a'] });
    expect(t1.get('a').current_hp - t2.get('a').current_hp).toBe(19);
  });
  it('homebrew: a custom reckless move applying Glaive Rush', () => {
    const Lunge = { name: 'Lunge', type: 'normal', category: 'physical', power: 40, accuracy: 100, id: 'lunge', custom: true, priority: 0, flags: ['protect'],
      triggers: [{ event: { id: 'on_after_move', parameters: {} }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Glaive Rush' } }] }] };
    const t1 = turn([mon('a', 'player', { ...fast, moves_details: { ...moves, Lunge } }), mon('f', 'opponent')], { a: ['Lunge', 'f'], f: ['Tackle', 'a'] });
    expect(t1.lost('a')).toBe(38);
  });
});

describe('Double Shock needs and then loses the Electric type (PS doubleshock onTryMove / self.onHit setType ???)', () => {
  it('official: a pure Electric user becomes ???; a non-Electric user fails', () => {
    const t = turn([mon('a', 'player', { types: ['electric'] }), mon('f', 'opponent', { current_hp: 999, max_hp: 999 })], { a: ['Double Shock', 'f'], f: ['Splash', 'f'] });
    expect(t.get('a').types).toEqual(['???']);
    expect(t.get('f').current_hp).toBeLessThan(999);
    expect(turn([mon('a', 'player'), mon('f', 'opponent')], { a: ['Double Shock', 'f'], f: ['Splash', 'f'] }).lost('f')).toBe(0);
  });
  it('homebrew: a custom move applying the Double Shock status', () => {
    const Drain = { ...status('Drain Spark', 'electric'), id: 'drain-spark', custom: true, priority: 0, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Double Shock' } }] }] };
    const t = turn([mon('a', 'player', { types: ['electric', 'flying'], moves_details: { ...moves, 'Drain Spark': Drain } }), mon('f', 'opponent')], { a: ['Drain Spark', 'a'], f: ['Splash', 'f'] });
    expect(t.get('a').types).toEqual(['???', 'flying']);
  });
});

describe('Destiny Bond fails when its volatile is still up from last turn (PS destinybond.onPrepareHit removeVolatile)', () => {
  const bonded = { current_hp: 10, ...fast, status_conditions: [{ type: 'Destiny Bond', is_volatile: true }] };
  it('official: used again in a row it fails, so the foe that KOs the user survives', () => {
    const { get } = turn([mon('d', 'player', bonded), mon('f', 'opponent')], { d: ['Destiny Bond', 'd'], f: ['Tackle', 'd'] });
    expect(get('d').current_hp).toBe(0);
    expect(get('f').current_hp).toBe(200);
  });
  it('homebrew: a custom move gated on destiny_bond_was_up', () => {
    const Grudge = { ...status('Last Grudge', 'ghost'), id: 'last-grudge', custom: true, priority: 0, flags: [],
      triggers: [
        { event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_combatant_field', parameters: { target: 'self', field: 'destiny_bond_was_up', operator: 'True' } }], actions: [{ id: 'move_fails', parameters: {} }] },
        { event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Destiny Bond' } }] }] };
    const { get } = turn([mon('d', 'player', { ...bonded, moves_details: { ...moves, 'Last Grudge': Grudge } }), mon('f', 'opponent')], { d: ['Last Grudge', 'd'], f: ['Tackle', 'd'] });
    expect(get('f').current_hp).toBe(200);
  });
});
