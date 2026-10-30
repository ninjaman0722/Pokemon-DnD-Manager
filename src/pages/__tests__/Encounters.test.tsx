import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Encounters from '../Encounters';
import { useDialogStore } from '../../store/zustand/useDialogStore';

const mockCampaign: any = { id: 'c1', dm_id: 'dm1', name: 'Kanto run' };
const mockUser = { uid: 'dm1' };
let regions: any[] = [];
let locations: any[] = [];
let templates: any[] = [];
let areaDocs: any[] = [];
const trainers = [{ id: 'tAsh', user_id: 'alice', categoryId: 'default' }, { id: 'tNpc', categoryId: 'rivals' }, { id: 'tSeen', user_id: 'bob', discovered: { pidgey: true } }];
const { calls, fns } = vi.hoisted(() => {
  const calls: any[] = [];
  const rec = (name: string) => async (...args: any[]) => { calls.push([name, ...args]); return `${name}-id`; };
  const fns = {
    createRegion: rec('createRegion'), updateRegion: rec('updateRegion'), deleteRegion: rec('deleteRegion'),
    createLocation: rec('createLocation'), updateLocation: rec('updateLocation'), deleteLocation: rec('deleteLocation'), reorder: rec('reorder'), createRegionWithLocations: rec('createRegionWithLocations'),
  };
  return { calls, fns };
});

vi.mock('../../hooks/useFirebaseSync', () => ({ useFirebaseSync: () => ({ data: mockCampaign, loading: false }) }));
vi.mock('../../hooks/useFirebaseCollection', () => ({
  useFirebaseCollection: (path: string) => ({ data: path === 'trainers' ? trainers : path.startsWith('users/') ? templates : path.endsWith('/area_map') ? areaDocs : path.includes('___skip___') ? [] : path.endsWith('/locations') ? locations : regions, loading: false }),
}));
vi.mock('../../store/zustand/useAuthStore', () => ({ useAuthStore: (sel: any) => sel({ user: mockUser }) }));
vi.mock('../../firebase/encounters', () => fns);
vi.mock('../../firebase/areaMap', () => ({
  areaMapPath: (cid: string) => `campaigns/${cid}/area_map`,
  setAreaVisited: (...args: any[]) => { calls.push(['setAreaVisited', ...args]); return Promise.resolve(); },
  recordAreaSeen: (...args: any[]) => { calls.push(['recordAreaSeen', ...args]); return Promise.resolve(); },
}));
vi.mock('../../firebase/regionTemplates', () => ({
  templatesPath: (uid: string) => `users/${uid}/region_templates`,
  saveRegionTemplate: (...args: any[]) => { calls.push(['saveRegionTemplate', ...args]); return Promise.resolve('t-new'); },
  startFromTemplate: (...args: any[]) => { calls.push(['startFromTemplate', ...args]); return Promise.resolve('r-new'); },
  deleteRegionTemplate: (...args: any[]) => { calls.push(['deleteRegionTemplate', ...args]); return Promise.resolve(); },
}));
vi.mock('../../hooks/useWeatherOptions', () => ({ useWeatherOptions: () => [{ value: 'rain', label: 'Rain' }] }));
vi.mock('../../firebase/db', () => ({ getCustomList: vi.fn(async () => []), updateCampaign: (...args: any[]) => { calls.push(['updateCampaign', ...args]); return Promise.resolve(); }, updateTrainer: (...args: any[]) => { calls.push(['updateTrainer', ...args]); return Promise.resolve(); } }));

const SetupProbe = () => <div data-testid="setup">{JSON.stringify(useLocation().state)}</div>;
const renderPage = () => render(
  <MemoryRouter initialEntries={['/dm/encounters?campaignId=c1']}>
    <Routes>
      <Route path="/dm/encounters" element={<Encounters />} />
      <Route path="/dm/setup/:roomId" element={<SetupProbe />} />
    </Routes>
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
    expect(screen.getByText('2 sections · 2 Pokémon')).toBeInTheDocument();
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

  it('Edit opens the section editor; Remove and Add change only the pool; saving writes the section back into its location', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Tall grass' }));
    expect(await screen.findByTestId('section-editor')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Rattata' }));
    fireEvent.change(screen.getByPlaceholderText('Search by name'), { target: { value: 'spearow' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Spearow' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save section' }));
    await waitFor(() => expect(calls.some(c => c[0] === 'updateLocation')).toBe(true));
    const sections = calls.find(c => c[0] === 'updateLocation')[4].sections;
    expect(sections[0].entries).toEqual([{ speciesId: 'spearow' }, { speciesId: 'pidgey' }]);
    expect(sections[0].habitats).toEqual(['Grassland']);
    expect(sections[1].name).toBe('Pond');
  });

  it('Encounter → pick the rolled row → Start battle: the party discovers it and Battle Setup gets the wild opponent', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Encounter in Tall grass' }));
    expect(screen.getByTestId('encounter-table')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('row', { name: /Pidgey/ }));
    fireEvent.click(screen.getByRole('button', { name: /Start battle/ }));
    expect(await screen.findByTestId('setup')).toHaveTextContent('{"wildOpponent":{"speciesId":"pidgey","level":3,"shiny":false,"area":{"regionId":"r1","regionName":"Kanto","locationId":"l1","locationName":"Route 1","order":0}}}');
    expect(calls.filter(c => c[0] === 'updateTrainer')).toEqual([['updateTrainer', 'tAsh', { 'discovered.pidgey': true }]]);
  });

  it('a section with no entries has no Encounter', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Encounter in Pond' })).toBeDisabled();
  });

  it('is DM only', () => {
    mockUser.uid = 'player';
    renderPage();
    expect(screen.getByText('Only this campaign’s DM can see its encounters.')).toBeInTheDocument();
  });

  it('Import region builds a region from the picked game\'s built-in Bulbapedia tables', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Import region/ }));
    fireEvent.change(screen.getByLabelText('Game'), { target: { value: 'platinum' } });
    fireEvent.click(screen.getByRole('button', { name: /Import Sinnoh/ }));
    await waitFor(() => expect(calls.some(c => c[0] === 'createRegionWithLocations')).toBe(true));
    const [, cid, name, order, locs, extra] = calls.find(c => c[0] === 'createRegionWithLocations');
    expect([cid, name, order, extra]).toEqual(['c1', 'Sinnoh (Platinum)', 2, { source: { game: 'platinum' } }]);
    const r201 = locs.find((l: any) => l.name === 'Sinnoh Route 201');
    expect(r201.sections[0]).toMatchObject({ name: 'Grass', method: 'walk', levels: { mode: 'fixed', min: 2, max: 4 } });
  });

  it('Save as template stores the region under the DM\'s account; Start from template copies one into this campaign', async () => {
    templates = [{ id: 't1', name: 'Isles', locations: [{ name: 'Route 1', order: 0, sections: [] }] }];
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Save Kanto as template' }));
    await answer('Kanto starter');
    await waitFor(() => expect(calls.find(c => c[0] === 'saveRegionTemplate')).toEqual(['saveRegionTemplate', 'dm1', 'c1', 'r1', 'Kanto starter']));
    await answer(undefined);
    fireEvent.click(screen.getByRole('button', { name: /Start from template/ }));
    expect(screen.getByText('1 location · 0 sections')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start from Isles' }));
    await waitFor(() => expect(calls.find(c => c[0] === 'startFromTemplate')).toEqual(['startFromTemplate', 'c1', templates[0], 2]));
    templates = [];
  });

  it('area map: the DM marks a location visited; Start battle marks it visited and records the species seen there', async () => {
    areaDocs = [];
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Route 1 visited by the party' }));
    await waitFor(() => expect(calls.find(c => c[0] === 'setAreaVisited')).toEqual(['setAreaVisited', 'c1', { regionId: 'r1', regionName: 'Kanto', locationId: 'l1', locationName: 'Route 1', order: 0 }, true]));
    fireEvent.click(screen.getByRole('button', { name: 'Encounter in Tall grass' }));
    fireEvent.click(screen.getByRole('row', { name: /Pidgey/ }));
    fireEvent.click(screen.getByRole('button', { name: /Start battle/ }));
    await waitFor(() => expect(calls.find(c => c[0] === 'recordAreaSeen')).toEqual(['recordAreaSeen', 'c1', expect.objectContaining({ locationId: 'l1' }), 'pidgey']));
  });

  it('area map: a visited location shows pressed; clicking unmarks it', async () => {
    areaDocs = [{ id: 'l1', visited: true }];
    renderPage();
    const b = screen.getByRole('button', { name: 'Route 1 visited by the party' });
    expect(b).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(b);
    await waitFor(() => expect(calls.find(c => c[0] === 'setAreaVisited')?.[3]).toBe(false));
    areaDocs = [];
  });
});
