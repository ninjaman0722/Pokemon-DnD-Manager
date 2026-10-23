import { fetchItemData } from './pokeApi/items';

/**
 * Applies the items an edit used up (positive quantity) or handed back (negative quantity)
 * to a trainer's bag and returns the new bag. A handed-back item the bag no longer holds is
 * re-fetched (campaign homebrew first, via campaignId); if that fails it comes back as a plain entry rather than being lost.
 */
export async function applyInventoryDelta(
  inventory: Record<string, any> | undefined,
  consumedItems: Record<string, number>,
  campaignId?: string
): Promise<Record<string, any>> {
  const next = structuredClone(inventory) || {};
  for (const [itemKey, qty] of Object.entries(consumedItems)) {
    if (qty > 0) {
      if (next[itemKey]) {
        next[itemKey].quantity -= qty;
        if (next[itemKey].quantity <= 0) delete next[itemKey];
      }
    } else if (qty < 0) {
      if (next[itemKey]) {
        next[itemKey].quantity += Math.abs(qty);
      } else {
        let itemData: any;
        try {
          itemData = await fetchItemData(itemKey, campaignId);
        } catch (err) {
          console.error('Failed to restore item', err);
          itemData = { id: itemKey, name: itemKey.replace(/-/g, ' '), category: 'other', sprite_url: '', effect_text: '' };
        }
        next[itemKey] = { ...itemData, quantity: Math.abs(qty) };
      }
    }
  }
  return next;
}
