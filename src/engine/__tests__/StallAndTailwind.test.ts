// Wave 3 (i): the Protect stall counter (PS data/conditions.ts stall, data/moves.ts protect.onPrepareHit) and
// Tailwind as a side condition with Wind Rider (PS data/moves.ts tailwind, data/abilities.ts windrider).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { getEffectiveSpeed } from '../turnOrder';
import { MoveMechanics } from '../data/MoveMechanics';

const move = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'physical', power: 40, accuracy: 100, ...extra });
const status = (name: string, type = 'normal') => move(name, { type, category: 'status', power: 0, accuracy: undefined });
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: { Protect: status('Protect'), Tackle: move('Tackle'), Tailwind: status('Tailwind', 'flying') },
  ...extra
});
const battle = (active: any[], bench: any[] = []) => {
  let everyone = [...active, ...bench];
  const session: any = { field_effects: {}, active_pokemon_ids: active.map(c => c.id) };
  const turn = (queued: Record<string, any> = {}, answers: Record<string, any> = {}) => {
    session.queued_actions = queued;
    const current = everyone.filter(c => session.active_pokemon_ids.includes(c.id));
    const res = resolveTurn(current, everyone, session, answers);
    const byId = new Map(res.updatedCombatants!.map(c => [c.id, c]));
    everyone = everyone.map(c => byId.get(c.id) || c);
    Object.assign(session, res.sessionUpdates);
    return res;
  };
  return { turn, get: (id: string) => everyone.find(c => c.id === id), session };
};
const act = (id: string, moveName: string, target = id) => ({ [id]: { pokemonId: id, type: 'FIGHT', moveName, targetIds: [target] } });
const hitAnswers = { willHit_foe_with_Tackle_on_user: true };

describe('Protect stall counter (PS data/conditions.ts stall)', () => {
  it('first Protect always works; the second in a row is a 1-in-3 DM roll, the third 1-in-9', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')]);
    b.turn({ ...act('user', 'Protect'), ...act('foe', 'Tackle', 'user') }, hitAnswers);
    expect(b.get('user').current_hp).toBe(200);
    const second = b.turn({ ...act('user', 'Protect'), ...act('foe', 'Tackle', 'user') }, { ...hitAnswers, stall_user: true });
    expect(second.rolls.find(r => r.key === 'stall_user')).toMatchObject({ chance: 100 / 3 });
    expect(b.get('user').current_hp).toBe(200);
    const third = b.turn({ ...act('user', 'Protect'), ...act('foe', 'Tackle', 'user') }, { ...hitAnswers, stall_user: false });
    expect(third.rolls.find(r => r.key === 'stall_user')).toMatchObject({ chance: 100 / 9 });
    expect(third.logs.some(l => l.includes('But it failed'))).toBe(true);
    expect(b.get('user').current_hp).toBeLessThan(200);
  });

  it('a turn without Protect resets it (stall duration 2), so the next Protect has no roll', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')]);
    b.turn({ ...act('user', 'Protect'), ...act('foe', 'Tackle', 'user') }, hitAnswers);
    b.turn({ ...act('user', 'Tackle', 'foe'), ...act('foe', 'Tackle', 'user') }, { ...hitAnswers, willHit_user_with_Tackle_on_foe: true });
    const res = b.turn({ ...act('user', 'Protect'), ...act('foe', 'Tackle', 'user') }, hitAnswers);
    expect(res.rolls.some(r => r.key === 'stall_user')).toBe(false);
  });

  it('it fails when nobody else is left to act this turn (protect.onPrepareHit: queue.willAct())', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')]);
    expect(b.turn(act('user', 'Protect')).logs.some(l => l.includes('But it failed'))).toBe(true);
  });

  it('homebrew: a custom move marked stallingMove shares the counter', () => {
    const ward = { name: 'Ward', custom: true, type: 'psychic', category: 'status', power: 0, stallingMove: true };
    MoveMechanics['ward'] = MoveMechanics['protect'];
    try {
      const b = battle([mon('user', 'player', { moves_details: { Ward: ward, Protect: status('Protect') } }), mon('foe', 'opponent')]);
      b.turn({ ...act('user', 'Ward'), ...act('foe', 'Tackle', 'user') }, hitAnswers);
      const res = b.turn({ ...act('user', 'Protect'), ...act('foe', 'Tackle', 'user') }, { ...hitAnswers, stall_user: true });
      expect(res.rolls.find(r => r.key === 'stall_user')).toMatchObject({ chance: 100 / 3 });
    } finally {
      delete MoveMechanics['ward'];
    }
  });
});

describe('Tailwind and Wind Rider (PS data/moves.ts tailwind, data/abilities.ts windrider)', () => {
  it('Tailwind doubles its side\'s Speed for 4 turns (this one + 3), then ends', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')]);
    b.turn(act('user', 'Tailwind'));
    expect(b.session.field_effects.playerSideConditions).toEqual({ Tailwind: 3 });
    const ctx = { session: b.session, battleEngine: { combatants: [] } };
    expect(getEffectiveSpeed(b.get('user'), ctx)).toBe(2 * getEffectiveSpeed(b.get('foe'), ctx));
    b.turn(); b.turn();
    const last = b.turn();
    expect(last.logs.some(l => l.includes('Tailwind on the player'))).toBe(true);
    expect(b.session.field_effects.playerSideConditions).toEqual({});
  });

  it('Tailwind fails while it is already up', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')]);
    b.turn(act('user', 'Tailwind'));
    expect(b.turn(act('user', 'Tailwind')).logs.some(l => l.includes('But it failed'))).toBe(true);
  });

  it('Wind Rider: +1 Atk when Tailwind starts on its side (onSideConditionStart), and on switching in under it (onStart)', () => {
    const b = battle([mon('user', 'player'), mon('rider', 'player', { ability_id: 'wind-rider' }), mon('foe', 'opponent', { ability_id: 'wind-rider' })],
      [mon('rider2', 'player', { ability_id: 'wind-rider' })]);
    b.turn(act('user', 'Tailwind'));
    expect(b.get('rider').stat_stages.attack).toBe(1);
    expect(b.get('foe').stat_stages.attack ?? 0).toBe(0);
    b.turn({ rider: { pokemonId: 'rider', type: 'SWITCH', newPokemonId: 'rider2' } });
    expect(b.get('rider2').stat_stages.attack).toBe(1);
  });
});
