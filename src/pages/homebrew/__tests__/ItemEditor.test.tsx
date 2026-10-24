import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { saveCustom } from '../../../firebase/db';
import { useDialogStore } from '../../../store/zustand/useDialogStore';
import ItemEditor from '../ItemEditor';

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

describe('ItemEditor Template', () => {
  it('saves the battle data: Fling power and effect, berry, can\'t be removed, evolution item (GAPS B5)', async () => {
    render(<ItemEditor campaignId="camp123" />);
    const power = screen.getByLabelText('Fling power');
    fireEvent.change(power, { target: { value: '90' } });
    fireEvent.blur(power);
    fireEvent.change(screen.getByLabelText('Fling effect'), { target: { value: 'par' } });
    fireEvent.click(screen.getByLabelText(/^Berry/));
    fireEvent.click(screen.getByLabelText(/^Can't be removed/));
    fireEvent.click(screen.getByLabelText(/^Evolution item/));
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'items', expect.objectContaining({
      fling_power: 90, fling_effect: 'par', is_berry: true, cannot_be_removed: true, evolution_item: true })));
  });

  it('a Poké Ball item gets catch data: the multiplier is saved as an on_catch_attempt rule (CLEANUP_PLAN 3.10)', async () => {
    const { container } = render(<ItemEditor campaignId="camp123" />);
    fireEvent.change(container.querySelector('select')!, { target: { value: 'ball' } }); // the Poké Ball group saves 'standard-balls'
    const mult = screen.getByLabelText('Catch rate multiplier');
    fireEvent.change(mult, { target: { value: '3' } });
    fireEvent.blur(mult);
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'items', expect.objectContaining({ category: 'standard-balls',
      triggers: [{ event: { id: 'on_catch_attempt', parameters: {} }, conditions: [], actions: [{ id: 'catch_multiplier', parameters: { multiplier: 3 } }] }] })));
  });

  it('renders item editor form elements and updates state on input change', () => {
    const { container } = render(<ItemEditor campaignId="camp123" />);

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
    render(<ItemEditor campaignId="camp123" />);

    // Rules builder test
    const addRuleBtn = screen.getByRole('button', { name: /Add Rule Mock/i });
    fireEvent.click(addRuleBtn);

    // Save button click
    const saveBtn = screen.getByRole('button', { name: /Save to Campaign/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(saveCustom).toHaveBeenCalledWith('camp123', 'items', expect.objectContaining({ id: '', triggers: [expect.objectContaining({ event: { id: 'on_turn_end' } })] }));
      expect(useDialogStore.getState().dialog?.title).toBe('Saved');
    });
    useDialogStore.getState().close(null);
  });
});
