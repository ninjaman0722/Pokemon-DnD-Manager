import { render, screen, fireEvent, act } from '@testing-library/react';
import { updateSession, updatePokemon } from '../../firebase/db';
import { describe, it, expect, vi } from 'vitest';
import DMBattlePage from '../DMBattlePage';
import { useDialogStore } from '../../store/zustand/useDialogStore';

// Mock react-router-dom
vi.mock('react-router-dom', () => ({
  useParams: vi.fn(() => ({ roomId: 'room123' })),
  useSearchParams: vi.fn(() => [new URLSearchParams(), vi.fn()]),
  useNavigate: vi.fn(() => vi.fn()),
}));

// Mock useHomebrewSync hook
vi.mock('../../hooks/useHomebrewSync', () => ({
  useHomebrewSync: vi.fn(() => ({
    customWeathers: ['Acid Rain'],
    customTerrains: ['Magnetic Terrain'],
    customRooms: ['Gravity Room']
  }))
}));

// Mock Firebase hooks
vi.mock('../../hooks/useFirebaseCollection', () => ({
  useFirebaseCollection: vi.fn((collectionName) => {
    if (collectionName === 'pokemon_instances') {
      return {
        data: [
          {
            id: 'p1',
            owner_id: 't1',
            name: 'Pikachu',
            nickname: 'Sparky',
            level: 25,
            current_hp: 40,
            max_hp: 40,
            types: ['electric'],
            is_shiny: false,
            status_conditions: [],
            base_stats: { hp: 35, attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 },
            sprites: {}
          },
          {
            id: 'p2',
            owner_id: 'wild',
            name: 'Charizard',
            nickname: 'Zardy',
            level: 50,
            current_hp: 150,
            max_hp: 150,
            types: ['fire', 'flying'],
            is_shiny: false,
            status_conditions: [],
            base_stats: { hp: 78, attack: 84, defense: 78, 'special-attack': 109, 'special-defense': 85, speed: 100 },
            sprites: {}
          },
          {
            id: 'p3',
            owner_id: 'wild',
            name: 'Gengar',
            level: 50,
            current_hp: 120,
            max_hp: 120,
            types: ['ghost', 'poison'],
            is_shiny: false,
            status_conditions: [],
            base_stats: { hp: 60, attack: 65, defense: 60, 'special-attack': 130, 'special-defense': 75, speed: 110 },
            sprites: {}
          }
        ],
        loading: false
      };
    }
    if (collectionName === 'trainers') {
      return {
        data: [
          { id: 't1', name: 'Ash', active_party: ['p1'] },
          { id: 't2', name: 'Gary', active_party: ['p2'] }
        ],
        loading: false
      };
    }
    return { data: [], loading: false };
  })
}));

// Mock Firebase db
vi.mock('../../firebase/db', () => ({
  getCustomList: vi.fn(() => Promise.resolve([])),
  subscribeToDocument: vi.fn((...args: any[]) => {
    const callback = args[2];
    // Call the callback immediately with a mock session
    callback({
      id: 'room123',
      battle_type: 'WILD',
      active_pokemon_ids: ['p1', 'p2', 'p3'],
      playerTeamIds: ['p1'],
      opponentTeamIds: ['p2', 'p3'],
      customOpponents: [],
      fieldSettings: {
        weather: 'Clear',
        terrain: 'None',
        room: 'None',
        trickRoom: false,
        playerHazards: {},
        opponentHazards: {}
      },
      action_queue: [],
      action_log: [{ time: '10:00', text: 'Battle initiated' }]
    });
    return () => {};
  }),
  updateSession: vi.fn(),
  updatePokemon: vi.fn()
}));

vi.mock('../../utils/pokeApi/moves', () => ({ fetchMoveData: vi.fn(async (name: string) => ({ name, type: 'water', category: 'physical', power: 30, accuracy: 95, target: 'selected-pokemon' })) }));
vi.mock('../../utils/pokeApi/pokemon', () => ({ fetchPokemonData: vi.fn(async () => ({})) }));

// Mock PokemonCombatCard
vi.mock('../../components/organisms/PokemonCombatCard', () => ({
  PokemonCombatCard: ({ combatant, onCatchTriggered, onEnterTargetingMode, selectedLabel }: any) => (
    <div data-testid={`combat-card-${combatant.id}`}>
      <span>{combatant.name} ({combatant.side})</span>
      {selectedLabel && <span>{combatant.name}: {selectedLabel}</span>}
      {combatant.side === 'player' && <button onClick={() => onEnterTargetingMode(combatant.id, 'triple-dive')}>Use Triple Dive</button>}
      {onCatchTriggered && (
        <button onClick={() => onCatchTriggered(combatant)}>Catch Sparky</button>
      )}
    </div>
  )
}));

describe('DMBattlePage Integration', () => {
  it('renders DM battle page layout with session stats and weather selectors', () => {
    render(<DMBattlePage />);
    
    // Check elements
    expect(screen.getByText('Pikachu (player)')).toBeDefined();
    expect(screen.getByText('Charizard (opponent)')).toBeDefined();
    
    // Check custom environment values synced from hook
    expect(screen.getAllByText('Acid Rain').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Magnetic Terrain/).length).toBeGreaterThan(0);
  });

  it('toggles Catch Assistant modal when triggered from combat card', () => {
    render(<DMBattlePage />);
    
    // Check that Catch Assistant modal is not showing first
    expect(screen.queryByRole('heading', { name: /^Catch / })).toBeNull();
    
    // Trigger catch action by clicking the first rendered Catch button
    const catchBtns = screen.getAllByRole('button', { name: /Catch Sparky/i });
    expect(catchBtns.length).toBeGreaterThan(0);
    fireEvent.click(catchBtns[0]);
    
    // CatchAssistantModal title should appear
    expect(screen.getByRole('heading', { name: /^Catch Charizard/ })).toBeDefined();
  });

  it('splits a multi-hit move over the foes with +/- counters and queues the allocation (Magic Missile rule)', async () => {
    render(<DMBattlePage />);
    await act(async () => { fireEvent.click(screen.getByText('Use Triple Dive')); });
    expect(await screen.findByText('0 of 3 hits assigned')).toBeDefined();
    expect(screen.getByText(/Confirm Targets/).closest('button')!.disabled).toBe(true);
    for (const name of ['Charizard', 'Charizard', 'Gengar']) {
      await act(async () => { fireEvent.click(screen.getByLabelText(`One more hit on ${name}`)); });
    }
    expect(screen.getByText('3 of 3 hits assigned')).toBeDefined();
    expect(screen.getByText('Charizard: 2 HITS')).toBeDefined();
    await act(async () => { fireEvent.click(screen.getByText(/Confirm Targets/).closest('button')!); });
    expect(updateSession).toHaveBeenCalledWith('room123', { queued_actions: { p1: { type: 'FIGHT', moveName: 'triple-dive', targetIds: ['p2', 'p3'], hitAllocation: { p2: 2, p3: 1 } } } });
  });

  it("tells the DM when a move's data fails to load instead of using a stand-in move (CLEANUP_PLAN answer 4)", async () => {
    const { fetchMoveData } = await import('../../utils/pokeApi/moves');
    vi.mocked(fetchMoveData).mockRejectedValueOnce(new Error('PokéAPI is down'));
    render(<DMBattlePage />);
    await act(async () => { fireEvent.click(screen.getByText('Use Triple Dive')); });
    const dialog = useDialogStore.getState().dialog;
    expect(dialog?.message).toContain("Couldn't load the data for Triple Dive");
    expect(dialog?.message).toContain('PokéAPI is down');
    expect(screen.queryByText(/Targeting Mode/)).toBeNull();
    await act(async () => { useDialogStore.getState().close(true); });
  });
  it('reloads the combat log from the battle session and saves changes to it (a refresh or hot reload kept nothing)', async () => {
    vi.mocked(updateSession).mockClear();
    render(<DMBattlePage />);
    expect(screen.getByText('Battle initiated')).toBeDefined();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Clear' })); });
    expect(updateSession).toHaveBeenCalledWith('room123', { action_log: [] });
    expect(screen.queryByText('Battle initiated')).toBeNull();
  });
  it('End battle heals the NPC teams (TARGET Decision 15), leaves wild ones and closes the session', async () => {
    vi.mocked(updateSession).mockClear();
    vi.mocked(updatePokemon).mockClear();
    render(<DMBattlePage />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'End battle' })); });
    expect(useDialogStore.getState().dialog?.message).toContain('1 NPC Pokémon will be fully healed');
    await act(async () => { useDialogStore.getState().close(true); });
    // Ash's trainer here has no player category or account, so it counts as an NPC; the wild Pokémon have no trainer
    expect(updatePokemon).toHaveBeenCalledWith('p1', expect.objectContaining({ current_hp: 40, status_conditions: [] }));
    expect(vi.mocked(updatePokemon).mock.calls.map(c => c[0])).toEqual(['p1']);
    expect(updateSession).toHaveBeenCalledWith('room123', { combat_active: false });
  });

  // TARGET Decisions 11, 19: after a won trainer battle the DM pays prize money (Bulbapedia: base × the level of the
  // opponent's last Pokémon); a lost or wild battle just ends
  it('End battle after beating every opposing trainer Pokémon opens the prize money dialog', async () => {
    const db = await import('../../firebase/db');
    const { useFirebaseCollection } = await import('../../hooks/useFirebaseCollection');
    const original = vi.mocked(useFirebaseCollection).getMockImplementation()!;
    vi.mocked(useFirebaseCollection).mockImplementation(((name: string) => {
      const r: any = original(name as any);
      if (name === 'pokemon_instances') return { ...r, data: r.data.map((p: any) => (p.id === 'p2' ? { ...p, owner_id: 't2', current_hp: 0 } : p)) };
      return r;
    }) as any);
    vi.mocked(db.subscribeToDocument).mockImplementation(((_c: string, _id: string, cb: any) => {
      cb({ id: 'room123', campaign_id: 'room123', battle_type: 'TRAINER', active_pokemon_ids: ['p1', 'p2'], playerTeamIds: ['p1'], opponentTeamIds: ['p2'],
        playerTrainerIds: ['t1'], opponentTrainerIds: ['t2'], customOpponents: [], action_log: [] });
      return () => {};
    }) as any);
    render(<DMBattlePage />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'End battle' })); });
    await act(async () => { useDialogStore.getState().close(true); });
    expect(screen.getByTestId('prize-money-dialog')).toBeDefined();
    // Gary's last Pokémon is the Lv 50 Charizard: 100 × 50
    expect((screen.getByLabelText('Total prize') as HTMLInputElement).value).toBe('5000');
    expect((screen.getByLabelText('Ash share') as HTMLInputElement).value).toBe('5000');
    vi.mocked(useFirebaseCollection).mockImplementation(original);
  });
});
