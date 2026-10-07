// Wave 3 (d): bad poison escalates 1/16, 2/16... (PS data/conditions.ts tox.onResidual: stage++ up to 15, damage
// clampIntRange(baseMaxhp / 16, 1) * stage) and starts over when the Pokémon switches back in (tox.onSwitchIn stage = 0).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { StatusMechanics } from '../data/statuses';

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 100, max_hp: 100, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: {}, ...extra
});
const battle = (combatants: any[], all: any[] = combatants) => {
  let current = combatants;
  let everyone = all;
  const session: any = { field_effects: {}, active_pokemon_ids: combatants.map(c => c.id) };
  const turn = (queued: Record<string, any> = {}) => {
    session.queued_actions = queued;
    const res = resolveTurn(current, everyone, session, {});
    const byId = new Map(res.updatedCombatants!.map(c => [c.id, c]));
    everyone = everyone.map(c => byId.get(c.id) || c);
    Object.assign(session, res.sessionUpdates);
    current = everyone.filter(c => session.active_pokemon_ids.includes(c.id));
    return res;
  };
  return { turn, get: (id: string) => everyone.find(c => c.id === id) };
};

describe('bad poison (PS data/conditions.ts tox)', () => {
  it('max HP 100: 6, 12, 18, 24 (floor(100 / 16) = 6 times the stage, not floor(100 * stage / 16) = 25)', () => {
    const b = battle([mon('foe', 'opponent', { status_conditions: [{ type: 'Badly Poisoned', turns_active: 0 }] }), mon('user', 'player')]);
    const hp: number[] = [];
    for (let t = 0; t < 4; t++) {
      b.turn();
      hp.push(b.get('foe').current_hp);
    }
    expect(hp).toEqual([94, 82, 64, 40]);
  });

  it('the stage stops at 15 (PS tox: if (stage < 15) stage++)', () => {
    const b = battle([mon('foe', 'opponent', { current_hp: 160, max_hp: 160, status_conditions: [{ type: 'Badly Poisoned', turns_active: 15 }] }), mon('user', 'player')]);
    b.turn();
    expect(b.get('foe').current_hp).toBe(160 - 10 * 15); // floor(160 / 16) = 10, stage capped at 15
  });

  it('switching out and back in starts it over at 1/16 (PS tox.onSwitchIn: stage = 0)', () => {
    const foe = mon('foe', 'opponent', { status_conditions: [{ type: 'Badly Poisoned', turns_active: 3 }] });
    const bench = mon('bench', 'opponent');
    const b = battle([foe, mon('user', 'player')], [foe, bench, mon('user', 'player')]);
    b.turn({ foe: { pokemonId: 'foe', type: 'SWITCH', newPokemonId: 'bench' } });
    b.turn({ bench: { pokemonId: 'bench', type: 'SWITCH', newPokemonId: 'foe' } });
    expect(b.get('foe').current_hp).toBe(94); // stage 1 again: 6
  });

  it('homebrew: a custom status escalates the same way through [status.turns_active]', () => {
    StatusMechanics['bleeding'] = [{ event: { id: 'on_turn_end', parameters: {} }, conditions: [], actions: [
      { id: 'deal_damage', parameters: { target: 'self', damage_type: 'Flat HP', amount: '5 * [status.turns_active]' } }] }];
    try {
      const b = battle([mon('foe', 'opponent', { status_conditions: [{ type: 'Bleeding', turns_active: 0 }] }), mon('user', 'player')]);
      b.turn();
      b.turn();
      expect(b.get('foe').current_hp).toBe(100 - 5 - 10);
    } finally {
      delete StatusMechanics['bleeding'];
    }
  });
});
