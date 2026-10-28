import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { bagSettingsOf } from '../../../utils/bagMoney';

const entries: any[] = [];
vi.mock('../../../hooks/useFirebaseCollection', () => ({ useFirebaseCollection: () => ({ data: entries, loading: false }) }));
const revert = vi.fn(async () => 'u1');
const approve = vi.fn(async () => {});
const reject = vi.fn(async () => {});
vi.mock('../../../firebase/bagLog', () => ({
  revertBagEntry: (...a: any[]) => (revert as any)(...a),
  approveBagEntry: (...a: any[]) => (approve as any)(...a),
  rejectBagEntry: (...a: any[]) => (reject as any)(...a),
}));

import { BagLogPanel } from '../BagLogPanel';
import { useDialogStore } from '../../../store/zustand/useDialogStore';

const actor = { uid: 'dm', role: 'dm' as const, name: 'Kendon' };
const base = {
  campaign_id: 'c1', trainer_ids: ['tA'], kind: 'edit', actor_uid: 'alice', actor_role: 'player', actor_name: 'alice',
  at: { seconds: 1_800_000_000 },
};

beforeEach(() => {
  entries.length = 0;
  entries.push(
    { ...base, id: 'e1', status: 'applied', summary: '+₽200', deltas: { tA: { money: 200 } }, before: { tA: { money: 1000, items: {} } }, after: { tA: { money: 1200, items: {} } } },
    { ...base, id: 'e2', status: 'pending', summary: 'Potion +1', at: { seconds: 1_800_000_100 }, deltas: { tA: { items: { potion: { qty: 1, item: { id: 'potion', name: 'Potion', quantity: 1 } } } } }, before: { tA: { money: 1200, items: { potion: 0 } } }, after: {} },
  );
  revert.mockClear(); approve.mockClear(); reject.mockClear();
});

describe('BagLogPanel', () => {
  it('shows who, what, when and before → after, newest first', () => {
    render(<BagLogPanel campaignId="c1" trainerId="tA" trainerNames={{}} settings={bagSettingsOf({})} actor={actor} isDM />);
    const rows = screen.getAllByTestId('bag-log-entry');
    expect(rows[0].textContent).toContain('Potion +1');
    expect(rows[0].textContent).toContain('Waiting for the DM');
    expect(rows[1].textContent).toContain('alice (player)');
    expect(screen.getAllByTestId('bag-log-before-after')[1].textContent).toBe('₽1,000 → ₽1,200');
  });

  it('DM: Undo (confirmed) reverts an applied entry; Approve and Reject decide a request', async () => {
    render(<BagLogPanel campaignId="c1" trainerId="tA" trainerNames={{}} settings={bagSettingsOf({})} actor={actor} isDM />);
    fireEvent.click(screen.getByRole('button', { name: /Undo/ }));
    await act(async () => { useDialogStore.getState().close(true); });
    expect(revert).toHaveBeenCalledWith('c1', expect.objectContaining({ id: 'e1' }), actor);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Approve/ })); });
    expect(approve).toHaveBeenCalledWith('c1', expect.objectContaining({ id: 'e2' }), actor);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Reject/ })); });
    expect(reject).toHaveBeenCalled();
  });

  it('no Undo when the campaign logs only; a player sees the list without any buttons', () => {
    const { unmount } = render(<BagLogPanel campaignId="c1" trainerId="tA" trainerNames={{}} settings={bagSettingsOf({ open_oversight: 'log' })} actor={actor} isDM />);
    expect(screen.queryByRole('button', { name: /Undo/ })).toBeNull();
    unmount();
    render(<BagLogPanel campaignId="c1" trainerId="tA" trainerNames={{}} settings={bagSettingsOf({})} actor={{ ...actor, role: 'player' }} isDM={false} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
