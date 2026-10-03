import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import TypeForge from '../Spellbook/TypeForge';

// Mock routing
vi.mock('react-router-dom', () => ({
  useSearchParams: vi.fn(() => [new URLSearchParams('?campaignId=camp123'), vi.fn()]),
}));

// Mock Firebase db save action
vi.mock('../../../../firebase/db', () => ({
  saveCustomType: vi.fn(async () => {})
}));

describe('TypeForge Template', () => {
  it('renders TypeForge and handles input changes for name and color hex', () => {
    const { container } = render(<TypeForge />);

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
    const alertMock = vi.spyOn(window, 'alert').mockImplementation(() => {});
    render(<TypeForge />);

    // Click on Fire as weakness (Weaknesses / Defending Section) - handles duplicate buttons
    const fireWeakBtns = screen.getAllByRole('button', { name: /Fire/i });
    expect(fireWeakBtns.length).toBeGreaterThan(0);
    fireEvent.click(fireWeakBtns[0]);

    // Save
    const saveBtn = screen.getByRole('button', { name: /Save Type/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(alertMock).toHaveBeenCalled();
    });
    alertMock.mockRestore();
  });
});
