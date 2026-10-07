// Wave 3 (h): the end of turn runs in PS residual order across all Pokémon (sim/battle.ts fieldEvent('Residual'),
// comparePriority: onResidualOrder, then speed, then onResidualSubOrder), not one Pokémon at a time.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { StatusMechanics } from '../data/statuses';

const mon = (id: string, speed: number, extra: Record<string, any> = {}): any => ({
  id, name: id, side: id === 'fast' ? 'player' : 'opponent', level: 50, types: ['normal'], current_hp: 100, max_hp: 160,
  ability_id: 'none', base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed },
  stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: {}, ...extra
});
const endOfTurn = (fast: any, slow: any, field: Record<string, any> = {}) => {
  const session = { round: 1, active_pokemon_ids: ['fast', 'slow'], field_effects: { weather: 'Clear', ...field }, queued_actions: {} };
  return resolveTurn([slow, fast], [slow, fast], session, {}).logs;
};
const at = (logs: string[], re: RegExp) => {
  const i = logs.findIndex(l => re.test(l));
  expect(i, `no log matching ${re}`).toBeGreaterThan(-1);
  return i;
};

describe('end-of-turn order (PS onResidualOrder, then speed)', () => {
  it('poison (psn 9) on the slower Pokémon comes before burn (brn 10) on the faster one', () => {
    const logs = endOfTurn(mon('fast', 200, { status_conditions: [{ type: 'Burned' }] }), mon('slow', 10, { status_conditions: [{ type: 'Poisoned' }] }));
    expect(at(logs, /slow.*poison/i)).toBeLessThan(at(logs, /fast.*burn/i));
  });

  it("the slower Pokémon's Leftovers (5, sub 4) come before the faster one's poison (9): +10 HP before -20 HP", () => {
    const logs = endOfTurn(mon('fast', 200, { status_conditions: [{ type: 'Poisoned' }] }), mon('slow', 10, { held_item_id: 'leftovers' }));
    expect(at(logs, /slow.*Leftovers|Leftovers.*slow/i)).toBeLessThan(at(logs, /fast.*poison/i));
  });

  it("the faster Pokémon's Speed Boost (28, sub 2) waits for the slower one's burn (10)", () => {
    const logs = endOfTurn(mon('fast', 200, { ability_id: 'speed-boost' }), mon('slow', 10, { status_conditions: [{ type: 'Burned' }] }));
    expect(at(logs, /slow.*burn/i)).toBeLessThan(at(logs, /fast.*Speed/i));
  });

  it('sandstorm (order 1) hits the slower Pokémon before the faster one\'s Leftovers (5)', () => {
    const logs = endOfTurn(mon('fast', 200, { held_item_id: 'leftovers' }), mon('slow', 10), { weather: 'Sandstorm', weather_turns: 5 });
    expect(at(logs, /slow.*sand/i)).toBeLessThan(at(logs, /fast.*Leftovers|Leftovers.*fast/i));
  });

  it('homebrew: a status picks its slot with residual_order (3: before a faster Leftovers); without one it goes last', () => {
    const bleed = (order?: number) => [{ event: { id: 'on_turn_end', parameters: order === undefined ? {} : { residual_order: order } }, conditions: [],
      actions: [{ id: 'deal_damage', parameters: { target: 'self', damage_type: 'Flat HP', amount: '10', log_text: '🩸 [name] bleeds!' } }] }];
    StatusMechanics['bleeding'] = bleed(3);
    try {
      let logs = endOfTurn(mon('fast', 200, { held_item_id: 'leftovers' }), mon('slow', 10, { status_conditions: [{ type: 'Bleeding' }] }));
      expect(at(logs, /slow bleeds/)).toBeLessThan(at(logs, /Leftovers/));
      StatusMechanics['bleeding'] = bleed();
      logs = endOfTurn(mon('fast', 200, { ability_id: 'speed-boost' }), mon('slow', 10, { status_conditions: [{ type: 'Bleeding' }] }));
      expect(at(logs, /fast.*Speed/i)).toBeLessThan(at(logs, /slow bleeds/));
    } finally {
      delete StatusMechanics['bleeding'];
    }
  });
});
