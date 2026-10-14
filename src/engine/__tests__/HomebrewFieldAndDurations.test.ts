// CLEANUP_PLAN 3.11: a campaign condition's own length (ConditionClinic durations panel) and a campaign side condition
// (custom_side_conditions) work through the same engine paths as the official ones.
import { describe, it, expect, afterEach } from 'vitest';
import { runRules } from '../rules/RuleEvaluator';
import { statusDuration } from '../rules/ruleHelpers';
import { CustomStatusDurations, StatusDurations } from '../data/statuses';
import { SideConditionMechanics } from '../data/fields';
import { getEffectiveSpeed } from '../turnOrder';

const mon = (id: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side: 'player', types: ['Normal'], level: 50, current_hp: 100, max_hp: 100, stat_stages: {}, status_conditions: [],
  base_stats: { hp: 80, attack: 80, defense: 80, 'special-attack': 80, 'special-defense': 80, speed: 80 }, ...extra
});

describe('homebrew condition lengths and side conditions', () => {
  afterEach(() => { delete CustomStatusDurations['bleed']; delete CustomStatusDurations['confusion']; delete SideConditionMechanics['gale front']; });

  it('a homebrew "Bleed" lasting 2 turns starts with 2 turns left; without a length it has none', () => {
    const inflict = () => {
      const t = mon('t');
      runRules('on_turn_end', [{ event: { id: 'on_turn_end' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Bleed' } }] }],
        { attacker: t, activeCombatants: [t], session: {} });
      return t.status_conditions.find((s: any) => s.type === 'Bleed');
    };
    expect(inflict()?.turns_left).toBeUndefined();
    CustomStatusDurations['bleed'] = { turns: 2, end_text: '[name] stopped bleeding!' };
    expect(inflict()?.turns_left).toBe(2);
  });

  it("an edited copy of an official status (confusion) replaces its length in the campaign, without touching the official entry", () => {
    expect(statusDuration('Confused')).toBe(StatusDurations.confusion);
    CustomStatusDurations['confusion'] = { turns: 1, before_move: true };
    expect(statusDuration('confusion')).toEqual({ turns: 1, before_move: true });
    expect(StatusDurations.confusion.roll).toEqual([2, 5]);
  });

  it('a homebrew side condition "Gale Front" built from Tailwind\'s rules doubles its side\'s Speed', () => {
    const c = mon('a');
    const session = (sc: Record<string, number>) => ({ session: { field_effects: { playerSideConditions: sc } }, battleEngine: { combatants: [c] } });
    const base = getEffectiveSpeed(c, session({}));
    expect(getEffectiveSpeed(c, session({ Tailwind: 3 }))).toBe(base * 2);
    expect(getEffectiveSpeed(c, session({ 'Gale Front': 3 }))).toBe(base);
    SideConditionMechanics['gale front'] = SideConditionMechanics['tailwind'];
    expect(getEffectiveSpeed(c, session({ 'Gale Front': 3 }))).toBe(base * 2);
  });
});
