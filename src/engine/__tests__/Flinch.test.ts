// Wave 3 (a): flinch is a one-turn volatile (PS data/conditions.ts flinch: duration 1, onBeforeMove 'cant' + runEvent
// 'Flinch'), and each secondary of a move is its own roll (PS sim/battle-actions.ts secondaries()).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = (speed: number) => ({ hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed });
const move = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'physical', power: 40, accuracy: 100, ...extra });
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats(100), stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: { Tackle: move('Tackle'), 'Fake Out': move('Fake Out'), 'Fire Fang': move('Fire Fang', { type: 'fire', power: 65 }) },
  ...extra
});
const fight = (id: string, moveName: string, target: string) => ({ [id]: { pokemonId: id, type: 'FIGHT', moveName, targetIds: [target] } });

const turn = (combatants: any[], queued: Record<string, any>, answers: Record<string, any> = {}, session: any = {}) => {
  const s = { queued_actions: queued, active_pokemon_ids: combatants.map(c => c.id), field_effects: {}, ...session };
  const res = resolveTurn(combatants, combatants, s, answers);
  return { ...res, get: (id: string) => res.updatedCombatants!.find(c => c.id === id) };
};

describe('flinch (PS data/conditions.ts flinch)', () => {
  it('Fake Out flinches a slower target: it loses its move, and the flinch is gone at the end of the turn (duration 1)', () => {
    const user = mon('user', 'player', { base_stats: stats(50) });
    const foe = mon('foe', 'opponent', { base_stats: stats(150) });
    const res = turn([user, foe], { ...fight('user', 'Fake Out', 'foe'), ...fight('foe', 'Tackle', 'user') });
    expect(res.logs.some(l => l.includes("foe flinched and couldn't move"))).toBe(true);
    expect(res.get('user').current_hp).toBe(200); // Fake Out has +3 priority: the foe's Tackle never lands
    expect(res.get('foe').status_conditions.some((s: any) => /flinch/i.test(s.type))).toBe(false);
  });

  it('a flinch is volatile, so "No Status" still holds: Flame Orb burns a flinched holder that turn', () => {
    const user = mon('user', 'player');
    const foe = mon('foe', 'opponent', { held_item_id: 'flame-orb' });
    const res = turn([user, foe], { ...fight('user', 'Fake Out', 'foe'), ...fight('foe', 'Tackle', 'user') });
    expect(res.get('foe').status_conditions.map((s: any) => s.type)).toContain('Burned');
  });

  it('a flinch after the target already moved does nothing and is gone next turn', () => {
    const user = mon('user', 'player', { base_stats: stats(50), moves_details: { Bite: move('Bite', { type: 'dark', power: 60 }) } });
    const foe = mon('foe', 'opponent', { base_stats: stats(150) });
    const res = turn([user, foe], { ...fight('user', 'Bite', 'foe'), ...fight('foe', 'Tackle', 'user') },
      { willApplyEffect_user_Bite_on_foe: true });
    expect(res.get('user').current_hp).toBeLessThan(200); // the foe's Tackle landed first
    expect(res.logs.some(l => l.includes('flinched'))).toBe(false);
    expect(res.get('foe').status_conditions).toEqual([]);
  });

  it('Fire Fang rolls its burn and its flinch separately (PS firefang secondaries: two 10% rolls)', () => {
    const user = mon('user', 'player', { base_stats: stats(150) });
    const foe = mon('foe', 'opponent');
    const res = turn([user, foe], { ...fight('user', 'Fire Fang', 'foe'), ...fight('foe', 'Tackle', 'user') },
      { willApplyEffect_user_Fire_Fang_on_foe: true, willApplyEffect_user_Fire_Fang_on_foe_effect_2: false });
    const keys = res.rolls.map(r => r.key);
    expect(keys).toContain('willApplyEffect_user_Fire_Fang_on_foe');
    expect(keys).toContain('willApplyEffect_user_Fire_Fang_on_foe_effect_2');
    expect(res.get('foe').status_conditions.map((s: any) => s.type)).toEqual(['Burned']);
    expect(res.get('user').current_hp).toBeLessThan(200); // not flinched: the foe still attacked
  });

  it('Inner Focus prevents flinching (PS innerfocus.onTryAddVolatile: flinch -> null)', () => {
    const user = mon('user', 'player', { base_stats: stats(150) });
    const foe = mon('foe', 'opponent', { ability_id: 'inner-focus' });
    const res = turn([user, foe], { ...fight('user', 'Fake Out', 'foe'), ...fight('foe', 'Tackle', 'user') });
    expect(res.logs.some(l => l.includes('flinched'))).toBe(false);
    expect(res.get('user').current_hp).toBeLessThan(200);
  });

  it('Steadfast raises Speed by 1 when it flinches (PS steadfast.onFlinch: boost spe +1)', () => {
    const user = mon('user', 'player', { base_stats: stats(150) });
    const foe = mon('foe', 'opponent', { ability_id: 'steadfast' });
    const res = turn([user, foe], { ...fight('user', 'Fake Out', 'foe'), ...fight('foe', 'Tackle', 'user') });
    expect(res.logs.some(l => l.includes("flinched and couldn't move"))).toBe(true);
    expect(res.get('foe').stat_stages.speed).toBe(1);
  });

  it('Covert Cloak blocks the flinch, a secondary effect (PS covertcloak.onModifySecondaries)', () => {
    const user = mon('user', 'player', { base_stats: stats(150) });
    const foe = mon('foe', 'opponent', { held_item_id: 'covert-cloak' });
    const res = turn([user, foe], { ...fight('user', 'Fake Out', 'foe'), ...fight('foe', 'Tackle', 'user') });
    expect(res.logs.some(l => l.includes('flinched'))).toBe(false);
    expect(res.logs.some(l => l.includes('Covert Cloak blocked the secondary effect'))).toBe(true);
  });

  it('homebrew: a custom move whose rule applies Flinched flinches the same way (data, not names)', () => {
    const headbutt = { name: 'Skull Knock', custom: true, type: 'normal', category: 'physical', power: 40, accuracy: 100, priority: 1,
      triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [
        { id: 'apply_status', parameters: { target: 'target', status_name: 'Flinched', chance: 100, is_secondary: true } }] }] };
    const user = mon('user', 'player', { moves_details: { 'Skull Knock': headbutt } });
    const foe = mon('foe', 'opponent');
    const res = turn([user, foe], { ...fight('user', 'Skull Knock', 'foe'), ...fight('foe', 'Tackle', 'user') });
    expect(res.logs.some(l => l.includes("foe flinched and couldn't move"))).toBe(true);
    expect(res.get('user').current_hp).toBe(200);
  });

  it('homebrew: a status with a duration counts down at the end of each turn and ends at 0 (PS duration)', () => {
    const daze = { name: 'Daze Ray', custom: true, type: 'psychic', category: 'status', power: 0, accuracy: 100,
      triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [
        { id: 'apply_status', parameters: { target: 'target', status_name: 'Dazed', duration: 2 } }] }] };
    const user = mon('user', 'player', { moves_details: { 'Daze Ray': daze } });
    let foe = mon('foe', 'opponent');
    let res = turn([user, foe], fight('user', 'Daze Ray', 'foe'));
    foe = res.get('foe');
    expect(foe.status_conditions).toEqual([expect.objectContaining({ type: 'Dazed', turns_left: 1 })]);
    res = turn([res.get('user'), foe], {});
    expect(res.get('foe').status_conditions).toEqual([]);
    expect(res.logs.some(l => l.includes('no longer affected by Dazed'))).toBe(true);
  });
});
