import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import DMBattlePage from '../DMBattlePage';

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
  subscribeToDocument: vi.fn((...args: any[]) => {
    const callback = args[2];
    // Call the callback immediately with a mock session
    callback({
      id: 'room123',
      battle_type: 'WILD',
      active_pokemon_ids: ['p1', 'p2'],
      playerTeamIds: ['p1'],
      opponentTeamIds: ['p2'],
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

// Mock PokemonCombatCard
vi.mock('../../components/organisms/PokemonCombatCard', () => ({
  PokemonCombatCard: ({ combatant, onCatchTriggered }: any) => (
    <div data-testid={`combat-card-${combatant.id}`}>
      <span>{combatant.name} ({combatant.side})</span>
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
    expect(screen.queryByText(/Catching Assistant/)).toBeNull();
    
    // Trigger catch action by clicking the first rendered Catch button
    const catchBtns = screen.getAllByRole('button', { name: /Catch Sparky/i });
    expect(catchBtns.length).toBeGreaterThan(0);
    fireEvent.click(catchBtns[0]);
    
    // CatchAssistantModal title should appear
    expect(screen.getByText(/Catching Assistant/)).toBeDefined();
  });
});
