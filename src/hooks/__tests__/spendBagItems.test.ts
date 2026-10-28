// A Bag item used in battle comes off its trainer's inventory when the DM executes the turn (useTurnExecution),
// through the logged bag writer (DOCS/homebrew/BAG_MONEY.md): never a direct updateTrainer({ inventory }).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const updateTrainer = vi.fn(async (..._args: unknown[]) => {});
vi.mock('../../firebase/db', () => ({ updateTrainer: (...a: unknown[]) => updateTrainer(...a), updateSession: vi.fn(), updatePokemon: vi.fn() }));

import { spendBagItems } from '../useTurnExecution';

const item = (id: string, quantity: number) => ({ id, name: id, quantity, category: 'medicine', sprite_url: '', effect_text: '' });
const spend = (...a: unknown[]) => (spendBagItems as (...x: unknown[]) => Promise<void>)(...a);

describe('spendBagItems', () => {
  const write = vi.fn(async (..._a: unknown[]) => true);
  beforeEach(() => { updateTrainer.mockClear(); write.mockClear(); });
  it('takes one off per use, per trainer, never below 0, through the bag writer as a use', async () => {
    const trainers: any[] = [{ id: 'brock', inventory: { potion: item('potion', 3), 'poke-ball': item('poke-ball', 5) } },
      { id: 'misty', inventory: { 'x1': item('antidote', 1) } }];
    await spend([{ trainerId: 'brock', itemKey: 'potion' }, { trainerId: 'brock', itemKey: 'potion' },
      { trainerId: 'misty', itemKey: 'antidote' }, { trainerId: 'misty', itemKey: 'antidote' }], trainers, write);
    expect(write).toHaveBeenCalledWith(trainers[0], { inventory: { potion: item('potion', 1), 'poke-ball': item('poke-ball', 5) } }, 'use', 'use');
    // found by the entry's id when the key differs; clamped at 0
    expect(write).toHaveBeenCalledWith(trainers[1], { inventory: { x1: item('antidote', 0) } }, 'use', 'use');
    expect(updateTrainer).not.toHaveBeenCalled();
  });
  it('writes nothing when no item was used', async () => {
    await spend([], [{ id: 'brock', inventory: {} }], write);
    expect(write).not.toHaveBeenCalled();
    expect(updateTrainer).not.toHaveBeenCalled();
  });
});
