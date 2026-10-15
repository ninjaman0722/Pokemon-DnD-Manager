// A Bag item used in battle comes off its trainer's inventory when the DM executes the turn (useTurnExecution).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const updateTrainer = vi.fn(async (..._args: unknown[]) => {});
vi.mock('../../firebase/db', () => ({ updateTrainer: (...a: unknown[]) => updateTrainer(...a), updateSession: vi.fn(), updatePokemon: vi.fn() }));

import { spendBagItems } from '../useTurnExecution';

const item = (id: string, quantity: number) => ({ id, name: id, quantity, category: 'medicine', sprite_url: '', effect_text: '' });

describe('spendBagItems', () => {
  beforeEach(() => updateTrainer.mockClear());
  it('takes one off per use, per trainer, never below 0, and leaves other items alone', async () => {
    const trainers: any[] = [{ id: 'brock', inventory: { potion: item('potion', 3), 'poke-ball': item('poke-ball', 5) } },
      { id: 'misty', inventory: { 'x1': item('antidote', 1) } }];
    await spendBagItems([{ trainerId: 'brock', itemKey: 'potion' }, { trainerId: 'brock', itemKey: 'potion' },
      { trainerId: 'misty', itemKey: 'antidote' }, { trainerId: 'misty', itemKey: 'antidote' }], trainers);
    expect(updateTrainer).toHaveBeenCalledWith('brock', { inventory: { potion: item('potion', 1), 'poke-ball': item('poke-ball', 5) } });
    // found by the entry's id when the key differs; clamped at 0
    expect(updateTrainer).toHaveBeenCalledWith('misty', { inventory: { x1: item('antidote', 0) } });
  });
  it('writes nothing when no item was used', async () => {
    await spendBagItems([], [{ id: 'brock', inventory: {} } as any]);
    expect(updateTrainer).not.toHaveBeenCalled();
  });
});
