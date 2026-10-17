// The Bag (TrainerActionTabs BagPanel, used by the player's Bag tab and the DM's ITEM tab): an item whose Restore PP
// rule targets one chosen move (Ether, Max Ether, homebrew alike: engine/bagItems.ts bagItemPicksMove) asks which move
// after the Pokémon; other items queue straight after the Pokémon.
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { BagPanel } from '../TrainerActionTabs';

const inventory: any = {
  potion: { id: 'potion', name: 'Potion', quantity: 1, effect_text: 'Heals 20 HP' },
  ether: { id: 'ether', name: 'Ether', quantity: 2, effect_text: 'Restores 10 PP' }
};
const party = [{
  id: 'p1', name: 'Pikachu', current_hp: 50, max_hp: 100,
  moves_details: { Thunderbolt: { name: 'Thunderbolt', pp: 3, max_pp: 15 }, 'quick-attack': { name: 'quick-attack', pp: 30, max_pp: 30 } }
}];

const useItem = (index: number) => {
  const onUse = vi.fn();
  render(<BagPanel inventory={inventory} party={party} onUse={onUse} />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Use' })[index]);
  fireEvent.click(screen.getByRole('button', { name: /Pikachu/ }));
  return onUse;
};

describe('BagPanel move picker', () => {
  afterEach(cleanup);

  it('Ether: after the Pokémon, it lists that Pokémon\'s moves with current/max PP and queues the picked one', () => {
    const onUse = useItem(1);
    expect(onUse).not.toHaveBeenCalled();
    expect(screen.getByTestId('bag-move-picker')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Thunderbolt.*PP 3\/15/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /quick attack.*PP 30\/30/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Thunderbolt/ }));
    expect(onUse).toHaveBeenCalledWith('ether', 'p1', 'Thunderbolt');
  });

  it('Potion: no move picker, it queues right after the Pokémon', () => {
    const onUse = useItem(0);
    expect(screen.queryByTestId('bag-move-picker')).toBeNull();
    expect(onUse).toHaveBeenCalledWith('potion', 'p1');
  });
});
