// "Caught it" makes the wild Pokémon the catcher's own record (OUTSIDE.md 5.1): a pokemon_instances doc with the
// ball, the catcher as OT and the nickname, placed in the party (else the PC), and removed from the battle.
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createPokemon, updateSession, updateTrainer } from '../../firebase/db';
import DMBattlePage from '../DMBattlePage';
import { useDialogStore } from '../../store/zustand/useDialogStore';

const party = vi.hoisted(() => ({ ids: ['p1'] as string[], area: null as any }));
const recordAreaCaught = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => {}));
vi.mock('../../firebase/areaMap', () => ({ recordAreaCaught }));

vi.mock('react-router-dom', () => ({
  useParams: vi.fn(() => ({ roomId: 'room123' })),
  useSearchParams: vi.fn(() => [new URLSearchParams(), vi.fn()]),
  useNavigate: vi.fn(() => vi.fn()),
}));
vi.mock('../../hooks/useHomebrewSync', () => ({ useHomebrewSync: vi.fn(() => ({ customWeathers: [], customTerrains: [], customRooms: [] })) }));

const stats = { hp: 50, attack: 50, defense: 50, 'special-attack': 50, 'special-defense': 50, speed: 50 };
vi.mock('../../hooks/useFirebaseCollection', () => ({
  useFirebaseCollection: vi.fn((name: string) => {
    if (name === 'pokemon_instances') return { data: [{ id: 'p1', owner_id: 't1', campaign_id: 'room123', name: 'pikachu', level: 25, current_hp: 40, max_hp: 40, types: ['electric'], status_conditions: [], base_stats: stats, moveset: [] }], loading: false };
    if (name === 'trainers') return { data: [{ id: 't1', name: 'Ash', campaign_id: 'room123', inventory: { 'great-ball': { id: 'great-ball', name: 'great-ball', quantity: 2 }, 'master-ball': { id: 'master-ball', name: 'master-ball', quantity: 0 } }, active_party: party.ids, pc_boxes: [{ boxID: 'b1', boxName: 'Box 1', pokemon: ['x', ...Array(29).fill(null)] }] }], loading: false };
    return { data: [], loading: false };
  })
}));

const wild = {
  id: 'w1', owner_id: 'wild', campaign_id: 'room123', species_id: 'vulpix-alola', name: 'vulpix-alola', level: 12,
  current_hp: 9, max_hp: 34, types: ['ice'], base_stats: stats, moveset: ['powder-snow'], learned_moves: [], used_items: [],
  status_conditions: [{ type: 'Asleep', turns_active: 1 }, { type: 'Confused', turns_active: 0 }], catch_rate: 190,
  stat_stages: { attack: -1 }, _meta: { gender_rate: 6 }, battle_state: { turns_on_field: 2 },
};
vi.mock('../../firebase/db', () => ({
  getCustomList: vi.fn(() => Promise.resolve([])),
  subscribeToDocument: vi.fn((...args: any[]) => {
    args[2]({ id: 'room123', campaign_id: 'room123', battle_type: 'WILD', active_pokemon_ids: ['p1', 'w1'], playerTeamIds: ['p1'], opponentTeamIds: [], customOpponents: [wild], turn_order: [{ id: 'p1' }, { id: 'w1' }], field_effects: {}, encounter_area: party.area });
    return () => {};
  }),
  updateSession: vi.fn(),
  updatePokemon: vi.fn(),
  updateTrainer: vi.fn(),
  createPokemon: vi.fn(async () => 'new-id'),
}));
// The thrown ball leaves the bag through the logged bag writer (DOCS/homebrew/BAG_MONEY.md), never updateTrainer
const commitBagChange = vi.fn(async (..._a: unknown[]) => 'log1');
vi.mock('../../firebase/bagLog', () => ({ commitBagChange: (...a: unknown[]) => commitBagChange(...a) }));
const ballSpent = () => expect(commitBagChange).toHaveBeenCalledWith(expect.objectContaining({
  kind: 'use', changes: [{ trainerId: 't1', delta: { items: { 'great-ball': expect.objectContaining({ qty: -1 }) } } }],
}));
vi.mock('../../utils/pokeApi/moves', () => ({ fetchMoveData: vi.fn(async (name: string) => ({ name, type: 'ice', category: 'special', power: 40, accuracy: 100 })) }));
vi.mock('../../utils/pokeApi/pokemon', () => ({ fetchPokemonData: vi.fn(async () => ({})) }));
vi.mock('../../components/organisms/PokemonCombatCard', () => ({
  PokemonCombatCard: ({ combatant, onCatchTriggered }: any) => (
    <div>{onCatchTriggered && <button onClick={() => onCatchTriggered(combatant)}>Catch {combatant.name}</button>}</div>
  )
}));

async function catchIt(nickname: string | null) {
  render(<DMBattlePage />);
  fireEvent.click(screen.getByRole('button', { name: 'Catch vulpix-alola' }));
  fireEvent.change(screen.getByLabelText('Capturer'), { target: { value: 't1' } });
  fireEvent.click(screen.getByRole('radio', { name: /Great Ball/ }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Caught it' })); });
  await waitFor(() => expect(useDialogStore.getState().dialog?.kind).toBe('prompt'));
  await act(async () => { useDialogStore.getState().close(nickname); });
}

describe('DMBattlePage: Caught it (OUTSIDE.md 5.1)', () => {
  beforeEach(() => { vi.mocked(createPokemon).mockClear(); vi.mocked(updateTrainer).mockClear(); vi.mocked(updateSession).mockClear(); commitBagChange.mockClear(); party.ids = ['p1']; party.area = null; recordAreaCaught.mockClear(); });

  it('creates the catcher-owned record (ball, OT, nickname, HP and major status kept) and puts it in the party', async () => {
    await catchIt('Frosty');
    await waitFor(() => expect(createPokemon).toHaveBeenCalledTimes(1));
    const record: any = vi.mocked(createPokemon).mock.calls[0][0];
    expect(record).toMatchObject({ owner_id: 't1', campaign_id: 'room123', original_trainer: 'Ash', pokeball: 'great-ball', nickname: 'Frosty', species_id: 'vulpix-alola', current_hp: 9, catch_rate: 190 });
    expect(record.status_conditions).toEqual([{ type: 'Asleep', turns_active: 1 }]);
    expect(record.stat_stages.attack).toBe(0);
    for (const key of ['id', 'battle_state', '_meta', 'side', 'moves_details']) expect(record).not.toHaveProperty(key);
    await waitFor(() => expect(updateTrainer).toHaveBeenCalledTimes(1));
    const trainerWrite: any = vi.mocked(updateTrainer).mock.calls[0][1];
    expect(trainerWrite.active_party).toEqual(['p1', 'new-id']);
    // the thrown Great Ball left the bag (OUTSIDE.md 5.3), logged
    expect(trainerWrite).not.toHaveProperty('inventory');
    await waitFor(ballSpent);
    const sessionWrite = vi.mocked(updateSession).mock.calls.find(c => 'customOpponents' in c[1])![1];
    expect(sessionWrite.customOpponents).toEqual([]);
    expect(sessionWrite.active_pokemon_ids).toEqual(['p1']);
  });

  it('goes to the first free PC slot when the party is full; no nickname keeps the species name', async () => {
    party.ids = ['p1', 'a', 'b', 'c', 'd', 'e'];
    await catchIt(null);
    await waitFor(() => expect(updateTrainer).toHaveBeenCalledTimes(1));
    const update: any = vi.mocked(updateTrainer).mock.calls[0][1];
    expect(update.active_party).toBeUndefined();
    expect(update.pc_boxes[0].pokemon.slice(0, 2)).toEqual(['x', 'new-id']);
    expect((vi.mocked(createPokemon).mock.calls[0][0] as any).nickname).toBe('vulpix-alola');
  });

  it('only balls in the bag can be thrown; a ball that breaks free is used up too (OUTSIDE.md 5.3)', async () => {
    render(<DMBattlePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Catch vulpix-alola' }));
    fireEvent.change(screen.getByLabelText('Capturer'), { target: { value: 't1' } });
    const balls = screen.getAllByRole('radio').map(r => r.textContent);
    expect(balls).toEqual([expect.stringContaining('Great Ball (x2)')]);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'It broke free' })); });
    ballSpent();
    expect(updateTrainer).not.toHaveBeenCalled();
    expect(createPokemon).not.toHaveBeenCalled();
  });

  it('a battle rolled on an Encounters section records the catch on that location\'s player area map (phase 7)', async () => {
    party.area = { regionId: 'r1', regionName: 'Alola', locationId: 'l1', locationName: 'Mount Lanakila', order: 0 };
    await catchIt('Frosty');
    await waitFor(() => expect(recordAreaCaught).toHaveBeenCalledWith('room123', party.area, 'vulpix-alola'));
  });

  it('a battle not rolled on a section records nothing on the area map', async () => {
    await catchIt(null);
    await waitFor(() => expect(createPokemon).toHaveBeenCalledTimes(1));
    expect(recordAreaCaught).not.toHaveBeenCalled();
  });
});
