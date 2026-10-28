import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { tradeDeltas } from '../../../utils/bagMoney';

const commit = vi.fn(async (_o: any) => 't1');
vi.mock('../../../firebase/bagLog', () => ({ commitBagChange: (o: any) => commit(o) }));

import { TradePanel } from '../TradePanel';
import { useDialogStore } from '../../../store/zustand/useDialogStore';

const actor = { uid: 'alice', role: 'player' as const, name: 'alice' };
const me = { id: 'tA', name: 'Red', money: 500, inventory: { potion: { id: 'potion', name: 'Potion', quantity: 3 } } };
const others = [{ id: 'tB', name: 'Blue' }];

beforeEach(() => commit.mockClear());

describe('player trading', () => {
  it('a gift is two mirrored deltas', () => {
    const [give, get] = tradeDeltas(100, 'potion', 2, me.inventory.potion);
    expect(give).toEqual({ money: -100, items: { potion: { qty: -2, item: { id: 'potion', name: 'Potion', quantity: 1 } } } });
    expect(get).toEqual({ money: 100, items: { potion: { qty: 2, item: { id: 'potion', name: 'Potion', quantity: 1 } } } });
    expect(tradeDeltas(0, '', 0)).toEqual([{}, {}]);
  });

  it('gives money and an item to another player as one logged trade', async () => {
    render(<TradePanel campaignId="c1" me={me} others={others} actor={actor} asRequest={false} />);
    fireEvent.change(screen.getByLabelText('Money to give'), { target: { value: '150' } });
    fireEvent.change(screen.getByLabelText('Item to give'), { target: { value: 'potion' } });
    fireEvent.change(screen.getByLabelText('Quantity to give'), { target: { value: '2' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Give' })); });
    expect(commit).toHaveBeenCalledWith(expect.objectContaining({
      campaignId: 'c1', kind: 'trade', status: 'applied', strict: true, summary: 'Red gave ₽150 and 2× Potion to Blue',
      changes: [
        { trainerId: 'tA', delta: expect.objectContaining({ money: -150 }) },
        { trainerId: 'tB', delta: expect.objectContaining({ money: 150 }) },
      ],
    }));
    await act(async () => { useDialogStore.getState().close(undefined as any); });
  });

  it('approval mode sends the trade as a request', async () => {
    render(<TradePanel campaignId="c1" me={me} others={others} actor={actor} asRequest />);
    fireEvent.change(screen.getByLabelText('Money to give'), { target: { value: '50' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Ask the DM to give it' })); });
    expect(commit.mock.calls[0][0].status).toBe('pending');
    await act(async () => { useDialogStore.getState().close(undefined as any); });
  });
});
