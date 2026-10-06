import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import TypeForge from '../Spellbook/TypeForge';
import { useDialogStore } from '../../../store/zustand/useDialogStore';


// Mock Firebase db save action
vi.mock('../../../firebase/db', () => ({
  saveCustom: vi.fn(async () => {})
}));

describe('TypeForge Template', () => {
  it('renders TypeForge and handles input changes for name and color hex', () => {
    const { container } = render(<TypeForge campaignId="camp123" />);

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
    render(<TypeForge campaignId="camp123" />);

    // Click on Fire as weakness (Weaknesses / Defending Section) - handles duplicate buttons
    const fireWeakBtns = screen.getAllByRole('button', { name: /Fire/i });
    expect(fireWeakBtns.length).toBeGreaterThan(0);
    fireEvent.click(fireWeakBtns[0]);

    // Save
    const saveBtn = screen.getByRole('button', { name: /Save Type/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(useDialogStore.getState().dialog?.kind).toBe('alert');
    });
    useDialogStore.getState().close(null);
  });
});
