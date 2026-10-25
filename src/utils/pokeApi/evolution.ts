// Evolution chains and options (official and homebrew) for the compendium, the drawer and evolving.

import { fetchCached, getCachedCustomPokemonList } from './cache';
import { fetchSpeciesData } from './pokemon';
import { dexNumberOf, officialSpeciesId, pokemonIdOf, pokemonSlug, pokeApiSpeciesKey, speciesIdOfNumber } from '../../engine/officialSpecies';
import { evolutionPathsOf, pathFitsForm, type EvoCondition } from '../evolutionRules';

/** Shapes one evolution-tree node (`isBase`: the species itself rather than a regional variant or a form). */
type EvoNodeOf = (id: string | undefined, rawName: string, isBase: boolean, method: string | null, methodType: string | null) => any;

/**
 * The one evolution-tree builder (Compendium list and drawer): regional variants get their own branch, Mega /
 * Gigantamax / Primal forms hang off their (regional) base, and `nodeOf` shapes each node.
 */
const buildEvolutionTree = (chainNode: any, varietiesMap: Record<string, any[]>, nodeOf: EvoNodeOf) => {
  if (!chainNode) return [];

  const regionalKeywords = ['alola', 'galar', 'hisui', 'paldea'];
  const excludedKeywords = ['totem', 'starter', 'cosplay', 'rockstar', 'belle', 'pop-star', 'phd', 'libre', 'partner', 'cap', 'world'];
  const transformKeywords = ['mega', 'gmax', 'primal'];
  const idOf = (url: string) => url.split('/').filter(Boolean).pop();

  const isValidForm = (v: any) => {
     if (v.is_default) return false;
     return !excludedKeywords.some(kw => v.pokemon.name.includes(kw));
  };

  const buildNodes = (cNode: any): Record<string, any> => {
    const baseSpeciesName = cNode.species.name;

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

    const myNodes: Record<string, any> = { base: nodeOf(idOf(cNode.species.url), baseSpeciesName, true, method, methodType) };

    const myVarieties = varietiesMap[baseSpeciesName] || [];

    // Regional variants
    myVarieties.filter(isValidForm).forEach((v: any) => {
      const vName = v.pokemon.name;
      const region = regionalKeywords.find(kw => vName.includes(`-${kw}`));
      if (region) myNodes[region] = nodeOf(idOf(v.pokemon.url), vName, false, method, methodType);
    });

    // Transformations (Mega / Gigantamax / Primal)
    myVarieties.filter(isValidForm).forEach((v: any) => {
      const vName = v.pokemon.name;
      if (transformKeywords.some(kw => vName.includes(`-${kw}`))) {
        const formType = vName.includes('mega') ? 'Mega' : vName.includes('gmax') ? 'Gigantamax' : 'Primal';
        const region = regionalKeywords.find(kw => vName.includes(`-${kw}`));
        const targetNode = (region && myNodes[region]) ? myNodes[region] : myNodes.base;
        targetNode.evolves_to.push(nodeOf(idOf(v.pokemon.url), vName, false, formType, 'form'));
      }
    });

    // Deeper stages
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

  return Object.values(buildNodes(chainNode));
};

/** Compendium list nodes: raw names (variants with spaces), no sprite. */
const listEvoNode: EvoNodeOf = (id, rawName, isBase, method, methodType) =>
  ({ id, name: isBase ? rawName : rawName.replace(/-/g, ' '), rawName, method, methodType, evolves_to: [] });

export const fetchSpeciesAndEvolutionChain = async (speciesIdOrName: string) => {
  try {
    const cleanName = speciesIdOrName.toLowerCase().trim().replace(/\s+/g, '-');
    const specData = await fetchCached(`https://pokeapi.co/api/v2/pokemon-species/${pokeApiSpeciesKey(cleanName)}`);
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

        evolutionTrees = buildEvolutionTree(evoData.chain, varietiesMap, listEvoNode);
      }
    }

    return { genus, catchRate, habitat, evolutionTrees };
  } catch (err) {
    console.error("Failed to fetch species and evolution chain", err);
    return { genus: 'Pokémon', catchRate: 45, habitat: 'Unknown', evolutionTrees: [] };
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
              const targetData = await fetchCached(`https://pokeapi.co/api/v2/pokemon/${pokemonSlug(targetName.toLowerCase().replace(/\s/g, '-'))}`);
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

    // Only the rows for this Pokémon's form (Alolan Vulpix: the Ice Stone row), each into its own form (Ninetales-Alola);
    // a row with no required form is the default form's (OUTSIDE.md 4.2). One option per form it can become.
    const ownId = officialSpeciesId(speciesIdOrName) ?? speciesIdOrName;
    const defaultForm = speciesIdOfNumber(speciesData.id) ?? speciesData.name;
    const evolutions = (await Promise.all(targetNode.evolves_to.map(async (evolution: any) => {
      const speciesNumber = evolution.species.url.split('/').filter(Boolean).pop();
      const speciesInfo = await fetchSpeciesData(speciesNumber);
      // the species' default variety ('lycanroc' -> 'lycanroc-midday') when a row names no form
      const defaultInto = speciesIdOfNumber(speciesNumber) ?? evolution.species.name;
      const paths = evolutionPathsOf(evolution.evolution_details || []).filter(path => pathFitsForm(path, ownId, defaultForm));
      const byForm = new Map<string, EvoCondition[][]>();
      for (const path of paths) {
        const into = path.into ?? defaultInto;
        byForm.set(into, [...(byForm.get(into) || []), path.conditions]);
      }
      return [...byForm].map(([evolvedId, conditions]) => {
        const pokemonId = pokemonIdOf(evolvedId) ?? speciesNumber;
        const sprite = (dir: string) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dir}${pokemonId}.png`;
        const gendered = !!speciesInfo?.has_gender_differences && pokemonId === Number(speciesNumber);
        return {
          species: evolvedId,
          species_id: evolvedId,
          dex_number: dexNumberOf(evolvedId),
          sprite_url: sprite(''),
          sprites: {
            front_default: sprite(''),
            front_shiny: sprite('shiny/'),
            front_female: gendered ? sprite('female/') : sprite(''),
            front_shiny_female: gendered ? sprite('shiny/female/') : sprite('shiny/'),
          },
          gender_rate: speciesInfo?.gender_rate ?? -1,
          has_gender_differences: speciesInfo?.has_gender_differences ?? false,
          conditions
        };
      });
    }))).flat();

    return evolutions;
  } catch (error) {
    console.error("Error fetching evolution options:", error);
    return [];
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

const getRootSpeciesName = async (name: string, campaignId?: string, seen = new Set<string>()): Promise<string> => {
  const cleanName = name.toLowerCase().trim();
  if (seen.has(cleanName)) return name; // a pre_evolution loop saved before the editor refused them
  seen.add(cleanName);
  if (campaignId) {
    const customList = await getCachedCustomPokemonList(campaignId);
    const custom = customList.find(p => p.id === cleanName || p.name.toLowerCase() === cleanName);
    if (custom) {
      if (custom.pre_evolution) {
        return getRootSpeciesName(custom.pre_evolution, campaignId, seen);
      }
      return custom.id;
    }
  }
  try {
    const spec = await fetchCached(`https://pokeapi.co/api/v2/pokemon-species/${cleanName}`);
    if (spec && spec.evolves_from_species) {
      return getRootSpeciesName(spec.evolves_from_species.name, campaignId, seen);
    }
  } catch (e) {
    try {
      const pokemonData = await fetchCached(`https://pokeapi.co/api/v2/pokemon/${pokemonSlug(cleanName)}`);
      if (pokemonData && pokemonData.species && pokemonData.species.name !== cleanName) {
        return getRootSpeciesName(pokemonData.species.name, campaignId, seen);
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
    customPokemon = customList.find(p => p.id === cleanName || p.name.toLowerCase() === cleanName);
    if (customPokemon) {
      id = customPokemon.id;
      displayName = customPokemon.name;
      sprite_url = customPokemon.sprite_url || sprite_url;
    }
  }

  if (!customPokemon) {
    try {
      const data = await fetchCached(`https://pokeapi.co/api/v2/pokemon/${pokemonSlug(cleanName.replace(/\s/g, '-'))}`);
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
      if (p.pre_evolution && [cleanName, String(id).toLowerCase()].includes(p.pre_evolution.toLowerCase())) {
        if (!nextEvolutions.some(ne => ne.target.toLowerCase() === p.id.toLowerCase())) {
          nextEvolutions.push({
            target: p.id,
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

/** Drawer nodes: capitalised names and a sprite. */
const drawerEvoNode: EvoNodeOf = (id, rawName, isBase, method, methodType): EvoTreeNode => ({
  id: id || '',
  name: isBase
    ? rawName.charAt(0).toUpperCase() + rawName.slice(1)
    : rawName.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
  rawName,
  sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id || ''}.png`,
  method: method || undefined,
  methodType: methodType || undefined,
  evolves_to: []
});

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
    const trees: EvoTreeNode[] = buildEvolutionTree(chainData.chain, varietiesMap, drawerEvoNode);

    const injectCustomEvolutions = async (node: EvoTreeNode) => {
      const customList = campaignId ? await getCachedCustomPokemonList(campaignId) : [];
      const custom = customList.find(p => p.id === node.rawName || p.name.toLowerCase() === node.rawName.toLowerCase());
      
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
          if (!nextCustom.some(nc => nc.target.toLowerCase() === p.id.toLowerCase())) {
            nextCustom.push({ target: p.id, method: 'Evolves', methodType: 'other' });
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
