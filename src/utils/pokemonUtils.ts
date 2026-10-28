import { NATURE_MODIFIERS } from './constants';

/** A nature's raised / lowered stat. Case-insensitive: PokéAPI natures are stored lowercase ('bold'), the table says 'Bold'. */
export const natureInfoOf = (nature?: string | null): { up: string; down: string } => {
  const want = (nature || 'Hardy').trim().toLowerCase();
  const key = Object.keys(NATURE_MODIFIERS).find((k) => k.toLowerCase() === want);
  return (key && NATURE_MODIFIERS[key]) || { up: 'none', down: 'none' };
};
import type { BaseStats, PokemonInstance, InventoryItem } from '../schema';

/**
 * The nature whose stat effect applies: a mint's (stat_nature), else the Pokémon's own. Bulbapedia "Mint": a mint
 * "changes its Nature-based stat increase and decrease to that of the Nature corresponding to the mint used. This does
 * not change the Pokémon's actual Nature" (flavours, Toxel's evolution and Synchronize still read the real one).
 */
export const statNatureOf = (p?: { nature?: string | null; stat_nature?: string | null } | null): string =>
  p?.stat_nature || p?.nature || 'Hardy';
import { applyBagItemOutOfBattle, bagItemRules, isBagItem } from '../engine/bagItems';
import { levelUpWrite } from './levelUp';
import { EXP_CANDY, experienceOf, levelForExperience } from './experience';
import { friendshipAfter, friendshipEventOfItem, isFriendshipOnlyItem } from './friendship';
import { MAX_PP_UPS, PP_UP_EXCLUDED, basePpOf, ppWithUps } from './ppUps';
import { displayName } from './slug';

// The app's one stat formula: the main-series formula with 31 IVs and no EVs.
// Stored numbers may be strings (Firestore); anything non-numeric gives 0.
const statCore = (base: number, level: number) => Math.floor(((2 * Number(base) + 31) * Number(level)) / 100);
const finiteOr0 = (n: number) => (Number.isFinite(n) ? n : 0);

/**
 * Max HP from base HP at `level`. A base HP of 1 (Shedinja) is always 1 HP: Bulbapedia "HP" ("Shedinja is a special
 * case, whose maximum HP is always 1"); PS data/pokedex.ts shedinja `maxHP: 1` (OUTSIDE.md 1.2).
 */
export const calcHp = (base: number, level: number): number => Number(base) === 1 ? 1 : finiteOr0(statCore(base, level) + Number(level) + 10);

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

/** What the page knows that the item step can't look up itself: the learnset (TMs) and the campaign's bans. */
export interface ItemUseGuards {
  canLearn?: (move: string) => boolean;
  isBanned?: (kind: 'items' | 'moves' | 'pokemon' | 'abilities', id: string) => boolean;
  /** The species' level-up moves (Rare Candy offers the ones it reaches). */
  levelUpMoves?: { level: number; name: string }[];
  /** Whether an evolution item can evolve this Pokémon (its PokéAPI evolution rows use it). */
  evolvesWith?: (itemId: string) => boolean;
  /** The species' PokéAPI growth rate (EXP Candy: which level its new total reaches). */
  growthRate?: string;
}

interface ItemEffectResult {
  pokemonUpdates?: Partial<PokemonInstance>;
  inventoryUpdates?: Record<string, InventoryItem>;
  error?: { title: string; message: string };
  infoMessage?: string;
}

/**
 * A bag item used on a Pokémon between battles (TrainerManager's and TrainerBattlePage's bag). Healing, curing,
 * reviving and PP items run their on_bag_use rules, the same data as in battle (engine/bagItems.ts
 * applyBagItemOutOfBattle; OUTSIDE.md 6.1). TMs, Mints, Ability Capsule / Patch and evolution items have their own
 * steps below. Anything else, or a use that changes nothing, "won't have any effect" and the item is kept.
 */
export const applyPokemonItemEffect = (
  pokemon: PokemonInstance,
  inventory: Record<string, InventoryItem>,
  itemKey: string,
  item: any,
  chosenMove?: string,
  guards: ItemUseGuards = {}
): ItemEffectResult => {
  const newUpdates: Partial<PokemonInstance> = {};
  // Campaign bans stop using a banned item (TARGET.md Decision 4: bans stop picking and learning; OUTSIDE.md 3.7)
  if (guards.isBanned?.('items', itemKey)) return { error: { title: "Banned", message: `${item?.name || itemKey} is banned in this campaign.` } };

  if (isBagItem(itemKey)) {
    const used = applyBagItemOutOfBattle(pokemon, itemKey, chosenMove);
    if (!used) {
      const fainted = !(pokemon.current_hp > 0);
      const revives = bagItemRules(itemKey).some(r => (r.actions || []).some(a => a.id === 'revive'));
      if (fainted && !revives) return { error: { title: "Cannot Use Item", message: "This item cannot be used on a fainted Pokémon." } };
      return { error: { title: "No Effect", message: "It won't have any effect." } };
    }
    Object.assign(newUpdates, used.updates);
    // Bitter herbal medicines lower friendship (utils/friendship.ts, Bulbapedia "Friendship" Gen IX)
    if (friendshipEventOfItem(itemKey) === 'herbal-medicine') newUpdates.friendship = friendshipAfter(pokemon.friendship, 'herbal-medicine');
  } else if (pokemon.current_hp === 0) {
    return { error: { title: "Cannot Use Item", message: "This item cannot be used on a fainted Pokémon." } };
  }

  // Rare Candy: +1 level through the shared level-up step (utils/levelUp.ts, which XP and milestone levelling will
  // call too; OUTSIDE.md 2.2). PokéAPI rare-candy: "Causes a level-up". At level 100 it has no effect and is kept.
  let levelled = false;
  let infoMessage: string | undefined;
  if (itemKey === 'rare-candy') {
    // The moves wait for the level-up dialog (learn or skip, evolution offer), like every other level gain
    const up = levelUpWrite(pokemon, (Number(pokemon.level) || 1) + 1, guards.levelUpMoves, { friendship: 'vitamin' });
    if (!up) return { error: { title: "No Effect", message: "It won't have any effect." } };
    Object.assign(newUpdates, up);
    levelled = true;
    infoMessage = `${pokemon.nickname || pokemon.name} grew to level ${up.level}!`;
  }

  // EXP Candy: a fixed amount of experience (Bulbapedia "Exp. Candy"; utils/experience.ts EXP_CANDY), and the levels
  // that total reaches in the species' growth rate go through the shared level-up step (OUTSIDE.md 2.3)
  if (Object.hasOwn(EXP_CANDY, itemKey)) {
    if ((Number(pokemon.level) || 1) >= 100) return { error: { title: "No Effect", message: "It won't have any effect." } };
    const growth_rate = pokemon.growth_rate || guards.growthRate || 'medium';
    const experience = experienceOf({ ...pokemon, growth_rate }) + EXP_CANDY[itemKey];
    const to = levelForExperience(growth_rate, experience);
    const up = levelUpWrite({ ...pokemon, experience, growth_rate }, to, guards.levelUpMoves);
    Object.assign(newUpdates, up || {}, { experience, growth_rate });
    levelled = true;
    infoMessage = `${pokemon.nickname || pokemon.name} gained ${EXP_CANDY[itemKey].toLocaleString()} Exp. Points${up ? ` and grew to level ${up.level}!` : '.'}`;
  }

  // Vitamins, feathers and the friendship Berries: their EV change isn't modelled (TARGET.md Decision 14), so what
  // they do here is the friendship change (utils/friendship.ts). At a friendship they can't raise, no effect, kept.
  let friendshipUsed = false;
  if (isFriendshipOnlyItem(itemKey)) {
    const after = friendshipAfter(pokemon.friendship, friendshipEventOfItem(itemKey)!);
    if (after === Number(pokemon.friendship ?? 70)) return { error: { title: "No Effect", message: "It won't have any effect." } };
    newUpdates.friendship = after;
    friendshipUsed = true;
    infoMessage = `${displayName(pokemon.nickname || pokemon.name)}'s friendship rose to ${after}. (EVs aren't tracked, so its stats don't change.)`;
  }

  // PP Up / PP Max on the chosen move (utils/ppUps.ts; OUTSIDE.md 3.5). The stored max PP (and current PP, by the same
  // amount) rise now; a battle's setup raises the loaded max PP from pp_ups. They are vitamins for friendship too.
  let ppUpUsed = false;
  if (itemKey === 'pp-up' || itemKey === 'pp-max') {
    const move = chosenMove;
    if (!move || !(pokemon.moveset || []).includes(move)) return { error: { title: "Pick a move", message: "Choose which move to use it on." } };
    const ups = Math.min(MAX_PP_UPS, Number(pokemon.pp_ups?.[move]) || 0);
    if (ups >= MAX_PP_UPS || PP_UP_EXCLUDED.has(move)) return { error: { title: "No Effect", message: "It won't have any effect." } };
    const next = itemKey === 'pp-max' ? MAX_PP_UPS : ups + 1;
    newUpdates.pp_ups = { ...(pokemon.pp_ups || {}), [move]: next };
    const stored = (pokemon as any).moves_details?.[move];
    if (stored && Number(stored.max_pp) > 0) {
      const base = basePpOf(stored.max_pp, ups);
      const max = ppWithUps(base, next);
      const pp = Number.isFinite(Number(stored.pp)) ? Number(stored.pp) + (max - Number(stored.max_pp)) : max;
      (newUpdates as any).moves_details = { ...(newUpdates as any).moves_details ?? (pokemon as any).moves_details, [move]: { ...stored, max_pp: max, pp } };
    }
    newUpdates.friendship = friendshipAfter(pokemon.friendship, 'vitamin');
    ppUpUsed = true;
    infoMessage = `${displayName(move)}'s max PP rose (${next} of ${MAX_PP_UPS} PP Ups).`;
  }

  let tmUsed = false;
  if (['tm', 'tr', 'hm', 'machines'].includes(item.category)) {
    const moveName = itemKey.replace('tm-', '');
    // A TM teaches only a move in the Pokémon's machine learnset (OUTSIDE.md 3.2), and never a banned move
    if (guards.isBanned?.('moves', moveName)) return { error: { title: "Banned", message: `${moveName.replace(/-/g, ' ')} is banned in this campaign.` } };
    if (guards.canLearn && !guards.canLearn(moveName)) return { error: { title: "Can't Learn", message: `${pokemon.nickname || pokemon.name} can't learn ${moveName.replace(/-/g, ' ')}.` } };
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

  // A mint (PokéAPI category nature-mints, 'adamant-mint') changes the stat nature only (OUTSIDE.md 1.4)
  let mintUsed = false;
  if (item?.category === 'nature-mints' || /-mint$/.test(itemKey)) {
    const mintNature = itemKey.replace(/-mint$/, '');
    if (statNatureOf(pokemon).toLowerCase() === mintNature) {
      return { error: { title: "No Effect", message: "It won't have any effect." } };
    }
    newUpdates.stat_nature = mintNature;
    mintUsed = true;
    infoMessage = `${displayName(pokemon.nickname || pokemon.name)}'s stats now follow the ${displayName(mintNature)} nature (its nature stays ${displayName(pokemon.nature || 'hardy')}).`;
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

  if (!isBagItem(itemKey) && !tmUsed && !mintUsed && !abilityUsed && !levelled && !friendshipUsed && !ppUpUsed) {
    // An evolution item (PokéAPI category 'evolution', or the Item editor's flag) is used up only when the Pokémon evolves
    // (OUTSIDE.md 4.5): the Evolve wizard takes it from the bag then. One that can't evolve this Pokémon has no effect.
    if (item?.category === 'evolution' || item?.evolution_item === true) {
      const who = displayName(pokemon.nickname || pokemon.name);
      if (guards.evolvesWith && !guards.evolvesWith(itemKey)) return { error: { title: "No Effect", message: "It won't have any effect." } };
      return { error: { title: "Evolve from the summary", message: `Open ${who}'s summary and press Evolve: the ${displayName(item?.name || itemKey)} stays in the bag and is used up only when ${who} evolves.` } };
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

