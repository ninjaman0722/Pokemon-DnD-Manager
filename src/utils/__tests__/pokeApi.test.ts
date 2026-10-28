import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchCached } from '../pokeApi/cache';
import { fetchEvolutionTree } from '../pokeApi/evolution';
import { fetchMoveData } from '../pokeApi/moves';
import { fetchAbilityData, fetchPokemonData, fetchPokemonLearnset } from '../pokeApi/pokemon';
import { fetchFormData } from '../pokeApi/forms';
import { getCustomList } from '../../firebase/db';

vi.mock('../../firebase/db', () => ({
  getCustomList: vi.fn(async () => []),
}));

describe('pokeApi cache and evolution tree construction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('fetchCached caching and network bloat prevention', () => {
    it('only calls global fetch once for the same URL, serving from cache subsequently', async () => {
      const mockData = { name: 'bulbasaur', height: 7 };
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockData,
      });
      global.fetch = fetchSpy;

      const url = 'https://pokeapi.co/api/v2/pokemon/bulbasaur-caching-test';
      
      const res1 = await fetchCached(url);
      const res2 = await fetchCached(url);

      expect(res1).toEqual(mockData);
      expect(res2).toEqual(mockData);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('throws error when response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      });

      const url = 'https://pokeapi.co/api/v2/pokemon/nonexistent-caching-test';
      await expect(fetchCached(url)).rejects.toThrow('HTTP 404');
    });
  });

  describe('fetchEvolutionTree structure building', () => {
    it('correctly parses regional variants, Mega, and Gigantamax form nodes', async () => {
      const mockSpeciesResponse = {
        id: 3,
        name: 'venusaur',
        gender_rate: 1,
        has_gender_differences: false,
        evolution_chain: {
          url: 'https://pokeapi.co/api/v2/evolution-chain/1/'
        }
      };

      const mockChainResponse = {
        chain: {
          species: {
            name: 'bulbasaur',
            url: 'https://pokeapi.co/api/v2/pokemon-species/1/'
          },
          evolution_details: [],
          evolves_to: [
            {
              species: {
                name: 'ivysaur',
                url: 'https://pokeapi.co/api/v2/pokemon-species/2/'
              },
              evolution_details: [{ trigger: { name: 'level-up' }, min_level: 16 }],
              evolves_to: [
                {
                  species: {
                    name: 'venusaur',
                    url: 'https://pokeapi.co/api/v2/pokemon-species/3/'
                  },
                  evolution_details: [{ trigger: { name: 'level-up' }, min_level: 32 }],
                  evolves_to: []
                }
              ]
            }
          ]
        }
      };

      const mockBulbasaurSpecies = { name: 'bulbasaur', varieties: [{ is_default: true, pokemon: { name: 'bulbasaur', url: '...' } }] };
      const mockIvysaurSpecies = { name: 'ivysaur', varieties: [{ is_default: true, pokemon: { name: 'ivysaur', url: '...' } }] };
      const mockVenusaurSpecies = {
        name: 'venusaur',
        varieties: [
          { is_default: true, pokemon: { name: 'venusaur', url: '...' } },
          { is_default: false, pokemon: { name: 'venusaur-mega', url: 'https://pokeapi.co/api/v2/pokemon/10033/' } },
          { is_default: false, pokemon: { name: 'venusaur-gmax', url: 'https://pokeapi.co/api/v2/pokemon/10195/' } }
        ]
      };

      global.fetch = vi.fn().mockImplementation((url: string) => {
        if (url.includes('pokemon-species/venusaur')) return Promise.resolve({ ok: true, json: async () => mockSpeciesResponse });
        if (url.includes('evolution-chain/1')) return Promise.resolve({ ok: true, json: async () => mockChainResponse });
        if (url.includes('pokemon-species/1') || url.endsWith('pokemon-species/bulbasaur')) return Promise.resolve({ ok: true, json: async () => mockBulbasaurSpecies });
        if (url.includes('pokemon-species/2') || url.endsWith('pokemon-species/ivysaur')) return Promise.resolve({ ok: true, json: async () => mockIvysaurSpecies });
        if (url.includes('pokemon-species/3') || url.endsWith('pokemon-species/venusaur')) return Promise.resolve({ ok: true, json: async () => mockVenusaurSpecies });
        return Promise.resolve({ ok: true, json: async () => ({}) });
      });

      const trees = await fetchEvolutionTree('venusaur');

      expect(trees).toHaveLength(1);
      const bulbasaurNode = trees[0];
      expect(bulbasaurNode.rawName).toBe('bulbasaur');
      expect(bulbasaurNode.evolves_to).toHaveLength(1);

      const ivysaurNode = bulbasaurNode.evolves_to[0];
      expect(ivysaurNode.rawName).toBe('ivysaur');
      expect(ivysaurNode.evolves_to).toHaveLength(1);

      const venusaurNode = ivysaurNode.evolves_to[0];
      expect(venusaurNode.rawName).toBe('venusaur');
      expect(venusaurNode.evolves_to).toHaveLength(2);

      const megaNode = venusaurNode.evolves_to.find(node => node.rawName === 'venusaur-mega');
      expect(megaNode).toBeDefined();
      expect(megaNode?.methodType).toBe('form');
      expect(megaNode?.method).toBe('Mega');

      const gmaxNode = venusaurNode.evolves_to.find(node => node.rawName === 'venusaur-gmax');
      expect(gmaxNode).toBeDefined();
      expect(gmaxNode?.methodType).toBe('form');
      expect(gmaxNode?.method).toBe('Gigantamax');
    });
  });

  it('a homebrew move keeps the PS fields Move editor sets (CLEANUP_PLAN 3.3)', async () => {
    vi.mocked(getCustomList).mockResolvedValueOnce([{ id: 'thorn-shield', name: 'Thorn Shield', category: 'status', critRatio: 2, willCrit: false, stallingMove: true, breaksProtect: true }] as any);
    const m: any = await fetchMoveData('thorn-shield', 'camp');
    expect(m).toMatchObject({ custom: true, critRatio: 2, willCrit: false, stallingMove: true, breaksProtect: true });
  });

  // Data source rule (DOCS/DATA_SOURCES.md): PokéAPI's values come first, Showdown's only fill gaps
  const routeFetch = (routes: Record<string, any>) => {
    global.fetch = vi.fn(async (url: string) => {
      const key = Object.keys(routes).find(k => String(url).endsWith(k));
      return key ? { ok: true, json: async () => routes[key] } : { ok: false, status: 404 };
    }) as any;
  };
  const apiMove = (name: string, pp: number, priority = 0) => ({ name, type: { name: 'psychic' }, damage_class: { name: 'status' }, power: null, accuracy: null, pp, priority,
    effect_entries: [], flavor_text_entries: [], target: { name: 'user' } });

  it("an official move keeps PokéAPI's PP as max_pp and PokéAPI's priority (Take Heart: 10 PP, PS says 15)", async () => {
    routeFetch({ '/move/take-heart': apiMove('take-heart', 10), '/move/quick-attack': apiMove('quick-attack', 30, 1) });
    const th: any = await fetchMoveData('take-heart');
    expect([th.pp, th.max_pp, th.priority]).toEqual([10, 10, 0]);
    // PS still fills the flags PokéAPI has no field for
    expect((await fetchMoveData('quick-attack') as any)).toMatchObject({ priority: 1, flags: expect.arrayContaining(['contact']) });
  });

  it("fetchFormData: a battle-only form's PokéAPI stats, types, ability, weight, sprite, and its swapped-in moves' PokéAPI data", async () => {
    const stat = (name: string, base_stat: number) => ({ stat: { name }, base_stat });
    routeFetch({
      '/pokemon/zacian-crowned': { id: 10188, name: 'zacian-crowned', species: { url: 'https://pokeapi.co/api/v2/pokemon-species/888/' }, moves: [], height: 28, weight: 3550,
        stats: [stat('hp', 92), stat('attack', 150), stat('defense', 115), stat('special-attack', 80), stat('special-defense', 115), stat('speed', 148)],
        types: [{ type: { name: 'fairy' } }, { type: { name: 'steel' } }], abilities: [{ ability: { name: 'intrepid-sword' }, is_hidden: false }], sprites: { front_default: 'z.png' } },
      '/pokemon-species/888/': { gender_rate: -1 },
      '/nature?limit=100': { results: [{ name: 'hardy' }] },
      '/move/behemoth-blade': { ...apiMove('behemoth-blade', 5), type: { name: 'steel' }, damage_class: { name: 'physical' }, power: 100, accuracy: 100 }
    });
    const f = await fetchFormData('zacian-crowned', 50, undefined, ['Behemoth Blade']);
    expect(f).toMatchObject({ base_stats: { attack: 150, speed: 148 }, types: ['fairy', 'steel'], ability_id: 'intrepid-sword', weight: 355 });
    expect(f.moves.behemothblade).toEqual({ name: 'behemoth blade', type: 'steel', category: 'physical', power: 100, accuracy: 100, pp: 5, max_pp: 5, priority: 0, target: 'user', effect_text: '' });
    // no `ps` / undefined fields: the entry is saved to Firestore
    expect(Object.values(f.moves.behemothblade).includes(undefined)).toBe(false);
  });

  it('a homebrew species\' Pokédex tags reach the new Pokémon (check_species_tag)', async () => {
    vi.mocked(getCustomList).mockResolvedValueOnce([{ id: 'voidling', name: 'Voidling', types: ['Dark'], tags: ['ultrabeast'],
      base_stats: { hp: 50, attack: 50, defense: 50, 'special-attack': 50, 'special-defense': 50, speed: 50 } }] as any);
    const p: any = await fetchPokemonData('voidling', 10, 'tags-camp');
    expect(p.tags).toEqual(['ultrabeast']);
  });
  it("a homebrew species' Pokédex catch rate reaches the new Pokémon (GAPS C1)", async () => {
    vi.mocked(getCustomList).mockResolvedValueOnce([{ id: 'rarelet', name: 'Rarelet', types: ['Normal'], catch_rate: 3,
      base_stats: { hp: 50, attack: 50, defense: 50, 'special-attack': 50, 'special-defense': 50, speed: 50 } }] as any);
    const rnd = vi.spyOn(Math, 'random').mockReturnValue(0.001);
    const p: any = await fetchPokemonData('rarelet', 10, 'rate-camp');
    rnd.mockRestore();
    expect(p.catch_rate).toBe(3);
    expect(p.is_shiny).toBe(false); // the DM ticks shininess (TARGET Decision 17)
  });

  it("a homebrew ability's Ability editor description is its effect text (GAPS C1)", async () => {
    vi.mocked(getCustomList).mockResolvedValueOnce([{ id: 'thorny-hide', name: 'Thorny Hide', description: 'Hurts attackers.' }] as any);
    const a: any = await fetchAbilityData('thorny-hide', 'desc-camp');
    expect(a.effect_text).toBe('Hurts attackers.');
  });

  it('a new official Pokémon stores its species id (PokéAPI slug, the form for a form) and the dex number as a label (IDS_PLAN phase 5)', async () => {
    const stat = (name: string, base_stat: number) => ({ stat: { name }, base_stat });
    routeFetch({
      '/pokemon/raichu-alola': { id: 10100, name: 'raichu-alola', species: { url: 'https://pokeapi.co/api/v2/pokemon-species/26/' }, moves: [], height: 7, weight: 210,
        stats: [stat('hp', 60), stat('attack', 85), stat('defense', 50), stat('special-attack', 95), stat('special-defense', 85), stat('speed', 110)],
        types: [{ type: { name: 'electric' } }, { type: { name: 'psychic' } }], abilities: [{ ability: { name: 'surge-surfer' }, is_hidden: false }],
        sprites: { front_default: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/10100.png' } },
      '/pokemon-species/26/': { gender_rate: 4, capture_rate: 75, base_happiness: 50 },
      '/nature?limit=100': { results: [{ name: 'hardy' }] },
    });
    // shininess is the DM's call (TARGET Decision 17): a roll that used to give a 1% shiny must not make one
    const rnd = vi.spyOn(Math, 'random').mockReturnValue(0.001);
    const p: any = await fetchPokemonData('raichu-alola', 10);
    rnd.mockRestore();
    expect(p.is_shiny).toBe(false);
    expect(p).toMatchObject({ species_id: 'raichu-alola', dex_number: 26, name: 'raichu-alola' });
    // PokéAPI pokemon-species.capture_rate is stored for the catch DC (OUTSIDE.md 5.2; Raichu 75)
    expect(p.catch_rate).toBe(75);
    // ...and its base_happiness as the starting friendship (OUTSIDE.md 7.2; a value other than 70 proves it is read), not a flat 70
    expect(p.friendship).toBe(50);
    // the classic pixel sprite is unchanged
    expect(p.sprites.front_default).toBe('https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/10100.png');
  });

  it('the learnset keeps every detail of a move in the chosen game, and BDSP / Black 2-White 2 are known games (OUTSIDE.md 3.6)', async () => {
    const vg = (name: string, method: string, level = 0) => ({ version_group: { name }, move_learn_method: { name: method }, level_learned_at: level });
    routeFetch({
      '/pokemon/learnlet': { name: 'learnlet', moves: [
        { move: { name: 'air-slash' }, version_group_details: [vg('scarlet-violet', 'level-up', 0), vg('scarlet-violet', 'level-up', 30), vg('scarlet-violet', 'machine')] },
        { move: { name: 'ember' }, version_group_details: [vg('scarlet-violet', 'level-up', 1)] },
      ] },
      '/pokemon/sinnohlet': { name: 'sinnohlet', moves: [
        { move: { name: 'tackle' }, version_group_details: [vg('brilliant-diamond-shining-pearl', 'level-up', 1), vg('platinum', 'level-up', 1)] },
        { move: { name: 'roar-of-time' }, version_group_details: [vg('platinum', 'level-up', 40)] },
      ] },
    });
    const a = await fetchPokemonLearnset('learnlet');
    expect(a.levelUp).toEqual([{ level: 0, name: 'air-slash' }, { level: 1, name: 'ember' }, { level: 30, name: 'air-slash' }]);
    expect(a.machine).toEqual(['air-slash']);
    const b = await fetchPokemonLearnset('sinnohlet');
    expect(b.levelUp).toEqual([{ level: 1, name: 'tackle' }]);
    // A new Pokémon's level-up list (the wild moveset reads it) is the same one game's, not every game's merged
    routeFetch({ '/pokemon/sinnohmon': { id: 9999, name: 'sinnohmon', species: { url: 'x/pokemon-species/9999/' }, height: 1, weight: 1, stats: [], types: [], abilities: [], sprites: {},
      moves: [{ move: { name: 'tackle' }, version_group_details: [vg('brilliant-diamond-shining-pearl', 'level-up', 1)] }, { move: { name: 'roar-of-time' }, version_group_details: [vg('platinum', 'level-up', 40)] }] },
      '/nature?limit=100': { results: [{ name: 'hardy' }] } });
    const p: any = await fetchPokemonData('sinnohmon', 50);
    expect(p._meta.level_up_moves).toEqual([{ level: 1, name: 'tackle' }]);
  });
});
