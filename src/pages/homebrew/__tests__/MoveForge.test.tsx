import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { saveCustom } from '../../../firebase/db';
import { useDialogStore } from '../../../store/zustand/useDialogStore';
import MoveForge from '../Spellbook/MoveForge';

// Mock Firebase db save action
vi.mock('../../../firebase/db', () => ({
  saveCustom: vi.fn(async () => {}),
  getCustomList: vi.fn(async () => []),
  deleteCustom: vi.fn(async () => {})
}));

// Mock DynamicRuleBuilder
vi.mock('../../../components/organisms/DynamicRuleBuilder', () => ({
  default: () => <div data-testid="dynamic-rule-builder">Move Trigger Rules Mock</div>
}));

describe('MoveForge Template', () => {
  it('renders MoveForge form fields and handles changes to core stats', () => {
    const { container } = render(<MoveForge campaignId="camp123" />);

    // Name input by default value
    const nameInput = screen.getByDisplayValue('New Custom Move');
    expect(nameInput).toBeDefined();
    fireEvent.change(nameInput, { target: { value: 'Hyper Beam' } });
    expect((nameInput as HTMLInputElement).value).toBe('Hyper Beam');

    // Type Select & Category Select
    const selects = container.querySelectorAll('select');
    const typeSelect = selects[0];
    const categorySelect = selects[1];
    
    expect(typeSelect).toBeDefined();
    fireEvent.change(typeSelect, { target: { value: 'Normal' } });
    expect(typeSelect.value).toBe('Normal');

    expect(categorySelect).toBeDefined();
    fireEvent.change(categorySelect, { target: { value: 'special' } });
    expect(categorySelect.value).toBe('special');

    // Description
    const descTextarea = container.querySelector('textarea');
    expect(descTextarea).toBeDefined();
    fireEvent.change(descTextarea!, { target: { value: 'A powerful blast that requires recharge.' } });
    expect(descTextarea!.value).toBe('A powerful blast that requires recharge.');
  });

  it('triggers save callback successfully', async () => {
    render(<MoveForge campaignId="camp123" />);

    const saveBtn = screen.getByRole('button', { name: /Save to Campaign/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(saveCustom).toHaveBeenCalledWith('camp123', 'moves', expect.objectContaining({ id: expect.any(String) }));
      expect(useDialogStore.getState().dialog?.title).toBe('Saved');
    });
    useDialogStore.getState().close(null);
  });

  it('sets the PS move fields the engine reads: crit rate, Breaks Protect, and the Protect-variant preset (CLEANUP_PLAN 3.3)', async () => {
    vi.mocked(saveCustom).mockClear();
    render(<MoveForge campaignId="camp123" />);
    fireEvent.change(screen.getByDisplayValue('New Custom Move'), { target: { value: 'Thorn Shield' } });
    fireEvent.click(screen.getByRole('button', { name: /Make It a Protect Variant/i }));
    fireEvent.change(screen.getByLabelText('Critical-Hit Rate'), { target: { value: 'always' } });
    fireEvent.click(screen.getByLabelText('Breaks Protect'));
    fireEvent.click(screen.getByLabelText('Usable While Asleep (Snore, Sleep Talk)'));
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalled());
    const saved: any = vi.mocked(saveCustom).mock.calls[0][2];
    expect(saved).toMatchObject({ category: 'status', priority: 4, stallingMove: true, willCrit: true, breaksProtect: true, flags: ['sleepusable'] });
    expect(saved.triggers[0].actions).toContainEqual({ id: 'apply_status', parameters: { target: 'self', status_name: 'Thorn Shield Protected', chance: 100 } });
    useDialogStore.getState().close(null);
  });
});

describe('MoveForge target (GAPS B3)', () => {
  it('a Target select saves the PokéAPI target id the battle reads (Earthquake-style spread)', async () => {
    render(<MoveForge campaignId="camp123" />);
    const target = screen.getByLabelText('Target') as HTMLSelectElement;
    expect(target.value).toBe('selected-pokemon');
    fireEvent.change(target, { target: { value: 'all-other-pokemon' } });
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'moves', expect.objectContaining({ target: 'all-other-pokemon' })));
    useDialogStore.getState().close(null);
  });
});
