import { describe, it, expect } from 'vitest';
import { runRules, broadcastBattleEvent } from '../rules/RuleEvaluator';
import { evaluateAllConditions } from '../rules/conditions';
import type { Rule } from '../rules/ruleBasics';
import { getAbilityTriggers, getItemTriggers } from '../rules/triggers';
import { ItemMechanics } from '../data/items';
import { StatusMechanics } from '../data/statuses';
import { AbilityMechanics } from '../data/abilities';

const mon = (id: string, extra: Record<string, any> = {}): any => ({
  id, name: id, species_id: id, side: 'player', types: ['Normal'], level: 50,
  current_hp: 100, max_hp: 100, stat_stages: {}, status_conditions: [],
  base_stats: { hp: 80, attack: 80, defense: 80, 'special-attack': 80, 'special-defense': 80, speed: 80 },
  ...extra
});

// Behaviour of the single rule engine where the two old engines disagreed or were wrong.
describe('rule engine (merged RuleEvaluator)', () => {
  it('a bare fraction amount is that share of max HP, not a percent of it (Leftovers on 160 HP heals 10)', () => {
    const c = mon('a', { max_hp: 160, current_hp: 100 });
    const res = runRules('on_turn_end', ItemMechanics['leftovers'], { attacker: c, activeCombatants: [c], session: {} });
    expect(res.hpUpdates.a).toBe(110);
  });

  it('Toxic deals turns/16 of max HP as plain HP', () => {
    const c = mon('a', { max_hp: 160, current_hp: 160, status_conditions: [{ type: 'badly poisoned', turns_active: 2 }] });
    runRules('on_turn_end', StatusMechanics.tox, { attacker: c, activeCombatants: [c], session: {}, actionDetails: { turnsActive: 2 } });
    expect(c.current_hp).toBe(140);
  });

  it('Percent Max HP keeps fractional percents (12.5% of 200 is 25)', () => {
    const c = mon('a', { max_hp: 200, current_hp: 200 });
    const rule: Rule = { event: { id: 'on_turn_end' }, actions: [{ id: 'deal_damage', parameters: { target: 'self', damage_type: 'Percent Max HP', amount: '12.5' } }] };
    runRules('on_turn_end', [rule], { attacker: c, activeCombatants: [c], session: {} });
    expect(c.current_hp).toBe(175);
  });

  it('"No Status" means no major status: Flame Orb still burns a confused holder', () => {
    const c = mon('a', { held_item_id: 'flame-orb', status_conditions: [{ type: 'confused', is_volatile: true }] });
    runRules('on_turn_end', ItemMechanics['flame-orb'], { attacker: c, activeCombatants: [c], session: {} });
    expect(c.status_conditions.some((s: any) => s.type === 'Burned')).toBe(true);
  });

  it('Lum Berry still cures confusion on its own', () => {
    const c = mon('a', { held_item_id: 'lum-berry', status_conditions: [{ type: 'confused', is_volatile: true }] });
    runRules('on_update', ItemMechanics['lum-berry'], { attacker: c, activeCombatants: [c], session: {} });
    expect(c.status_conditions).toEqual([]);
    expect(c.held_item_consumed).toBe(true);
  });

  it('check_type and check_weather with no operator mean "is"', () => {
    const c = mon('a', { types: ['Water'] });
    const rule: Rule = {
      event: { id: 'on_turn_end' },
      conditions: [{ id: 'check_type', parameters: { type_value: 'water' } }, { id: 'check_weather', parameters: { value: 'Rain' } }],
      actions: [{ id: 'display_badge', parameters: { text: 'yes' } }]
    };
    expect(runRules('on_turn_end', [rule], { attacker: c, activeCombatants: [c], session: { field_effects: { weather: 'Rain' } } }).logs).toEqual(['yes']);
  });

  it('empty custom triggers fall back to the official rules', () => {
    const c = mon('a', { ability_id: 'speed-boost', custom_ability: { triggers: [] }, held_item_id: 'leftovers', held_item: { triggers: [] } });
    expect(getAbilityTriggers(c)).toBe(AbilityMechanics['speed-boost']);
    expect(getItemTriggers(c)).toBe(ItemMechanics['leftovers']);
    expect(getItemTriggers({ ...c, held_item_consumed: true })).toEqual([]);
  });

  it('an unknown condition id fails instead of passing (Technician used to boost every move)', () => {
    const c = mon('a');
    const rule: Rule = { event: { id: 'on_turn_end' }, conditions: [{ id: 'check_no_such_thing', parameters: {} }], actions: [{ id: 'display_badge', parameters: { text: 'yes' } }] };
    expect(runRules('on_turn_end', [rule], { attacker: c, activeCombatants: [c], session: {} }).logs).toEqual([]);
    const tech = AbilityMechanics['technician'].find(r => r.conditions?.some((x: any) => x.id === 'check_move_bp'))!;
    expect(evaluateAllConditions(tech.conditions, c, { attacker: c, move: { power: 90 } } as any)).toBe(false);
    expect(evaluateAllConditions(tech.conditions, c, { attacker: c, move: { power: 40 } } as any)).toBe(true);
  });

  it('check_move_type takes a comma list (Rattled: Bug, Ghost or Dark)', () => {
    const c = mon('a');
    const cond = [{ id: 'check_move_type', parameters: { value: 'Bug,Ghost,Dark' } }];
    expect(evaluateAllConditions(cond, c, { attacker: c, move: { type: 'Ghost' } } as any)).toBe(true);
    expect(evaluateAllConditions(cond, c, { attacker: c, move: { type: 'Fire' } } as any)).toBe(false);
  });

  it('broadcast ignores a consumed held item', () => {
    const c = mon('a', { held_item_id: 'liechi-berry', held_item_consumed: true, current_hp: 10 });
    const results = broadcastBattleEvent({ combatants: [c] }, 'on_hp_drops_below', { attacker: c, target: c });
    expect(results).toEqual([]);
  });
});
