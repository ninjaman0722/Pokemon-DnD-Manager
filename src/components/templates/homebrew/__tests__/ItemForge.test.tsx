import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ItemForge from '../Armory/ItemForge';

// Mock Firebase db save action
vi.mock('../../../../firebase/db', () => ({
  saveCustomItem: vi.fn(async () => {}),
  getCustomItemsList: vi.fn(async () => []),
  deleteCustomItem: vi.fn(async () => {})
}));

// Mock DynamicRuleBuilder
vi.mock('../../../organisms/DynamicRuleBuilder', () => ({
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
    const windowAlertMock = vi.spyOn(window, 'alert').mockImplementation(() => {});
    render(<ItemForge campaignId="camp123" />);

    // Rules builder test
    const addRuleBtn = screen.getByRole('button', { name: /Add Rule Mock/i });
    fireEvent.click(addRuleBtn);

    // Save button click
    const saveBtn = screen.getByRole('button', { name: /Save to Campaign/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(windowAlertMock).toHaveBeenCalled();
    });
    windowAlertMock.mockRestore();
  });
});
