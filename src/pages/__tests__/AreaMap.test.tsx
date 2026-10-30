import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AreaMap from '../AreaMap';

const state = vi.hoisted(() => ({ campaign: {} as any, docs: [] as any[], calls: [] as any[] }));
vi.mock('../../hooks/useFirebaseSync', () => ({ useFirebaseSync: () => ({ data: state.campaign, loading: false }) }));
vi.mock('../../hooks/useFirebaseCollection', () => ({
  useFirebaseCollection: (path: string, _o: unknown, where: unknown) => { state.calls.push([path, where]); return { data: state.docs, loading: false }; },
}));

const renderPage = () => render(<MemoryRouter initialEntries={['/trainer/c1/areas']}><Routes><Route path="/trainer/:roomId/areas" element={<AreaMap />} /></Routes></MemoryRouter>);

beforeEach(() => { state.calls.length = 0; state.docs = []; });

describe('AreaMap (player Areas view, phase 7)', () => {
  it('off by default: says so and shows no area docs, even ones a listener still holds', () => {
    state.campaign = { id: 'c1' };
    state.docs = [{ id: 'l1', region_name: 'Kanto', location_name: 'Route 1', visited: true, seen: { pidgey: true } }];
    renderPage();
    expect(screen.getByText(/hasn't turned on the area map/)).toBeInTheDocument();
    expect(state.calls.some(([p]) => p.endsWith('/area_map'))).toBe(false);
    expect(screen.queryByText('Route 1')).toBeNull();
  });

  it('on: lists visited locations with only the Pokémon seen or caught there, querying visited == true', () => {
    state.campaign = { id: 'c1', player_area_map: true };
    state.docs = [
      { id: 'l1', region_name: 'Kanto', location_name: 'Route 1', order: 0, visited: true, seen: { pidgey: true, rattata: true }, caught: { rattata: true } },
      { id: 'l2', region_name: 'Kanto', location_name: 'Viridian Forest', order: 1, visited: true },
    ];
    renderPage();
    expect(state.calls).toContainEqual(['campaigns/c1/area_map', { field: 'visited', operator: '==', value: true }]);
    const r1 = screen.getByRole('region', { name: 'Route 1' });
    expect(within(r1).getAllByRole('listitem').map(li => li.textContent)).toEqual(['RattataCaught', 'Pidgey']);
    expect(within(screen.getByRole('region', { name: 'Viridian Forest' })).getByText('None found yet.')).toBeInTheDocument();
  });
});
