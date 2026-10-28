import { describe, it, expect } from 'vitest';
import { bagSettingsOf, DEFAULT_BAG_SETTINGS } from '../bagMoney';
import { defaultShopPrice, sellPriceOf, visibleShops, stockOf, diffBag, applyBagDelta, invertDelta, describeDelta, snapshotOf, playerRoute, dmCanUndo, BagError, type BagState } from '../bagMoney';

describe('bag & money settings (TARGET Decision 19)', () => {
  it('reads every missing field as its default', () => {
    expect(bagSettingsOf(undefined)).toEqual({
      bag_mode: 'open', shop_scope: 'campaign', sell_percent: 50, prize_money: 'formula',
      starting_money: 'campaign', starting_money_amount: 3000, open_oversight: 'undo', player_trading: true,
    });
    expect(bagSettingsOf({})).toEqual(DEFAULT_BAG_SETTINGS);
  });

  it('keeps stored values and rejects bad ones (stored data is untrusted)', () => {
    const s = bagSettingsOf({ bag_mode: 'dm_only', shop_scope: 'location', sell_percent: 75, prize_money: 'manual',
      starting_money: 'per_trainer', starting_money_amount: 500, open_oversight: 'approval', player_trading: false });
    expect(s).toEqual({ bag_mode: 'dm_only', shop_scope: 'location', sell_percent: 75, prize_money: 'manual',
      starting_money: 'per_trainer', starting_money_amount: 500, open_oversight: 'approval', player_trading: false });
    const bad = bagSettingsOf({ bag_mode: 'anarchy', sell_percent: 'NaN', starting_money_amount: -5, open_oversight: 3, player_trading: 'no' });
    expect(bad.bag_mode).toBe('open');
    expect(bad.sell_percent).toBe(50);
    expect(bad.starting_money_amount).toBe(0);
    expect(bad.open_oversight).toBe('undo');
    expect(bad.player_trading).toBe(true); // only an explicit false turns trading off (same as firestore.rules)
    expect(bagSettingsOf({ sell_percent: 250 }).sell_percent).toBe(100);
  });
});

const potion = { id: 'potion', name: 'Potion', quantity: 2, category: 'healing' };
const bag = (money: number, inv: Record<string, any> = {}): BagState => ({ money, inventory: inv });

describe('bag deltas (the activity log stores what changed, so undo and approval apply to the bag as it is now)', () => {
  it('diffs money and item quantities', () => {
    const d = diffBag(bag(1000, { potion }), bag(700, { potion: { ...potion, quantity: 5 }, antidote: { id: 'antidote', name: 'Antidote', quantity: 1 } }));
    expect(d.money).toBe(-300);
    expect(d.items?.potion.qty).toBe(3);
    expect(d.items?.antidote.qty).toBe(1);
    expect(d.items?.antidote.item?.name).toBe('Antidote');
    expect(describeDelta(d)).toBe('\u2212₽300, Potion +3, Antidote +1');
  });

  it('undo = the inverse delta on the current bag; an item the bag lost comes back from its snapshot', () => {
    const d = diffBag(bag(500, { potion }), bag(500, {}));
    expect(d.items?.potion.qty).toBe(-2);
    const back = applyBagDelta(bag(900, {}), invertDelta(d));
    expect(back.money).toBe(900); // money changed since: untouched
    expect(back.inventory.potion).toMatchObject({ name: 'Potion', quantity: 2, category: 'healing' });
  });

  it('strict refuses to spend what is not there; non-strict (DM undo) stops at 0', () => {
    expect(() => applyBagDelta(bag(100), { money: -200 })).toThrow(BagError);
    expect(() => applyBagDelta(bag(100, { potion }), { items: { potion: { qty: -3 } } })).toThrow(/Not enough Potion/);
    const loose = applyBagDelta(bag(100, { potion }), { money: -200, items: { potion: { qty: -3 } } }, false);
    expect(loose.money).toBe(0);
    expect(loose.inventory.potion).toBeUndefined();
  });

  it('snapshots money and the touched items', () => {
    expect(snapshotOf(bag(50, { potion }), { items: { potion: { qty: 1 }, ether: { qty: 1 } } })).toEqual({ money: 50, items: { potion: 2, ether: 0 } });
  });
});

describe('what a player may do per mode (TARGET Decisions 11, 19)', () => {
  const s = (o: object) => bagSettingsOf(o);
  it('open: direct; approval: requests, item use blocked', () => {
    expect(playerRoute(s({}), 'edit')).toBe('direct');
    expect(playerRoute(s({ open_oversight: 'approval' }), 'edit')).toBe('request');
    expect(playerRoute(s({ open_oversight: 'approval' }), 'trade')).toBe('request');
    expect(playerRoute(s({ open_oversight: 'approval' }), 'use')).toBe('blocked');
    expect(playerRoute(s({}), 'shop')).toBe('blocked');
  });
  it('shop: no arbitrary edits, buying and selling and using are direct', () => {
    expect(playerRoute(s({ bag_mode: 'shop' }), 'edit')).toBe('blocked');
    expect(playerRoute(s({ bag_mode: 'shop', open_oversight: 'approval' }), 'shop')).toBe('direct');
    expect(playerRoute(s({ bag_mode: 'shop' }), 'use')).toBe('direct');
  });
  it('dm_only blocks everything; trading off blocks trades', () => {
    for (const a of ['edit', 'use', 'shop', 'trade'] as const) expect(playerRoute(s({ bag_mode: 'dm_only' }), a)).toBe('blocked');
    expect(playerRoute(s({ player_trading: false }), 'trade')).toBe('blocked');
  });
  it('the DM can undo unless the campaign logs only', () => {
    expect(dmCanUndo(s({}))).toBe(true);
    expect(dmCanUndo(s({ open_oversight: 'log' }))).toBe(false);
  });
});

describe('shop prices (TARGET Decision 19)', () => {
  it('defaults to the campaign item price, then PokéAPI cost, else 0', () => {
    expect(defaultShopPrice('potion', { potion: { cost: 250 } }, 200)).toBe(250);
    expect(defaultShopPrice('potion', { potion: { cost: 0 } }, 200)).toBe(0); // the DM made it free
    expect(defaultShopPrice('potion', {}, 200)).toBe(200);
    expect(defaultShopPrice('hb-x', undefined, undefined)).toBe(0);
  });
  it('sells at sell_percent of the price, rounded down (the games: half)', () => {
    expect(sellPriceOf(300, 50)).toBe(150);
    expect(sellPriceOf(275, 50)).toBe(137);
    expect(sellPriceOf(300, 0)).toBe(0);
  });
  it('players see open shops; campaign scope shows only the campaign shop', () => {
    const shops = [
      { id: 'main', name: 'Poké Mart', open: true, items: {} },
      { id: 'b', name: 'Celadon', open: true, items: {}, order: 2 },
      { id: 'c', name: 'Closed', open: false, items: {} },
    ];
    expect(visibleShops(shops, bagSettingsOf({})).map(s => s.id)).toEqual(['main']);
    expect(visibleShops(shops, bagSettingsOf({ shop_scope: 'location' })).map(s => s.id)).toEqual(['main', 'b']);
    expect(stockOf({ stock: { potion: 2 } }, 'potion')).toBe(2);
    expect(stockOf({ stock: {} }, 'potion')).toBeNull();
  });
});
