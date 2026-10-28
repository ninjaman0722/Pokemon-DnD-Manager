import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BagMoneySettings } from '../BagMoneySettings';
import { DEFAULT_BAG_SETTINGS } from '../../../utils/bagMoney';

describe('BagMoneySettings', () => {
  it('shows the defaults and reports each change', () => {
    const onChange = vi.fn();
    render(<BagMoneySettings value={DEFAULT_BAG_SETTINGS} onChange={onChange} />);
    expect((screen.getByLabelText('Bag mode') as HTMLSelectElement).value).toBe('open');
    expect((screen.getByLabelText('Open-mode oversight') as HTMLSelectElement).value).toBe('undo');
    expect((screen.getByLabelText('Starting money amount') as HTMLInputElement).value).toBe('3000');
    expect((screen.getByLabelText('Sell percent') as HTMLInputElement).value).toBe('50');

    fireEvent.change(screen.getByLabelText('Bag mode'), { target: { value: 'dm_only' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_BAG_SETTINGS, bag_mode: 'dm_only' });
    fireEvent.click(screen.getByLabelText('Players may give each other items and money'));
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_BAG_SETTINGS, player_trading: false });
    fireEvent.change(screen.getByLabelText('Shop scope'), { target: { value: 'location' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_BAG_SETTINGS, shop_scope: 'location' });
  });
});
