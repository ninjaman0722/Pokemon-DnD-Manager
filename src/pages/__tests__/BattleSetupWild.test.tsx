import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import BattleSetup from '../BattleSetup';

// Encounters' 'Start battle' opens Battle Setup with router state { wildOpponent } (DESIGN.md §4)
vi.mock('react-router-dom', () => ({
  useParams: () => ({ roomId: 'c1' }),
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/dm/setup/c1', state: { wildOpponent: { speciesId: 'pidgey', level: 17, shiny: true } } }),
}));
vi.mock('../../store/zustand/useAuthStore', () => ({ useAuthStore: (sel: any) => sel({ user: { uid: 'dm' } }) }));
vi.mock('../../hooks/useFirebaseCollection', () => ({
  useFirebaseCollection: (name: string) => ({
    data: name === 'trainers' ? [{ id: 'tAsh', name: 'Ash', categoryId: 'default', role: 'Player' }, { id: 'tRival', name: 'Gary', categoryId: 'rivals', role: 'Rival' }] : [],
    loading: false,
  }),
}));
vi.mock('../../firebase/db', () => ({ createSession: vi.fn(), updateSession: vi.fn(), updatePokemon: vi.fn() }));
const built = vi.hoisted(() => vi.fn(async (speciesId: string, level: number, campaignId: string, shiny: boolean) =>
  ({ id: 'w1', species_id: speciesId, name: speciesId, level, campaign: campaignId, is_shiny: shiny, owner_id: 'wild' })));
vi.mock('../../utils/wildPokemon', () => ({ createWildPokemon: built }));
vi.mock('../../components/organisms/BattleSetup/Step1Settings', () => ({
  default: ({ battleType, playerTrainerIds }: any) => <div data-testid="step-1">{battleType} players: {playerTrainerIds.join(',')}</div>,
}));
vi.mock('../../components/organisms/BattleSetup/Step2PlayerTeam', () => ({ default: () => null }));
vi.mock('../../components/organisms/BattleSetup/Step3OpponentTeam', () => ({ default: () => null }));
vi.mock('../../components/organisms/BattleSetup/Step4Review', () => ({
  default: ({ customOpponents }: any) => <div data-testid="review">{customOpponents.map((p: any) => `${p.species_id} ${p.level} ${p.is_shiny}`).join(';')}</div>,
}));

describe('Battle Setup from an encounter', () => {
  it('starts as a wild battle with the party selected and the wild opponent built through the shared builder', async () => {
    render(<BattleSetup />);
    await waitFor(() => expect(screen.getByTestId('step-1')).toHaveTextContent('WILD players: tAsh'));
    await waitFor(() => expect(built).toHaveBeenCalledTimes(1));
    expect(built).toHaveBeenCalledWith('pidgey', 17, 'c1', true);
  });
});
