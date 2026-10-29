import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Encounters from '../Encounters';
import { useDialogStore } from '../../store/zustand/useDialogStore';

const mockCampaign: any = { id: 'c1', dm_id: 'dm1', name: 'Kanto run' };
const mockUser = { uid: 'dm1' };
let regions: any[] = [];
let locations: any[] = [];
const { calls, fns } = vi.hoisted(() => {
  const calls: any[] = [];
  const rec = (name: string) => async (...args: any[]) => { calls.push([name, ...args]); return `${name}-id`; };
  const fns = {
    createRegion: rec('createRegion'), updateRegion: rec('updateRegion'), deleteRegion: rec('deleteRegion'),
    createLocation: rec('createLocation'), updateLocation: rec('updateLocation'), deleteLocation: rec('deleteLocation'), reorder: rec('reorder'),
  };
  return { calls, fns };
});

vi.mock('../../hooks/useFirebaseSync', () => ({ useFirebaseSync: () => ({ data: mockCampaign, loading: false }) }));
vi.mock('../../hooks/useFirebaseCollection', () => ({
  useFirebaseCollection: (path: string) => ({ data: path.includes('___skip___') ? [] : path.endsWith('/locations') ? locations : regions, loading: false }),
}));
vi.mock('../../store/zustand/useAuthStore', () => ({ useAuthStore: (sel: any) => sel({ user: mockUser }) }));
vi.mock('../../firebase/encounters', () => fns);
vi.mock('../../firebase/db', () => ({ getCustomList: vi.fn(async () => []), updateTrainer: vi.fn() }));

const renderPage = () => render(
  <MemoryRouter initialEntries={['/dm/encounters?campaignId=c1']}>
    <Routes><Route path="/dm/encounters" element={<Encounters />} /></Routes>
  </MemoryRouter>,
);
const answer = async (value: unknown) => {
  await waitFor(() => expect(useDialogStore.getState().dialog).toBeTruthy());
  const message = (useDialogStore.getState().dialog as any).message;
  await act(async () => { useDialogStore.getState().close(value as any); });
  return message as string;
};

const section = (id: string, name: string, entries: any[] = []) => ({ id, name, habitats: ['Grassland'], levels: { mode: 'fixed', min: 3, max: 6 }, entries });

beforeEach(() => {
  calls.length = 0;
  mockUser.uid = 'dm1';
  mockCampaign.levelling_mode = undefined;
  regions = [{ id: 'r2', name: 'Johto', order: 1 }, { id: 'r1', name: 'Kanto', order: 0 }];
  locations = [{ id: 'l1', name: 'Route 1', order: 0, sections: [section('s1', 'Tall grass', [{ speciesId: 'pidgey' }, { speciesId: 'rattata' }]), section('s2', 'Pond')] }];
});

describe('Encounters page', () => {
  it('lists regions by order, then the first region\'s locations and the first location\'s sections', () => {
    renderPage();
    const names = screen.getAllByRole('button', { name: /^Rename / }).map(b => b.getAttribute('aria-label'));
    expect(names).toEqual(['Rename Kanto', 'Rename Johto', 'Rename Route 1', 'Rename Tall grass', 'Rename Pond']);
    expect(screen.getByText('Locations in Kanto')).toBeInTheDocument();
    expect(screen.getByText('2 sections and 2 Pokémon entries')).toBeInTheDocument();
    expect(screen.getByTestId('bulbapedia-credit')).toHaveTextContent('Bulbapedia');
  });

  it('creates a region, a location and a section (the section defaults to fixed levels outside party-level mode)', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Region$/ }));
    await answer('Test Isles');
    await waitFor(() => expect(calls).toContainEqual(['createRegion', 'c1', 'Test Isles', 2]));
    fireEvent.click(screen.getByRole('button', { name: /Location$/ }));
    await answer('Route 2');
    await waitFor(() => expect(calls.some(c => c[0] === 'createLocation' && c[3] === 'Route 2')).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: /Section$/ }));
    await answer('Cave B2F');
    await waitFor(() => expect(calls.some(c => c[0] === 'updateLocation')).toBe(true));
    const [, , , locId, updates] = calls.find(c => c[0] === 'updateLocation');
    expect(locId).toBe('l1');
    expect(updates.sections).toHaveLength(3);
    expect(updates.sections[2]).toMatchObject({ name: 'Cave B2F', habitats: [], entries: [], levels: { mode: 'fixed', min: 3, max: 6 } });
  });

  it('a new section in party-level mode is relative', async () => {
    mockCampaign.levelling_mode = 'party_level';
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Section$/ }));
    await answer('Grass');
    await waitFor(() => expect(calls.some(c => c[0] === 'updateLocation')).toBe(true));
    expect(calls.find(c => c[0] === 'updateLocation')[4].sections[2].levels).toEqual({ mode: 'relative', min: -5, max: -2 });
  });

  it('renames, reorders and deletes; delete confirms with what it contains', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Rename Kanto' }));
    await answer('Kanto (FRLG)');
    await waitFor(() => expect(calls).toContainEqual(['updateRegion', 'c1', 'r1', { name: 'Kanto (FRLG)' }]));

    fireEvent.click(screen.getByRole('button', { name: 'Move Kanto down' }));
    await waitFor(() => expect(calls).toContainEqual(['reorder', 'c1', ['r2', 'r1']]));
    expect(screen.getByRole('button', { name: 'Move Kanto up' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Move Pond up' }));
    await waitFor(() => expect(calls.some(c => c[0] === 'updateLocation')).toBe(true));
    expect(calls.find(c => c[0] === 'updateLocation')[4].sections.map((s: any) => s.name)).toEqual(['Pond', 'Tall grass']);

    fireEvent.click(screen.getByRole('button', { name: 'Delete Tall grass' }));
    expect(await answer(true)).toBe('Delete section “Tall grass” and its 2 Pokémon entries?');
    fireEvent.click(screen.getByRole('button', { name: 'Delete Route 1' }));
    expect(await answer(false)).toBe('Delete location “Route 1” and its 2 sections and 2 Pokémon entries?');
    expect(calls.some(c => c[0] === 'deleteLocation')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Kanto' }));
    expect(await answer(true)).toBe('Delete region “Kanto” and 1 location (2 sections)?');
    await waitFor(() => expect(calls).toContainEqual(['deleteRegion', 'c1', 'r1']));
  });

  it('Edit opens the section editor; saving writes the section back into its location', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Tall grass' }));
    expect(await screen.findByTestId('section-editor')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Include Rattata'));
    fireEvent.click(screen.getByRole('button', { name: 'Save section' }));
    await waitFor(() => expect(calls.some(c => c[0] === 'updateLocation')).toBe(true));
    const sections = calls.find(c => c[0] === 'updateLocation')[4].sections;
    expect(sections[0].entries).toEqual([{ speciesId: 'pidgey' }]);
    expect(sections[1].name).toBe('Pond');
  });

  it('is DM only', () => {
    mockUser.uid = 'player';
    renderPage();
    expect(screen.getByText('Only this campaign’s DM can see its encounters.')).toBeInTheDocument();
  });
});
