// The ONE list of item groups the app filters and edits by (Compendium Items category filter, Item editor category).
// Each group covers real PokéAPI /item-category names (checked against the live API: 54 categories, Oct 2026), so
// official items (category from PokéAPI) and homebrew items (the category they store) match the same way.
import { displayName } from './slug';

export interface ItemGroup {
  id: string;
  label: string;
  /** PokéAPI item categories in the group; the first is what the Item editor saves for a new item. */
  categories: string[];
}

export const ITEM_GROUPS: ItemGroup[] = [
  { id: 'held', label: 'Held item', categories: ['held-items', 'choice', 'bad-held-items', 'type-enhancement', 'species-specific', 'plates', 'jewels', 'mega-stones', 'memories', 'scarves', 'z-crystals'] },
  { id: 'healing', label: 'Medicine (healing)', categories: ['healing', 'revival', 'pp-recovery'] },
  { id: 'status-cure', label: 'Medicine (status cure)', categories: ['status-cures'] },
  { id: 'ball', label: 'Poké Ball', categories: ['standard-balls', 'special-balls', 'apricorn-balls'] },
  // PokéAPI's berries pocket: 'medicine' is Oran/Sitrus-style berries, 'type-protection' the resist berries
  { id: 'berry', label: 'Berry', categories: ['medicine', 'other', 'in-a-pinch', 'picky-healing', 'type-protection', 'effort-drop', 'baking-only', 'catching-bonus'] },
  { id: 'battle', label: 'Battle item', categories: ['stat-boosts', 'flutes', 'miracle-shooter'] },
  { id: 'evolution', label: 'Evolution item', categories: ['evolution'] },
  { id: 'key', label: 'Key item', categories: ['plot-advancement', 'event-items', 'gameplay', 'apricorn-box', 'data-cards'] },
];

// Values older homebrew docs store that are not PokéAPI categories (read as their group; no migration)
const LEGACY_GROUP: Record<string, string> = { held_item: 'held', berries: 'berry', 'key-items': 'key' };

/** The group an item category (PokéAPI or a legacy homebrew value) belongs to. */
export const itemGroupOf = (category?: string): ItemGroup | undefined => {
  if (!category) return undefined;
  return ITEM_GROUPS.find(g => g.categories.includes(category))
    ?? ITEM_GROUPS.find(g => g.id === LEGACY_GROUP[category]);
};

/** How a category reads in lists: its group's label, else the category name. */
export const itemCategoryLabel = (category?: string): string =>
  itemGroupOf(category)?.label ?? (category ? displayName(category) : '');
