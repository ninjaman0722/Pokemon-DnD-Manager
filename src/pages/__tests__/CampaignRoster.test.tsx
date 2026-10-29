import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import CampaignRoster from '../CampaignRoster';

const mockCampaign: any = { id: 'c1', dm_id: 'dm1', name: 'Kanto run', blacklist: {} };
const mockUser = { uid: 'dm1' };
const mockBans = vi.fn();

vi.mock('../../hooks/useFirebaseSync', () => ({ useFirebaseSync: () => ({ data: mockCampaign, loading: false }) }));
vi.mock('../../store/zustand/useAuthStore', () => ({ useAuthStore: (sel: any) => sel({ user: mockUser }) }));
vi.mock('../../hooks/useTypeOptions', () => ({ useTypeOptions: () => ({ all: ['normal', 'fire'] }) }));
vi.mock('../../firebase/db', () => ({
  getCustomList: vi.fn(async () => []),
  updateCampaignBans: (...args: any[]) => mockBans(...args),
}));

const renderAt = (url: string) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/dm/roster" element={<CampaignRoster />} />
      <Route path="/" element={<div>home page</div>} />
    </Routes>
  </MemoryRouter>
);

beforeEach(() => {
  mockBans.mockReset();
  mockCampaign.blacklist = {};
  mockUser.uid = 'dm1';
});

describe('Campaign Pokémon roster', () => {
  it('shows lines, a page at a time, and searches by name', async () => {
    renderAt('/dm/roster?campaignId=c1');
    const list = screen.getByRole('list', { name: 'Evolution lines' });
    expect(within(list).getByText('Bulbasaur → Ivysaur → Venusaur')).toBeInTheDocument();
    expect(within(list).queryByText(/Mewtwo/)).toBeNull(); // past the first page
    expect(screen.getByRole('button', { name: /Show more/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search Pokémon'), { target: { value: 'mega x' } });
    expect(within(list).getByText('Charizard Mega X')).toBeInTheDocument();
  });

  it('a line toggle bans every species and form in it (blacklist.pokemon.<id>)', async () => {
    renderAt('/dm/roster?campaignId=c1');
    fireEvent.click(screen.getByRole('button', { name: 'Team: Charmander → Charmeleon → Charizard' }));
    await waitFor(() => expect(mockBans).toHaveBeenCalled());
    const [campaignId, kind, rules] = mockBans.mock.calls[0];
    expect([campaignId, kind]).toEqual(['c1', 'pokemon']);
    expect(rules['charizard-mega-x']).toEqual({ teamBlocked: true, wildBlocked: false });
    expect(rules.charmander).toEqual({ teamBlocked: true, wildBlocked: false });
  });

  it('a species toggle inside an expanded line reads and writes that one ban', async () => {
    mockCampaign.blacklist = { pokemon: { 'charizard-mega-x': { teamBlocked: true, wildBlocked: false } } };
    renderAt('/dm/roster?campaignId=c1');
    expect(screen.getByRole('button', { name: 'Team: Charmander → Charmeleon → Charizard' })).toHaveAttribute('aria-pressed', 'mixed');
    fireEvent.click(screen.getByRole('button', { name: 'Expand Charmander → Charmeleon → Charizard' }));
    const team = screen.getByRole('button', { name: 'Team: Charizard Mega X' });
    expect(team).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(team);
    await waitFor(() => expect(mockBans).toHaveBeenCalledWith('c1', 'pokemon', { 'charizard-mega-x': { teamBlocked: false, wildBlocked: false } }));
  });

  it('bulk: Generation 1 legendaries, all off', async () => {
    renderAt('/dm/roster?campaignId=c1');
    fireEvent.change(screen.getByLabelText('Bulk group'), { target: { value: 'gen' } });
    fireEvent.change(screen.getByLabelText('Bulk only'), { target: { value: 'legendary' } });
    fireEvent.click(screen.getByRole('button', { name: 'All off' }));
    await waitFor(() => expect(mockBans).toHaveBeenCalled());
    const rules = mockBans.mock.calls[0][2];
    expect(rules.mewtwo).toEqual({ teamBlocked: true, wildBlocked: true });
    expect(Object.keys(rules)).toEqual(expect.arrayContaining(['articuno', 'zapdos', 'moltres', 'mew', 'mewtwo-mega-x', 'articuno-galar']));
    expect(rules.pikachu).toBeUndefined();
    expect(rules.lugia).toBeUndefined();
  });

  it('after creating a campaign it is a skippable step', async () => {
    renderAt('/dm/roster?campaignId=c1&new=1');
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    expect(await screen.findByText('home page')).toBeInTheDocument();
  });

  it('players cannot edit it', () => {
    mockUser.uid = 'player1';
    renderAt('/dm/roster?campaignId=c1');
    expect(screen.getByText(/Only the campaign's DM/)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Evolution lines' })).toBeNull();
  });
});
