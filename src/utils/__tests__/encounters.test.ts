import { describe, it, expect } from 'vitest';
import {
  DEFAULT_RARITY_WEIGHTS, rarityWeightsOf, normaliseRarity, rarityFromCatchRate, defaultRarityOf, campaignHabitatsOf,
  findCandidates, savedEntries, entryWeight, encounterTable, rangeLabel, rowForRoll, defaultSectionLevels,
  suggestedLevels, locationSummary, moveInList, normaliseHabitats, wildCandidateIds, shareLabel, encounterDiscoveryWrites,
  entryFits, currentConditionsOf, conditionsLabel, foundHere, areasByRegion,
} from '../encounters';
import { habitatsOf } from '../../engine/habitats';
import { buildRoster } from '../roster';

describe('encounters: rarity', () => {
  it('weights default to 40/20/8/3/1 and the campaign overrides each (never negative)', () => {
    expect(rarityWeightsOf(null)).toEqual(DEFAULT_RARITY_WEIGHTS);
    expect(rarityWeightsOf({ encounter_rarity_weights: { common: 50, rare: -4, uncommon: 'x' } })).toEqual({ ...DEFAULT_RARITY_WEIGHTS, common: 50, rare: 0 });
  });

  it('reads the Compendium drawer spellings (Common, Epic) as tiers', () => {
    expect(normaliseRarity('Common')).toBe('common');
    expect(normaliseRarity('Epic')).toBe('very_rare');
    expect(normaliseRarity('very rare')).toBe('very_rare');
    expect(normaliseRarity('nope')).toBeUndefined();
  });

  it('derives the default from catch rate and legendary status (PokéAPI capture_rate in speciesLines.json)', () => {
    expect(rarityFromCatchRate(255)).toBe('common');
    expect(rarityFromCatchRate(90)).toBe('uncommon');
    expect(rarityFromCatchRate(45)).toBe('rare');
    expect(rarityFromCatchRate(3)).toBe('very_rare');
    expect(rarityFromCatchRate(255, true)).toBe('legendary');
    expect(defaultRarityOf('pidgey', null)).toBe('common'); // 255
    expect(defaultRarityOf('bulbasaur', null)).toBe('rare'); // 45
    expect(defaultRarityOf('beldum', null)).toBe('very_rare'); // 3
    expect(defaultRarityOf('mewtwo', null)).toBe('legendary');
    expect(defaultRarityOf('mew', null)).toBe('legendary'); // mythical
    expect(defaultRarityOf('raichu-alola', null)).toBe(defaultRarityOf('raichu', null)); // a form takes its species'
  });

  it('spawnRarities overrides the derived default; homebrew uses its catch_rate', () => {
    expect(defaultRarityOf('pidgey', { spawnRarities: { pidgey: 'Epic' } })).toBe('very_rare');
    expect(defaultRarityOf('hb-x', null, [{ id: 'hb-x', catch_rate: 200 }])).toBe('common');
    expect(defaultRarityOf('hb-y', null, [{ id: 'hb-y', base_species_id: 'mewtwo' }])).toBe('legendary');
  });
});

describe('encounters: habitats and pools', () => {
  it('biomeOverrides win, including the drawer\'s legacy biome names', () => {
    expect(campaignHabitatsOf('pidgey', null)).toEqual(habitatsOf('pidgey'));
    expect(campaignHabitatsOf('pidgey', { biomeOverrides: { pidgey: ['Water', 'cave'] } })).toEqual(['Lake/River', 'Ocean', 'Cave']);
    expect(normaliseHabitats(['Urban', 'Snow', 'junk'])).toEqual(['Town/Urban', 'Polar/Snow']);
  });

  it('homebrew: own habitats, else its base species\', else a guess from its types', () => {
    expect(campaignHabitatsOf('hb-a', null, [{ id: 'hb-a', habitats: ['Desert'] }])).toEqual(['Desert']);
    expect(campaignHabitatsOf('hb-b', null, [{ id: 'hb-b', base_species_id: 'pidgey' }])).toEqual(habitatsOf('pidgey'));
    expect(campaignHabitatsOf('hb-c', null, [{ id: 'hb-c', types: ['ice'] }])).toEqual(['Polar/Snow']);
  });

  it('candidates: Wild-allowed species matching every set filter, homebrew included, no Megas, the pool left out', () => {
    const docs = [{ id: 'hb-leaf', name: 'Leaf', types: ['grass'] }];
    const lines = buildRoster(docs);
    const ids = (f: Parameters<typeof findCandidates>[1], c: any = null, ex?: Set<string>) => findCandidates(lines, f, c, docs, ex).map(s => s.id);
    const grass = ids({ habitats: ['Grassland', 'Forest'] });
    expect(grass).toContain('pidgey');
    expect(grass).toContain('hb-leaf');
    expect(grass).not.toContain('venusaur-mega');
    expect(ids({})).not.toContain('charizard-mega-x');
    expect(wildCandidateIds()).not.toContain('charizard-mega-x');
    const banned = { blacklist: { pokemon: { pidgey: { teamBlocked: false, wildBlocked: true } } } };
    expect(ids({ habitats: ['Grassland'] }, banned)).not.toContain('pidgey');
    expect(ids({ habitats: ['Grassland'], showHidden: true }, banned)).toContain('pidgey');
    expect(ids({ habitats: ['Grassland'] }, { blacklist: { pokemon: { pidgey: { teamBlocked: true, wildBlocked: false } } } })).toContain('pidgey');
    const gen1 = ids({ habitats: ['Grassland'], gen: 1 });
    expect(gen1.length).toBeLessThan(ids({ habitats: ['Grassland'] }).length);
    expect(gen1).toContain('pidgey');
    expect(gen1).not.toContain('starly');
    expect(ids({ dex: 'sinnoh', query: 'starly' })).toEqual(['starly']);
    expect(ids({ type: 'water', query: 'karp' })).toEqual(['magikarp']);
    expect(ids({ rarity: 'rare', query: 'pidgey' })).toEqual([]);
    expect(ids({ query: 'pidgey' }, null, new Set(['pidgey']))).toEqual([]);
    expect(ids({ habitats: ['Desert'], query: 'magikarp' }, { biomeOverrides: { magikarp: ['Desert'] } })).toEqual(['magikarp']);
  });

  it('save stores the entries with no undefined fields', () => {
    expect(savedEntries([{ speciesId: 'a', weight: undefined }, { speciesId: 'b' }])).toEqual([{ speciesId: 'a' }, { speciesId: 'b' }]);
  });
});

describe('encounters: the % table', () => {
  it('an entry weighs its own weight, else its rarity override, else the species\' rarity', () => {
    expect(entryWeight({ speciesId: 'pidgey', weight: 7 }, null)).toBe(7);
    expect(entryWeight({ speciesId: 'pidgey', rarity: 'rare' }, null)).toBe(8);
    expect(entryWeight({ speciesId: 'pidgey' }, null)).toBe(40);
    expect(entryWeight({ speciesId: 'pidgey' }, { encounter_rarity_weights: { common: 10 } })).toBe(10);
  });

  it('percentages are whole, sum to 100, and map to consecutive d100 ranges', () => {
    const rows = encounterTable([{ speciesId: 'a', weight: 40 }, { speciesId: 'b', weight: 20 }, { speciesId: 'c', weight: 8 }, { speciesId: 'd', weight: 3 }], null);
    expect(rows.map(r => r.percent).reduce((s, p) => s + p, 0)).toBe(100);
    expect(rows.map(r => r.percent)).toEqual([57, 28, 11, 4]); // 56.34 28.17 11.27 4.23: floors give 99, the largest remainder (.34) gets the last
    expect(rows.map(rangeLabel)).toEqual(['01–57', '58–85', '86–96', '97–00']);
    expect(rowForRoll(rows, 58)?.entry.speciesId).toBe('b');
    expect(rowForRoll(rows, 0)?.entry.speciesId).toBe('d'); // 00 = 100
  });

  it('a tiny share still gets one face; weight 0 is left out', () => {
    const rows = encounterTable([{ speciesId: 'a', weight: 1000 }, { speciesId: 'b', weight: 1 }, { speciesId: 'c', weight: 0 }], null);
    expect(rows.map(r => [r.entry.speciesId, r.percent])).toEqual([['a', 99], ['b', 1]]);
    expect(encounterTable([], null)).toEqual([]);
  });

  it('the editor shows exact shares: small ones to a decimal, never a misleading 0%', () => {
    expect(shareLabel(57.3)).toBe('57%');
    expect(shareLabel(1.48)).toBe('1.5%');
    expect(shareLabel(0.03)).toBe('<0.1%');
    const rows = encounterTable([{ speciesId: 'a', weight: 40 }, { speciesId: 'b', weight: 3 }], null);
    expect(rows[1].exact).toBeCloseTo(6.977, 2);
  });

  it('over 100 entries, the least likely get no d100 face (and say so with a dash)', () => {
    const rows = encounterTable(Array.from({ length: 120 }, (_, i) => ({ speciesId: `s${i}`, weight: i < 10 ? 40 : 1 })), null);
    expect(rows.reduce((n, r) => n + r.percent, 0)).toBe(100);
    expect(rows.filter(r => !r.from)).toHaveLength(20);
    expect(rangeLabel(rows.find(r => !r.from)!)).toBe('–');
  });

  it('a single entry is 01–00', () => {
    expect(rangeLabel(encounterTable([{ speciesId: 'a' }], null)[0])).toBe('01–00');
  });
});

describe('encounters: levels', () => {
  it('a section\'s level mode defaults from the levelling mode', () => {
    expect(defaultSectionLevels({ levelling_mode: 'party_level' })).toEqual({ mode: 'relative', min: -5, max: -2 });
    expect(defaultSectionLevels({ levelling_mode: 'xp' })).toEqual({ mode: 'fixed', min: 3, max: 6 });
    expect(defaultSectionLevels(null).mode).toBe('fixed');
  });

  it('relative = party level plus the offsets; fixed = the range; the entry\'s range wins; clamped 1-100', () => {
    const campaign = { levelling_mode: 'party_level', party_level: 20 };
    expect(suggestedLevels({ levels: { mode: 'relative', min: -5, max: -2 } }, { speciesId: 'a' }, campaign)).toEqual({ min: 15, max: 18 });
    expect(suggestedLevels({ levels: { mode: 'relative', min: -5, max: -2 } }, { speciesId: 'a', levelMin: 1, levelMax: 3 }, campaign)).toEqual({ min: 21, max: 23 });
    expect(suggestedLevels({ levels: { mode: 'fixed', min: 3, max: 6 } }, undefined, campaign)).toEqual({ min: 3, max: 6 });
    expect(suggestedLevels({ levels: { mode: 'relative', min: -30, max: 90 } }, undefined, campaign)).toEqual({ min: 1, max: 100 });
  });
});

describe('encounters: discovery', () => {
  it('Start battle marks the species for every linked player trainer that hasn\'t got it', () => {
    expect(encounterDiscoveryWrites([{ id: 'a', user_id: 'u1' }, { id: 'npc' }, { id: 'b', user_id: 'u2', discovered: { pidgey: true } }], 'pidgey'))
      .toEqual([{ id: 'a', update: { 'discovered.pidgey': true } }]);
  });
});

describe('encounters: lists', () => {
  it('summarises a location for its delete confirm', () => {
    expect(locationSummary({ sections: [{ id: 's', name: 'x', habitats: [], levels: { mode: 'fixed', min: 1, max: 2 }, entries: [{ speciesId: 'a' }] }] }))
      .toBe('1 section and 1 Pokémon entry');
  });

  it('moves an item up or down, ignoring the ends', () => {
    expect(moveInList(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveInList(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
});

describe('encounters: conditions (phase 4)', () => {
  const hoothoot = { speciesId: 'hoothoot', conditions: { time: ['night' as const] } };
  const ledyba = { speciesId: 'ledyba', conditions: { time: ['morning' as const, 'day' as const] } };
  const pidgey = { speciesId: 'pidgey' };
  const psyduck = { speciesId: 'psyduck', conditions: { weather: ['rain'], season: ['spring' as const, 'summer' as const] } };

  it('an entry without conditions always fits; an unset current condition hides nothing', () => {
    expect(entryFits(pidgey, { time: 'night', weather: 'sun', season: 'winter' })).toBe(true);
    expect(entryFits(hoothoot, {})).toBe(true);
    expect(entryFits(psyduck, { time: 'night' })).toBe(true);
  });

  it('each listed condition must include the current value', () => {
    expect(entryFits(hoothoot, { time: 'night' })).toBe(true);
    expect(entryFits(hoothoot, { time: 'day' })).toBe(false);
    expect(entryFits(ledyba, { time: 'morning' })).toBe(true);
    expect(entryFits(psyduck, { weather: 'rain', season: 'summer' })).toBe(true);
    expect(entryFits(psyduck, { weather: 'rain', season: 'winter' })).toBe(false);
    expect(entryFits(psyduck, { weather: 'hb-ashfall' })).toBe(false);
  });

  it('hidden entries leave the table, and the % and d100 ranges recompute over the rest', () => {
    const entries = [{ ...hoothoot, weight: 50 }, { ...ledyba, weight: 25 }, { ...pidgey, weight: 25 }];
    const night = encounterTable(entries.filter(e => entryFits(e, { time: 'night' })), null);
    expect(night.map(r => [r.entry.speciesId, r.percent, rangeLabel(r)])).toEqual([['hoothoot', 67, '01–67'], ['pidgey', 33, '68–00']]);
    const day = encounterTable(entries.filter(e => entryFits(e, { time: 'day' })), null);
    expect(day.map(r => [r.entry.speciesId, r.percent])).toEqual([['ledyba', 50], ['pidgey', 50]]);
  });

  it('the campaign remembers the current conditions (only known keys)', () => {
    expect(currentConditionsOf({ encounter_conditions: { time: 'night', weather: 'rain', junk: 'x', season: '' } })).toEqual({ time: 'night', weather: 'rain' });
    expect(currentConditionsOf(null)).toEqual({});
  });

  it('saving drops empty condition lists; the label names what is set', () => {
    expect(savedEntries([{ speciesId: 'a', conditions: { time: [], weather: [] } }])).toEqual([{ speciesId: 'a' }]);
    expect(savedEntries([{ speciesId: 'a', conditions: { time: ['night'], season: [] } }])).toEqual([{ speciesId: 'a', conditions: { time: ['night'] } }]);
    expect(conditionsLabel(psyduck.conditions, id => (id === 'rain' ? 'Rain' : id))).toBe('Rain · Spring/Summer');
  });
});

describe('encounters: player area map (phase 7)', () => {
  it("'Pokémon found here' = seen or caught there, caught first", () => {
    expect(foundHere({ seen: { pidgey: true, rattata: true, mew: false }, caught: { rattata: true } })).toEqual([
      { speciesId: 'rattata', caught: true }, { speciesId: 'pidgey', caught: false },
    ]);
    expect(foundHere({})).toEqual([]);
  });
  it('only visited locations, grouped by region in order', () => {
    const docs = [
      { id: 'a', region_name: 'Kanto', location_name: 'Route 2', order: 1, visited: true },
      { id: 'b', region_name: 'Kanto', location_name: 'Route 1', order: 0, visited: true },
      { id: 'c', region_name: 'Johto', location_name: 'Route 29', order: 0, visited: false },
    ];
    expect(areasByRegion(docs).map(r => [r.region, r.locations.map(l => l.location_name)])).toEqual([['Kanto', ['Route 1', 'Route 2']]]);
  });
});
