// Pokémon, species, learnsets, abilities, natures and types from PokéAPI or the campaign's homebrew.

import { calcHp } from '../pokemonUtils';
import { fetchCached, getCachedCustomPokemonList } from './cache';
import { getCustomList } from '../../firebase/db';
import { dexNumberOf, pokemonSlug, pokeApiSpeciesKey } from '../../engine/officialSpecies';

export const fetchAbilityData = async (name: string, campaignId?: string) => {
  try {
    const cleanName = name.toLowerCase().trim();
    if (campaignId) {
      const customAbilities = await getCustomList(campaignId, 'abilities');
      const customAbility = customAbilities.find((a: any) => a.id === name);
      if (customAbility) {
        return {
          id: customAbility.id,
          name: customAbility.name,
          // Ability editor saves the text as `description`
          effect_text: customAbility.effect_text ?? customAbility.description
        };
      }
    }

    const data = await fetchCached(`https://pokeapi.co/api/v2/ability/${cleanName.replace(/\s/g, '-')}`);
    return {
      id: data.name,
      name: data.name.replace(/-/g, ' '),
      effect_text: data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect || data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text || ""
    };
  } catch (error) {
    console.error("Error fetching ability data:", error);
    throw error;
  }
};

let cachedTypeMap: Record<string, string[]> | null = null;

const fetchPokemonTypeMap = async (): Promise<Record<string, string[]>> => {
  if (cachedTypeMap) return cachedTypeMap;
  try {
    const data = await fetchCached('https://pokeapi.co/api/v2/type?limit=20');
    const typeResults = data.results.filter((t: any) => t.name !== 'unknown' && t.name !== 'shadow');
    const typeMap: Record<string, string[]> = {};

    const typeDetails = await Promise.all(
      typeResults.map((t: any) => fetchCached(t.url).catch(() => null))
    );

    typeDetails.forEach((typeObj: any) => {
      if (!typeObj) return;
      const typeName = typeObj.name;
      (typeObj.pokemon || []).forEach((entry: any) => {
        const pkmnName = entry.pokemon.name;
        if (!typeMap[pkmnName]) typeMap[pkmnName] = [];
        if (entry.slot === 1) {
          typeMap[pkmnName].unshift(typeName);
        } else {
          typeMap[pkmnName].push(typeName);
        }
      });
    });

    cachedTypeMap = typeMap;
    return typeMap;
  } catch (err) {
    console.error("Failed to fetch pokemon type map", err);
    return {};
  }
};

/** Species ids to pick from: the campaign's homebrew ids ('hb-…', labelled by displayName) first, then PokéAPI's slugs. */
export const fetchPokemonList = async (limit = 1025, campaignId?: string) => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon?limit=${limit}`);
    const officialPkmn = data.results.map((p: { name: string, url: string }) => p.name);

    let list = officialPkmn;
    if (campaignId) {
      const customPkmn = await getCachedCustomPokemonList(campaignId);
      const customIds = customPkmn.map((p: any) => p.id);
      list = [...new Set([...customIds, ...officialPkmn])];
    }
    return list;
  } catch (error) {
    console.error("Failed to fetch pokemon list", error);
    return [];
  }
};

export const fetchPokemonListWithIds = async (limit = 1025, campaignId?: string) => {
  try {
    const typeMap = await fetchPokemonTypeMap();
    const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon?limit=${limit}`);
    
    const officialPkmn = data.results.map((p: { name: string, url: string }) => {
      const parts = p.url.split('/').filter(Boolean);
      const id = parseInt(parts[parts.length - 1], 10) || 0;
      return {
        name: p.name.charAt(0).toUpperCase() + p.name.slice(1),
        slug: p.name,
        id: id,
        sprite: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`,
        types: typeMap[p.name] || ['normal'],
        isCustom: false
      };
    });

    let list = officialPkmn;
    if (campaignId) {
      const customPkmn = await getCachedCustomPokemonList(campaignId);
      const customItems = customPkmn.map((p: any, idx: number) => ({
        name: p.name,
        slug: p.id, // the species id ('hb-…'), as Compendium keys it (a name slug listed every homebrew species twice)
        id: 9000 + idx,
        sprite: p.sprite_url || 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png',
        types: p.types || ['normal'],
        isCustom: true
      }));
      const officialFiltered = officialPkmn.filter((op: any) => 
        !customItems.some((cp: any) => cp.slug === op.slug)
      );
      list = [...customItems, ...officialFiltered];
    }

    return list;
  } catch (error) {
    console.error("Failed to fetch pokemon list with IDs", error);
    return [];
  }
};

export const fetchNatures = async () => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/nature?limit=100`);
    return data.results.map((n: { name: string, url: string }) => n.name);
  } catch (error) {
    console.error("Error fetching natures:", error);
    return [];
  }
};

export const fetchTypes = async (campaignId?: string) => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/type?limit=20`);
    const officialTypes = data.results
      .map((t: { name: string, url: string }) => t.name)
      .filter((name: string) => name !== 'unknown' && name !== 'shadow');

    let list = officialTypes;
    if (campaignId) {
      const customTypes = await getCustomList(campaignId, 'types');
      const customNames = customTypes.map((t: any) => t.name.toLowerCase());
      list = [...new Set([...customNames, ...officialTypes])];
    }
    return list.sort((a: string, b: string) => a.localeCompare(b));
  } catch (error) {
    console.error("Error fetching types:", error);
    return [];
  }
};

export const fetchSpeciesData = async (speciesIdOrName: string) => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon-species/${pokeApiSpeciesKey(speciesIdOrName)}`);
    return {
      id: data.id,
      name: data.name,
      gender_rate: data.gender_rate,
      has_gender_differences: data.has_gender_differences,
      evolution_chain_url: data.evolution_chain?.url
    };
  } catch (error) {
    console.error("Error fetching species data:", error);
    return null;
  }
};

/**
 * A species' catch rate: PokéAPI pokemon-species.capture_rate (Mewtwo 3, Caterpie 255). Pokémon saved before the rate
 * was stored (OUTSIDE.md 5.2) get it here when they're about to be caught. Undefined when it can't be loaded.
 */
export const fetchCaptureRate = async (speciesId: string): Promise<number | undefined> => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon-species/${pokeApiSpeciesKey(speciesId)}`);
    return Number(data?.capture_rate) > 0 ? Number(data.capture_rate) : undefined;
  } catch {
    return undefined;
  }
};

export const fetchPokemonData = async (name: string, level: number = 5, campaignId?: string) => {
  try {
    const cleanName = name.toLowerCase().trim();
    if (campaignId) {
      const customPkmn = await getCachedCustomPokemonList(campaignId);
      const customPokemon = customPkmn.find((p: any) => p.id === name);
      if (customPokemon) {
        const baseStats = {
          hp: customPokemon.base_stats.hp,
          attack: customPokemon.base_stats.attack,
          defense: customPokemon.base_stats.defense,
          "special-attack": customPokemon.base_stats["special-attack"],
          "special-defense": customPokemon.base_stats["special-defense"],
          speed: customPokemon.base_stats.speed
        };
        const maxHp = calcHp(baseStats.hp, level);

        const available_abilities = (customPokemon.abilities || []).map((abName: string, idx: number) => ({
          name: abName,
          is_hidden: idx > 1
        }));

        const level_up_moves = (customPokemon.learnset?.levelUp || []).map((m: any) => ({
          name: m.name,
          level: m.level
        }));

        return {
          id: crypto.randomUUID(),
          nickname: customPokemon.name,
          species_id: customPokemon.id,
          // a homebrew form names its base species (an official slug or another homebrew id)
          base_species_id: customPokemon.base_species_id || null,
          name: customPokemon.name,
          sprite_url: customPokemon.sprite_url,
          sprites: {
            front_default: customPokemon.sprite_url || '',
            front_shiny: customPokemon.shiny_sprite_url || customPokemon.sprite_url || '',
            front_female: customPokemon.female_sprite_url || customPokemon.sprite_url || '',
            front_shiny_female: customPokemon.shiny_female_sprite_url || customPokemon.shiny_sprite_url || customPokemon.sprite_url || '',
          },
          level: level,
          types: customPokemon.types,
          base_stats: baseStats,
          current_hp: maxHp,
          max_hp: maxHp,
          status_conditions: [],
          stat_stages: { hp: 0, attack: 0, defense: 0, "special-attack": 0, "special-defense": 0, speed: 0 },
          available_abilities: available_abilities,
          ability_id: available_abilities[0]?.name || "",
          held_item_id: null,
          gender: Math.random() > 0.5 ? 'Male' : 'Female',
          is_shiny: false, // the DM ticks shininess (TARGET Decision 17)
          pokeball: 'poke-ball',
          nature: 'Hardy',
          friendship: 70,
          height: customPokemon.height || 1,
          weight: customPokemon.weight || 10,
          ...(customPokemon.transformations?.length ? { transformations: customPokemon.transformations } : {}),
          // PS species.nfe (Eviolite): a homebrew species with an evolution can still evolve
          ...(customPokemon.evolutions?.length ? { nfe: true } : {}),
          // Species tags the DM set in the Pokédex (Ultra Beast, Paradox...: check_species_tag)
          ...(customPokemon.tags?.length ? { tags: customPokemon.tags } : {}),
          // The Pokédex entry's catch rate (the catch DC reads it: CatchAssistantModal)
          ...(Number(customPokemon.catch_rate) > 0 ? { catch_rate: Number(customPokemon.catch_rate) } : {}),
          original_trainer: 'Unknown',
          moveset: [],
          learned_moves: [],
          used_items: [],
          tabletop_mechanics: customPokemon.tabletop_mechanics || {
            grid_movement: 30,
            catch_dc_base: 15
          },
          _meta: {
            gender_rate: 4,
            level_up_moves: level_up_moves
          }
        };
      }
    }

    const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon/${pokemonSlug(cleanName.replace(/\s/g, '-'))}`);
    let gender = Math.random() > 0.5 ? 'Male' : 'Female';
    let gender_rate = -1;
    let catch_rate: number | undefined;
    let friendship = 70;
    try {
      const speciesData = await fetchCached(data.species.url);
      if (speciesData) {
        // PokéAPI pokemon-species.capture_rate (Mewtwo 3, Pikachu 190): the catch DC reads it (CatchAssistantModal)
        if (Number(speciesData.capture_rate) > 0) catch_rate = Number(speciesData.capture_rate);
        // PokéAPI pokemon-species.base_happiness (Pikachu 70, Mewtwo 0): friendship evolutions read it (OUTSIDE.md 7.2)
        if (speciesData.base_happiness !== null && Number.isFinite(Number(speciesData.base_happiness))) friendship = Number(speciesData.base_happiness);
        gender_rate = speciesData.gender_rate;
        if (gender_rate === -1) {
          gender = 'Genderless';
        } else if (gender_rate === 0) {
          gender = 'Male';
        } else if (gender_rate === 8) {
          gender = 'Female';
        }
      }
    } catch (e) {
      console.warn("Could not fetch species data for gender");
    }

    // One game's level-up learnset (the same game as the summary's learnset), not every game's merged (OUTSIDE.md 9.2)
    const level_up_moves = learnsetOf(data).levelUp;

    const baseStats = {
      hp: data.stats.find((s: any) => s.stat.name === 'hp')?.base_stat || 10,
      attack: data.stats.find((s: any) => s.stat.name === 'attack')?.base_stat || 10,
      defense: data.stats.find((s: any) => s.stat.name === 'defense')?.base_stat || 10,
      "special-attack": data.stats.find((s: any) => s.stat.name === 'special-attack')?.base_stat || 10,
      "special-defense": data.stats.find((s: any) => s.stat.name === 'special-defense')?.base_stat || 10,
      speed: data.stats.find((s: any) => s.stat.name === 'speed')?.base_stat || 10,
    };

    const maxHp = calcHp(baseStats.hp, level);

    let randomNature = 'Hardy';
    try {
      const naturesData = await fetchCached(`https://pokeapi.co/api/v2/nature?limit=100`);
      if (naturesData) {
        const naturesList = naturesData.results.map((n: any) => n.name);
        randomNature = naturesList[Math.floor(Math.random() * naturesList.length)];
      }
    } catch (e) {
      console.warn("Could not fetch natures");
    }

    // PokéAPI's slot (1, 2, 3 = hidden) travels with each ability: evolution keeps the slot (OUTSIDE.md 8.1)
    const available_abilities = data.abilities.map((a: any) => ({
      name: a.ability.name,
      is_hidden: a.is_hidden,
      ...(Number(a.slot) > 0 ? { slot: Number(a.slot) } : {})
    }));

    return {
      id: crypto.randomUUID(),
      nickname: data.name,
      species_id: data.name,
      dex_number: dexNumberOf(data.name) ?? data.id,
      name: data.name,
      sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${data.id}.png`,
      sprites: {
        front_default: data.sprites.front_default || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${data.id}.png`,
        front_shiny: data.sprites.front_shiny || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${data.id}.png`,
        front_female: data.sprites.front_female || data.sprites.front_default || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${data.id}.png`,
        front_shiny_female: data.sprites.front_shiny_female || data.sprites.front_shiny || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${data.id}.png`,
      },
      level: level,
      types: data.types.map((t: any) => t.type.name),
      base_stats: baseStats,
      current_hp: maxHp,
      max_hp: maxHp,
      status_conditions: [],
      stat_stages: { hp: 0, attack: 0, defense: 0, "special-attack": 0, "special-defense": 0, speed: 0 },
      available_abilities: available_abilities,
      ability_id: data.abilities.find((a: any) => !a.is_hidden)?.ability?.name || data.abilities[0]?.ability?.name || "",
      held_item_id: null,
      gender: gender,
      is_shiny: false, // the DM ticks shininess (TARGET Decision 17)
      pokeball: 'poke-ball',
      nature: randomNature,
      friendship,
      height: data.height / 10,
      weight: data.weight / 10,
      ...(catch_rate !== undefined ? { catch_rate } : {}),
      original_trainer: 'Unknown',
      moveset: [],
      learned_moves: [],
      used_items: [],
      tabletop_mechanics: {
        grid_movement: 30,
        catch_dc_base: 15
      },
      _meta: {
        gender_rate,
        level_up_moves: level_up_moves
      }
    };
  } catch (error) {
    console.error("Error fetching pokemon data:", error);
    throw error;
  }
};

// Newest main-series learnsets first (PokéAPI version-group slugs). BDSP is Gen 8 too (Sinnoh species missing from
// Sword/Shield). Legends: Arceus / Z-A and Let's Go are left out: their move systems differ (no TMs or breeding in
// Legends: Arceus, Let's Go's reduced movepools), so a species in none of the rest falls back to older games.
const VERSION_PRIORITY = [
  'scarlet-violet', 'sword-shield', 'brilliant-diamond-shining-pearl', 'ultra-sun-ultra-moon', 'sun-moon',
  'omega-ruby-alpha-sapphire', 'x-y', 'black-2-white-2', 'black-white',
  'heartgold-soulsilver', 'platinum', 'diamond-pearl', 'emerald',
  'firered-leafgreen', 'ruby-sapphire', 'crystal', 'gold-silver',
  'yellow', 'red-blue'
];

/** A PokéAPI /pokemon doc's learnset in its newest main-series game (VERSION_PRIORITY). */
function learnsetOf(data: any) {
  let bestVersion = 'red-blue';
  for (const v of VERSION_PRIORITY) {
    if ((data.moves || []).some((m: any) => m.version_group_details.some((vg: any) => v === vg.version_group.name))) {
      bestVersion = v;
      break;
    }
  }

  const levelUp: { level: number, name: string }[] = [];
  const machine: string[] = [];
  const egg: string[] = [];
  const tutor: string[] = [];

  // Every detail in the chosen game: a move learnt both on evolving (level 0) and at a level, or by level and by TM,
  // is listed under each (OUTSIDE.md 3.6)
  (data.moves || []).forEach((m: any) => {
    for (const detail of m.version_group_details.filter((vg: any) => vg.version_group.name === bestVersion)) {
      const method = detail.move_learn_method.name;
      if (method === 'level-up') {
        if (!levelUp.some(l => l.name === m.move.name && l.level === detail.level_learned_at)) levelUp.push({ level: detail.level_learned_at, name: m.move.name });
      } else if (method === 'machine') {
        machine.push(m.move.name);
      } else if (method === 'egg') {
        egg.push(m.move.name);
      } else if (method === 'tutor') {
        tutor.push(m.move.name);
      }
    }
  });

  levelUp.sort((a, b) => a.level - b.level);

  return {
    levelUp,
    machine: [...new Set(machine)].sort(),
    egg: [...new Set(egg)].sort(),
    tutor: [...new Set(tutor)].sort()
  };
}

export const fetchPokemonLearnset = async (pokemonName: string, campaignId?: string) => {
  try {
    const cleanName = pokemonName.toLowerCase().trim();
    if (campaignId) {
      const customPkmn = await getCachedCustomPokemonList(campaignId);
      const customPokemon = customPkmn.find((p: any) => p.id === pokemonName);
      if (customPokemon) {
        return {
          levelUp: customPokemon.learnset?.levelUp || [],
          machine: customPokemon.learnset?.machine || [],
          egg: customPokemon.learnset?.egg || [],
          tutor: customPokemon.learnset?.tutor || []
        };
      }
    }

    const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon/${pokemonSlug(cleanName.replace(/\s/g, '-'))}`);
    return learnsetOf(data);
  } catch (error) {
    console.error("Learnset fetch error", error);
    return { levelUp: [], machine: [], egg: [], tutor: [] };
  }
};
