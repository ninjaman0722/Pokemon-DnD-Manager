import { describe, it, expect } from 'vitest';
import { bagSettingsOf, DEFAULT_BAG_SETTINGS } from '../bagMoney';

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
