// GAPS D: rule conditions no test named until now, each run through runRules with the context the engine passes.
import { describe, it, expect } from 'vitest';
import { runRules } from '../rules/RuleEvaluator';
import type { Rule } from '../rules/ruleBasics';

const mon = (id: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side: 'player', types: ['normal'], level: 50, current_hp: 100, max_hp: 100, stat_stages: {}, status_conditions: [],
  base_stats: { hp: 80, attack: 80, defense: 80, 'special-attack': 80, 'special-defense': 80, speed: 80 }, ...extra
});
/** A rule that costs its owner 10 HP when its one condition holds. */
const gated = (event: string, condition: Record<string, any>): Rule[] => [{ event: { id: event }, conditions: [condition as any],
  actions: [{ id: 'deal_damage', parameters: { target: 'self', damage_type: 'Flat HP', amount: '10' } }] }];
const fires = (event: string, condition: Record<string, any>, context: Record<string, any>) => {
  const user = context.attacker;
  const before = user.current_hp;
  runRules(event, gated(event, condition), { activeCombatants: [user, context.target].filter(Boolean), session: {}, ...context });
  return user.current_hp < before;
};

describe('rule conditions without a named test (GAPS D)', () => {
  it('check_stat_comparison: the holder\'s Speed against the target\'s', () => {
    const cond = { id: 'check_stat_comparison', parameters: { target_a: 'self', stat_a: 'Speed', operator: 'Greater Than', target_b: 'target' } };
    const slow = mon('b', { side: 'opponent', base_stats: { speed: 50 } });
    const fast = mon('c', { side: 'opponent', base_stats: { speed: 120 } });
    expect(fires('on_attack_hit', cond, { attacker: mon('a'), target: slow })).toBe(true);
    expect(fires('on_attack_hit', cond, { attacker: mon('a'), target: fast })).toBe(false);
  });

  it('check_target_is_self: true only when the event\'s target is the holder', () => {
    const cond = { id: 'check_target_is_self', parameters: { operator: 'Equal To' } };
    const a = mon('a');
    expect(fires('on_attack_hit', cond, { attacker: a, target: a })).toBe(true);
    expect(fires('on_attack_hit', cond, { attacker: mon('a2'), target: mon('f', { side: 'opponent' }) })).toBe(false);
  });

  it('check_damage_will_ko: the damage in the context reaches the victim\'s HP', () => {
    const cond = { id: 'check_damage_will_ko', parameters: {} };
    expect(fires('on_damage_taken', cond, { attacker: mon('a'), target: mon('f', { current_hp: 40 }), damage: 50 })).toBe(true);
    expect(fires('on_damage_taken', cond, { attacker: mon('a'), target: mon('f', { current_hp: 40 }), damage: 10 })).toBe(false);
  });

  it('check_move_action: official Court Change has swap_side_conditions; a homebrew move with it in its own rules too', () => {
    const cond = { id: 'check_move_action', parameters: { operator: 'Equal To', action_id: 'swap_side_conditions' } };
    const homebrew = { name: 'Field Flip', custom: true, triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'swap_side_conditions', parameters: {} }] }] };
    const ctx = (move: any) => ({ attacker: mon('a'), target: mon('f', { side: 'opponent' }), move, actionDetails: { move } });
    expect(fires('on_attack_hit', cond, ctx({ name: 'Court Change' }))).toBe(true);
    expect(fires('on_attack_hit', cond, ctx(homebrew))).toBe(true);
    expect(fires('on_attack_hit', cond, ctx({ name: 'Tackle' }))).toBe(false);
  });
});
