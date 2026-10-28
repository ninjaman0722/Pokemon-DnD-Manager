import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { bagSettingsOf } from '../../../utils/bagMoney';

const shops: any[] = [];
vi.mock('../../../hooks/useFirebaseCollection', () => ({ useFirebaseCollection: () => ({ data: shops, loading: false }) }));
const buy = vi.fn(async () => 'e1');
const sell = vi.fn(async () => 'e2');
vi.mock('../../../firebase/shops', () => ({ buyFromShop: (...a: any[]) => (buy as any)(...a), sellToShop: (...a: any[]) => (sell as any)(...a) }));
vi.mock('../../../utils/pokeApi/items', () => ({ fetchItemCost: vi.fn(async (id: string) => (id === 'antidote' ? 100 : undefined)) }));

import { ShopView } from '../ShopView';

const actor = { uid: 'alice', role: 'player' as const, name: 'alice' };
const trainer = { id: 'tA', money: 700, inventory: { potion: { id: 'potion', name: 'Potion', quantity: 2 }, antidote: { id: 'antidote', name: 'Antidote', quantity: 1 } } };

beforeEach(() => {
  shops.length = 0;
  shops.push({ id: 'main', name: 'Poké Mart', open: true, items: { potion: { price: 300, item: { id: 'potion', name: 'Potion' } } }, stock: { potion: 1 } });
  buy.mockClear(); sell.mockClear();
});

describe('ShopView (player)', () => {
  it('buys from the open shop and sells at the campaign sell percent', async () => {
    render(<ShopView campaignId="c1" trainer={trainer} settings={bagSettingsOf({ bag_mode: 'shop' })} actor={actor} />);
    expect(screen.getByText('₽300 · 1 left')).toBeDefined();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Buy Potion' })); });
    expect(buy).toHaveBeenCalledWith('c1', expect.objectContaining({ id: 'main' }), 'tA', 'potion', 1, actor);
    // Potion: the shop's price, half; Antidote (not stocked): PokéAPI cost 100, half
    expect(screen.getByText('₽150 each · 2 in bag')).toBeDefined();
    expect(await screen.findByText('₽50 each · 1 in bag')).toBeDefined();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Sell Potion' })); });
    expect(sell).toHaveBeenCalledWith('c1', expect.objectContaining({ id: 'main' }), 'tA', trainer.inventory.potion, 'potion', 1, 150, actor);
  });

  it('a closed shop (or none) says so', () => {
    shops[0].open = false;
    render(<ShopView campaignId="c1" trainer={trainer} settings={bagSettingsOf({ bag_mode: 'shop' })} actor={actor} />);
    expect(screen.getByText(/No shop is open/)).toBeDefined();
  });

  it('location scope: the player picks among the open shops', () => {
    shops.push({ id: 's2', name: 'Celadon Dept. Store', open: true, items: {}, order: 5 });
    render(<ShopView campaignId="c1" trainer={trainer} settings={bagSettingsOf({ bag_mode: 'shop', shop_scope: 'location' })} actor={actor} />);
    const select = screen.getByLabelText('Shop') as HTMLSelectElement;
    expect([...select.options].map(o => o.textContent)).toEqual(['Poké Mart', 'Celadon Dept. Store']);
  });
});
