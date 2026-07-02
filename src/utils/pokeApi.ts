import { getCustomPokemonList, getCustomItemsList, getCustomMovesList, getCustomAbilitiesList, getCustomTypesList } from '../firebase/db';

export const fetchMoveList = async (limit = 1000, campaignId?: string) => {
  try {
    const response = await fetch(`https://pokeapi.co/api/v2/move?limit=${limit}`);
    const data = await response.json();
    const officialMoves = data.results.map((m: { name: string, url: string }) => m.name);

    let list = officialMoves;
    if (campaignId) {
      const customMoves = await getCustomMovesList(campaignId);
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
      const customMoves = await getCustomMovesList(campaignId);
      const customMove = customMoves.find((m: any) => m.name.toLowerCase() === cleanName || m.id.toLowerCase() === cleanName);
      if (customMove) {
        return {
          id: customMove.id,
          name: customMove.name,
          type: customMove.type,
          category: customMove.category,
          power: customMove.power,
          accuracy: customMove.accuracy,
          pp: customMove.pp,
          effect_text: customMove.effect_text,
          target: customMove.target || 'selected-pokemon',
          triggers: customMove.triggers || []
        };
      }
    }

    const response = await fetch(`https://pokeapi.co/api/v2/move/${cleanName.replace(/\s/g, '-')}`);
    if (!response.ok) throw new Error("Move not found");
    const data = await response.json();

    let effectText = data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect || data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text || "";

    // PokeAPI uses $effect_chance internally, but sometimes with a %, sometimes without. 
    // Example: "Has a $effect_chance% chance to..."
    if (effectText && data.effect_chance) {
      effectText = effectText.replace(/\$effect_chance%?/g, `${data.effect_chance}%`);
    }

    return {
      id: data.name,
      name: data.name.replace(/-/g, ' '),
      type: data.type.name,
      category: data.damage_class.name,
      power: data.power,
      accuracy: data.accuracy,
      pp: data.pp,
      effect_text: effectText,
      target: data.target?.name || 'selected-pokemon',
      meta: data.meta,
      stat_changes: data.stat_changes,
      flags: data.flags?.map((f: any) => f.name) || []
    };
  } catch (error) {
    console.error("Error fetching move data:", error);
    throw error;
  }
};

export const fetchAbilityData = async (name: string, campaignId?: string) => {
  try {
    const cleanName = name.toLowerCase().trim();
    if (campaignId) {
      const customAbilities = await getCustomAbilitiesList(campaignId);
      const customAbility = customAbilities.find((a: any) => a.name.toLowerCase() === cleanName || a.id.toLowerCase() === cleanName);
      if (customAbility) {
        return {
          id: customAbility.id,
          name: customAbility.name,
          effect_text: customAbility.effect_text
        };
      }
    }

    const response = await fetch(`https://pokeapi.co/api/v2/ability/${cleanName.replace(/\s/g, '-')}`);
    if (!response.ok) throw new Error("Ability not found");
    const data = await response.json();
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

export const fetchPokemonList = async (limit = 1500, campaignId?: string) => {
  try {
    const response = await fetch(`https://pokeapi.co/api/v2/pokemon?limit=${limit}`);
    const data = await response.json();
    const officialPkmn = data.results.map((p: { name: string, url: string }) => p.name);

    let list = officialPkmn;
    if (campaignId) {
      const customPkmn = await getCustomPokemonList(campaignId);
      const customNames = customPkmn.map((p: any) => p.name);
      list = [...new Set([...customNames, ...officialPkmn])];
    }
    return list.sort((a, b) => a.localeCompare(b));
  } catch (error) {
    console.error("Failed to fetch pokemon list", error);
    return [];
  }
};

export const fetchItemList = async (limit = 2000, campaignId?: string) => {
  try {
    const response = await fetch(`https://pokeapi.co/api/v2/item?limit=${limit}`);
    const data = await response.json();
    const officialItems = data.results
      .map((i: { name: string, url: string }) => i.name)
      .filter((name: string) => !name.match(/^(tm|tr|hm)\d+/i));

    let list = officialItems;
    if (campaignId) {
      const customItems = await getCustomItemsList(campaignId);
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
      const customItems = await getCustomItemsList(campaignId);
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

    const response = await fetch(`https://pokeapi.co/api/v2/item/${cleanName.replace(/\s/g, '-')}`);
    if (!response.ok) throw new Error("Item not found");
    const data = await response.json();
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
    const response = await fetch(`https://pokeapi.co/api/v2/nature?limit=100`);
    if (!response.ok) throw new Error("Natures not found");
    const data = await response.json();
    return data.results.map((n: { name: string, url: string }) => n.name);
  } catch (error) {
    console.error("Error fetching natures:", error);
    return [];
  }
};

export const fetchItemPockets = async () => {
  try {
    const response = await fetch(`https://pokeapi.co/api/v2/item-pocket?limit=20`);
    if (!response.ok) throw new Error("Item Pockets not found");
    const data = await response.json();
    return data.results.map((p: { name: string, url: string }) => p.name);
  } catch (error) {
    console.error("Error fetching item pockets:", error);
    return [];
  }
};

export const fetchItemCategories = async () => {
  try {
    const response = await fetch(`https://pokeapi.co/api/v2/item-category?limit=100`);
    if (!response.ok) throw new Error("Item Categories not found");
    const data = await response.json();
    
    return Promise.all(data.results.map(async (c: { name: string, url: string }) => {
      const catResponse = await fetch(c.url);
      const catData = await catResponse.json();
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
    const response = await fetch(`https://pokeapi.co/api/v2/type?limit=20`);
    if (!response.ok) throw new Error("Types not found");
    const data = await response.json();
    const officialTypes = data.results
      .map((t: { name: string, url: string }) => t.name)
      .filter((name: string) => name !== 'unknown' && name !== 'shadow');

    let list = officialTypes;
    if (campaignId) {
      const customTypes = await getCustomTypesList(campaignId);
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
      const customPkmn = await getCustomPokemonList(campaignId);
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
              const targetRes = await fetch(`https://pokeapi.co/api/v2/pokemon/${targetName.toLowerCase().replace(/\s/g, '-')}`);
              if (targetRes.ok) {
                const targetData = await targetRes.json();
                const officialId = targetData.id;
                sprite_url = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${officialId}.png`;

                const targetSpeciesRes = await fetch(targetData.species.url);
                if (targetSpeciesRes.ok) {
                  const speciesInfo = await targetSpeciesRes.json();
                  gender_rate = speciesInfo.gender_rate;
                  has_gender_differences = speciesInfo.has_gender_differences;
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

    const response = await fetch(speciesData.evolution_chain_url);
    if (!response.ok) throw new Error("Evolution chain not found");
    const data = await response.json();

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
    const response = await fetch(`https://pokeapi.co/api/v2/pokemon-species/${speciesIdOrName.toLowerCase()}`);
    if (!response.ok) throw new Error("Species not found");
    const data = await response.json();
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
      const customPkmn = await getCustomPokemonList(campaignId);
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

    const response = await fetch(`https://pokeapi.co/api/v2/pokemon/${cleanName.replace(/\s/g, '-')}`);
    if (!response.ok) throw new Error("Pokémon not found");
    const data = await response.json();

    let gender = Math.random() > 0.5 ? 'Male' : 'Female';
    let gender_rate = -1;
    try {
      const speciesResponse = await fetch(data.species.url);
      if (speciesResponse.ok) {
        const speciesData = await speciesResponse.json();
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
      const naturesResponse = await fetch(`https://pokeapi.co/api/v2/nature?limit=100`);
      if (naturesResponse.ok) {
        const naturesData = await naturesResponse.json();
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
      const customPkmn = await getCustomPokemonList(campaignId);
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

    const response = await fetch(`https://pokeapi.co/api/v2/pokemon/${cleanName.replace(/\s/g, '-')}`);
    if (!response.ok) throw new Error("Pokémon not found");
    const data = await response.json();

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
