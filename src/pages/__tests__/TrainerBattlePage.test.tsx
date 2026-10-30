import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TrainerBattlePage from '../TrainerBattlePage';
import { updateSession } from '../../firebase/db';

// Mock routing
const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useParams: vi.fn(() => ({ roomId: 'room123' })),
  useSearchParams: vi.fn(() => [new URLSearchParams('?campaignId=camp123'), vi.fn()]),
  useNavigate: vi.fn(() => mockNavigate),
}));

// The campaign's homebrew (useHomebrewSync listens to campaigns/{id}/custom_*): one campaign bag item
const campaignItem = { id: 'trail-mix', name: 'Trail Mix', category: 'medicine', triggers: [{ event: { id: 'on_bag_use' }, conditions: [], actions: [{ id: 'heal', parameters: { target: 'self', heal_type: 'Flat HP', amount: '20' } }] }] };
const synced: string[] = [];
vi.mock('../../firebase/config', () => ({ db: { mock: true } }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: any, ...path: string[]) => ({ path: path.join('/') })),
  onSnapshot: vi.fn((ref: any, cb: any) => {
    synced.push(ref.path);
    if (ref.path === 'campaigns/camp123/custom_items') cb({ docChanges: () => [{ type: 'added', doc: { id: campaignItem.id, data: () => campaignItem } }] });
    return vi.fn();
  })
}));

// Mock Auth Store
vi.mock('../../store/zustand/useAuthStore', () => ({
  useAuthStore: vi.fn((selector) => {
    const state = {
      user: { uid: 'trainer1', displayName: 'Ash', email: 'ash@example.com' }
    };
    return selector(state);
  })
}));

// Mutable mock data
let mockTrainersList = [
  {
    id: 't1',
    user_id: 'trainer1',
    name: 'Ash Ketchum',
    role: 'Trainer',
    active_party: ['p1'],
    money: 1500,
    inventory: {
      'poke-ball': { id: 'poke-ball', name: 'Poke Ball', quantity: 5, category: 'pokeballs' }
    }
  }
];

let mockPokemonInstancesList = [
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
    moveset: ['tackle'],
    learned_moves: ['tackle']
  }
];

let mockSessionData = {
  id: 'room123',
  campaign_id: 'camp123',
  combat_active: true,
  round: 1,
  phase: 'ACTION_SELECTION',
  active_pokemon_ids: ['p1'],
  playerTeamIds: ['p1'],
  opponentTeamIds: [] as string[],
  playerTrainerIds: ['t1'],
  opponentTrainerIds: [] as string[],
  customOpponents: [] as any[],
  turn_order: [
    { id: 'p1', initiative: 90 }
  ],
  field_effects: {
    weather: 'Clear',
    terrain: 'None',
    trickRoom: false
  },
  queued_actions: {} as Record<string, any>
};

// Mock Firebase Collections
vi.mock('../../hooks/useFirebaseCollection', () => ({
  useFirebaseCollection: vi.fn((collectionName) => {
    if (collectionName === 'trainers') {
      return {
        data: mockTrainersList,
        loading: false
      };
    }
    if (collectionName === 'pokemon_instances') {
      return {
        data: mockPokemonInstancesList,
        loading: false
      };
    }
    return { data: [], loading: false };
  })
}));

// Mock Firebase Sync
vi.mock('../../hooks/useFirebaseSync', () => ({
  useFirebaseSync: vi.fn(() => ({
    data: {
      id: 'camp123',
      name: 'Indigo Plateau',
      permissions: { canOrganizeBox: true }
    },
    loading: false
  }))
}));

// Bag & money writes (firebase/bagLog.ts): one logged transaction per change
const commitBagChange = vi.fn(async (_o: any) => 'e1');
vi.mock('../../firebase/bagLog', () => ({ commitBagChange: (o: any) => commitBagChange(o), revertBagEntry: vi.fn(), approveBagEntry: vi.fn(), rejectBagEntry: vi.fn() }));

// Mock DB updates
vi.mock('../../firebase/db', () => ({
  updateTrainer: vi.fn(),
  updatePokemon: vi.fn(),
  updateSession: vi.fn(),
  subscribeToDocument: vi.fn((_coll, _id, cb) => {
    cb(mockSessionData);
    return vi.fn();
  }),
  getCustomList: vi.fn(async () => [])
}));

// Mock sub-components where needed or rely on DOM rendering
vi.mock('../../components/organisms/PCBoxGrid', () => ({
  PCBoxGrid: ({ onTrainerUpdate }: any) => (
    <div data-testid="pc-box-grid">PC Box Grid Component<button onClick={() => onTrainerUpdate({ pc_boxes: [] })}>Move in box</button></div>
  )
}));

describe('TrainerBattlePage Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTrainersList = [
      {
        id: 't1',
        user_id: 'trainer1',
        name: 'Ash Ketchum',
        role: 'Trainer',
        active_party: ['p1'],
        money: 1500,
        inventory: {
          'poke-ball': { id: 'poke-ball', name: 'Poke Ball', quantity: 5, category: 'pokeballs' }
        }
      }
    ];
    mockPokemonInstancesList = [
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
        moveset: ['tackle'],
        learned_moves: ['tackle']
      }
    ];
    mockSessionData = {
      id: 'room123',
      campaign_id: 'camp123',
      combat_active: true,
      round: 1,
      phase: 'ACTION_SELECTION',
      active_pokemon_ids: ['p1'],
      playerTeamIds: ['p1'],
      opponentTeamIds: [],
      playerTrainerIds: ['t1'],
      opponentTrainerIds: [],
      customOpponents: [],
      turn_order: [
        { id: 'p1', initiative: 90 }
      ],
      field_effects: {
        weather: 'Clear',
        terrain: 'None',
        trickRoom: false
      },
      queued_actions: {}
    };
  });

  it('renders trainer battle page and displays active party by default', () => {
    render(<TrainerBattlePage />);
    
    // Check campaign name in header
    expect(screen.getByText('Indigo Plateau')).toBeDefined();
    
    // Check LIVE BATTLE tag
    expect(screen.getByText(/Live battle/)).toBeDefined();
    
    // Click Party Tab to view active party
    fireEvent.click(screen.getByRole('button', { name: /Party/i }));

    // Check active party display
    expect(screen.getByText('Sparky')).toBeDefined();
    expect(screen.getByText('Lv 25')).toBeDefined();
  });

  it('allows tab switching between Party, Bag, PC Box, and Trainer Profile', () => {
    render(<TrainerBattlePage />);
    
    // Click Bag Tab
    fireEvent.click(screen.getByRole('button', { name: /Bag/i }));
    expect(screen.getByText('Poke Ball')).toBeDefined();
    
    // Click PC Box Tab
    fireEvent.click(screen.getByRole('button', { name: /PC Box/i }));
    expect(screen.getByTestId('pc-box-grid')).toBeDefined();
    
    // Click Trainer Profile Tab
    fireEvent.click(screen.getByRole('button', { name: /Trainer/i }));
    expect(screen.getByText('Ash Ketchum')).toBeDefined();
    expect(screen.getByText('₽ 1,500')).toBeDefined();
  });

  it('a player still sees their PC when the DM turned box organisation off, view-only (firestore.rules: no pc_boxes write then)', async () => {
    const { useFirebaseSync } = await import('../../hooks/useFirebaseSync');
    const { updateTrainer } = await import('../../firebase/db');
    const { useDialogStore } = await import('../../store/zustand/useDialogStore');
    (useFirebaseSync as any).mockReturnValue({ data: { id: 'camp123', name: 'Indigo Plateau', permissions: { canOrganizeBox: false } }, loading: false });
    render(<TrainerBattlePage />);
    fireEvent.click(screen.getByRole('button', { name: /PC Box/i }));
    expect(screen.getByTestId('pc-box-grid')).toBeDefined();
    expect(screen.getByText(/View only/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Move in box' }));
    await vi.waitFor(() => expect(useDialogStore.getState().dialog).toBeTruthy());
    expect(updateTrainer).not.toHaveBeenCalled();
    useDialogStore.getState().close(undefined as any);
    (useFirebaseSync as any).mockReturnValue({ data: { id: 'camp123', name: 'Indigo Plateau', permissions: { canOrganizeBox: true } }, loading: false });
  });

  it('the Trainer tab shows ability scores; Edit only while the campaign lets players edit them (CONVERSION_DRAFT §1)', async () => {
    const { useFirebaseSync } = await import('../../hooks/useFirebaseSync');
    render(<TrainerBattlePage />);
    fireEvent.click(screen.getByRole('button', { name: /Trainer/i }));
    expect(screen.getByRole('group', { name: 'Strength 10, modifier +0' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Edit ability scores' })).toBeDefined();
    cleanup();
    (useFirebaseSync as any).mockReturnValue({ data: { id: 'camp123', name: 'Indigo Plateau', players_edit_ability_scores: false }, loading: false });
    render(<TrainerBattlePage />);
    fireEvent.click(screen.getByRole('button', { name: /Trainer/i }));
    expect(screen.queryByRole('button', { name: 'Edit ability scores' })).toBeNull();
    expect(screen.getByText('Your DM sets these.')).toBeDefined();
    (useFirebaseSync as any).mockReturnValue({ data: { id: 'camp123', name: 'Indigo Plateau', permissions: { canOrganizeBox: true } }, loading: false });
  });

  it('the Areas button shows only while the campaign has the player area map on (encounters phase 7)', async () => {
    const { useFirebaseSync } = await import('../../hooks/useFirebaseSync');
    render(<TrainerBattlePage />);
    expect(screen.queryByRole('button', { name: 'Open Areas' })).toBeNull();
    cleanup();
    (useFirebaseSync as any).mockReturnValue({ data: { id: 'camp123', name: 'Indigo Plateau', permissions: { canOrganizeBox: true }, player_area_map: true }, loading: false });
    render(<TrainerBattlePage />);
    expect(screen.getByRole('button', { name: 'Open Areas' })).toBeDefined();
    (useFirebaseSync as any).mockReturnValue({ data: { id: 'camp123', name: 'Indigo Plateau', permissions: { canOrganizeBox: true } }, loading: false });
  });

  it("loads the campaign's homebrew, so a campaign bag item shows in the player's Bag (GAPS A5)", () => {
    const inventory = mockTrainersList[0].inventory as Record<string, any>;
    inventory['trail-mix'] = { id: 'trail-mix', name: 'Trail Mix', quantity: 2, category: 'medicine' };
    const { unmount } = render(<TrainerBattlePage />);
    expect(synced).toContain('campaigns/camp123/custom_items');
    fireEvent.click(screen.getByTestId('combatant-card-p1'));
    fireEvent.click(screen.getByRole('tab', { name: 'Bag' }));
    expect(screen.getByText(/Trail Mix/)).toBeInTheDocument();
    unmount();
    delete inventory['trail-mix'];
  });

  it('synchronizes the Run action across all active Pokémon of a player', () => {
    // Set up double battle with Pikachu (p1) and Charizard (p2)
    mockTrainersList[0].active_party = ['p1', 'p2'];
    mockPokemonInstancesList.push({
      id: 'p2',
      owner_id: 't1',
      name: 'Charizard',
      nickname: 'Zard',
      level: 36,
      current_hp: 120,
      max_hp: 120,
      types: ['fire', 'flying'],
      is_shiny: false,
      status_conditions: [],
      base_stats: { hp: 78, attack: 84, defense: 78, 'special-attack': 109, 'special-defense': 85, speed: 100 },
      moveset: ['tackle'],
      learned_moves: ['tackle']
    });
    mockSessionData.active_pokemon_ids = ['p1', 'p2'];
    mockSessionData.playerTeamIds = ['p1', 'p2'];
    mockSessionData.turn_order = [
      { id: 'p1', initiative: 90 },
      { id: 'p2', initiative: 100 }
    ];

    render(<TrainerBattlePage />);

    // Click on Pikachu to open Command Modal
    fireEvent.click(screen.getByTestId('combatant-card-p1'));

    // Open Run tab
    fireEvent.click(screen.getByRole('tab', { name: 'Run' }));

    // Click Flee
    fireEvent.click(screen.getByRole('button', { name: /Confirm Flee/i }));

    // Verify updateSession called to set RUN on both p1 and p2
    expect(updateSession).toHaveBeenCalledWith('room123', {
      queued_actions: {
        p1: { type: 'RUN' },
        p2: { type: 'RUN' }
      }
    });
  });

  it('cancels the Run action across all active Pokémon when cancelled on one', () => {
    // Set up double battle where both p1 and p2 are currently running
    mockTrainersList[0].active_party = ['p1', 'p2'];
    mockPokemonInstancesList.push({
      id: 'p2',
      owner_id: 't1',
      name: 'Charizard',
      nickname: 'Zard',
      level: 36,
      current_hp: 120,
      max_hp: 120,
      types: ['fire', 'flying'],
      is_shiny: false,
      status_conditions: [],
      base_stats: { hp: 78, attack: 84, defense: 78, 'special-attack': 109, 'special-defense': 85, speed: 100 },
      moveset: ['tackle'],
      learned_moves: ['tackle']
    });
    mockSessionData.active_pokemon_ids = ['p1', 'p2'];
    mockSessionData.playerTeamIds = ['p1', 'p2'];
    mockSessionData.turn_order = [
      { id: 'p1', initiative: 90 },
      { id: 'p2', initiative: 100 }
    ];
    mockSessionData.queued_actions = {
      p1: { type: 'RUN' },
      p2: { type: 'RUN' }
    };

    render(<TrainerBattlePage />);

    // Open command modal for Pikachu
    fireEvent.click(screen.getByTestId('combatant-card-p1'));

    // We should see "Action Ready" banner in the modal
    expect(screen.getByText('Queued')).toBeDefined();

    // Click Cancel button in the modal
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    // Verify updateSession called to delete RUN for both p1 and p2
    expect(updateSession).toHaveBeenCalledWith('room123', {
      queued_actions: {}
    });
  });

  // TARGET Decisions 11, 19: the player's Bag follows the campaign's Bag & money mode
  it('Bag tab: Open mode lets the player change money (logged); DM-only mode is view only', async () => {
    const { useFirebaseSync } = await import('../../hooks/useFirebaseSync');
    const { useParams } = await import('react-router-dom');
    (useParams as any).mockReturnValue({});
    commitBagChange.mockClear();
    render(<TrainerBattlePage />);
    fireEvent.click(screen.getByRole('button', { name: /Bag/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Add ₽100' }));
    await vi.waitFor(() => expect(commitBagChange).toHaveBeenCalled());
    expect(commitBagChange.mock.calls[0][0]).toMatchObject({ status: 'applied', actor: { uid: 'trainer1', role: 'player' }, changes: [{ trainerId: 't1', delta: { money: 100 } }] });
    expect(screen.getByPlaceholderText('Search database to add item...')).toBeDefined();
    cleanup();

    (useFirebaseSync as any).mockReturnValue({ data: { id: 'camp123', name: 'Indigo Plateau', bag_mode: 'dm_only' }, loading: false });
    render(<TrainerBattlePage />);
    fireEvent.click(screen.getByRole('button', { name: /Bag/i }));
    expect(screen.getByText('Your DM manages money.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Add ₽100' })).toBeNull();
    expect(screen.queryByPlaceholderText('Search database to add item...')).toBeNull();
    expect(screen.queryByRole('spinbutton', { name: /quantity/i })).toBeNull();
    (useFirebaseSync as any).mockReturnValue({ data: { id: 'camp123', name: 'Indigo Plateau', permissions: { canOrganizeBox: true } }, loading: false });
    (useParams as any).mockReturnValue({ roomId: 'room123' });
  });
});
