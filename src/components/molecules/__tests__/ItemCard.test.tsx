import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { ItemCard } from '../ItemCard';
import type { InventoryItem } from '../../../schema';

describe('ItemCard Molecule Component', () => {
  const item: InventoryItem = {
    id: 'potion',
    name: 'Potion',
    quantity: 5,
    category: 'healing',
    effect_text: 'Restores 20 HP.',
    sprite_url: 'potion-sprite.png',
  };

  it('renders details correctly', () => {
    render(<ItemCard item={item} onQuantityChange={vi.fn()} />);

    expect(screen.getByText('Potion')).toBeInTheDocument();
    expect(screen.getByText('healing')).toBeInTheDocument();
    expect(screen.getByText('Restores 20 HP.')).toBeInTheDocument();
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    expect(input.value).toBe('5');
  });

  it('calls onUse and onGive when buttons are clicked', async () => {
    const handleUse = vi.fn();
    const handleGive = vi.fn();

    // The actions show once the card is expanded (they were rendered collapsed but still focusable).
    render(<ItemCard item={item} isExpanded onUse={handleUse} onGive={handleGive} />);

    const useBtn = screen.getByRole('button', { name: /^use$/i });
    const giveBtn = screen.getByRole('button', { name: /^give$/i });

    await userEvent.click(useBtn);
    expect(handleUse).toHaveBeenCalledTimes(1);

    await userEvent.click(giveBtn);
    expect(handleGive).toHaveBeenCalledTimes(1);
  });

  it('calls onQuantityChange when quantity is modified', async () => {
    const handleQtyChange = vi.fn();
    render(<ItemCard item={item} onQuantityChange={handleQtyChange} />);

    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    await userEvent.clear(input);
    await userEvent.type(input, '12');
    // one change on blur (one activity-log entry), not one per keystroke
    expect(handleQtyChange).not.toHaveBeenCalled();
    await userEvent.tab();
    expect(handleQtyChange).toHaveBeenCalledTimes(1);
    expect(handleQtyChange).toHaveBeenCalledWith(12);
  });

  it('shows the quantity read-only without onQuantityChange (DM-only bags)', () => {
    render(<ItemCard item={item} />);
    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(screen.getByLabelText(/quantity/i).textContent).toBe(String(item.quantity));
  });
});
