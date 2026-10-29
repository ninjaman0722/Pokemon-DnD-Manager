// habitats.json (scripts/build-habitats.mjs, from Bulbapedia): coverage and spot checks against fetched Bulbapedia
// content (Psyduck's Gen I-IX lake/river surfing rows, Geodude's caves, Lechonk's Paldea prairie rows, Alolan Vulpix on
// Mount Lanakila / Polar Biome, Mewtwo's one-off Cerulean Cave encounter).
import { describe, expect, it } from 'vitest';
import { HABITAT_META, HABITATS, habitatEntryOf, habitatSpeciesIds, habitatsOf } from '../habitats';
import DATA from '../data/pokeapiSpecies.json';

const baseIds = (DATA.pokemon as [string, number, number, string[]][]).filter(r => r[1] === r[2]).map(r => r[0]);

describe('habitats.json', () => {
  it('credits Bulbapedia under CC BY-NC-SA 2.5', () => {
    expect(HABITAT_META.licence).toMatch(/CC BY-NC-SA 2\.5/);
    expect(HABITAT_META.attribution).toMatch(/Bulbapedia/);
    expect(HABITAT_META.built).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('has an entry for every official base species, nearly all with a habitat', () => {
    const missing = baseIds.filter(id => !habitatEntryOf(id));
    expect(missing).toEqual([]);
    const empty = baseIds.filter(id => habitatsOf(id).length === 0);
    expect(empty.length / baseIds.length).toBeLessThan(0.05);
  });

  it('uses only the DESIGN.md §2 habitat list', () => {
    for (const id of habitatSpeciesIds()) for (const h of habitatsOf(id)) expect(HABITATS).toContain(h);
    expect(HABITATS).toHaveLength(17);
  });

  it('spot checks', () => {
    expect(habitatsOf('psyduck')).toContain('Lake/River');
    expect(habitatsOf('geodude').some(h => h === 'Cave' || h === 'Mountain')).toBe(true);
    expect(habitatsOf('lechonk')).toContain('Grassland');
    expect(habitatsOf('vulpix-alola')).toContain('Polar/Snow');
    expect(habitatsOf('vulpix')).not.toContain('Polar/Snow');
    const mewtwo = habitatEntryOf('mewtwo')!;
    expect(mewtwo.status).toBe('gift/story-only');
    expect(mewtwo.habitats).toContain('Cave');
    expect(mewtwo.story_location).toBe('Cerulean Cave');
    expect(habitatEntryOf('pidgey')!.status).toBe('wild');
  });

  it('falls back to the base species for forms without an entry, and is empty for homebrew', () => {
    expect(habitatsOf('charizard-mega-x')).toEqual(habitatsOf('charizard'));
    expect(habitatsOf('hb-abc123')).toEqual([]);
    expect(habitatsOf('constructor')).toEqual([]);
  });
});
