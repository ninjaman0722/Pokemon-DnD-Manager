import { NATURE_MODIFIERS } from './constants';

/** A nature's raised / lowered stat. Case-insensitive: PokéAPI natures are stored lowercase ('bold'), the table says 'Bold'. */
export const natureInfoOf = (nature?: string | null): { up: string; down: string } => {
  const want = (nature || 'Hardy').trim().toLowerCase();
  const key = Object.keys(NATURE_MODIFIERS).find((k) => k.toLowerCase() === want);
  return (key && NATURE_MODIFIERS[key]) || { up: 'none', down: 'none' };
};
import type { BaseStats, PokemonInstance, InventoryItem } from '../schema';

// The app's one stat formula: the main-series formula with 31 IVs and no EVs.
// Stored numbers may be strings (Firestore); anything non-numeric gives 0.
const statCore = (base: number, level: number) => Math.floor(((2 * Number(base) + 31) * Number(level)) / 100);
const finiteOr0 = (n: number) => (Number.isFinite(n) ? n : 0);

/** Max HP from base HP at `level`. */
export const calcHp = (base: number, level: number): number => finiteOr0(statCore(base, level) + Number(level) + 10);

/** Any other stat from its base at `level`, times the nature multiplier (1.1 / 1 / 0.9). */
export const calcStat = (base: number, level: number, nature = 1): number =>
  finiteOr0(Math.floor((statCore(base, level) + 5) * nature));

export const calculateStat = (
  stat: keyof BaseStats,
  base: number,
  level: number,
  nature: string,
  isHp: boolean = false
) => {
  if (isHp) return calcHp(base, level);
  const natureInfo = natureInfoOf(nature);
  let mult = 1;
  if (natureInfo.up === stat) mult = 1.1;
  if (natureInfo.down === stat) mult = 0.9;
  return calcStat(base, level, mult);
};

export const calculateAllStats = (
  baseStats: BaseStats,
  level: number,
  nature: string
): BaseStats => {
  return {
    hp: calculateStat('hp', baseStats.hp, level, nature, true),
    attack: calculateStat('attack', baseStats.attack, level, nature),
    defense: calculateStat('defense', baseStats.defense, level, nature),
    "special-attack": calculateStat('special-attack', baseStats["special-attack"], level, nature),
    "special-defense": calculateStat('special-defense', baseStats["special-defense"], level, nature),
    speed: calculateStat('speed', baseStats.speed, level, nature),
  };
};

export const calculateMaxHp = (baseHp: number, level: number): number => {
  return calculateStat('hp', baseHp, level, 'Hardy', true);
};

interface ItemEffectResult {
  pokemonUpdates?: Partial<PokemonInstance>;
  inventoryUpdates?: Record<string, InventoryItem>;
  error?: { title: string; message: string };
  infoMessage?: string;
}

export const applyPokemonItemEffect = (
  pokemon: PokemonInstance,
  inventory: Record<string, InventoryItem>,
  itemKey: string,
  item: any
): ItemEffectResult => {
  const newUpdates: Partial<PokemonInstance> = {};
  const lowerName = item.name.toLowerCase();
  const desc = item.effect_text.toLowerCase();

  const healMatch = desc.match(/heals?\s*(\d+)\s*hp/i);
  let healAmount = 0;

  const isRevive = lowerName.includes('revive') || desc.includes('revives');
  const isFainted = pokemon.current_hp === 0;

  if (isFainted && !isRevive) {
    return { error: { title: "Cannot Use Item", message: "This item cannot be used on a fainted Pokémon." } };
  }
  if (!isFainted && isRevive) {
    return { error: { title: "No Effect", message: "It had no effect. The Pokémon is not fainted." } };
  }

  if (isRevive) {
    healAmount = lowerName.includes('max') || desc.includes('fully') ? pokemon.max_hp : Math.floor(pokemon.max_hp / 2);
  } else if (healMatch) {
    healAmount = parseInt(healMatch[1]);
  } else if (lowerName.includes('potion')) {
    healAmount = 20;
  } else if (lowerName.includes('super')) {
    healAmount = 60;
  } else if (lowerName.includes('hyper')) {
    healAmount = 120;
  }

  if (lowerName.includes('max') || lowerName.includes('full restore') || desc.includes('fully restore')) {
    if (!isRevive) healAmount = 9999;
  }

  if (healAmount > 0) {
    newUpdates.current_hp = Math.min(pokemon.current_hp + healAmount, pokemon.max_hp);
  }

  if (lowerName.includes('antidote') && (pokemon.status_conditions?.[0]?.type === 'Poisoned' || pokemon.status_conditions?.[0]?.type === 'Badly Poisoned')) newUpdates.status_conditions = [];
  if (lowerName.includes('paralyze') && pokemon.status_conditions?.[0]?.type === 'Paralyzed') newUpdates.status_conditions = [];
  if (lowerName.includes('awakening') && pokemon.status_conditions?.[0]?.type === 'Asleep') newUpdates.status_conditions = [];
  if (lowerName.includes('burn') && pokemon.status_conditions?.[0]?.type === 'Burned') newUpdates.status_conditions = [];
  if (lowerName.includes('ice') && pokemon.status_conditions?.[0]?.type === 'Frozen') newUpdates.status_conditions = [];
  if (lowerName.includes('full heal') || lowerName.includes('full restore')) newUpdates.status_conditions = [];

  if (isRevive) newUpdates.status_conditions = [];

  let tmUsed = false;
  let infoMessage: string | undefined;
  if (['tm', 'tr', 'hm', 'machines'].includes(item.category)) {
    const moveName = itemKey.replace('tm-', '');
    if (!pokemon.learned_moves?.includes(moveName)) {
      newUpdates.learned_moves = [...(pokemon.learned_moves || []), moveName];

      const emptySlotIdx = pokemon.moveset.findIndex(m => !m);
      if (emptySlotIdx !== -1) {
        const newMoveset = [...pokemon.moveset];
        newMoveset[emptySlotIdx] = moveName;
        newUpdates.moveset = newMoveset;
      } else {
        infoMessage = `Learned ${item.name}! Check the summary to equip it.`;
      }
      tmUsed = true;
    } else {
      return { error: { title: "Already Known", message: `${pokemon.name} already knows this move!` } };
    }
  }

  let mintUsed = false;
  if (lowerName.includes('mint')) {
    const mintNature = item.name.split(' ')[0];
    if (pokemon.nature !== mintNature) {
      newUpdates.nature = mintNature;
      mintUsed = true;
    } else {
      return { error: { title: "No Effect", message: `${pokemon.name} already has this nature!` } };
    }
  }

  let abilityUsed = false;
  if (itemKey === 'ability-capsule' || itemKey === 'ability-patch') {
    const available = pokemon.available_abilities || [];
    const current = pokemon.ability_id;
    let nextAbility = current;

    if (itemKey === 'ability-capsule') {
      const standard = available.filter(a => !a.is_hidden);
      const currentIndex = standard.findIndex(a => a.name === current);
      if (standard.length > 1 && currentIndex !== -1) {
        nextAbility = standard[(currentIndex + 1) % standard.length].name;
        abilityUsed = true;
      } else {
        return { error: { title: "No Effect", message: "Ability Capsule has no effect on this Pokémon." } };
      }
    } else if (itemKey === 'ability-patch') {
      const hidden = available.find(a => a.is_hidden);
      if (hidden && current !== hidden.name) {
        nextAbility = hidden.name;
        abilityUsed = true;
      } else {
        const standard = available.find(a => !a.is_hidden);
        if (standard && current !== standard.name) {
          nextAbility = standard.name;
          abilityUsed = true;
        } else {
          return { error: { title: "No Effect", message: "Ability Patch has no effect on this Pokémon." } };
        }
      }
    }
    if (abilityUsed) newUpdates.ability_id = nextAbility;
  }

  if (!healAmount && !isRevive && !tmUsed && !mintUsed && !abilityUsed && !lowerName.includes('heal') && !lowerName.includes('antidote') && !lowerName.includes('awakening') && !lowerName.includes('burn') && !lowerName.includes('ice')) {
    // An evolution item (PokéAPI category 'evolution', or the Item editor's flag) is recorded for the 'item' evolution condition
    if (['evolution', 'vitamins', 'status-cures', 'healing'].includes(item.category) || item.evolution_item === true) {
      newUpdates.used_items = [...(pokemon.used_items || []), itemKey];
    }
  }

  if (Object.keys(newUpdates).length === 0) {
    return { error: { title: "No Effect", message: "It had no effect." } };
  }

  const newInventory = structuredClone(inventory) || {};
  if (newInventory[itemKey]) {
    newInventory[itemKey].quantity -= 1;
    if (newInventory[itemKey].quantity <= 0) {
      delete newInventory[itemKey];
    }
  }

  return {
    pokemonUpdates: newUpdates,
    inventoryUpdates: newInventory,
    infoMessage
  };
};

export const calculateGiveItemUpdates = (
  pokemon: PokemonInstance,
  inventory: Record<string, InventoryItem>,
  itemKey: string,
  fallbackItemData?: any
) => {
  const oldItemKey = pokemon.held_item_id;
  const newInventory = structuredClone(inventory) || {};

  if (newInventory[itemKey]) {
    newInventory[itemKey].quantity -= 1;
    if (newInventory[itemKey].quantity <= 0) {
      delete newInventory[itemKey];
    }
  }

  if (oldItemKey) {
    if (newInventory[oldItemKey]) {
      newInventory[oldItemKey].quantity += 1;
    } else {
      if (fallbackItemData) {
        newInventory[oldItemKey] = {
          ...fallbackItemData,
          quantity: 1
        };
      } else {
        newInventory[oldItemKey] = {
          id: oldItemKey,
          name: oldItemKey.replace(/-/g, ' '),
          quantity: 1,
          category: 'other',
          sprite_url: '',
          effect_text: ''
        };
      }
    }
  }

  return {
    pokemonUpdates: { held_item_id: itemKey },
    inventoryUpdates: newInventory
  };
};

