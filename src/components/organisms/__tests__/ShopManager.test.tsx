import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { bagSettingsOf } from '../../../utils/bagMoney';

const shops: any[] = [];
vi.mock('../../../hooks/useFirebaseCollection', () => ({ useFirebaseCollection: () => ({ data: shops, loading: false }) }));
const api = vi.hoisted(() => ({
  createShop: vi.fn(async (..._a: any[]) => 'new'), updateShop: vi.fn(), deleteShop: vi.fn(), removeShopItem: vi.fn(),
  stockShopItem: vi.fn(async (..._a: any[]) => {}),
}));
vi.mock('../../../firebase/shops', () => api);
vi.mock('../../../utils/pokeApi/items', () => ({
  fetchItemList: vi.fn(async () => ['potion', 'hb-trail-mix']),
  fetchItemData: vi.fn(async (id: string) => ({ id, name: id === 'potion' ? 'potion' : 'Trail Mix', category: 'healing', sprite_url: 'x.png' })),
  fetchItemCost: vi.fn(async (id: string) => (id === 'potion' ? 200 : undefined)),
}));

import { ShopManager } from '../ShopManager';
import { rememberLabels } from '../../../utils/slug';

rememberLabels([{ id: 'hb-trail-mix', name: 'Trail Mix' }]);

beforeEach(() => { shops.length = 0; Object.values(api).forEach(f => f.mockClear()); });

describe('ShopManager (DM)', () => {
  it('campaign scope: makes the campaign shop on first visit', () => {
    render(<ShopManager campaignId="c1" settings={bagSettingsOf({})} />);
    expect(api.createShop).toHaveBeenCalledWith('c1', 'Poké Mart', 'main');
  });

  it('stocks an item at the campaign price, else PokéAPI cost, unlimited by default; opens the shop', async () => {
    shops.push({ id: 'main', name: 'Poké Mart', open: false, items: {}, stock: {} });
    render(<ShopManager campaignId="c1" settings={bagSettingsOf({ bag_mode: 'shop' })} itemEconomics={{ 'hb-trail-mix': { cost: 80 } }} />);
    await act(async () => { await Promise.resolve(); });
    fireEvent.change(screen.getByPlaceholderText('Add an item to the shop…'), { target: { value: 'potion' } });
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: /Potion/ })); });
    expect(api.stockShopItem).toHaveBeenCalledWith('c1', 'main', 'potion', expect.objectContaining({ price: 200, item: expect.objectContaining({ id: 'potion' }) }), null);
    fireEvent.change(screen.getByPlaceholderText('Add an item to the shop…'), { target: { value: 'trail' } });
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: /Trail/ })); });
    expect(api.stockShopItem).toHaveBeenLastCalledWith('c1', 'main', 'hb-trail-mix', expect.objectContaining({ price: 80 }), null);
    fireEvent.click(screen.getByLabelText('Open to players'));
    expect(api.updateShop).toHaveBeenCalledWith('c1', 'main', { open: true });
  });

  it('location scope: several named shops', () => {
    shops.push({ id: 'main', name: 'Poké Mart', open: true, items: {} }, { id: 's2', name: 'Celadon', open: false, items: {}, order: 9 });
    render(<ShopManager campaignId="c1" settings={bagSettingsOf({ shop_scope: 'location' })} />);
    expect(api.createShop).not.toHaveBeenCalled();
    const select = screen.getByLabelText('Shop') as HTMLSelectElement;
    expect([...select.options].map(o => o.textContent)).toEqual(['Poké Mart', 'Celadon (closed)']);
    expect(screen.getByRole('button', { name: /New shop/ })).toBeDefined();
  });
});
