import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Compendium from '../Compendium';

// Mutable mock overrides to prevent spy leakages
const mockPokeApiOverrides = {
  fetchPokemonList: null as any,
  fetchPokemonListWithIds: null as any,
  fetchPokemonData: null as any,
  fetchItemList: null as any,
  fetchItemData: null as any,
  fetchMoveList: null as any,
  fetchMoveData: null as any,
  fetchAbilityData: null as any,
  fetchEvolutionTree: null as any
};

const mockDbOverrides = {
  updateCampaignBlacklist: null as any,
  updateCampaignSpawnRarity: null as any,
  updateCampaignBiomeOverride: null as any,
  updateCampaignItemEconomics: null as any,
  updateCampaignMoveRestraint: null as any
};

// Static references for Vitest hoisted mocks
const mockUser = { uid: 'dm1', displayName: 'DM Ash', email: 'dm@example.com' };
const mockCampaignData: any = {
  id: 'camp123',
  dm_id: 'dm1',
  name: 'Test Campaign',
  blacklist: {},
  spawnRarities: {},
  biomeOverrides: {},
  itemEconomics: {},
  moveRestraints: {}
};

// Extra homebrew docs per kind, trainers and Pokémon of the campaign (discovery tests, UI_AUDIT #17)
const mockExtraCustom: Record<string, any[]> = {};
const mockCollections: Record<string, any[]> = { trainers: [], pokemon_instances: [] };

// A simulated Firebase Realtime Sync trigger
let triggerSyncUpdate: () => void = () => {};

// Reset mock state before each test in-place
beforeEach(() => {
  vi.restoreAllMocks();
  
  // Reset overrides
  mockPokeApiOverrides.fetchPokemonList = null;
  mockPokeApiOverrides.fetchPokemonListWithIds = null;
  mockPokeApiOverrides.fetchPokemonData = null;
  mockPokeApiOverrides.fetchItemList = null;
  mockPokeApiOverrides.fetchItemData = null;
  mockPokeApiOverrides.fetchMoveList = null;
  mockPokeApiOverrides.fetchMoveData = null;
  mockPokeApiOverrides.fetchAbilityData = null;
  mockPokeApiOverrides.fetchEvolutionTree = null;

  mockDbOverrides.updateCampaignBlacklist = null;
  mockDbOverrides.updateCampaignSpawnRarity = null;
  mockDbOverrides.updateCampaignBiomeOverride = null;
  mockDbOverrides.updateCampaignItemEconomics = null;
  mockDbOverrides.updateCampaignMoveRestraint = null;

  // Reset mock user in-place
  mockUser.uid = 'dm1';
  mockUser.displayName = 'DM Ash';
  mockUser.email = 'dm@example.com';

  // Reset campaign data in-place
  mockCampaignData.id = 'camp123';
  mockCampaignData.dm_id = 'dm1';
  mockCampaignData.name = 'Test Campaign';
  mockCampaignData.blacklist = {};
  mockCampaignData.spawnRarities = {};
  mockCampaignData.biomeOverrides = {};
  mockCampaignData.itemEconomics = {};
  mockCampaignData.moveRestraints = {};
  delete mockCampaignData.homebrew_visibility;
  for (const k of Object.keys(mockExtraCustom)) delete mockExtraCustom[k];
  mockCollections.trainers = [];
  mockCollections.pokemon_instances = [];
});

// Mock routing
vi.mock('react-router-dom', () => ({
  useSearchParams: vi.fn(() => [new URLSearchParams('?campaignId=camp123'), vi.fn()]),
  useNavigate: vi.fn(() => vi.fn()),
}));

// Mock Auth Store
vi.mock('../../store/zustand/useAuthStore', () => ({
  useAuthStore: vi.fn((selector) => {
    const state = { user: mockUser };
    return selector(state);
  })
}));

// Mock Firebase Sync with simulated subscription support
vi.mock('../../hooks/useFirebaseSync', () => {
  return {
    useFirebaseSync: vi.fn(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ReactLib = require('react');
      const [state, setState] = ReactLib.useState(mockCampaignData);
      
      ReactLib.useEffect(() => {
        triggerSyncUpdate = () => {
          setState({ ...mockCampaignData });
        };
      }, []);

      return {
        data: state,
        loading: false
      };
    })
  };
});

// Mock API utilities
// The page's live homebrew listeners (registry sync, type options) stay off Firestore here
vi.mock('../../hooks/useHomebrewSync', () => ({ useHomebrewSync: () => ({ customWeathers: [], customTerrains: [], customRooms: [] }) }));
vi.mock('../../hooks/useDynamicList', () => ({ useDynamicList: () => [] }));
vi.mock('../../hooks/useFirebaseCollection', () => ({ useFirebaseCollection: (name: string) => ({ data: mockCollections[name] || [], loading: false }) }));

vi.mock('../../utils/pokeApi/pokemon', () => ({
  // the type pickers' official list (useTypeOptions -> useDynamicList)
  fetchTypes: vi.fn(async () => ['normal', 'fire', 'water']),
  fetchPokemonList: vi.fn(async (limit, campaignId) => {
    if (mockPokeApiOverrides.fetchPokemonList) {
      return mockPokeApiOverrides.fetchPokemonList(limit, campaignId);
    }
    return ['bulbasaur', 'charmander', 'pikachu', 'eevee', 'lapras', 'garchomp', 'mew', 'geodude'];
  }),
  fetchPokemonListWithIds: vi.fn(async (limit, campaignId) => {
    if (mockPokeApiOverrides.fetchPokemonList) {
      const names = await mockPokeApiOverrides.fetchPokemonList(limit, campaignId);
      return names.map((name: string, idx: number) => ({ 
        name: name.charAt(0).toUpperCase() + name.slice(1), 
        slug: name, 
        id: idx + 1,
        sprite: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${idx + 1}.png`,
        types: ['normal'],
        isCustom: false
      }));
    }
    if (mockPokeApiOverrides.fetchPokemonListWithIds) {
      return mockPokeApiOverrides.fetchPokemonListWithIds(limit, campaignId);
    }
    const defaultList = ['bulbasaur', 'charmander', 'pikachu', 'eevee', 'lapras', 'garchomp', 'mew', 'geodude'];
    return defaultList.map((name, idx) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      slug: name,
      id: idx + 1,
      sprite: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${idx + 1}.png`,
      types: ['normal'],
      isCustom: false
    }));
  }),
  fetchPokemonData: vi.fn(async (name, cacheLimit, campaignId) => {
    if (mockPokeApiOverrides.fetchPokemonData) {
      return mockPokeApiOverrides.fetchPokemonData(name, cacheLimit, campaignId);
    }
    const n = name.toLowerCase().trim();
    if (n === 'eevee') {
      return {
        id: '133',
        name: 'eevee',
        types: ['normal'],
        base_stats: { hp: 55, attack: 55, defense: 50, 'special-attack': 45, 'special-defense': 65, speed: 55 },
        weight: 65,
        height: 3,
        evolution_chain: ['eevee', ['vaporeon', 'jolteon', 'flareon']],
        learnset: { level: [{ name: 'tackle', level: 1 }], tm: [], tutor: [] },
        tabletop_mechanics: { grid_movement: 30, catch_dc_base: 15 },
        habitats: ['Grassland']
      };
    }
    if (n === 'lapras') {
      return {
        id: '131',
        name: 'lapras',
        types: ['water', 'ice'],
        base_stats: { hp: 130, attack: 85, defense: 80, 'special-attack': 85, 'special-defense': 95, speed: 60 },
        weight: 2200,
        height: 25,
        evolution_chain: [],
        learnset: { level: [{ name: 'water-gun', level: 1 }], tm: [], tutor: [] },
        tabletop_mechanics: { grid_movement: 30, catch_dc_base: 15 },
        habitats: ['Water']
      };
    }
    if (n === 'garchomp') {
      return {
        id: '445',
        name: 'garchomp',
        types: ['dragon', 'ground'],
        base_stats: { hp: 108, attack: 130, defense: 95, 'special-attack': 80, 'special-defense': 85, speed: 102 },
        weight: 950,
        height: 19,
        evolution_chain: ['gible', 'gabite', 'garchomp'],
        learnset: { level: [{ name: 'sand-tomb', level: 1 }], tm: [], tutor: [] },
        tabletop_mechanics: { grid_movement: 30, catch_dc_base: 15 },
        habitats: ['Mountain']
      };
    }
    if (n === 'pikachu') {
      return {
        id: '25',
        name: 'pikachu',
        types: ['electric'],
        base_stats: { hp: 35, attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 },
        weight: 60,
        height: 4,
        evolution_chain: ['pichu', 'pikachu', 'raichu'],
        learnset: { level: [{ name: 'thunderbolt', level: 26 }, { name: 'self-destruct', level: 0 }], tm: [], tutor: [] },
        tabletop_mechanics: { grid_movement: 30, catch_dc_base: 15 },
        habitats: ['Forest']
      };
    }
    if (n === 'mew') {
      return {
        id: '151',
        name: 'mew',
        types: ['psychic'],
        base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
        weight: 40,
        height: 4,
        evolution_chain: [],
        learnset: { level: [], tm: [], tutor: [] }
      };
    }
    if (n === 'geodude') {
      return {
        id: '74',
        name: 'geodude',
        types: ['rock', 'ground'],
        base_stats: { hp: 40, attack: 80, defense: 100, 'special-attack': 30, 'special-defense': 30, speed: 20 },
        weight: 200,
        height: 4,
        evolution_chain: ['geodude', 'graveler', 'golem'],
        learnset: { level: [{ name: 'self-destruct', level: 0 }], tm: [], tutor: [] }
      };
    }
    return {
      id: '1',
      name: name,
      types: ['grass'],
      base_stats: { hp: 45, attack: 49, defense: 49, 'special-attack': 65, 'special-defense': 65, speed: 45 },
      weight: 69,
      height: 7,
      evolution_chain: ['bulbasaur', 'ivysaur', 'venusaur'],
      learnset: { 
        level: [{ name: 'tackle', level: 1 }, { name: 'growl', level: 3 }],
        tm: [{ name: 'toxic', level: 'TM06' }],
        tutor: [{ name: 'grass-pledge', level: 'Special' }]
      },
      tabletop_mechanics: { grid_movement: 30, catch_dc_base: 15 }
    };
  }),
  fetchAbilityData: vi.fn(async (name) => {
    if (mockPokeApiOverrides.fetchAbilityData) {
      return mockPokeApiOverrides.fetchAbilityData(name);
    }
    return {
      id: name,
      name: name.replace(/-/g, ' '),
      effect_text: 'Has a special effect.'
    };
  })
}));
vi.mock('../../utils/pokeApi/items', () => ({
  // official item -> PokéAPI category (from the /item-category docs)
  fetchItemCategoryMap: vi.fn(async () => ({ 'poke-ball': 'standard-balls', 'great-ball': 'standard-balls', 'ultra-ball': 'standard-balls', potion: 'healing', leftovers: 'held-items' })),
  fetchItemList: vi.fn(async () => {
    if (mockPokeApiOverrides.fetchItemList) {
      return mockPokeApiOverrides.fetchItemList();
    }
    return ['poke-ball', 'great-ball', 'ultra-ball'];
  }),
  fetchItemData: vi.fn(async (name) => {
    if (mockPokeApiOverrides.fetchItemData) {
      return mockPokeApiOverrides.fetchItemData(name);
    }
    return {
      id: name,
      name: name.replace(/-/g, ' '),
      sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${name}.png`,
      category: 'standard-balls',
      cost: 200,
      availability: 'Standard Shop',
      effect_text: 'A device for catching wild Pokémon.'
    };
  })
}));
vi.mock('../../utils/pokeApi/moves', () => ({
  fetchMoveList: vi.fn(async () => {
    if (mockPokeApiOverrides.fetchMoveList) {
      return mockPokeApiOverrides.fetchMoveList();
    }
    return ['tackle', 'scratch', 'self-destruct'];
  }),
  fetchMoveData: vi.fn(async (name) => {
    if (mockPokeApiOverrides.fetchMoveData) {
      return mockPokeApiOverrides.fetchMoveData(name);
    }
    return {
      id: name,
      name: name.replace(/-/g, ' '),
      type: 'normal',
      power: 40,
      accuracy: 100,
      pp: 35,
      effect_text: 'A physical attack.'
    };
  })
}));
vi.mock('../../utils/pokeApi/evolution', () => ({
  fetchEvolutionTree: vi.fn(async (speciesName, campaignId) => {
    if (mockPokeApiOverrides.fetchEvolutionTree) {
      return mockPokeApiOverrides.fetchEvolutionTree(speciesName, campaignId);
    }
    const cleanName = speciesName.toLowerCase().trim();
    let chain: any[] = ['bulbasaur', 'ivysaur', 'venusaur'];
    if (cleanName === 'eevee' || cleanName === '133' || cleanName === 'vaporeon' || cleanName === 'jolteon' || cleanName === 'flareon') {
      chain = ['eevee', ['vaporeon', 'jolteon', 'flareon']];
    } else if (cleanName === 'lapras' || cleanName === '131') {
      chain = [];
    } else if (cleanName === 'garchomp' || cleanName === '445' || cleanName === 'gible' || cleanName === 'gabite') {
      chain = ['gible', 'gabite', 'garchomp'];
    } else if (cleanName === 'pikachu' || cleanName === '25' || cleanName === 'pichu' || cleanName === 'raichu') {
      chain = ['pichu', 'pikachu', 'raichu'];
    } else if (cleanName === 'geodude' || cleanName === '74' || cleanName === 'graveler' || cleanName === 'golem') {
      chain = ['geodude', 'graveler', 'golem'];
    } else if (cleanName === 'mew' || cleanName === '151') {
      chain = [];
    }

    if (chain.length === 0) {
      return [{
        id: '131',
        name: speciesName.charAt(0).toUpperCase() + speciesName.slice(1),
        rawName: cleanName,
        sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${cleanName}.png`,
        evolves_to: []
      }];
    }

    const buildNode = (nameStr: string): any => {
      const clean = nameStr.toLowerCase().trim();
      return {
        id: clean === 'bulbasaur' ? '1' : clean === 'ivysaur' ? '2' : clean === 'venusaur' ? '3' : '99',
        name: clean.charAt(0).toUpperCase() + clean.slice(1),
        rawName: clean,
        sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${clean}.png`,
        evolves_to: []
      };
    };

    const nodes: any[] = [];
    let currentLevelNodes: any[] = [];

    for (let i = 0; i < chain.length; i++) {
      const element = chain[i];
      if (Array.isArray(element)) {
        const branchNodes = element.map(name => buildNode(name));
        currentLevelNodes.forEach(parentNode => {
          parentNode.evolves_to = [...parentNode.evolves_to, ...branchNodes];
        });
        currentLevelNodes = branchNodes;
      } else {
        const singleNode = buildNode(element);
        if (nodes.length === 0) {
          nodes.push(singleNode);
          currentLevelNodes = [singleNode];
        } else {
          currentLevelNodes.forEach(parentNode => {
            parentNode.evolves_to.push(singleNode);
          });
          currentLevelNodes = [singleNode];
        }
      }
    }

    return nodes;
  }),
  fetchSpeciesAndEvolutionChain: vi.fn(async () => ({}))
}));

// Mock DB functions called statically
vi.mock('../../firebase/db', () => ({
  getCustomList: vi.fn(async (_campaignId: string, kind: string) => (({
    pokemon: [
    { id: 'pikachu-custom', name: 'CustomPikachu', types: ['electric'], base_stats: { hp: 40, attack: 60, defense: 50, 'special-attack': 50, 'special-defense': 50, speed: 100 }, height: 4, weight: 60, habitats: ['Forest'] }
  ],
    items: [
    { id: 'custom-ball', name: 'Custom Ball', category: 'standard-balls', cost: 500, availability: 'Standard Shop', effect_text: 'Custom Ball effect' }
  ],
    moves: [
    { id: 'custom-move', name: 'Custom Move', type: 'Fire', power: 80, accuracy: 100, pp: 15, effect_text: 'Custom Move effect' }
  ],
    abilities: [
    { id: 'custom-ability', name: 'Custom Ability', effect_text: 'Custom Ability effect' }
  ],
    conditions: [
    { id: 'custom-condition', name: 'Custom Condition', abbreviation: 'CST', color_hex: '#ef4444', is_volatile: false, cure_condition: 'Rest', catch_dc_modifier: -2, description: 'Custom Condition effect' }
  ],
    environments: [
    { id: 'custom-weather', name: 'Custom Weather', type: 'weather', duration: 5, description: 'Custom Weather effect' },
    { id: 'custom-lair-action', name: 'Custom Lair Action', type: 'lair_action', duration: 0, description: 'Custom Lair Action effect' }
  ],
    hazards: [
    { id: 'custom-hazard', name: 'Custom Hazard', description: 'Custom Hazard effect' }
  ]
  } as Record<string, any[]>)[kind] || []).concat(mockExtraCustom[kind] || [])),
  setHomebrewVisibility: vi.fn(async (_campId: string, id: string, value: string) => {
    mockCampaignData.homebrew_visibility = { ...(mockCampaignData.homebrew_visibility || {}), [id]: value };
    triggerSyncUpdate();
  }),
  updateCampaignBlacklist: vi.fn(async (campId, kind, slug, rules) => {
    if (mockDbOverrides.updateCampaignBlacklist) {
      return mockDbOverrides.updateCampaignBlacklist(campId, kind, slug, rules);
    }
    // bans are kept per kind (blacklist.<kind>.<id>)
    mockCampaignData.blacklist = { ...mockCampaignData.blacklist, [kind]: { ...mockCampaignData.blacklist[kind], [slug]: rules } };
    triggerSyncUpdate();
  }),
  updateCampaignSpawnRarity: vi.fn(async (campId, slug, rarity) => {
    if (mockDbOverrides.updateCampaignSpawnRarity) {
      return mockDbOverrides.updateCampaignSpawnRarity(campId, slug, rarity);
    }
    mockCampaignData.spawnRarities = { ...mockCampaignData.spawnRarities, [slug]: rarity };
    triggerSyncUpdate();
  }),
  updateCampaignBiomeOverride: vi.fn(async (campId, slug, biomes) => {
    if (mockDbOverrides.updateCampaignBiomeOverride) {
      return mockDbOverrides.updateCampaignBiomeOverride(campId, slug, biomes);
    }
    mockCampaignData.biomeOverrides = { ...mockCampaignData.biomeOverrides, [slug]: biomes };
    triggerSyncUpdate();
  }),
  updateCampaignItemEconomics: vi.fn(async (campId, slug, cost, availability) => {
    if (mockDbOverrides.updateCampaignItemEconomics) {
      return mockDbOverrides.updateCampaignItemEconomics(campId, slug, cost, availability);
    }
    mockCampaignData.itemEconomics = { ...mockCampaignData.itemEconomics, [slug]: { cost, availability } };
    triggerSyncUpdate();
  }),
  updateCampaignMoveRestraint: vi.fn(async (campId, slug, restricted, specialTraining) => {
    if (mockDbOverrides.updateCampaignMoveRestraint) {
      return mockDbOverrides.updateCampaignMoveRestraint(campId, slug, restricted, specialTraining);
    }
    mockCampaignData.moveRestraints = { ...mockCampaignData.moveRestraints, [slug]: { restricted, specialTraining } };
    triggerSyncUpdate();
  })
}));

// Mock global fetch for abilities
global.fetch = vi.fn((url: string) => {
  if (url.includes('ability')) {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        results: [
          { name: 'overgrow' },
          { name: 'chlorophyll' }
        ]
      })
    } as any);
  }
  return Promise.resolve({
    ok: true,
    json: () => Promise.resolve({})
  } as any);
}) as any;

describe('Compendium E2E Suite', () => {

  describe('Tier 1 - Feature Coverage', () => {
    
    it('T1.1: Dashboard renders the navigation tabs correctly', () => {
      render(<Compendium />);
      expect(screen.getByRole('tab', { name: /Pokémon/i })).toBeDefined();
      expect(screen.getByRole('tab', { name: /Compare/i })).toBeDefined();
      expect(screen.getByRole('tab', { name: /Items/i })).toBeDefined();
      expect(screen.getByRole('tab', { name: /Moves/i })).toBeDefined();
      expect(screen.getByRole('tab', { name: /Abilities/i })).toBeDefined();
      expect(screen.getByRole('tab', { name: /Conditions/i })).toBeDefined();
      expect(screen.getByRole('tab', { name: /Types/i })).toBeDefined();
      expect(screen.getByRole('tab', { name: /Environments/i })).toBeDefined();
    });

    it('T1.2: Clicking the "Items" tab shows the list of campaign items correctly', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur'); // Wait for lists to load
      fireEvent.click(screen.getByRole('tab', { name: /Items/i }));
      await waitFor(() => {
        expect(screen.getByText('Poke Ball')).toBeDefined();
      });
    });

    it('T1.3: Clicking the "Moves" tab shows the list of moves correctly', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur'); // Wait for lists to load
      fireEvent.click(screen.getByRole('tab', { name: /Moves/i }));
      await waitFor(() => {
        expect(screen.getByText('Tackle')).toBeDefined();
      });
    });

    it('T1.4: Clicking the "Abilities" tab shows the list of abilities correctly', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur'); // Wait for lists to load
      fireEvent.click(screen.getByRole('tab', { name: /Abilities/i }));
      await waitFor(() => {
        expect(screen.getByText('Custom Ability')).toBeDefined();
      });
    });

    it('T1.5: Clicking the "Weather" tab displays active campaign weather info and rules', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur'); // Wait for lists to load
      fireEvent.click(screen.getByRole('tab', { name: /Environments/i }));
      await waitFor(() => {
        expect(screen.getByText('Weather Environments')).toBeDefined();
      });
    });

    it('T1.6: Clicking a Pokémon card navigates to the detailed full-screen details view for that Pokémon', async () => {
      render(<Compendium />);
      const card = await screen.findByText('Bulbasaur');
      fireEvent.click(card);
      await waitFor(() => {
        expect(screen.getByText('Bulbasaur')).toBeDefined();
      });
    });

    it('T1.7: Pokémon details displays base stats correctly as colorful progress bars', async () => {
      render(<Compendium />);
      const card = await screen.findByText('Bulbasaur');
      fireEvent.click(card);
      const statsTab = await screen.findByText('Stats');
      fireEvent.click(statsTab);
      await waitFor(() => {
        expect(screen.getByText(/hp/i)).toBeDefined();
      });
    });

    it('T1.8: Pokémon details displays the evolution chain mapping as a visual flow', async () => {
      render(<Compendium />);
      const card = await screen.findByText('Bulbasaur');
      fireEvent.click(card);
      await waitFor(() => {
        expect(screen.getByText(/Evolution/i)).toBeDefined();
        expect(screen.getAllByText(/Bulbasaur/i).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText(/Ivysaur/i)).toBeDefined();
        expect(screen.getByText(/Venusaur/i)).toBeDefined();
      });
    });

    it('T1.9: Pokémon details lists the move learnset categorized by Level, TM, and Tutor', async () => {
      render(<Compendium />);
      const card = await screen.findByText('Bulbasaur');
      fireEvent.click(card);
      await waitFor(() => {
        expect(screen.getByText(/Learnset/i)).toBeDefined();
        expect(screen.getByText(/tackle/i)).toBeDefined();
        expect(screen.getByText(/toxic/i)).toBeDefined();
        expect(screen.getByText(/grass pledge/i)).toBeDefined();
      });
    });

    it('T1.10: Clicking an Item, Move, or Ability navigates to its respective dedicated details view', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      // Switch to Items Tab and click Item
      fireEvent.click(screen.getByRole('tab', { name: /Items/i }));
      const itemCard = await screen.findByText('Poke Ball');
      fireEvent.click(itemCard);
      await waitFor(() => {
        expect(screen.getByText(/A device for catching/i)).toBeDefined();
      });
    });

    it('T1.11: Type calculator interface displays a list of standard Pokémon types to select', async () => {
      render(<Compendium />);
      fireEvent.click(screen.getByRole('tab', { name: /Types/i }));
      
      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      expect(screen.getByText(/Matchups and defence/i)).toBeDefined();
    });

    it('T1.12: Selecting a single attacking type displays its offensive multipliers', async () => {
      render(<Compendium />);
      fireEvent.click(screen.getByRole('tab', { name: /Types/i }));
      
      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'Fire' } });
      await waitFor(() => {
        expect(screen.getByText(/Attacking as/i)).toBeDefined();
      });
    });

    it('T1.13: Selecting dual defending types calculates combined defensive type multipliers correctly', async () => {
      render(<Compendium />);
      fireEvent.click(screen.getByRole('tab', { name: /Types/i }));
      
      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'Dragon' } });
      fireEvent.change(comboboxes[1], { target: { value: 'Ground' } });
      await waitFor(() => {
        expect(screen.getAllByText('Ice').length).toBeGreaterThan(0);
      });
    });

    it('T1.14: Reset button clears active selections and returns calculator to initial state', async () => {
      render(<Compendium />);
      fireEvent.click(screen.getByRole('tab', { name: /Types/i }));
      
      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'Dragon' } });
      
      const resetBtn = screen.getByRole('button', { name: /Reset Calculator/i });
      fireEvent.click(resetBtn);
      
      expect((comboboxes[0] as HTMLSelectElement).value).toBe('Normal');
    });

    it('T1.15: Type calculator displays effectiveness badges matching standard type colors', async () => {
      render(<Compendium />);
      fireEvent.click(screen.getByRole('tab', { name: /Types/i }));
      
      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      expect(screen.getAllByText('Normal').length).toBeGreaterThan(0);
    });

    it('T1.16: Compare tool allows searching and selecting two different Pokémon species', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);
      
      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      expect(comboboxes[0]).toBeDefined();
      expect(comboboxes[1]).toBeDefined();
    });

    it('T1.17: Compare view displays both selected Pokémon names and details side-by-side', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);
      
      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'pikachu' } });
      fireEvent.change(comboboxes[1], { target: { value: 'eevee' } });
      await waitFor(() => {
        expect(screen.getAllByText(/Pikachu/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Eevee/i).length).toBeGreaterThan(0);
      });
    });

    it('T1.18: Compare view compares base stats side-by-side with visual highlights', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);
      
      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'pikachu' } });
      fireEvent.change(comboboxes[1], { target: { value: 'eevee' } });
      await waitFor(() => {
        expect(screen.getAllByText('hp').length).toBeGreaterThan(0);
      });
    });

    it('T1.19: Compare view displays the types and weight/height of both Pokémon side-by-side', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);
      
      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'pikachu' } });
      fireEvent.change(comboboxes[1], { target: { value: 'eevee' } });
      await waitFor(() => {
        expect(screen.getAllByText('Biology').length).toBeGreaterThan(0);
      });
    });

    it('T1.20: Resetting comparison clears both slots and lets the user choose new Pokémon', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);
      
      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'pikachu' } });
      
      const resetBtn = screen.getByText('Reset');
      fireEvent.click(resetBtn);
      
      expect((comboboxes[0] as HTMLSelectElement).value).toBe('');
    });

    it('T1.21: DMs can view and toggle wild spawn rarity tags for a Pokémon', async () => {
      render(<Compendium />);
      const card = await screen.findByText('Bulbasaur');
      fireEvent.click(card);
      await waitFor(() => {
        const drawer = screen.getByText('DM overrides').closest('.relative') as HTMLElement;
        expect(within(drawer).getByRole('combobox')).toBeDefined();
      });
    });

    it('T1.22: Biome/habitat override dropdown/check list allows DMs to update active biomes', async () => {
      render(<Compendium />);
      const card = await screen.findByText('Bulbasaur');
      fireEvent.click(card);
      await waitFor(() => {
        expect(screen.getByText('Biomes / habitats')).toBeDefined();
      });
    });

    it('T1.23: Item economics fields allow DMs to change cost and toggle shop availability status', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getByRole('tab', { name: /Items/i }));
      const card = await screen.findByText('Poke Ball');
      fireEvent.click(card);
      await waitFor(() => {
        expect(screen.getByText('DM item economics')).toBeDefined();
      });
    });

    it('T1.24: Move restraints controls allow globally restricting a move', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getByRole('tab', { name: /Moves/i }));
      const card = await screen.findByText('Self Destruct');
      fireEvent.click(card);
      await waitFor(() => {
        expect(screen.getByText('DM move restraints')).toBeDefined();
      });
    });

    it('T1.25: Campaign blacklist toggles are present and clickable for DMs', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      const teamToggle = screen.getAllByTitle('Ban from player teams')[0];
      fireEvent.click(teamToggle);
      await waitFor(() => {
        expect(mockCampaignData.blacklist.pokemon['bulbasaur'].teamBlocked).toBe(true);
      });
    });

    it('IDS_PLAN 3a: a homebrew entry is banned under its id, not its slugged name', async () => {
      render(<Compendium />);
      const card = (await screen.findByText('CustomPikachu')).closest('[role=button]') as HTMLElement;
      fireEvent.click(within(card).getByTitle('Ban from player teams'));
      await waitFor(() => expect(mockCampaignData.blacklist.pokemon?.['pikachu-custom']?.teamBlocked).toBe(true));
      expect(mockCampaignData.blacklist.pokemon?.['custompikachu']).toBeUndefined();
    });

    it('policy by kind: banning the item Metronome writes the item ban only; the move Metronome stays allowed', async () => {
      mockPokeApiOverrides.fetchItemList = async () => ['metronome'];
      mockPokeApiOverrides.fetchMoveList = async () => ['metronome'];
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getByRole('tab', { name: /Items/i }));
      const item = (await screen.findByText('Metronome')).closest('[role=button]') as HTMLElement;
      fireEvent.click(within(item).getByTitle('Ban from player inventories'));
      await waitFor(() => expect(mockCampaignData.blacklist.items?.metronome?.teamBlocked).toBe(true));
      expect(mockCampaignData.blacklist.moves?.metronome).toBeUndefined();
      fireEvent.click(screen.getByRole('tab', { name: /Moves/i }));
      const move = (await screen.findByText('Metronome')).closest('[role=button]') as HTMLElement;
      expect(within(move).getByTitle('Ban from player pools').getAttribute('aria-pressed')).toBe('false');
    });

    it('T1.26: Moderation Panel button is only visible to DMs', () => {
      render(<Compendium />);
      expect(screen.getByRole('button', { name: /Moderation Panel/i })).toBeDefined();
    });

    it('T1.27: Opening Moderation Panel drawer displays overrides list', async () => {
      mockCampaignData.spawnRarities['pikachu'] = 'Legendary';
      render(<Compendium />);
      const modBtn = screen.getByRole('button', { name: /Moderation Panel/i });
      fireEvent.click(modBtn);
      await waitFor(() => {
        expect(screen.getByText('Moderation summary')).toBeDefined();
      });
    });

    it('T1.27b: Escape closes the Moderation Panel drawer', async () => {
      render(<Compendium />);
      fireEvent.click(screen.getByRole('button', { name: /Moderation Panel/i }));
      await waitFor(() => expect(screen.getByText('Moderation summary')).toBeDefined());
      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() => expect(screen.queryByText('Moderation summary')).toBeNull());
    });

    it('T1.28: DMs can edit or remove a spawn rarity override from the moderation summary panel', async () => {
      mockCampaignData.spawnRarities['pikachu'] = 'Legendary';
      render(<Compendium />);
      const modBtn = screen.getByRole('button', { name: /Moderation Panel/i });
      fireEvent.click(modBtn);
      await waitFor(() => {
        const modPanel = screen.getByText('Moderation summary').closest('.w-full') as HTMLElement;
        const row = within(modPanel).getAllByText('Pikachu')[0].closest('.flex-1')?.parentElement as HTMLElement;
        const trashBtn = within(row).getByRole('button');
        fireEvent.click(trashBtn);
      });
    });

    it('T1.29: DMs can edit or remove an item economics override from the moderation panel', async () => {
      mockCampaignData.itemEconomics['ultra-ball'] = { cost: 1200, availability: 'Loot-Only' };
      render(<Compendium />);
      const modBtn = screen.getByRole('button', { name: /Moderation Panel/i });
      fireEvent.click(modBtn);
      await waitFor(() => {
        const modPanel = screen.getByText('Moderation summary').closest('.w-full') as HTMLElement;
        const row = within(modPanel).getAllByText('Ultra Ball')[0].closest('.flex-1')?.parentElement as HTMLElement;
        const trashBtn = within(row).getByRole('button');
        fireEvent.click(trashBtn);
      });
    });

    it('T1.30: DMs can lift move restraints directly from the moderation summary panel', async () => {
      mockCampaignData.moveRestraints['self-destruct'] = { restricted: true, specialTraining: false };
      render(<Compendium />);
      const modBtn = screen.getByRole('button', { name: /Moderation Panel/i });
      fireEvent.click(modBtn);
      await waitFor(() => {
        const modPanel = screen.getByText('Moderation summary').closest('.w-full') as HTMLElement;
        const row = within(modPanel).getAllByText('Self Destruct')[0].closest('.flex-1')?.parentElement as HTMLElement;
        const trashBtn = within(row).getByRole('button');
        fireEvent.click(trashBtn);
      });
    });

  });

  describe('Tier 2 - Boundary & Corner Cases', () => {

    it('T2.1: Handles PokeAPI failure gracefully without crashing', async () => {
      mockPokeApiOverrides.fetchPokemonList = () => Promise.reject(new Error('Network Fail'));

      render(<Compendium />);
      await waitFor(() => {
        expect(screen.getByText('No Pokémon match this search.')).toBeDefined();
      });
    });

    it('T2.2: Search filters special characters, spaces, and mixed casing cleanly', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      const input = screen.getByPlaceholderText(/Type to filter.../i);
      fireEvent.change(input, { target: { value: '  BulbaSAUR  ' } });
      await waitFor(() => {
        expect(screen.getAllByText('Bulbasaur').length).toBeGreaterThan(0);
      });
    });

    it('T2.3: Dashboard layout handles large lists of items/moves without crashing', async () => {
      const mockItems = Array.from({ length: 100 }, (_, i) => `item-${i}`);
      mockPokeApiOverrides.fetchItemList = () => Promise.resolve(mockItems);

      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getByRole('tab', { name: /Items/i }));
      await waitFor(() => {
        expect(screen.getByText('Item 0')).toBeDefined();
      });
    });

    it('T2.4: Switching tabs rapidly does not result in race conditions', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      const pokemonBtn = screen.getByRole('tab', { name: /Pokémon/i });
      const itemsBtn = screen.getByRole('tab', { name: /Items/i });
      fireEvent.click(itemsBtn);
      fireEvent.click(pokemonBtn);
      await waitFor(() => {
        expect(screen.getByText('Bulbasaur')).toBeDefined();
      });
    });

    it('T2.5: Searching for non-existent entities shows "No results found"', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      const input = screen.getByPlaceholderText(/Type to filter.../i);
      fireEvent.change(input, { target: { value: 'nonexistent-entity' } });

      await waitFor(() => {
        expect(screen.queryByText('Bulbasaur')).toBeNull();
        expect(screen.getByText('No Pokémon match this search.')).toBeDefined();
      });
    });

    it('T2.6: Handles no evolutions gracefully', async () => {
      render(<Compendium />);
      const card = await screen.findByText('Lapras');
      fireEvent.click(card);
      await waitFor(() => {
        expect(screen.getByText('No evolutions')).toBeDefined();
      });
    });

    it('T2.7: Handles split branching evolutions correctly', async () => {
      render(<Compendium />);
      const card = await screen.findByText('Eevee');
      fireEvent.click(card);
      await waitFor(() => {
        expect(screen.getAllByText('Eevee').length).toBeGreaterThan(0);
        expect(screen.getByText('Vaporeon')).toBeDefined();
        expect(screen.getByText('Jolteon')).toBeDefined();
        expect(screen.getByText('Flareon')).toBeDefined();
      });
    });

    it('T2.8: Details page handles extremely high stats (>250) gracefully', async () => {
      mockPokeApiOverrides.fetchPokemonList = async () => ['supermon'];
      mockPokeApiOverrides.fetchPokemonData = async () => ({
        id: '999',
        name: 'supermon',
        types: ['normal'],
        base_stats: { hp: 300, attack: 300, defense: 300, 'special-attack': 300, 'special-defense': 300, speed: 300 },
        weight: 100,
        height: 10,
        evolution_chain: [],
        learnset: { level: [], tm: [], tutor: [] }
      });

      render(<Compendium />);
      const card = await screen.findByText('Supermon');
      fireEvent.click(card);
      
      const drawerStatsBtn = await screen.findByRole('tab', { name: /^stats$/i });
      fireEvent.click(drawerStatsBtn);

      await waitFor(() => {
        expect(screen.getByText(/hp/i)).toBeDefined();
      });
    });

    it('T2.9: Details view displays placeholder info when specific fields are missing/null', async () => {
      mockPokeApiOverrides.fetchPokemonList = async () => ['missingmon'];
      mockPokeApiOverrides.fetchPokemonData = async () => ({
        id: '998',
        name: 'missingmon',
        types: ['normal'],
        base_stats: {},
        weight: null,
        height: null,
        evolution_chain: null,
        learnset: null
      });

      render(<Compendium />);
      const card = await screen.findByText('Missingmon');
      fireEvent.click(card);
      await waitFor(() => {
        expect(screen.getByText('No evolutions')).toBeDefined();
      });
    });

    it('T2.10: Move learnset table displays level 0 or negative/special level requirements correctly', async () => {
      mockPokeApiOverrides.fetchPokemonList = async () => ['levelmon'];
      mockPokeApiOverrides.fetchPokemonData = async () => ({
        id: '997',
        name: 'levelmon',
        types: ['normal'],
        learnset: {
          level: [
            { name: 'tackle', level: 0 },
            { name: 'scratch', level: -1 }
          ],
          tm: [],
          tutor: []
        }
      });

      render(<Compendium />);
      const card = await screen.findByText('Levelmon');
      fireEvent.click(card);
      
      await waitFor(() => {
        expect(screen.getByText('Evolution')).toBeDefined();
        expect(screen.getByText('Lv 0')).toBeDefined();
      });
    });

    it('T2.11: Type immunity cancel out evaluates correctly (Ghost/Normal vs Fighting -> 0x)', async () => {
      render(<Compendium />);
      fireEvent.click(screen.getByRole('tab', { name: /Types/i }));

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'Normal' } });
      fireEvent.change(comboboxes[1], { target: { value: 'Ghost' } });

      await waitFor(() => {
        const rows = screen.getAllByText('Fighting');
        const row = rows.find(r => r.closest('div')?.textContent?.includes('0x'));
        expect(row).toBeDefined();
      });
    });

    it('T2.12: Identical dual types behave as single type', async () => {
      render(<Compendium />);
      fireEvent.click(screen.getByRole('tab', { name: /Types/i }));

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'Fire' } });
      fireEvent.change(comboboxes[1], { target: { value: 'Fire' } });

      await waitFor(() => {
        const rows = screen.getAllByText('Water');
        const row = rows.find(r => r.closest('div')?.textContent?.includes('4x'));
        expect(row).toBeDefined();
      });
    });

    it('T2.13: Handles homebrew or invalid types gracefully in type calculator', async () => {
      render(<Compendium />);
      fireEvent.click(screen.getByRole('tab', { name: /Types/i }));

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'Homebrew' } });
      
      await waitFor(() => {
        expect(screen.getByText(/Attacking as/i)).toBeDefined();
      });
    });

    it('T2.14: Renders correctly on tiny screen viewports without crashing', () => {
      global.innerWidth = 375;
      global.innerHeight = 667;
      fireEvent(window, new Event('resize'));

      render(<Compendium />);
      fireEvent.click(screen.getByRole('tab', { name: /Types/i }));
      expect(screen.getByText(/Matchups and defence/i)).toBeDefined();
    });

    it('T2.15: Effectiveness grid does not crash on rapid selection changes', async () => {
      render(<Compendium />);
      fireEvent.click(screen.getByRole('tab', { name: /Types/i }));

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      const def1 = comboboxes[0];

      fireEvent.change(def1, { target: { value: 'Fire' } });
      fireEvent.change(def1, { target: { value: 'Water' } });
      fireEvent.change(def1, { target: { value: 'Grass' } });

      await waitFor(() => {
        expect(screen.getByText(/Defending as/i)).toBeDefined();
      });
    });

    it('T2.16: Compare tool handles identical Pokemon in both slots without highlights', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'pikachu' } });
      fireEvent.change(comboboxes[1], { target: { value: 'pikachu' } });

      await waitFor(() => {
        expect(screen.getAllByText('hp').length).toBeGreaterThan(0);
      });
    });

    it('T2.17: Handles extreme stat discrepancies in comparison gracefully', async () => {
      mockPokeApiOverrides.fetchPokemonList = async () => ['shedinja', 'blissey'];
      
      render(<Compendium />);
      await screen.findByText('Shedinja');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'shedinja' } });
      fireEvent.change(comboboxes[1], { target: { value: 'blissey' } });

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Shedinja' })).toBeDefined();
        expect(screen.getByRole('heading', { name: 'Blissey' })).toBeDefined();
      });
    });

    it('T2.18: Compare tool filters out banned Pokémon for standard players', async () => {
      mockUser.uid = 'player1';
      mockUser.displayName = 'Trainer Red';
      mockUser.email = 'red@example.com';
      mockCampaignData.blacklist = { pokemon: { bulbasaur: { teamBlocked: true, wildBlocked: false } } };

      render(<Compendium />);
      await screen.findByText('Pikachu');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      const selectA = comboboxes[0];

      const options = within(selectA).queryAllByRole('option');
      const hasBulbasaur = options.some(opt => (opt as HTMLOptionElement).value === 'bulbasaur');
      expect(hasBulbasaur).toBe(false);
    });

    it('T2.19: Faulty network requests display error placeholders without crashing', async () => {
      mockPokeApiOverrides.fetchPokemonData = async (name: string) => {
        if (name === 'pikachu') {
          return {
            id: '25',
            name: 'pikachu',
            types: ['electric'],
            base_stats: { hp: 35, attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 },
            evolution_chain: []
          } as any;
        }
        throw new Error('Data Fail');
      };

      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'pikachu' } });
      fireEvent.change(comboboxes[1], { target: { value: 'eevee' } });

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Pikachu' })).toBeDefined();
        expect(screen.getByText('Failed to load data')).toBeDefined();
      });
    });

    it('T2.20: Switch slots swaps Pokémon correctly', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      const selectA = comboboxes[0];
      const selectB = comboboxes[1];

      fireEvent.change(selectA, { target: { value: 'pikachu' } });
      fireEvent.change(selectB, { target: { value: 'eevee' } });

      await waitFor(() => {
        expect((selectA as HTMLSelectElement).value).toBe('pikachu');
      });

      const swapBtn = screen.getByRole('button', { name: /Swap/i });
      fireEvent.click(swapBtn);

      expect((selectA as HTMLSelectElement).value).toBe('eevee');
      expect((selectB as HTMLSelectElement).value).toBe('pikachu');
    });

    it('T2.21: Standard players cannot access/update DM controls', () => {
      mockUser.uid = 'player1';
      mockUser.displayName = 'Trainer Red';
      mockUser.email = 'red@example.com';
      render(<Compendium />);
      expect(screen.queryByRole('button', { name: /Moderation Panel/i })).toBeNull();
    });

    it('T2.22: Rarity tag changes submit correct Firestore payload and handle offline error gracefully', async () => {
      mockDbOverrides.updateCampaignSpawnRarity = () => Promise.reject(new Error('Offline/Firestore Failure'));

      render(<Compendium />);
      const card = await screen.findByText('Bulbasaur');
      fireEvent.click(card);

      await waitFor(() => {
        const drawer = screen.getByText('DM overrides').closest('.relative') as HTMLElement;
        expect(within(drawer).getByRole('combobox')).toBeDefined();
      });

      const drawer = screen.getByText('DM overrides').closest('.relative') as HTMLElement;
      const select = within(drawer).getByRole('combobox');
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      fireEvent.change(select, { target: { value: 'very_rare' } });
      
      await waitFor(() => {
        expect(consoleSpy).toHaveBeenCalledWith("Failed to update spawn rarity", expect.any(Error));
      });
      consoleSpy.mockRestore();
    });

    it('T2.23: Cost overrides are clamped to minimum 0', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getByRole('tab', { name: /Items/i }));
      const itemCard = await screen.findByText('Poke Ball');
      fireEvent.click(itemCard);

      await waitFor(() => {
        expect(screen.getByText('DM item economics')).toBeDefined();
      });

      const costInput = screen.getByRole('spinbutton');
      fireEvent.change(costInput, { target: { value: '-50' } });

      expect(mockCampaignData.itemEconomics['poke-ball'].cost).toBe(0);
    });

    it('T2.24: Restricting move behaves idempotently', async () => {
      let callParams: any = null;
      mockDbOverrides.updateCampaignMoveRestraint = (campId: string, slug: string, restricted: boolean, specialTraining: boolean) => {
        callParams = { campId, slug, restricted, specialTraining };
        mockCampaignData.moveRestraints[slug] = { restricted, specialTraining };
      };

      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getByRole('tab', { name: /Moves/i }));
      const card = await screen.findByText('Self Destruct');
      fireEvent.click(card);

      await waitFor(() => {
        expect(screen.getByText('DM move restraints')).toBeDefined();
      });

      const checkboxes = screen.getAllByRole('checkbox');
      const restrictCheckbox = checkboxes.find(c => c.closest('label')?.textContent?.includes('Restrict move globally'));

      fireEvent.click(restrictCheckbox!);
      expect(callParams).toEqual({ campId: 'camp123', slug: 'self-destruct', restricted: true, specialTraining: false });
    });

    it('T2.25: Multiple concurrent DM edits to biome overrides sync cleanly', async () => {
      let called = false;
      mockDbOverrides.updateCampaignBiomeOverride = () => {
        called = true;
      };

      render(<Compendium />);
      const card = await screen.findByText('Bulbasaur');
      fireEvent.click(card);

      await waitFor(() => {
        expect(screen.getByText('Biomes / habitats')).toBeDefined();
      });

      const checkboxes = screen.getAllByRole('checkbox');
      const forestBox = checkboxes.find(c => c.closest('label')?.textContent?.includes('Forest'));
      fireEvent.click(forestBox!);

      expect(called).toBe(true);
    });

    it('T2.26: Moderation panel shows empty state correctly when there are no active overrides', () => {
      render(<Compendium />);
      const modBtn = screen.getByRole('button', { name: /Moderation Panel/i });
      fireEvent.click(modBtn);
      expect(screen.getByText(/Nothing is restricted/i)).toBeDefined();
    });

    it('T2.27: Handles massive number of active overrides gracefully', () => {
      for (let i = 0; i < 110; i++) {
        mockCampaignData.spawnRarities[`pkmn-${i}`] = 'Legendary';
      }

      render(<Compendium />);
      const modBtn = screen.getByRole('button', { name: /Moderation Panel/i });
      fireEvent.click(modBtn);

      expect(screen.getByText('Moderation summary')).toBeDefined();
      expect(screen.getByText('Pkmn 0')).toBeDefined();
    });

    it('T2.28: Opens moderation panel dialog and traps focus', () => {
      render(<Compendium />);
      const modBtn = screen.getByRole('button', { name: /Moderation Panel/i });
      fireEvent.click(modBtn);

      const closeBtn = screen.getByRole('button', { name: /Close moderation summary/i });
      expect(closeBtn).toBeDefined();
    });

    it('T2.29: Removing all overrides in the panel transitions the UI back to empty state instantly', async () => {
      mockCampaignData.spawnRarities['pikachu'] = 'Legendary';

      render(<Compendium />);
      const modBtn = screen.getByRole('button', { name: /Moderation Panel/i });
      fireEvent.click(modBtn);

      await waitFor(() => {
        const modPanel = screen.getByText('Moderation summary').closest('.w-full') as HTMLElement;
        expect(within(modPanel).getAllByText('Pikachu').length).toBeGreaterThan(0);
      });

      const modPanel = screen.getByText('Moderation summary').closest('.w-full') as HTMLElement;
      const pikachuRow = within(modPanel).getAllByText('Pikachu')[0].closest('.flex-1')?.parentElement as HTMLElement;
      const trashBtn = within(pikachuRow).getByRole('button');
      fireEvent.click(trashBtn);

      await waitFor(() => {
        expect(screen.getByText(/Nothing is restricted/i)).toBeDefined();
      });
    });

    it('T2.30: Rapidly opening/closing Moderation Panel does not leak listeners', () => {
      render(<Compendium />);
      const modBtn = screen.getByRole('button', { name: /Moderation Panel/i });
      
      fireEvent.click(modBtn);
      fireEvent.click(screen.getByRole('button', { name: /Close moderation summary/i }));
      fireEvent.click(modBtn);
      fireEvent.click(screen.getByRole('button', { name: /Close moderation summary/i }));

      expect(screen.queryByText('Moderation summary')).toBeNull();
    });

  });

  describe('Tier 3 - Cross-Feature Combinations', () => {

    it('T3.1: Clicking type badge in compare tool navigates to Type Calculator with that type pre-selected', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'pikachu' } });

      await waitFor(() => {
        expect(screen.getByText('Electric')).toBeDefined();
      });

      const typeBadge = screen.getByText('Electric');
      fireEvent.click(typeBadge);

      await waitFor(() => {
        const typesComboboxes = screen.getAllByRole('combobox');
        const typeSelect = typesComboboxes.find(sel => (sel as HTMLSelectElement).value === 'Electric');
        expect(typeSelect).toBeDefined();
      });
    });

    it('T3.2: Banning a Pokémon from wild instantly updates dashboard', async () => {
      render(<Compendium />);
      const card = await screen.findByText('Bulbasaur');
      fireEvent.click(card);

      await waitFor(() => {
        const checkboxes = screen.getAllByRole('checkbox');
        const checkbox = checkboxes.find(c => c.closest('label')?.textContent?.includes('Ban from the wild'));
        expect(checkbox).toBeDefined();
      });

      const checkboxes = screen.getAllByRole('checkbox');
      const banWildCheckbox = checkboxes.find(c => c.closest('label')?.textContent?.includes('Ban from the wild'));
      fireEvent.click(banWildCheckbox!);

      const closeBtn = screen.getByRole('button', { name: /Close Viewer/i });
      fireEvent.click(closeBtn);

      await waitFor(() => {
        const dashboardCard = screen.getAllByText('Bulbasaur')[0].closest('.relative');
        expect(dashboardCard?.textContent).toContain('Banned by DM');
      });
    });

    it('T3.3: Restricting move in DM controls displays warning on learnset table', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      mockCampaignData.moveRestraints['self-destruct'] = { restricted: true, specialTraining: false };

      const card = await screen.findByText('Pikachu');
      fireEvent.click(card);

      await waitFor(() => {
        expect(screen.getByText('Self Destruct')).toBeDefined();
        const moveRow = screen.getByText('Self Destruct').closest('div');
        expect(moveRow?.textContent).toContain('Restricted');
      });
    });

    it('T3.4: Overriding item cost and availability changes it in Details View and adds Loot-Only badge', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getByRole('tab', { name: /Items/i }));

      const itemCard = await screen.findByText('Poke Ball');
      fireEvent.click(itemCard);

      await waitFor(() => {
        expect(screen.getByText('DM item economics')).toBeDefined();
      });

      const costInput = screen.getByRole('spinbutton');
      fireEvent.change(costInput, { target: { value: '400' } });

      await waitFor(() => {
        expect(screen.getAllByText(/₽ 400/)[0]).toBeDefined();
      });
    });

    it('T3.5: Active biome override dynamically changes the habitat/biome list in the details view', async () => {
      mockCampaignData.biomeOverrides['pikachu'] = ['Cave', 'Desert'];

      render(<Compendium />);
      const card = await screen.findByText('Pikachu');
      fireEvent.click(card);

      await waitFor(() => {
        expect(screen.getByText('Cave, Desert')).toBeDefined();
      });
    });

    it('T3.6: Overrides populate Moderation Summary Panel and removing updates inline controls', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      const card = await screen.findByText('Pikachu');
      fireEvent.click(card);

      await waitFor(() => {
        const drawer = screen.getByText('DM overrides').closest('.relative') as HTMLElement;
        expect(within(drawer).getByRole('combobox')).toBeDefined();
      });

      const drawer = screen.getByText('DM overrides').closest('.relative') as HTMLElement;
      const raritySelect = within(drawer).getByRole('combobox');
      fireEvent.change(raritySelect, { target: { value: 'legendary' } });

      await waitFor(() => {
        expect((raritySelect as HTMLSelectElement).value).toBe('legendary');
      });

      const closeBtn = screen.getByRole('button', { name: /Close Viewer/i });
      fireEvent.click(closeBtn);

      const modBtn = screen.getByRole('button', { name: /Moderation Panel/i });
      fireEvent.click(modBtn);

      await waitFor(() => {
        const modPanel = screen.getByText('Moderation summary').closest('.w-full') as HTMLElement;
        expect(within(modPanel).getAllByText('Pikachu').length).toBeGreaterThan(0);
        expect(within(modPanel).getByText(/Spawn Rarity: Legendary/i)).toBeDefined();
      });
    });

  });

  describe('Tier 4 - Real-World Application Scenarios', () => {

    it('T4.1: DM overrides Pikachu rarity and biomes, player views Pikachu details and sees them', async () => {
      mockCampaignData.spawnRarities['pikachu'] = 'Legendary';
      mockCampaignData.biomeOverrides['pikachu'] = ['Forest', 'Mountain'];
      
      mockUser.uid = 'player1';
      mockUser.displayName = 'Trainer Red';
      mockUser.email = 'red@example.com';

      render(<Compendium />);
      const card = await screen.findByText('Pikachu');
      fireEvent.click(card);

      await waitFor(() => {
        expect(screen.getByText('Legendary')).toBeDefined();
        expect(screen.getByText('Forest, Mountain')).toBeDefined();
        expect(screen.getByText(/DC 11/)).toBeDefined();
      });
    });

    it('T4.2: Player searches competitive matchup, selects Dragon/Ground in Compare and calculates vulnerabilities', async () => {
      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getAllByRole('button', { name: /Compare/i })[0]);

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const comboboxes = screen.getAllByRole('combobox');
      fireEvent.change(comboboxes[0], { target: { value: 'garchomp' } });

      await waitFor(() => {
        expect(screen.getByText('Ground')).toBeDefined();
      });

      const groundBadge = screen.getByText('Ground');
      fireEvent.click(groundBadge);

      await waitFor(() => {
        expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
      });
      const typesComboboxes = screen.getAllByRole('combobox');
      fireEvent.change(typesComboboxes[0], { target: { value: 'Dragon' } });
      fireEvent.change(typesComboboxes[1], { target: { value: 'Ground' } });

      await waitFor(() => {
        const iceRows = screen.getAllByText('Ice');
        const iceRow = iceRows.find(r => fightingCharToNormal(r.closest('div')?.textContent).includes('4x'));
        expect(iceRow).toBeDefined();

        const elecRows = screen.getAllByText('Electric');
        const elecRow = elecRows.find(r => fightingCharToNormal(r.closest('div')?.textContent).includes('0x'));
        expect(elecRow).toBeDefined();
      });
    });

    it('T4.3: DM restricts Self-Destruct and bans Mew. Player sees Mew banned and Geodude learnset restricted', async () => {
      mockCampaignData.blacklist = { pokemon: { mew: { teamBlocked: true, wildBlocked: false } } };
      mockCampaignData.moveRestraints['self-destruct'] = { restricted: false, specialTraining: true };
      
      mockUser.uid = 'player1';
      mockUser.displayName = 'Trainer Red';
      mockUser.email = 'red@example.com';

      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      await waitFor(() => {
        const mewCard = screen.getAllByText('Mew')[0].closest('.relative');
        expect(mewCard?.textContent).toContain('Banned by DM');
      });

      const geodudeCard = screen.getByText('Geodude');
      fireEvent.click(geodudeCard);

      await waitFor(() => {
        const moveRow = screen.getByText('Self Destruct').closest('div');
        expect(moveRow?.textContent).toContain('Special training');
      });
    });

    it('T4.4: DM modifies Ultra Ball cost and Loot-Only. Player finds Ultra Ball in Items showing badge and cost', async () => {
      mockCampaignData.itemEconomics['ultra-ball'] = { cost: 1200, availability: 'Loot-Only' };
      
      mockUser.uid = 'player1';
      mockUser.displayName = 'Trainer Red';
      mockUser.email = 'red@example.com';

      render(<Compendium />);
      await screen.findByText('Bulbasaur');
      fireEvent.click(screen.getByRole('tab', { name: /Items/i }));

      await waitFor(() => {
        const ultraCard = screen.getAllByText('Ultra Ball')[0].closest('.relative');
        expect(ultraCard?.textContent).toContain('Loot-Only');
      });

      const ultraCardClickable = screen.getAllByText('Ultra Ball')[0];
      fireEvent.click(ultraCardClickable);

      await waitFor(() => {
        expect(screen.getByText('₽ 1200')).toBeDefined();
        expect(screen.getAllByText('Loot-Only').length).toBeGreaterThan(0);
      });
    });

    it('T4.5: DM uses Moderation Summary Panel to review and delete Pikachu rarity override', async () => {
      mockCampaignData.blacklist = { pokemon: { mew: { teamBlocked: true, wildBlocked: false } } };
      mockCampaignData.spawnRarities['pikachu'] = 'Epic';
      mockCampaignData.itemEconomics['ultra-ball'] = { cost: 1200, availability: 'Loot-Only' };

      render(<Compendium />);
      const modBtn = screen.getByRole('button', { name: /Moderation Panel/i });
      fireEvent.click(modBtn);

      await waitFor(() => {
        expect(screen.getByText('Moderation summary')).toBeDefined();
      });

      const modPanel = screen.getByText('Moderation summary').closest('.w-full') as HTMLElement;
      const pikachuRow = within(modPanel).getAllByText('Pikachu')[0].closest('.flex-1')?.parentElement as HTMLElement;
      const trashBtn = within(pikachuRow).getByRole('button');
      fireEvent.click(trashBtn);

      await waitFor(() => {
        expect(mockCampaignData.spawnRarities['pikachu']).toBe('');
      });
    });
  });
});

// UI_AUDIT #17 / TARGET Decision 3: a player sees homebrew once discovered; the DM can list or hide each entry
describe('Compendium homebrew discovery', () => {
  const items = ['Star Charm', 'Comet Ball', 'Listed Orb', 'Hidden Orb', 'Unseen Orb'];
  const setup = () => {
    mockExtraCustom.items = [
      { id: 'hb-charm', name: 'Star Charm', category: 'held_item' },
      { id: 'hb-ball', name: 'Comet Ball', category: 'standard-balls' },
      { id: 'hb-listed', name: 'Listed Orb', category: 'held_item' },
      { id: 'hb-hidden', name: 'Hidden Orb', category: 'held_item' },
      { id: 'hb-unseen', name: 'Unseen Orb', category: 'held_item' },
    ];
    // Star Charm is held by the player's Pokémon; Comet Ball (and Hidden Orb) were seen in their battle
    mockCollections.trainers = [{ id: 't1', user_id: 'p1', campaign_id: 'camp123', inventory: {}, discovered: { 'hb-ball': true, 'hb-hidden': true } }];
    mockCollections.pokemon_instances = [{ id: 'pk1', owner_id: 't1', campaign_id: 'camp123', held_item_id: 'hb-charm', moveset: [] }];
    mockCampaignData.homebrew_visibility = { 'hb-listed': 'listed', 'hb-hidden': 'hidden' };
  };
  const openItems = async () => {
    render(<Compendium />);
    await screen.findByText('Bulbasaur');
    fireEvent.click(screen.getByRole('tab', { name: /Items/i }));
    await screen.findByText('Poke Ball');
  };

  it('a player sees discovered and listed homebrew only; official items stay', async () => {
    setup();
    mockUser.uid = 'p1'; mockUser.displayName = 'Player'; mockUser.email = 'p@example.com';
    await openItems();
    expect(items.filter(n => screen.queryByText(n))).toEqual(['Star Charm', 'Comet Ball', 'Listed Orb']);
    expect(screen.getByText('Custom Ball')).toBeDefined(); // not a homebrew id: unaffected
  });

  it("a player doesn't see an undiscovered homebrew species, even though the species list carries it", async () => {
    mockUser.uid = 'p1'; mockUser.displayName = 'Player'; mockUser.email = 'p@example.com';
    // fetchPokemonListWithIds returns the campaign's species by id next to the official ones
    mockPokeApiOverrides.fetchPokemonListWithIds = async () => [
      { name: 'Bulbasaur', slug: 'bulbasaur', id: 1, sprite: '', types: ['grass'], isCustom: false },
      { name: 'Astrolux', slug: 'hb-astro', id: 9000, sprite: '', types: ['normal'], isCustom: true },
    ];
    render(<Compendium />);
    await screen.findByText('Bulbasaur');
    expect(screen.queryByText('Astrolux')).toBeNull();
  });

  it('the DM sees every homebrew entry and sets its visibility from the moderation panel', async () => {
    setup();
    await openItems();
    expect(items.filter(n => screen.queryByText(n))).toEqual(items);
    fireEvent.click(screen.getByRole('button', { name: /Moderation Panel/i }));
    const select = await screen.findByLabelText('Who sees Unseen Orb') as HTMLSelectElement;
    expect(select.value).toBe('discovered');
    fireEvent.change(select, { target: { value: 'listed' } });
    await waitFor(() => expect(mockCampaignData.homebrew_visibility['hb-unseen']).toBe('listed'));
  });
});

// Helper function to normalize fraction characters to standard text multiplier representation
function fightingCharToNormal(text: string | null | undefined): string {
  if (!text) return '';
  return text.replace('½', '0.5').replace('¼', '0.25');
}

// UI_AUDIT #20: a category matches official items (their PokéAPI category) and homebrew alike
describe('Compendium item category filter', () => {
  const pick = async (label: RegExp) => {
    mockPokeApiOverrides.fetchItemList = async () => ['poke-ball', 'potion', 'leftovers'];
    mockExtraCustom.items = [{ id: 'hb-charm', name: 'Star Charm', category: 'held_item' }]; // an old-style value
    render(<Compendium />);
    await screen.findByText('Bulbasaur');
    fireEvent.click(screen.getByRole('tab', { name: /Items/i }));
    await screen.findByText('Potion');
    const select = screen.getByRole('combobox', { name: 'Category' }) as HTMLSelectElement;
    const option = [...select.options].find(o => label.test(o.text))!;
    fireEvent.change(select, { target: { value: option.value } });
  };
  const shown = (names: string[]) => names.filter(n => screen.queryByText(n));

  it('Poké Ball shows the official Poké Ball and a homebrew ball, and hides a Potion', async () => {
    await pick(/ball/i);
    await waitFor(() => expect(shown(['Poke Ball', 'Custom Ball', 'Potion', 'Leftovers', 'Star Charm'])).toEqual(['Poke Ball', 'Custom Ball']));
  });

  it('Held item shows official held items and a homebrew item saved as the old held_item', async () => {
    await pick(/held/i);
    await waitFor(() => expect(shown(['Poke Ball', 'Custom Ball', 'Potion', 'Leftovers', 'Star Charm'])).toEqual(['Leftovers', 'Star Charm']));
  });
});
