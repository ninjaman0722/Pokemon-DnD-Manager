import { describe, it, expect, vi, beforeEach } from 'vitest';

const fetchItemData = vi.fn();
vi.mock('../pokeApi/items', () => ({ fetchItemData: (...a: unknown[]) => fetchItemData(...a) }));

import { applyInventoryDelta } from '../inventory';

describe('applyInventoryDelta', () => {
  beforeEach(() => fetchItemData.mockReset());

  it('re-fetches a handed-back item with the campaign id, so homebrew items resolve', async () => {
    fetchItemData.mockResolvedValue({ id: 'thorn-orb', name: 'thorn orb', category: 'held-items' });
    const bag = await applyInventoryDelta({}, { 'thorn-orb': -1 }, 'camp-1');
    expect(fetchItemData).toHaveBeenCalledWith('thorn-orb', 'camp-1');
    expect(bag['thorn-orb']).toMatchObject({ name: 'thorn orb', quantity: 1 });
  });

  it('uses up items and drops empty stacks', async () => {
    const bag = await applyInventoryDelta({ potion: { quantity: 1 } }, { potion: 1 }, 'camp-1');
    expect(bag.potion).toBeUndefined();
    expect(fetchItemData).not.toHaveBeenCalled();
  });
});
