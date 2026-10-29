import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AddPokemonModal from '../AddPokemonModal';
import { fetchPokemonList, fetchPokemonData, fetchNatures } from '../../../../utils/pokeApi/pokemon';
import { getCustomList } from '../../../../firebase/db';

// Bans control visibility, not existence (TARGET Decision 21): DM pickers hide banned species behind "Show hidden".
const mockCampaign: any = { dm_id: 'dm1', blacklist: {} };
const mockUser = { uid: 'dm1' };
vi.mock('../../../../utils/pokeApi/pokemon', () => ({ fetchPokemonList: vi.fn(), fetchPokemonData: vi.fn(), fetchNatures: vi.fn() }));
vi.mock('../../../../utils/pokeApi/moves', () => ({ fetchMoveList: vi.fn() }));
vi.mock('../../../../utils/pokeApi/items', () => ({ fetchItemList: vi.fn() }));
vi.mock('../../../../hooks/useFirebaseSync', () => ({ useFirebaseSync: () => ({ data: mockCampaign }) }));
vi.mock('../../../../store/zustand/useAuthStore', () => ({ useAuthStore: (sel: any) => sel({ user: mockUser }) }));
vi.mock('../../../../firebase/db', () => ({ getCustomList: vi.fn() }));
vi.mock('../../../../utils/pokemonUtils', () => ({ calculateMaxHp: vi.fn(() => 100) }));

const open = (props: Record<string, unknown> = {}) =>
  render(<AddPokemonModal isOpen onClose={vi.fn()} onAdd={vi.fn()} campaignId="c1" {...props} />);

beforeEach(() => {
  vi.clearAllMocks();
  mockUser.uid = 'dm1';
  mockCampaign.blacklist = { pokemon: { 'charizard-mega-x': { teamBlocked: true, wildBlocked: false }, mewtwo: { teamBlocked: false, wildBlocked: true } } };
  (fetchPokemonList as any).mockResolvedValue(['charizard', 'charizard-mega-x', 'mewtwo']);
  (fetchNatures as any).mockResolvedValue([]);
  (getCustomList as any).mockResolvedValue([]);
  (fetchPokemonData as any).mockResolvedValue({ id: 'x', name: 'x', level: 5, base_stats: { hp: 35 }, available_abilities: [], status_conditions: [], _meta: { gender_rate: 4, level_up_moves: [] } });
});

describe('AddPokemonModal: Show hidden', () => {
  it('a team picker hides team-banned species until the DM ticks Show hidden, then they can be picked', async () => {
    open();
    await screen.findByText('Charizard');
    expect(screen.queryByText('Charizard Mega X')).toBeNull();
    expect(screen.getByText('Mewtwo')).toBeInTheDocument(); // wild-banned only
    fireEvent.click(screen.getByLabelText(/Show hidden/));
    const row = screen.getByText('Charizard Mega X').closest('div')!.parentElement!;
    expect(within(row).getByText('Hidden')).toBeInTheDocument();
    const select = within(row).getByRole('button', { name: 'Select Charizard Mega X' });
    expect(select).not.toBeDisabled();
    await act(async () => { fireEvent.click(select); });
    expect(fetchPokemonData).toHaveBeenCalledWith('charizard-mega-x', expect.any(Number), 'c1');
  });

  it('a wild picker hides wild bans, not team bans: a team-banned Mega can be a wild boss', async () => {
    open({ isWild: true });
    await screen.findByText('Charizard Mega X');
    expect(screen.queryByText('Mewtwo')).toBeNull();
    fireEvent.click(screen.getByLabelText(/Show hidden/));
    expect(screen.getByText('Mewtwo')).toBeInTheDocument();
  });

  it('players never get Show hidden and never see banned species', async () => {
    mockUser.uid = 'player1';
    open();
    await screen.findByText('Charizard');
    expect(screen.queryByLabelText(/Show hidden/)).toBeNull();
    expect(screen.queryByText('Charizard Mega X')).toBeNull();
  });
});
