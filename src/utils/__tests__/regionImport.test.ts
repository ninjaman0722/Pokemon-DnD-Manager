import { describe, it, expect } from 'vitest';
import { REGION_GAMES, importedRegion, importedSection, loadRegionData } from '../regionImport';
import { encounterTable, entryFits, rangeLabel } from '../encounters';
import SPECIES from '../../engine/data/pokeapiSpecies.json';

const SLUGS = new Set((SPECIES.pokemon as unknown as [string][]).map(r => r[0]));

describe('region import (phase 5): the built Bulbapedia files', () => {
  it('lists FireRed, Platinum and Scarlet, each file under CC BY-NC-SA with credit to Bulbapedia', async () => {
    expect(REGION_GAMES.map(g => g.game)).toEqual(['firered', 'platinum', 'scarlet']);
    for (const g of REGION_GAMES) {
      const raw = (await import(`../../engine/data/regions/${g.game}.json`)).default as any;
      expect(raw._meta.licence).toMatch(/CC BY-NC-SA 2\.5/);
      expect(raw._meta.attribution).toMatch(/Bulbapedia/);
      expect(raw.locations.length).toBe(g.locations);
    }
  });

  it('every species is a PokéAPI slug, regional forms included', async () => {
    const all = await Promise.all(REGION_GAMES.map(g => loadRegionData(g.game)));
    const ids = new Set(all.flatMap(d => d.locations.flatMap(l => l.sections.flatMap(s => s.entries.map(e => e.speciesId)))));
    expect([...ids].filter(id => !SLUGS.has(id))).toEqual([]);
    const scarlet = [...new Set((await loadRegionData('scarlet')).locations.flatMap(l => l.sections.flatMap(s => s.entries.map(e => e.speciesId))))];
    expect(scarlet).toEqual(expect.arrayContaining(['wooper-paldea', 'tauros-paldea-combat-breed', 'basculin-blue-striped', 'toxtricity-low-key']));
    expect(scarlet).not.toContain('wooper');
  });

  it('FireRed Route 1: Pidgey and Rattata at the real 50/50, levels 2-5 / 2-4; fishing rods are their own sections', async () => {
    const fr = await loadRegionData('firered');
    const r1 = fr.locations.find(l => l.name === 'Kanto Route 1')!;
    expect(r1.sections).toEqual([{ name: 'Grass', method: 'walk', entries: [
      { speciesId: 'pidgey', weight: 50, levelMin: 2, levelMax: 5 }, { speciesId: 'rattata', weight: 50, levelMin: 2, levelMax: 4 },
    ] }]);
    const r12 = fr.locations.find(l => l.name === 'Kanto Route 12')!;
    expect(r12.sections.map(s => s.name)).toEqual(['Grass', 'Surfing', 'Fishing · Old Rod', 'Fishing · Good Rod', 'Fishing · Super Rod']);
  });

  it('Platinum Route 201: time-of-day columns become conditions and per-time weights; each time sums to 100', async () => {
    const pt = await loadRegionData('platinum');
    const grass = importedSection(pt.locations.find(l => l.name === 'Sinnoh Route 201')!.sections[0], 's', false);
    expect(grass.entries.find(e => e.speciesId === 'kricketot')).toMatchObject({ conditions: { time: ['morning', 'night'] } });
    for (const time of ['morning', 'day', 'night'] as const) {
      const rows = encounterTable(grass.entries.filter(e => entryFits(e, { time })), null, [], { time });
      expect(rows.reduce((n, r) => n + r.weight, 0)).toBe(100);
    }
    const morning = encounterTable(grass.entries.filter(e => entryFits(e, { time: 'morning' })), null, [], { time: 'morning' });
    expect(morning.map(r => [r.entry.speciesId, r.percent, rangeLabel(r)])).toEqual([['bidoof', 40, '01–40'], ['starly', 50, '41–90'], ['kricketot', 10, '91–00']]);
  });
});

describe('region import: levels', () => {
  const table = { name: 'Grass', method: 'walk', entries: [
    { speciesId: 'pidgey', weight: 50, levelMin: 2, levelMax: 5 }, { speciesId: 'rattata', weight: 40, levelMin: 2, levelMax: 4 }, { speciesId: 'raticate', weight: 10, levelMin: 6, levelMax: 8 },
  ] };
  it('fixed: the section spans every range; entries keep their own range only when it differs', () => {
    const s = importedSection(table, 's1', false);
    expect(s.levels).toEqual({ mode: 'fixed', min: 2, max: 8 });
    expect(s.entries).toEqual([
      { speciesId: 'pidgey', weight: 50, levelMin: 2, levelMax: 5 }, { speciesId: 'rattata', weight: 40, levelMin: 2, levelMax: 4 }, { speciesId: 'raticate', weight: 10, levelMin: 6, levelMax: 8 },
    ]);
  });
  it('party-level campaigns: offsets from the section\'s median level (median of 4, 3, 7 = 4)', () => {
    const s = importedSection(table, 's1', true);
    expect(s.levels).toEqual({ mode: 'relative', min: -2, max: 4 });
    expect(s.entries.map(e => [e.speciesId, e.levelMin, e.levelMax])).toEqual([['pidgey', -2, 1], ['rattata', -2, 0], ['raticate', 2, 4]]);
  });
  it('importedRegion names the region after the game and switches on the campaign levelling mode', async () => {
    const data = await loadRegionData('firered');
    expect(importedRegion(data, null).name).toBe('Kanto (FireRed)');
    expect(importedRegion(data, null).locations[0].sections[0].levels.mode).toBe('fixed');
    expect(importedRegion(data, { levelling_mode: 'party_level', party_level: 20 }).locations[0].sections[0].levels.mode).toBe('relative');
  });
});
