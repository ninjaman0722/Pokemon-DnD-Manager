// Wave 5: Dauntless Shield / Intrepid Sword boost once per battle (PS data/abilities.ts intrepidsword.onStart:
// `if (pokemon.swordBoost) return; pokemon.swordBoost = true;`, dauntlessshield shieldBoost). Rule flag `once`.
import { describe, it, expect } from 'vitest';
import { handleEntryFieldResolution, revertCombatantState } from '../turn/TurnShared';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mon = (extra: Record<string, any>): any => ({ id: 'z', name: 'z', side: 'player', level: 50, types: ['fairy'], current_hp: 100, max_hp: 100, base_stats: stats, stat_stages: {}, status_conditions: [], ...extra });
const enterTwice = (c: any, stat: string) => {
  const stages: number[] = [];
  for (let i = 0; i < 2; i++) {
    handleEntryFieldResolution(c, [c], { field_effects: {} }, {}, {}, {}, []);
    stages.push(c.stat_stages[stat] ?? 0);
    revertCombatantState(c);
    c.stat_stages = {};
  }
  return stages;
};

describe('once-per-battle entry boosts (PS swordBoost / shieldBoost)', () => {
  it('official: Intrepid Sword +1 Atk and Dauntless Shield +1 Def on the first entry only', () => {
    expect(enterTwice(mon({ ability_id: 'intrepid-sword' }), 'attack')).toEqual([1, 0]);
    expect(enterTwice(mon({ ability_id: 'dauntless-shield' }), 'defense')).toEqual([1, 0]);
  });

  it('homebrew: an entry boost marked once fires once; without once it fires every entry', () => {
    const rule = (once: boolean) => ({ id: 'hb', name: 'Hb', triggers: [{ event: { id: 'on_enter_field' }, conditions: [], actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Speed', stages: 1 } }], ...(once ? { once: true } : {}) }] });
    expect(enterTwice(mon({ ability_id: 'hb', custom_ability: rule(true) }), 'speed')).toEqual([1, 0]);
    expect(enterTwice(mon({ ability_id: 'hb', custom_ability: rule(false) }), 'speed')).toEqual([1, 1]);
  });

  it('a once rule with a condition is only used up when the condition passes', () => {
    // "Once, on entry at half HP or less": entering at full HP must not spend it
    const custom = { id: 'hb', name: 'Hb', triggers: [{ event: { id: 'on_enter_field' }, once: true,
      conditions: [{ id: 'check_hp_percent', parameters: { target: 'self', operator: 'Less Than or Equal To', threshold: 50 } }],
      actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Speed', stages: 1 } }] }] };
    const c = mon({ ability_id: 'hb', custom_ability: custom });
    const enter = (hp: number) => {
      c.current_hp = hp;
      handleEntryFieldResolution(c, [c], { field_effects: {} }, {}, {}, {}, []);
      const s = c.stat_stages.speed ?? 0;
      revertCombatantState(c);
      c.stat_stages = {};
      return s;
    };
    expect([enter(100), enter(40), enter(40)]).toEqual([0, 1, 0]);
  });
});
