// A thrown Poké Ball leaves the bag, caught or not (OUTSIDE.md 5.3), through the logged bag writer
// (DOCS/homebrew/BAG_MONEY.md): DMBattlePage's catch and miss both call throwBall.
import { describe, it, expect, vi } from 'vitest';
import * as capture from '../capture';

const ball = (id: string, quantity: number) => ({ id, name: id, quantity, category: 'standard-balls' });
const throwBall = (...a: unknown[]) => (capture as any).throwBall(...a);

describe('throwBall', () => {
  it('spends one ball as a logged use', async () => {
    const write = vi.fn(async (..._a: unknown[]) => true);
    const trainer = { id: 'ash', money: 0, inventory: { 'poke-ball': ball('poke-ball', 2), 'great-ball': ball('great-ball', 1) } };
    expect(await throwBall(trainer, 'poke-ball', write)).toBe(true);
    expect(write).toHaveBeenCalledWith(trainer, { inventory: { 'poke-ball': ball('poke-ball', 1), 'great-ball': ball('great-ball', 1) } }, 'use', 'use');
  });
  it('writes nothing and says no when the bag has none of that ball', async () => {
    const write = vi.fn(async (..._a: unknown[]) => true);
    expect(await throwBall({ id: 'ash', inventory: {} }, 'ultra-ball', write)).toBe(false);
    expect(write).not.toHaveBeenCalled();
  });
  it('says no when the bag writer refused the change', async () => {
    const write = vi.fn(async (..._a: unknown[]) => false);
    expect(await throwBall({ id: 'ash', inventory: { 'poke-ball': ball('poke-ball', 1) } }, 'poke-ball', write)).toBe(false);
  });
});
