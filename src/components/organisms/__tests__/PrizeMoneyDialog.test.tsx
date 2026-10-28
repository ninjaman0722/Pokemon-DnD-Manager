import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { bagSettingsOf } from '../../../utils/bagMoney';

const commit = vi.fn(async (_o: any) => 'p1');
vi.mock('../../../firebase/bagLog', () => ({ commitBagChange: (o: any) => commit(o) }));

import { PrizeMoneyDialog } from '../PrizeMoneyDialog';

const actor = { uid: 'dm', role: 'dm' as const, name: 'Kendon' };
const prize = { won: true, opponents: [{ trainerId: 'brock', name: 'Brock', lastLevel: 14 }, { trainerId: 'misty', name: 'Misty', lastLevel: 21 }], playerTrainerIds: ['t1', 't2'] };
const players = [{ id: 't1', name: 'Red' }, { id: 't2', name: 'Blue' }];

beforeEach(() => commit.mockClear());

describe('PrizeMoneyDialog', () => {
  it('formula: prefilled with base 100 × each opponent\'s last level, summed; split; paid as one prize entry', async () => {
    const onClose = vi.fn();
    render(<PrizeMoneyDialog isOpen campaignId="c1" prize={prize} players={players} settings={bagSettingsOf({})} actor={actor} onClose={onClose} />);
    expect((screen.getByLabelText('Total prize') as HTMLInputElement).value).toBe('3500');
    expect((screen.getByLabelText('Red share') as HTMLInputElement).value).toBe('1750');
    fireEvent.change(screen.getByLabelText('Brock base payout'), { target: { value: '200' } });
    expect((screen.getByLabelText('Total prize') as HTMLInputElement).value).toBe('4900');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Pay ₽4,900/ })); });
    expect(commit).toHaveBeenCalledWith(expect.objectContaining({
      campaignId: 'c1', kind: 'prize', actor,
      changes: [{ trainerId: 't1', delta: { money: 2450 } }, { trainerId: 't2', delta: { money: 2450 } }],
    }));
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it('the DM edits the total and the split; manual mode is just an amount', async () => {
    render(<PrizeMoneyDialog isOpen campaignId="c1" prize={prize} players={players} settings={bagSettingsOf({ prize_money: 'manual' })} actor={actor} onClose={vi.fn()} />);
    expect(screen.queryByLabelText('Brock base payout')).toBeNull();
    fireEvent.change(screen.getByLabelText('Total prize'), { target: { value: '1000' } });
    fireEvent.change(screen.getByLabelText('Blue share'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Red share'), { target: { value: '1000' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Pay ₽1,000/ })); });
    expect(commit.mock.calls[0][0].changes).toEqual([{ trainerId: 't1', delta: { money: 1000 } }]);
  });
});
