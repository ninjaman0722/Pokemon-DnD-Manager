import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import JoinCampaign from '../JoinCampaign';

const mockJoinCampaign = vi.fn();
vi.mock('../../firebase/db', () => ({
  joinCampaign: (...args: unknown[]) => mockJoinCampaign(...args),
}));

let mockSync: { data: any; loading: boolean; error: any } = { data: null, loading: false, error: null };
const mockUseFirebaseSync = vi.fn((_col: string, _id: string) => mockSync);
vi.mock('../../hooks/useFirebaseSync', () => ({
  useFirebaseSync: (col: string, id: string) => mockUseFirebaseSync(col, id),
}));

const mockUser = { uid: 'player1', displayName: 'misty', email: 'misty@example.com' };
vi.mock('../../store/zustand/useAuthStore', () => ({
  useAuthStore: vi.fn((selector: any) => selector({ user: mockUser })),
}));

const campaign = (over: Record<string, unknown> = {}) => ({
  id: 'camp123', name: 'QA Kanto Run', dm_id: 'dm1', player_ids: ['other'], ...over,
});

const Where = () => {
  const loc = useLocation();
  return <div data-testid="where">{loc.pathname + loc.search}</div>;
};

const renderAt = (id = 'camp123') =>
  render(
    <MemoryRouter initialEntries={[`/join/${id}`]}>
      <Routes>
        <Route path="/join/:campaignId" element={<JoinCampaign />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );

describe('JoinCampaign (/join/:campaignId)', () => {
  beforeEach(() => {
    mockJoinCampaign.mockReset().mockResolvedValue(undefined);
    mockUseFirebaseSync.mockClear();
  });

  it('new player: shows the campaign and Join / Not now, and does not join on its own', () => {
    mockSync = { data: campaign(), loading: false, error: null };
    renderAt();
    expect(mockUseFirebaseSync).toHaveBeenCalledWith('campaigns', 'camp123');
    expect(screen.getByText('QA Kanto Run')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /join campaign/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /not now/i })).toBeInTheDocument();
    expect(mockJoinCampaign).not.toHaveBeenCalled();
  });

  it('Join calls joinCampaign with the campaign id and uid, then opens the character sheet', async () => {
    mockSync = { data: campaign(), loading: false, error: null };
    renderAt();
    fireEvent.click(screen.getByRole('button', { name: /join campaign/i }));
    await waitFor(() => expect(mockJoinCampaign).toHaveBeenCalledWith('camp123', 'player1'));
    expect(await screen.findByTestId('where')).toHaveTextContent('/trainer/manager?campaignId=camp123');
  });

  it('Not now goes home without joining', () => {
    mockSync = { data: campaign(), loading: false, error: null };
    renderAt();
    fireEvent.click(screen.getByRole('button', { name: /not now/i }));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
    expect(mockJoinCampaign).not.toHaveBeenCalled();
  });

  it('member: says already in the campaign and opens the character sheet', () => {
    mockSync = { data: campaign({ player_ids: ['player1'] }), loading: false, error: null };
    renderAt();
    expect(screen.getByText(/you're already in this campaign/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /join campaign/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /open character sheet/i }));
    expect(screen.getByTestId('where')).toHaveTextContent('/trainer/manager?campaignId=camp123');
  });

  it('DM: says this is your campaign and opens the DM view', () => {
    mockSync = { data: campaign({ dm_id: 'player1' }), loading: false, error: null };
    renderAt();
    expect(screen.getByText(/this is your campaign/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /join campaign/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /open campaign/i }));
    expect(screen.getByTestId('where')).toHaveTextContent('/dm/manager?campaignId=camp123');
  });

  it('missing campaign: shows an error and a link home', () => {
    mockSync = { data: null, loading: false, error: new Error('No such document') };
    renderAt('bogus');
    expect(screen.getByText(/campaign not found/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /join campaign/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /back to campaigns/i }));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
  });

  it('an id with a slash is treated as missing without querying Firestore', () => {
    mockSync = { data: null, loading: true, error: null };
    renderAt('a%2Fb');
    expect(mockUseFirebaseSync).toHaveBeenCalledWith('campaigns', '');
    expect(screen.getByText(/campaign not found/i)).toBeInTheDocument();
  });
});
