import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { saveCustom } from '../../../firebase/db';
import { useDialogStore } from '../../../store/zustand/useDialogStore';
import ItemForge from '../ItemForge';

// Mock Firebase db save action
vi.mock('../../../firebase/db', () => ({
  saveCustom: vi.fn(async () => {}),
  getCustomList: vi.fn(async () => []),
  deleteCustom: vi.fn(async () => {})
}));

// Mock DynamicRuleBuilder
vi.mock('../../../components/organisms/DynamicRuleBuilder', () => ({
  default: ({ rules, onChange }: any) => (
    <div data-testid="dynamic-rule-builder">
      <button onClick={() => onChange([...rules, { event: { id: 'on_turn_end' }, conditions: [], actions: [] }])}>Add Rule Mock</button>
    </div>
  )
}));

describe('ItemForge Template', () => {
  it('renders item forge form elements and updates state on input change', () => {
    const { container } = render(<ItemForge campaignId="camp123" />);

    // Name Input by default value
    const nameInput = screen.getByDisplayValue('New Custom Item');
    expect(nameInput).toBeDefined();
    fireEvent.change(nameInput, { target: { value: 'Super Healing Potion' } });
    expect((nameInput as HTMLInputElement).value).toBe('Super Healing Potion');

    // Category Selector
    const categorySelect = container.querySelector('select');
    expect(categorySelect).toBeDefined();
    fireEvent.change(categorySelect!, { target: { value: 'healing' } });
    expect(categorySelect!.value).toBe('healing');

    // Description
    const effectTextarea = container.querySelector('textarea');
    expect(effectTextarea).toBeDefined();
    fireEvent.change(effectTextarea!, { target: { value: 'Heals 100 HP.' } });
    expect(effectTextarea!.value).toBe('Heals 100 HP.');
  });

  it('triggers dynamic rules builder callbacks and allows saving', async () => {
    render(<ItemForge campaignId="camp123" />);

    // Rules builder test
    const addRuleBtn = screen.getByRole('button', { name: /Add Rule Mock/i });
    fireEvent.click(addRuleBtn);

    // Save button click
    const saveBtn = screen.getByRole('button', { name: /Save to Campaign/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(saveCustom).toHaveBeenCalledWith('camp123', 'items', expect.objectContaining({ id: 'new-custom-item', triggers: [expect.objectContaining({ event: { id: 'on_turn_end' } })] }));
      expect(useDialogStore.getState().dialog?.title).toBe('Saved');
    });
    useDialogStore.getState().close(null);
  });
});
