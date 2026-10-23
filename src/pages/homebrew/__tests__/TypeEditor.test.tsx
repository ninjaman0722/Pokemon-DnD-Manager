import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import TypeEditor from '../TypeEditor';
import { saveCustom } from '../../../firebase/db';
import { useDialogStore } from '../../../store/zustand/useDialogStore';


// Mock Firebase db save action
vi.mock('../../../firebase/db', () => ({
  saveCustom: vi.fn(async () => {}),
  getCustomList: vi.fn(async () => []),
  deleteCustom: vi.fn(async () => {})
}));

describe('TypeEditor Template', () => {
  it('renders TypeEditor and handles input changes for name and color hex', () => {
    const { container } = render(<TypeEditor campaignId="camp123" />);

    // Name Input by default value
    const nameInput = screen.getByDisplayValue('New Type');
    expect(nameInput).toBeDefined();
    fireEvent.change(nameInput, { target: { value: 'Light' } });
    expect((nameInput as HTMLInputElement).value).toBe('Light');

    // UI Color Hex Input
    const colorInput = container.querySelector('input[type="color"]') as HTMLInputElement | null;
    expect(colorInput).toBeDefined();
    if (colorInput) {
      fireEvent.change(colorInput, { target: { value: '#FFE082' } });
      expect(colorInput.value.toLowerCase()).toBe('#ffe082');
    }
  });

  it('handles custom type matchups toggle clicks and saves', async () => {
    render(<TypeEditor campaignId="camp123" />);

    // Click on Fire as weakness (Weaknesses / Defending Section) - handles duplicate buttons
    const fireWeakBtns = screen.getAllByRole('button', { name: /Fire/i });
    expect(fireWeakBtns.length).toBeGreaterThan(0);
    fireEvent.click(fireWeakBtns[0]);

    // Save
    const saveBtn = screen.getByRole('button', { name: /Save to Campaign/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(useDialogStore.getState().dialog?.kind).toBe('alert');
    });
    useDialogStore.getState().close(null);
  });

  it('an official type (Fire) renamed before saving clones as a new entry with its chart, offensive side included, and status immunities (CLEANUP_PLAN 3.11)', async () => {
    render(<TypeEditor campaignId="camp123" />);
    fireEvent.click(screen.getByRole('tab', { name: /Official base/i }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Fire' })[0]);
    fireEvent.change(await screen.findByDisplayValue('Fire'), { target: { value: 'Blaze' } });
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'types', expect.objectContaining({
      id: '', name: 'Blaze', weak_to: ['Water', 'Ground', 'Rock'], strong_against: expect.arrayContaining(['Grass', 'Ice', 'Bug', 'Steel']), status_immunities: ['burn']
    })));
    useDialogStore.getState().close(null);
  });

  it('an official type saved under its own name is a partial override: the official id, only the changed fields (IDS_PLAN phase 1)', async () => {
    render(<TypeEditor campaignId="camp123" />);
    fireEvent.click(screen.getByRole('tab', { name: /Official base/i }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Fire' })[0]);
    await screen.findByDisplayValue('Fire');
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'types', { id: 'fire', name: 'Fire' }));
    useDialogStore.getState().close(null);
  });
});
