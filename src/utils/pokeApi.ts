import { getCustomList } from '../firebase/db';
import { withShowdownData } from '../engine/psMoves';

// Global cache objects to optimize loading and prevent network issues
const apiCache: Record<string, any> = {};
// Custom Pokémon per campaign. Holds the promise so parallel lookups share one read.
const customPokemonCache = new Map<string, Promise<any[]>>();

export const fetchCached = async (url: string) => {
  if (apiCache[url]) return apiCache[url];
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  apiCache[url] = data;
  return data;
};

const getCachedCustomPokemonList = (campaignId: string) => {
  let list = customPokemonCache.get(campaignId);
  if (!list) {
    list = getCustomList(campaignId, 'pokemon');
    list.catch(() => customPokemonCache.delete(campaignId));
    customPokemonCache.set(campaignId, list);
  }
  return list;
};

// Call after saving or deleting a custom Pokémon so the next lookup re-reads Firestore.
export const clearCustomPokemonCache = (campaignId: string) => customPokemonCache.delete(campaignId);

export const fetchMoveList = async (limit = 1000, campaignId?: string) => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/move?limit=${limit}`);
    const officialMoves = data.results.map((m: { name: string, url: string }) => m.name);

    let list = officialMoves;
    if (campaignId) {
      const customMoves = await getCustomList(campaignId, 'moves');
      const customNames = customMoves.map((m: any) => m.name);
      list = [...new Set([...customNames, ...officialMoves])];
    }
    return list.sort((a, b) => a.localeCompare(b));
  } catch (error) {
    console.error("Failed to fetch move list", error);
    return [];
  }
};

export const fetchMoveData = async (name: string, campaignId?: string) => {
  try {
    const cleanName = name.toLowerCase().trim();
    if (campaignId) {
      const customMoves = await getCustomList(campaignId, 'moves');
      const customMove = customMoves.find((m: any) => m.name.toLowerCase() === cleanName || m.id.toLowerCase() === cleanName);
      if (customMove) {
        // Homebrew moves keep their own mechanics. Moves saved before the flags field existed keep the old
        // behaviour: Protect blocks them and physical ones make contact.
        const legacyFlags = ['protect', ...(String(customMove.category).toLowerCase() === 'physical' ? ['contact'] : [])];
        return {
          id: customMove.id,
          name: customMove.name,
          custom: true,
          type: customMove.type,
          category: customMove.category,
          power: customMove.power ?? customMove.base_power,
          accuracy: customMove.accuracy,
          pp: customMove.pp,
          priority: customMove.priority || 0,
          flags: customMove.flags ?? legacyFlags,
          effect_text: customMove.effect_text ?? customMove.description,
          target: customMove.target || 'selected-pokemon',
          triggers: customMove.triggers || []
        };
      }
    }

    const data = await fetchCached(`https://pokeapi.co/api/v2/move/${cleanName.replace(/\s/g, '-')}`);

    let effectText = data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect || data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text || "";

    if (effectText && data.effect_chance) {
      effectText = effectText.replace(/\$effect_chance%?/g, `${data.effect_chance}%`);
    }

    // PokéAPI gives names, text, type, power, accuracy and PP; Showdown gives the mechanics (priority, flags,
    // crit ratio, self/secondary effects, recoil, drain): see src/engine/psMoves.ts
    return withShowdownData({
      id: data.name,
      name: data.name.replace(/-/g, ' '),
      type: data.type.name,
      category: data.damage_class.name,
      power: data.power,
      accuracy: data.accuracy,
      pp: data.pp,
      priority: data.priority || 0,
      effect_text: effectText,
      target: data.target?.name || 'selected-pokemon'
    });
  } catch (error) {
    console.error("Error fetching move data:", error);
    throw error;
  }
};

export const fetchAbilityData = async (name: string, campaignId?: string) => {
  try {
    const cleanName = name.toLowerCase().trim();
    if (campaignId) {
      const customAbilities = await getCustomList(campaignId, 'abilities');
      const customAbility = customAbilities.find((a: any) => a.name.toLowerCase() === cleanName || a.id.toLowerCase() === cleanName);
      if (customAbility) {
        return {
          id: customAbility.id,
          name: customAbility.name,
          effect_text: customAbility.effect_text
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

export const fetchPokemonList = async (limit = 1025, campaignId?: string) => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon?limit=${limit}`);
    const officialPkmn = data.results.map((p: { name: string, url: string }) => p.name);

    let list = officialPkmn;
    if (campaignId) {
      const customPkmn = await getCachedCustomPokemonList(campaignId);
      const customNames = customPkmn.map((p: any) => p.name);
      list = [...new Set([...customNames, ...officialPkmn])];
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
        slug: p.name.toLowerCase().replace(/\s+/g, '-'),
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

const buildEvolutionTreeHelper = (chainNode: any, varietiesMap: Record<string, any[]>) => {
  if (!chainNode) return [];

  const regionalKeywords = ['alola', 'galar', 'hisui', 'paldea'];
  const excludedKeywords = ['totem', 'starter', 'cosplay', 'rockstar', 'belle', 'pop-star', 'phd', 'libre', 'partner', 'cap', 'world'];
  const transformKeywords = ['mega', 'gmax', 'primal'];

  const isValidForm = (v: any) => {
     if (v.is_default) return false;
     return !excludedKeywords.some(kw => v.pokemon.name.includes(kw));
  };

  const buildNodes = (cNode: any) => {
    const baseSpeciesName = cNode.species.name;
    const baseSpeciesId = cNode.species.url.split('/').filter(Boolean).pop();

    let method: string | null = null;
    let methodType: string | null = null;

    if (cNode.evolution_details && cNode.evolution_details.length > 0) {
      const details = cNode.evolution_details[0];
      if (details.item) { methodType = 'item'; method = details.item.name.replace(/-/g, ' '); } 
      else if (details.min_happiness) { methodType = 'happiness'; method = 'Friendship'; } 
      else if (details.trigger?.name === 'trade') { methodType = 'trade'; method = 'Trade'; } 
      else if (details.min_level) { methodType = 'level'; method = `Lv. ${details.min_level}`; } 
      else { methodType = 'other'; method = 'Evolves'; }
    }

    const myNodes: Record<string, any> = {
      base: {
        id: baseSpeciesId, name: baseSpeciesName, rawName: baseSpeciesName,
        method, methodType, evolves_to: []
      }
    };

    const myVarieties = varietiesMap[baseSpeciesName] || [];

    // Map regional variants
    myVarieties.filter(isValidForm).forEach(v => {
      const vName = v.pokemon.name;
      const region = regionalKeywords.find(kw => vName.includes(`-${kw}`));
      if (region) {
        myNodes[region] = {
          id: v.pokemon.url.split('/').filter(Boolean).pop(),
          name: vName.replace(/-/g, ' '), rawName: vName,
          method: method, methodType: methodType, evolves_to: []
        };
      }
    });

    // Map Transformations (Megas/Gmax)
    myVarieties.filter(isValidForm).forEach(v => {
      const vName = v.pokemon.name;
      if (transformKeywords.some(kw => vName.includes(`-${kw}`))) {
        const formType = vName.includes('mega') ? 'Mega' : vName.includes('gmax') ? 'Gigantamax' : 'Primal';
        const region = regionalKeywords.find(kw => vName.includes(`-${kw}`));
        const targetNode = (region && myNodes[region]) ? myNodes[region] : myNodes.base;
        targetNode.evolves_to.push({
          id: v.pokemon.url.split('/').filter(Boolean).pop(),
          name: vName.replace(/-/g, ' '), rawName: vName,
          method: formType, methodType: 'form', evolves_to: []
        });
      }
    });

    // Process deep children
    if (cNode.evolves_to && cNode.evolves_to.length > 0) {
      cNode.evolves_to.forEach(childChain => {
        const childNodes = buildNodes(childChain);
        
        if (childNodes.base) myNodes.base.evolves_to.push(childNodes.base);

        Object.keys(childNodes).forEach(region => {
          if (region === 'base') return;
          const childRegNode = childNodes[region];
          if (myNodes[region]) {
            myNodes[region].evolves_to.push(childRegNode); 
          } else {
            myNodes.base.evolves_to.push(childRegNode); 
          }
        });
      });
    }
    return myNodes;
  };

  const allNodes = buildNodes(chainNode);
  return Object.values(allNodes); 
};

export const fetchSpeciesAndEvolutionChain = async (speciesIdOrName: string) => {
  try {
    const cleanName = speciesIdOrName.toLowerCase().trim().replace(/\s+/g, '-');
    const specData = await fetchCached(`https://pokeapi.co/api/v2/pokemon-species/${cleanName}`);
    if (!specData) return { genus: 'Pokémon', catchRate: 45, habitat: 'Unknown', evolutionTrees: [] };

    const catchRate = specData.capture_rate || 45;
    const genus = specData.genera?.find((g: any) => g.language.name === 'en')?.genus || 'Pokémon';
    const habitat = specData.habitat?.name || 'Unknown';

    let evolutionTrees: any[] = [];
    if (specData.evolution_chain?.url) {
      const evoData = await fetchCached(specData.evolution_chain.url);
      if (evoData && evoData.chain) {
        const speciesUrls: string[] = [];
        const collectUrls = (node: any) => {
          speciesUrls.push(node.species.url);
          node.evolves_to?.forEach(collectUrls);
        };
        collectUrls(evoData.chain);

        const speciesResponses = await Promise.all(
          speciesUrls.map(url => fetchCached(url).catch(() => null))
        );

        const varietiesMap: Record<string, any[]> = {};
        speciesResponses.forEach((species: any) => {
          if (species && species.name) varietiesMap[species.name] = species.varieties;
        });

        evolutionTrees = buildEvolutionTreeHelper(evoData.chain, varietiesMap);
      }
    }

    return { genus, catchRate, habitat, evolutionTrees };
  } catch (err) {
    console.error("Failed to fetch species and evolution chain", err);
    return { genus: 'Pokémon', catchRate: 45, habitat: 'Unknown', evolutionTrees: [] };
  }
};

export const fetchItemList = async (limit = 2000, campaignId?: string) => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/item?limit=${limit}`);
    const officialItems = data.results
      .map((i: { name: string, url: string }) => i.name)
      .filter((name: string) => !name.match(/^(tm|tr|hm)\d+/i));

    let list = officialItems;
    if (campaignId) {
      const customItems = await getCustomList(campaignId, 'items');
      const customNames = customItems.map((i: any) => i.name);
      list = [...new Set([...customNames, ...officialItems])];
    }
    return list.sort((a, b) => a.localeCompare(b));
  } catch (error) {
    console.error("Failed to fetch item list", error);
    return [];
  }
};

export const fetchItemData = async (name: string, campaignId?: string) => {
  try {
    const cleanName = name.toLowerCase().trim();
    if (campaignId) {
      const customItems = await getCustomList(campaignId, 'items');
      const customItem = customItems.find((i: any) => i.name.toLowerCase() === cleanName || i.id.toLowerCase() === cleanName);
      if (customItem) {
        return {
          id: customItem.id,
          name: customItem.name,
          sprite_url: customItem.sprite_url,
          category: customItem.category,
          effect_text: customItem.effect_text,
          modifiers: customItem.modifiers,
          triggers: customItem.triggers
        };
      }
    }

    const data = await fetchCached(`https://pokeapi.co/api/v2/item/${cleanName.replace(/\s/g, '-')}`);
    return {
      id: data.name,
      name: data.name.replace(/-/g, ' '),
      sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${data.name}.png`,
      category: data.category.name,
      effect_text: data.effect_entries.find((e: any) => e.language.name === 'en')?.short_effect || ""
    };
  } catch (error) {
    console.error("Error fetching item data:", error);
    throw error;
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

export const fetchItemPockets = async () => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/item-pocket?limit=20`);
    return data.results.map((p: { name: string, url: string }) => p.name);
  } catch (error) {
    console.error("Error fetching item pockets:", error);
    return [];
  }
};

export const fetchItemCategories = async () => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/item-category?limit=100`);
    
    return Promise.all(data.results.map(async (c: { name: string, url: string }) => {
      const catData = await fetchCached(c.url);
      return {
        name: catData.name,
        pocket: catData.pocket.name
      };
    }));
  } catch (error) {
    console.error("Error fetching item categories:", error);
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

export const fetchEvolutionOptions = async (speciesIdOrName: string, campaignId?: string) => {
  try {
    if (campaignId) {
      const customPkmn = await getCachedCustomPokemonList(campaignId);
      const cleanName = speciesIdOrName.toLowerCase().trim();
      const customPokemon = customPkmn.find((p: any) => p.name.toLowerCase() === cleanName || p.id.toLowerCase() === cleanName);
      if (customPokemon && customPokemon.evolutions && customPokemon.evolutions.length > 0) {
        const evolutions = await Promise.all(customPokemon.evolutions.map(async (evo: any) => {
          const targetName = evo.target_species;
          const targetCustom = customPkmn.find((p: any) => p.name.toLowerCase() === targetName.toLowerCase() || p.id.toLowerCase() === targetName.toLowerCase());
          
          let sprite_url = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${targetName.toLowerCase()}.png`;
          let sprites: any = null;
          let gender_rate = -1;
          let has_gender_differences = false;

          if (targetCustom) {
            sprite_url = targetCustom.sprite_url;
            const customDefault = targetCustom.sprite_url || '';
            const customShiny = targetCustom.shiny_sprite_url || customDefault;
            const customFemale = targetCustom.female_sprite_url || customDefault;
            const customShinyFemale = targetCustom.shiny_female_sprite_url || customShiny || customDefault;
            sprites = {
              front_default: customDefault,
              front_shiny: customShiny,
              front_female: customFemale,
              front_shiny_female: customShinyFemale,
            };
          } else {
            try {
              const targetData = await fetchCached(`https://pokeapi.co/api/v2/pokemon/${targetName.toLowerCase().replace(/\s/g, '-')}`);
              if (targetData) {
                const officialId = targetData.id;
                sprite_url = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${officialId}.png`;

                try {
                  const speciesInfo = await fetchCached(targetData.species.url);
                  if (speciesInfo) {
                    gender_rate = speciesInfo.gender_rate;
                    has_gender_differences = speciesInfo.has_gender_differences;
                  }
                } catch {
                  // ignore
                }

                const defaultSprite = targetData.sprites.front_default || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${officialId}.png`;
                const shinySprite = targetData.sprites.front_shiny || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${officialId}.png`;
                const femaleSprite = targetData.sprites.front_female || defaultSprite;
                const shinyFemaleSprite = targetData.sprites.front_shiny_female || shinySprite;

                sprites = {
                  front_default: defaultSprite,
                  front_shiny: shinySprite,
                  front_female: femaleSprite,
                  front_shiny_female: shinyFemaleSprite,
                };
              }
            } catch (e) {
              console.warn("Could not load official details for evolution target", targetName, e);
            }
          }

          const details = [
            (evo.conditions || []).map((c: any) => ({
              type: c.type,
              value: c.value
            }))
          ];

          return {
            species: targetName,
            species_id: targetCustom?.id || targetName.toLowerCase().replace(/\s+/g, '-'),
            sprite_url: sprite_url,
            sprites: sprites || {
              front_default: sprite_url,
              front_shiny: sprite_url,
              front_female: sprite_url,
              front_shiny_female: sprite_url,
            },
            gender_rate,
            has_gender_differences,
            conditions: details
          };
        }));
        return evolutions;
      }
    }

    const speciesData = await fetchSpeciesData(speciesIdOrName);
    if (!speciesData || !speciesData.evolution_chain_url) return [];

    const data = await fetchCached(speciesData.evolution_chain_url);

    const currentNode = data.chain;
    const findNode = (node: any, name: string): any => {
      if (node.species.name === name) return node;
      for (const next of node.evolves_to) {
        const found = findNode(next, name);
        if (found) return found;
      }
      return null;
    };

    const targetNode = findNode(currentNode, speciesData.name);
    if (!targetNode || !targetNode.evolves_to || targetNode.evolves_to.length === 0) return [];

    const evolutions = await Promise.all(targetNode.evolves_to.map(async (evolution: any) => {
      const speciesName = evolution.species.name;
      const speciesId = evolution.species.url.split('/').filter(Boolean).pop();

      const speciesInfo = await fetchSpeciesData(speciesId);

      const details = evolution.evolution_details.map((d: any) => {
        const conds: any[] = [];
        if (d.trigger?.name) conds.push({ type: 'trigger', value: d.trigger.name.replace(/-/g, ' ') });
        if (d.min_level) conds.push({ type: 'min_level', value: d.min_level });
        if (d.item?.name) conds.push({ type: 'item', value: d.item.name.replace(/-/g, ' ') });
        if (d.held_item?.name) conds.push({ type: 'held_item', value: d.held_item.name.replace(/-/g, ' ') });
        if (d.time_of_day) conds.push({ type: 'time_of_day', value: d.time_of_day });
        if (d.known_move?.name) conds.push({ type: 'known_move', value: d.known_move.name.replace(/-/g, ' ') });
        if (d.known_move_type?.name) conds.push({ type: 'known_move_type', value: d.known_move_type.name });
        if (d.location?.name) conds.push({ type: 'location', value: d.location.name.replace(/-/g, ' ') });
        if (d.min_happiness) conds.push({ type: 'min_happiness', value: d.min_happiness });
        if (d.min_beauty) conds.push({ type: 'min_beauty', value: d.min_beauty });
        if (d.min_affection) conds.push({ type: 'min_affection', value: d.min_affection });
        if (d.needs_overworld_rain) conds.push({ type: 'needs_overworld_rain', value: true });
        if (d.party_species?.name) conds.push({ type: 'party_species', value: d.party_species.name.replace(/-/g, ' ') });
        if (d.party_type?.name) conds.push({ type: 'party_type', value: d.party_type.name });
        if (d.relative_physical_stats !== null && d.relative_physical_stats !== undefined) {
          conds.push({ type: 'relative_physical_stats', value: d.relative_physical_stats });
        }
        if (d.turn_upside_down) conds.push({ type: 'turn_upside_down', value: true });
        if (d.trade_species?.name) conds.push({ type: 'trade_species', value: d.trade_species.name.replace(/-/g, ' ') });
        if (d.gender === 1) conds.push({ type: 'gender', value: 'Female' });
        if (d.gender === 2) conds.push({ type: 'gender', value: 'Male' });

        return conds;
      });

      const defaultSprite = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${speciesId}.png`;
      const shinySprite = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${speciesId}.png`;
      const femaleSprite = speciesInfo?.has_gender_differences ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/female/${speciesId}.png` : defaultSprite;
      const shinyFemaleSprite = speciesInfo?.has_gender_differences ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/female/${speciesId}.png` : shinySprite;

      return {
        species: speciesName,
        species_id: speciesId,
        sprite_url: defaultSprite,
        sprites: {
          front_default: defaultSprite,
          front_shiny: shinySprite,
          front_female: femaleSprite,
          front_shiny_female: shinyFemaleSprite,
        },
        gender_rate: speciesInfo?.gender_rate ?? -1,
        has_gender_differences: speciesInfo?.has_gender_differences ?? false,
        conditions: details
      };
    }));

    return evolutions;
  } catch (error) {
    console.error("Error fetching evolution options:", error);
    return [];
  }
};

export const fetchSpeciesData = async (speciesIdOrName: string) => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon-species/${speciesIdOrName.toLowerCase()}`);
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

export const fetchPokemonData = async (name: string, level: number = 5, campaignId?: string) => {
  try {
    const cleanName = name.toLowerCase().trim();
    if (campaignId) {
      const customPkmn = await getCachedCustomPokemonList(campaignId);
      const customPokemon = customPkmn.find((p: any) => p.name.toLowerCase() === cleanName || p.id.toLowerCase() === cleanName);
      if (customPokemon) {
        const baseStats = {
          hp: customPokemon.base_stats.hp,
          attack: customPokemon.base_stats.attack,
          defense: customPokemon.base_stats.defense,
          "special-attack": customPokemon.base_stats["special-attack"],
          "special-defense": customPokemon.base_stats["special-defense"],
          speed: customPokemon.base_stats.speed
        };
        const maxHp = Math.floor(((2 * baseStats.hp + 31) * level) / 100) + level + 10;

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
          is_shiny: Math.random() < 0.01,
          pokeball: 'poke-ball',
          nature: 'Hardy',
          friendship: 70,
          height: customPokemon.height || 1,
          weight: customPokemon.weight || 10,
          ...(customPokemon.transformations?.length ? { transformations: customPokemon.transformations } : {}),
          // PS species.nfe (Eviolite): a homebrew species with an evolution can still evolve
          ...(customPokemon.evolutions?.length ? { nfe: true } : {}),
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

    const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon/${cleanName.replace(/\s/g, '-')}`);
    let gender = Math.random() > 0.5 ? 'Male' : 'Female';
    let gender_rate = -1;
    try {
      const speciesData = await fetchCached(data.species.url);
      if (speciesData) {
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

    const level_up_moves = data.moves
      .flatMap((m: any) => 
        m.version_group_details
          .filter((v: any) => v.move_learn_method.name === 'level-up')
          .map((v: any) => ({ name: m.move.name, level: v.level_learned_at }))
      )
      .sort((a: any, b: any) => a.level - b.level);

    const baseStats = {
      hp: data.stats.find((s: any) => s.stat.name === 'hp')?.base_stat || 10,
      attack: data.stats.find((s: any) => s.stat.name === 'attack')?.base_stat || 10,
      defense: data.stats.find((s: any) => s.stat.name === 'defense')?.base_stat || 10,
      "special-attack": data.stats.find((s: any) => s.stat.name === 'special-attack')?.base_stat || 10,
      "special-defense": data.stats.find((s: any) => s.stat.name === 'special-defense')?.base_stat || 10,
      speed: data.stats.find((s: any) => s.stat.name === 'speed')?.base_stat || 10,
    };

    const maxHp = Math.floor(((2 * baseStats.hp + 31) * level) / 100) + level + 10;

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

    const available_abilities = data.abilities.map((a: any) => ({
      name: a.ability.name,
      is_hidden: a.is_hidden
    }));

    return {
      id: crypto.randomUUID(),
      nickname: data.name,
      species_id: data.id.toString(),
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
      is_shiny: Math.random() < 0.01,
      pokeball: 'poke-ball',
      nature: randomNature,
      friendship: 70,
      height: data.height / 10,
      weight: data.weight / 10,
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

const VERSION_PRIORITY = [
  'scarlet-violet', 'sword-shield', 'ultra-sun-ultra-moon', 'sun-moon',
  'omega-ruby-alpha-sapphire', 'x-y', 'black-white-2', 'black-white',
  'heartgold-soulsilver', 'platinum', 'diamond-pearl', 'emerald',
  'firered-leafgreen', 'ruby-sapphire', 'crystal', 'gold-silver',
  'yellow', 'red-blue'
];

export const fetchPokemonLearnset = async (pokemonName: string, campaignId?: string) => {
  try {
    const cleanName = pokemonName.toLowerCase().trim();
    if (campaignId) {
      const customPkmn = await getCachedCustomPokemonList(campaignId);
      const customPokemon = customPkmn.find((p: any) => p.name.toLowerCase() === cleanName || p.id.toLowerCase() === cleanName);
      if (customPokemon) {
        return {
          levelUp: customPokemon.learnset?.levelUp || [],
          machine: customPokemon.learnset?.machine || [],
          egg: customPokemon.learnset?.egg || [],
          tutor: customPokemon.learnset?.tutor || []
        };
      }
    }

    const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon/${cleanName.replace(/\s/g, '-')}`);

    let bestVersion = 'red-blue';
    for (const v of VERSION_PRIORITY) {
      if (data.moves.some((m: any) => m.version_group_details.some((vg: any) => v === vg.version_group.name))) {
        bestVersion = v;
        break;
      }
    }

    const levelUp: { level: number, name: string }[] = [];
    const machine: string[] = [];
    const egg: string[] = [];
    const tutor: string[] = [];

    data.moves.forEach((m: any) => {
      const detail = m.version_group_details.find((vg: any) => vg.version_group.name === bestVersion);
      if (detail) {
        const method = detail.move_learn_method.name;
        if (method === 'level-up') {
          levelUp.push({ level: detail.level_learned_at, name: m.move.name });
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
  } catch (error) {
    console.error("Learnset fetch error", error);
    return { levelUp: [], machine: [], egg: [], tutor: [] };
  }
};

interface EvoTreeNode {
  id: string;
  name: string;
  rawName: string;
  sprite_url: string;
  method?: string;
  methodType?: string;
  evolves_to: EvoTreeNode[];
}

const getRootSpeciesName = async (name: string, campaignId?: string): Promise<string> => {
  const cleanName = name.toLowerCase().trim();
  if (campaignId) {
    const customList = await getCachedCustomPokemonList(campaignId);
    const custom = customList.find(p => p.name.toLowerCase() === cleanName);
    if (custom) {
      if (custom.pre_evolution) {
        return getRootSpeciesName(custom.pre_evolution, campaignId);
      }
      return custom.name;
    }
  }
  try {
    const spec = await fetchCached(`https://pokeapi.co/api/v2/pokemon-species/${cleanName}`);
    if (spec && spec.evolves_from_species) {
      return getRootSpeciesName(spec.evolves_from_species.name, campaignId);
    }
  } catch (e) {
    try {
      const pokemonData = await fetchCached(`https://pokeapi.co/api/v2/pokemon/${cleanName}`);
      if (pokemonData && pokemonData.species && pokemonData.species.name !== cleanName) {
        return getRootSpeciesName(pokemonData.species.name, campaignId);
      }
    } catch {
      // ignore
    }
  }
  return name;
};

const buildCustomTreeNode = async (name: string, campaignId?: string, method?: string, methodType?: string): Promise<EvoTreeNode> => {
  const cleanName = name.toLowerCase().trim();
  let id = cleanName;
  let displayName = name;
  let sprite_url = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${cleanName}.png`;
  let customPokemon: any = null;

  if (campaignId) {
    const customList = await getCachedCustomPokemonList(campaignId);
    customPokemon = customList.find(p => p.name.toLowerCase() === cleanName);
    if (customPokemon) {
      id = customPokemon.id;
      displayName = customPokemon.name;
      sprite_url = customPokemon.sprite_url || sprite_url;
    }
  }

  if (!customPokemon) {
    try {
      const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon/${cleanName.replace(/\s/g, '-')}`);
      if (data) {
        id = data.id.toString();
        displayName = data.name.charAt(0).toUpperCase() + data.name.slice(1);
        sprite_url = data.sprites.front_default || sprite_url;
      }
    } catch {
      // ignore
    }
  }

  const nextEvolutions: { target: string; method: string; methodType: string }[] = [];

  if (customPokemon && customPokemon.evolutions) {
    customPokemon.evolutions.forEach((evo: any) => {
      let m = '';
      let mt = '';
      if (evo.conditions && evo.conditions.length > 0) {
        const cond = evo.conditions[0];
        mt = cond.type;
        if (cond.type === 'min_level') m = `Lv. ${cond.value}`;
        else if (cond.type === 'item') m = cond.value;
        else if (cond.type === 'min_happiness') { m = 'Friendship'; mt = 'happiness'; }
        else if (cond.type === 'trade_species') { m = 'Trade'; mt = 'trade'; }
        else if (cond.type === 'trigger') { m = cond.value; mt = 'trigger'; }
        else m = 'Evolves';
      }
      nextEvolutions.push({
        target: evo.target_species,
        method: m,
        methodType: mt
      });
    });
  }

  if (campaignId) {
    const customList = await getCachedCustomPokemonList(campaignId);
    customList.forEach((p: any) => {
      if (p.pre_evolution && p.pre_evolution.toLowerCase() === cleanName) {
        if (!nextEvolutions.some(ne => ne.target.toLowerCase() === p.name.toLowerCase())) {
          nextEvolutions.push({
            target: p.name,
            method: 'Evolves',
            methodType: 'other'
          });
        }
      }
    });
  }

  if (!customPokemon) {
    try {
      const options = await fetchEvolutionOptions(cleanName, campaignId);
      options.forEach(opt => {
        let m = '';
        let mt = '';
        if (opt.conditions && opt.conditions.length > 0 && opt.conditions[0].length > 0) {
          const cond = opt.conditions[0][0];
          mt = cond.type;
          if (cond.type === 'min_level') m = `Lv. ${cond.value}`;
          else if (cond.type === 'item') m = cond.value;
          else if (cond.type === 'min_happiness') { m = 'Friendship'; mt = 'happiness'; }
          else if (cond.type === 'trade_species') { m = 'Trade'; mt = 'trade'; }
          else if (cond.type === 'trigger') { m = cond.value; mt = 'trigger'; }
          else m = 'Evolves';
        }
        if (!nextEvolutions.some(ne => ne.target.toLowerCase() === opt.species.toLowerCase())) {
          nextEvolutions.push({
            target: opt.species,
            method: m,
            methodType: mt
          });
        }
      });
    } catch {
      // ignore
    }
  }

  const evolves_to = await Promise.all(
    nextEvolutions.map(ne => buildCustomTreeNode(ne.target, campaignId, ne.method, ne.methodType))
  );

  return {
    id,
    name: displayName,
    rawName: cleanName,
    sprite_url,
    method,
    methodType,
    evolves_to
  };
};

const fetchVarietiesMap = async (speciesUrls: string[]) => {
  const varietiesMap: Record<string, any[]> = {};
  await Promise.all(
    speciesUrls.map(async (url) => {
      try {
        const species = await fetchCached(url);
        if (species) {
          varietiesMap[species.name] = species.varieties || [];
        }
      } catch (e) {
        console.error("Failed to fetch species varieties", url, e);
      }
    })
  );
  return varietiesMap;
};

const buildOfficialEvolutionTree = (chainNode: any, varietiesMap: Record<string, any[]>): EvoTreeNode[] => {
  if (!chainNode) return [];

  const regionalKeywords = ['alola', 'galar', 'hisui', 'paldea'];
  const excludedKeywords = ['totem', 'starter', 'cosplay', 'rockstar', 'belle', 'pop-star', 'phd', 'libre', 'partner', 'cap', 'world'];
  const transformKeywords = ['mega', 'gmax', 'primal'];

  const isValidForm = (v: any) => {
     if (v.is_default) return false;
     return !excludedKeywords.some(kw => v.pokemon.name.includes(kw));
  };

  const buildNodes = (cNode: any): Record<string, EvoTreeNode> => {
    const baseSpeciesName = cNode.species.name;
    const baseSpeciesId = cNode.species.url.split('/').filter(Boolean).pop() || '';

    let method = '';
    let methodType = '';

    if (cNode.evolution_details && cNode.evolution_details.length > 0) {
      const details = cNode.evolution_details[0];
      if (details.item) { methodType = 'item'; method = details.item.name.replace(/-/g, ' '); } 
      else if (details.min_happiness) { methodType = 'happiness'; method = 'Friendship'; } 
      else if (details.trigger?.name === 'trade') { methodType = 'trade'; method = 'Trade'; } 
      else if (details.min_level) { methodType = 'level'; method = `Lv. ${details.min_level}`; } 
      else { methodType = 'other'; method = 'Evolves'; }
    }

    const myNodes: Record<string, EvoTreeNode> = {
      base: {
        id: baseSpeciesId,
        name: baseSpeciesName.charAt(0).toUpperCase() + baseSpeciesName.slice(1),
        rawName: baseSpeciesName,
        sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${baseSpeciesId}.png`,
        method: method || undefined,
        methodType: methodType || undefined,
        evolves_to: []
      }
    };

    const myVarieties = varietiesMap[baseSpeciesName] || [];

    myVarieties.filter(isValidForm).forEach((v: any) => {
      const vName = v.pokemon.name;
      const region = regionalKeywords.find(kw => vName.includes(`-${kw}`));
      if (region) {
        const vId = v.pokemon.url.split('/').filter(Boolean).pop() || '';
        myNodes[region] = {
          id: vId,
          name: vName.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
          rawName: vName,
          sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${vId}.png`,
          method: method || undefined,
          methodType: methodType || undefined,
          evolves_to: []
        };
      }
    });

    myVarieties.filter(isValidForm).forEach((v: any) => {
      const vName = v.pokemon.name;
      if (transformKeywords.some(kw => vName.includes(`-${kw}`))) {
        const formType = vName.includes('mega') ? 'Mega' : vName.includes('gmax') ? 'Gigantamax' : 'Primal';
        const region = regionalKeywords.find(kw => vName.includes(`-${kw}`));
        const targetNode = (region && myNodes[region]) ? myNodes[region] : myNodes.base;
        const vId = v.pokemon.url.split('/').filter(Boolean).pop() || '';
        targetNode.evolves_to.push({
          id: vId,
          name: vName.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
          rawName: vName,
          sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${vId}.png`,
          method: formType,
          methodType: 'form',
          evolves_to: []
        });
      }
    });

    if (cNode.evolves_to && cNode.evolves_to.length > 0) {
      cNode.evolves_to.forEach((childChain: any) => {
        const childNodes = buildNodes(childChain);
        
        if (childNodes.base) myNodes.base.evolves_to.push(childNodes.base);

        Object.keys(childNodes).forEach(region => {
          if (region === 'base') return;
          const childRegNode = childNodes[region];
          if (myNodes[region]) {
            myNodes[region].evolves_to.push(childRegNode); 
          } else {
            myNodes.base.evolves_to.push(childRegNode); 
          }
        });
      });
    }
    return myNodes;
  };

  const allNodes = buildNodes(chainNode);
  return Object.values(allNodes); 
};

export const fetchEvolutionTree = async (speciesName: string, campaignId?: string): Promise<EvoTreeNode[]> => {
  const rootName = await getRootSpeciesName(speciesName, campaignId);
  const cleanRoot = rootName.toLowerCase().trim();

  let isOfficial = false;
  let speciesData = null;
  try {
    speciesData = await fetchCached(`https://pokeapi.co/api/v2/pokemon-species/${cleanRoot}`);
    if (speciesData) isOfficial = true;
  } catch {
    // ignore
  }

  if (!isOfficial) {
    const rootNode = await buildCustomTreeNode(rootName, campaignId);
    return [rootNode];
  }

  try {
    const chainUrl = (speciesData as any).evolution_chain?.url;
    if (!chainUrl) {
      const rootNode = await buildCustomTreeNode(rootName, campaignId);
      return [rootNode];
    }

    const chainData = await fetchCached(chainUrl);
    
    const speciesUrls: string[] = [];
    const collectUrls = (node: any) => {
      if (node.species?.url) speciesUrls.push(node.species.url);
      node.evolves_to?.forEach(collectUrls);
    };
    collectUrls(chainData.chain);

    const varietiesMap = await fetchVarietiesMap(speciesUrls);
    const trees = buildOfficialEvolutionTree(chainData.chain, varietiesMap);

    const injectCustomEvolutions = async (node: EvoTreeNode) => {
      const customList = campaignId ? await getCachedCustomPokemonList(campaignId) : [];
      const custom = customList.find(p => p.name.toLowerCase() === node.rawName.toLowerCase());
      
      const nextCustom: { target: string; method: string; methodType: string }[] = [];
      if (custom && custom.evolutions) {
        custom.evolutions.forEach((evo: any) => {
          let m = '';
          let mt = '';
          if (evo.conditions && evo.conditions.length > 0) {
            const cond = evo.conditions[0];
            mt = cond.type;
            if (cond.type === 'min_level') m = `Lv. ${cond.value}`;
            else if (cond.type === 'item') m = cond.value;
            else if (cond.type === 'min_happiness') { m = 'Friendship'; mt = 'happiness'; }
            else if (cond.type === 'trade_species') { m = 'Trade'; mt = 'trade'; }
            else if (cond.type === 'trigger') { m = cond.value; mt = 'trigger'; }
            else m = 'Evolves';
          }
          nextCustom.push({ target: evo.target_species, method: m, methodType: mt });
        });
      }

      customList.forEach((p: any) => {
        if (p.pre_evolution && p.pre_evolution.toLowerCase() === node.rawName.toLowerCase()) {
          if (!nextCustom.some(nc => nc.target.toLowerCase() === p.name.toLowerCase())) {
            nextCustom.push({ target: p.name, method: 'Evolves', methodType: 'other' });
          }
        }
      });

      const customNodes = await Promise.all(
        nextCustom.map(nc => buildCustomTreeNode(nc.target, campaignId, nc.method, nc.methodType))
      );

      node.evolves_to = [...(node.evolves_to || []), ...customNodes];

      if (node.evolves_to && node.evolves_to.length > 0) {
        await Promise.all(node.evolves_to.map(injectCustomEvolutions));
      }
    };

    await Promise.all(trees.map(injectCustomEvolutions));
    return trees;
  } catch (error) {
    console.error("Failed to build official evolution tree, falling back to custom recursive builder", error);
    const rootNode = await buildCustomTreeNode(rootName, campaignId);
    return [rootNode];
  }
};
