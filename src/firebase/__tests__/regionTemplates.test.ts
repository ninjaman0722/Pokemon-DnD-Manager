import { describe, it, expect, vi, beforeEach } from 'vitest';

const { writes } = vi.hoisted(() => ({ writes: [] as any[] }));
vi.mock('../config', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  doc: (a: any, ...path: string[]) => ({ path: path.length ? [a.path, ...path].filter(Boolean).join('/') : `${a.path}/auto${writes.length}`, id: path.at(-1) || `auto${writes.length}` }),
  setDoc: async (ref: any, data: any) => { writes.push(['set', ref.path, data]); },
  deleteDoc: async (ref: any) => { writes.push(['delete', ref.path]); },
  updateDoc: async () => {},
  getDocs: async (col: any) => ({ docs: col.path.endsWith('/locations') ? [
    { id: 'l2', data: () => ({ name: 'Cave', order: 1, sections: [{ id: 's2', name: 'B1F', habitats: [], levels: { mode: 'fixed', min: 5, max: 9 }, entries: [{ speciesId: 'zubat' }] }] }) },
    { id: 'l1', data: () => ({ name: 'Route 1', order: 0, sections: [{ id: 's1', name: 'Grass', habitats: ['Grassland'], levels: { mode: 'fixed', min: 2, max: 4 }, entries: [{ speciesId: 'pidgey', weight: 50, conditions: { time: ['day'] } }] }] }) },
  ] : [] }),
  writeBatch: () => { const ops: any[] = []; return { set: (ref: any, data: any) => ops.push(['set', ref.path, data]), delete: () => {}, update: () => {}, commit: async () => { writes.push(...ops); } }; },
}));

import { saveRegionTemplate, startFromTemplate, templateOf } from '../regionTemplates';

beforeEach(() => { writes.length = 0; });

describe('region templates (phase 6)', () => {
  it('Save region as template copies the region\'s locations (in order) and sections under the DM\'s account', async () => {
    await saveRegionTemplate('dm1', 'c1', 'r1', 'Isles');
    const [op, path, data] = writes[0];
    expect(op).toBe('set');
    expect(path).toMatch(/^users\/dm1\/region_templates\//);
    expect(data.name).toBe('Isles');
    expect(data.locations.map((l: any) => [l.name, l.order, l.sections[0].name])).toEqual([['Route 1', 0, 'Grass'], ['Cave', 1, 'B1F']]);
    expect(data.locations[0].sections[0].entries).toEqual([{ speciesId: 'pidgey', weight: 50, conditions: { time: ['day'] } }]);
  });

  it('Start from template copies it into the campaign as a new region with its locations', async () => {
    const t = { id: 't1', ...templateOf('Isles', [{ id: 'x', name: 'Route 1', order: 0, sections: [] }, { id: 'y', name: 'Cave', order: 1, sections: [] }]) };
    await startFromTemplate('c9', t as any, 3);
    expect(writes[0]).toEqual(['set', expect.stringMatching(/^campaigns\/c9\/regions\//), { name: 'Isles', order: 3, source: { template: 't1' } }]);
    expect(writes.slice(1).map(w => [w[1].split('/').slice(0, 5).join('/').replace(/regions\/[^/]+/, 'regions/R'), w[2].name, w[2].order])).toEqual([
      ['campaigns/c9/regions/R/locations', 'Route 1', 0], ['campaigns/c9/regions/R/locations', 'Cave', 1],
    ]);
  });
});
