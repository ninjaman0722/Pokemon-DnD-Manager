import { describe, it, expect } from 'vitest';
import { battleEndUpdates } from '../battleSetup';

// TARGET Decision 15: NPC teams return fully healed after a battle; players' Pokémon keep their state
const trainer = (id: string, extra: Record<string, any> = {}) => ({ id, name: id, role: 'Trainer', categoryId: 'npcs', ...extra }) as any;
const mon = (id: string, owner_id: string) => ({
  id, owner_id, max_hp: 50, current_hp: 0, status_conditions: [{ name: 'Burned' }],
  stat_stages: { attack: 2 }, moves_details: { tackle: { pp: 3, max_pp: 35 } },
  battle_state: { flinched: true },
}) as any;

const session = { playerTeamIds: ['p1'], opponentTeamIds: ['n1', 'k1', 'x1'] };
const trainers = [
  trainer('player', { categoryId: 'default' }),
  trainer('npc'),
  trainer('rival', { keep_damage_after_battle: true }),
];
const pokemon = [mon('p1', 'player'), mon('n1', 'npc'), mon('k1', 'rival'), mon('x1', 'npc'), mon('n2', 'npc')];

describe('battleEndUpdates', () => {
  const u = battleEndUpdates(session, pokemon, trainers);

  it('fully heals an NPC team: HP (fainted revived), status, PP, stages, battle leftovers', () => {
    expect(u.n1).toMatchObject({ current_hp: 50, status_conditions: [], battle_state: null });
    expect(u.n1.moves_details.tackle.pp).toBe(35);
    expect(u.n1.stat_stages.attack).toBe(0);
    expect(u.x1.current_hp).toBe(50);
  });

  it("leaves players' Pokémon, keep-damage trainers and Pokémon not in the battle alone", () => {
    expect(u.p1).toBeUndefined();
    expect(u.k1).toBeUndefined();
    expect(u.n2).toBeUndefined();
  });

  it('treats a trainer linked to a player account as a player', () => {
    const linked = battleEndUpdates(session, pokemon, [trainer('npc', { user_id: 'uid-1' })]);
    expect(linked.n1).toBeUndefined();
  });
});
