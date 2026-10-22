// GAPS B2: custom types are first-class in the editors (Move Forge type picker, Type Forge matchups and immunities).
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import MoveForge from '../Spellbook/MoveForge';
import TypeForge from '../Spellbook/TypeForge';
import { saveCustom } from '../../../firebase/db';
import { useDialogStore } from '../../../store/zustand/useDialogStore';

vi.mock('../../../firebase/db', () => ({
  saveCustom: vi.fn(async () => {}),
  getCustomList: vi.fn(async () => []),
  deleteCustom: vi.fn(async () => {})
}));
// The campaign has a custom type (Cosmic) and a custom status (Dazed)
vi.mock('../../../hooks/useDynamicList', () => ({
  useDynamicList: (source: string) => source === 'type' ? ['Cosmic', 'Fire', 'Normal', 'Stellar', 'Water']
    : source === 'status' ? ['Burn', 'Confusion', 'Dazed'] : []
}));

describe('custom types in the editors', () => {
  beforeEach(() => vi.mocked(saveCustom).mockClear());

  it('Move Forge offers the campaign type (and no placeholder "Cosmic (Example)") and saves it', async () => {
    render(<MoveForge campaignId="camp123" />);
    const typeSelect = screen.getAllByDisplayValue('Normal').find(e => e.tagName === 'SELECT' && e.querySelector('option[value="Fire"]')) as HTMLSelectElement;
    const options = [...typeSelect.querySelectorAll('option')].map(o => o.textContent);
    expect(options).toContain('Cosmic');
    expect(options).not.toContain('Cosmic (Example)');
    expect(options).not.toContain('Stellar');
    fireEvent.change(typeSelect, { target: { value: 'Cosmic' } });
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'moves', expect.objectContaining({ type: 'Cosmic' })));
    useDialogStore.getState().close(null);
  });

  it('Type Forge can set a matchup against a custom type and an immunity to any status', async () => {
    render(<TypeForge campaignId="camp123" />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Cosmic' })[0]); // Weak to (first defensive list)
    fireEvent.click(screen.getByRole('button', { name: 'dazed' }));
    fireEvent.click(screen.getByRole('button', { name: 'confusion' }));
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'types', expect.objectContaining({
      weak_to: ['Cosmic'], status_immunities: ['dazed', 'confusion']
    })));
    useDialogStore.getState().close(null);
  });
});
