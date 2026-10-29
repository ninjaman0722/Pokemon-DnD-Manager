import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import BattleSetup from '../BattleSetup';

// Mock routing
const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useParams: vi.fn(() => ({ roomId: 'room123' })),
  useNavigate: vi.fn(() => mockNavigate),
  useLocation: vi.fn(() => ({ pathname: '/dm/setup/room123', state: null })),
}));

// Mock Auth Store
vi.mock('../../store/zustand/useAuthStore', () => ({
  useAuthStore: vi.fn((selector) => {
    const state = {
      user: { uid: 'dm123', displayName: 'DM Ash', email: 'dm@example.com' }
    };
    return selector(state);
  })
}));

// Mock Firebase hook
vi.mock('../../hooks/useFirebaseCollection', () => ({
  useFirebaseCollection: vi.fn((collectionName) => {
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

// Mock db operations
vi.mock('../../firebase/db', () => ({
  createSession: vi.fn(),
  updateSession: vi.fn()
}));

// Mock Step components to keep validation fast
vi.mock('../../components/organisms/BattleSetup/Step1Settings', () => ({
  default: ({ playerTrainerIds, setPlayerTrainerIds, opponentTrainerIds, setOpponentTrainerIds }: any) => (
    <div data-testid="step-1">
      <span>Step 1: Settings</span>
      <button onClick={() => {
        setPlayerTrainerIds(['t1']);
        setOpponentTrainerIds(['t2']);
      }}>Select Teams</button>
      <div>Selected Player: {playerTrainerIds.join(', ')}</div>
      <div>Selected Opponent: {opponentTrainerIds.join(', ')}</div>
    </div>
  )
}));
vi.mock('../../components/organisms/BattleSetup/Step2PlayerTeam', () => ({
  default: () => <div data-testid="step-2">Step 2: Player Team</div>
}));
vi.mock('../../components/organisms/BattleSetup/Step3OpponentTeam', () => ({
  default: () => <div data-testid="step-3">Step 3: Opponent Team</div>
}));
vi.mock('../../components/organisms/BattleSetup/Step4Review', () => ({
  default: () => <div data-testid="step-4">Step 4: Review</div>
}));

describe('BattleSetup Integration', () => {
  it('renders BattleSetup wizard and mounts Step 1 Settings by default', () => {
    render(<BattleSetup />);
    
    // Check main title
    expect(screen.getByText('Encounter setup')).toBeDefined();
    expect(screen.getByTestId('step-1')).toBeDefined();
  });

  it('allows selected player trainers and steps progression', async () => {
    render(<BattleSetup />);
    
    // Select teams (Player & Opponent) to enable Next button
    fireEvent.click(screen.getByRole('button', { name: /Select Teams/i }));
    expect(screen.getByText('Selected Player: t1')).toBeDefined();
    expect(screen.getByText('Selected Opponent: t2')).toBeDefined();

    // Click Next Step
    const nextBtn = screen.getByRole('button', { name: /Next Step/i });
    fireEvent.click(nextBtn);

    // Verify Step 2 is now mounted
    expect(screen.getByTestId('step-2')).toBeDefined();
  });
});
