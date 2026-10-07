// Wave 3 (c): confusion is a 2-5 counter rolled when it starts (PS data/conditions.ts confusion: time = random(2, 6),
// onBeforeMove time--, snaps out at 0), replacing the 33.3%-per-turn snap-out roll.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = (speed: number) => ({ hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed });
const move = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'physical', power: 40, accuracy: 100, ...extra });
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats(100), stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: {
    Tackle: move('Tackle'), 'Confuse Ray': move('Confuse Ray', { type: 'ghost', category: 'status', power: 0 }),
    'Axe Kick': move('Axe Kick', { type: 'fighting', power: 120, accuracy: 90 })
  },
  ...extra
});
const fight = (id: string, moveName: string, target: string) => ({ [id]: { pokemonId: id, type: 'FIGHT', moveName, targetIds: [target] } });
const battle = (combatants: any[]) => {
  let current = combatants;
  const turn = (queued: Record<string, any>, answers: Record<string, any> = {}) => {
    const res = resolveTurn(current, current, { queued_actions: queued, active_pokemon_ids: current.map(c => c.id), field_effects: {} }, answers);
    current = res.updatedCombatants!;
    return res;
  };
  return { turn, get: (id: string) => current.find(c => c.id === id) };
};
const confusionOf = (c: any) => c.status_conditions.find((s: any) => /^confus/i.test(s.type));

describe('confusion (PS data/conditions.ts confusion)', () => {
  it('Confuse Ray: the DM rolls the 2-5 counter; at 3 the foe is confused for 2 moves and snaps out on the 3rd', () => {
    const b = battle([mon('user', 'player', { base_stats: stats(150) }), mon('foe', 'opponent')]);
    const first = b.turn(fight('user', 'Confuse Ray', 'foe'), { statusTurns_confusion_foe: 3 });
    expect(first.rolls.find(r => r.key === 'statusTurns_confusion_foe')).toMatchObject({ min: 2, max: 5 });
    expect(confusionOf(b.get('foe')).turns_left).toBe(3);
    for (let t = 0; t < 2; t++) {
      const res = b.turn(fight('foe', 'Tackle', 'user'), { willHurtSelfInConfusion_foe: false });
      expect(res.logs.some(l => l.includes('foe is confused!'))).toBe(true);
      expect(res.rolls.some(r => r.key.startsWith('willSnapOutOfConfusion'))).toBe(false);
    }
    const snap = b.turn(fight('foe', 'Tackle', 'user'));
    expect(snap.logs.some(l => l.includes('foe snapped out of its confusion!'))).toBe(true);
    expect(snap.rolls.some(r => r.key === 'willHurtSelfInConfusion_foe')).toBe(false);
    expect(confusionOf(b.get('foe'))).toBeUndefined();
  });

  it('the counter only runs before its moves, not at the end of the turn', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent', { status_conditions: [{ type: 'Confused', turns_active: 0, turns_left: 2, is_volatile: true }] })]);
    b.turn({});
    expect(confusionOf(b.get('foe')).turns_left).toBe(2);
  });

  it('Axe Kick confuses for 3-5 (PS confusion.onStart: min 3 for axekick)', () => {
    const b = battle([mon('user', 'player', { base_stats: stats(150) }), mon('foe', 'opponent', { current_hp: 999, max_hp: 999 })]);
    const res = b.turn(fight('user', 'Axe Kick', 'foe'), { willApplyEffect_user_Axe_Kick_on_foe: true });
    expect(res.rolls.find(r => r.key === 'statusTurns_confusion_foe')).toMatchObject({ min: 3, max: 5 });
  });

  it('a confusion set by hand gets its counter rolled at its first move', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent', { status_conditions: [{ type: 'confused', turns_active: 0, is_volatile: true }] })]);
    const res = b.turn(fight('foe', 'Tackle', 'user'), { statusTurns_confusion_foe: 2 });
    expect(res.rolls.some(r => r.key === 'statusTurns_confusion_foe')).toBe(true);
    expect(b.turn(fight('foe', 'Tackle', 'user')).logs.some(l => l.includes('snapped out'))).toBe(true);
  });

  it('homebrew: a custom confusing move with its own 2-2 range', () => {
    const dizzy = { name: 'Dizzy Spin', custom: true, type: 'psychic', category: 'status', power: 0, accuracy: 100,
      triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [
        { id: 'apply_status', parameters: { target: 'target', status_name: 'confusion', duration_min: 2, duration_max: 2 } }] }] };
    const b = battle([mon('user', 'player', { base_stats: stats(150), moves_details: { 'Dizzy Spin': dizzy } }), mon('foe', 'opponent')]);
    const res = b.turn(fight('user', 'Dizzy Spin', 'foe'));
    expect(res.rolls.some(r => r.key === 'statusTurns_confusion_foe')).toBe(false); // a 2-2 range needs no dice
    expect(confusionOf(b.get('foe')).turns_left).toBe(2);
    b.turn(fight('foe', 'Tackle', 'user'), { willHurtSelfInConfusion_foe: false });
    expect(b.turn(fight('foe', 'Tackle', 'user')).logs.some(l => l.includes('snapped out'))).toBe(true);
  });
});
