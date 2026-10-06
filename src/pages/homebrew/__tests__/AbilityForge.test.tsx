import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { saveCustom } from '../../../firebase/db';
import { useDialogStore } from '../../../store/zustand/useDialogStore';
import AbilityForge from '../Spellbook/AbilityForge';

const mockSavedAbilities = [
  {
    id: 'custom-levitate',
    name: 'Custom Levitate',
    description: 'Immune to Ground',
    triggers: [
      {
        event: { id: 'passive' },
        conditions: [],
        actions: [{ id: 'levitate_ground_immune', parameters: { target: 'self' } }]
      }
    ],
    suppresses_weather: false
  }
];

// Mock Firebase db actions
vi.mock('../../../firebase/db', () => ({
  saveCustom: vi.fn(async () => {}),
  getCustomList: vi.fn(async () => mockSavedAbilities),
  deleteCustom: vi.fn(async () => {})
}));

// Mock DynamicRuleBuilder
vi.mock('../../../components/organisms/DynamicRuleBuilder', () => ({
  default: ({ rules, onChange }: any) => (
    <div data-testid="dynamic-rule-builder">
      <button onClick={() => onChange([...rules, { event: { id: 'on_turn_start' }, conditions: [], actions: [] }])}>Add Reactive Rule</button>
    </div>
  )
}));

describe('AbilityForge Template', () => {
  it('renders AbilityForge form controls and handles state updates', () => {
    const { container } = render(<AbilityForge campaignId="camp123" />);

    // Name Input by default value
    const nameInput = screen.getByDisplayValue('New Custom Ability');
    expect(nameInput).toBeDefined();
    fireEvent.change(nameInput, { target: { value: 'Levitate' } });
    expect((nameInput as HTMLInputElement).value).toBe('Levitate');

    // Description text
    const descInput = container.querySelector('textarea');
    expect(descInput).toBeDefined();
    fireEvent.change(descInput!, { target: { value: 'Immune to ground-type moves.' } });
    expect(descInput!.value).toBe('Immune to ground-type moves.');
  });

  it('allows saving the ability and alerts user', async () => {
    render(<AbilityForge campaignId="camp123" />);

    const saveBtn = screen.getByRole('button', { name: /Save to Campaign/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(saveCustom).toHaveBeenCalledWith('camp123', 'abilities', { id: 'new-custom-ability', name: 'New Custom Ability', description: '', triggers: [] });
      expect(useDialogStore.getState().dialog?.title).toBe('Saved');
    });
    useDialogStore.getState().close(null);
  });

  it('loads an existing custom ability, extracts properties, and locks ID', async () => {
    render(<AbilityForge campaignId="camp123" />);

    // Wait for the custom abilities list to load and render the custom ability
    await waitFor(() => {
      expect(screen.getByText('Custom Levitate')).toBeDefined();
    });

    // Click on the custom ability in the workspace sidebar to load it
    const sidebarItem = screen.getByText('Custom Levitate');
    fireEvent.click(sidebarItem);

    // Verify it enters Edit mode
    expect(screen.getByText(/Editing Campaign.*Ability/i)).toBeDefined();
    expect(screen.getByText(/ID: custom-levitate/i)).toBeDefined();

    // Verify Name input has been updated
    const nameInput = screen.getByDisplayValue('Custom Levitate') as HTMLInputElement;
    expect(nameInput).toBeDefined();

    // Verify that editing the name does NOT modify the ID (ID locking)
    fireEvent.change(nameInput, { target: { value: 'Custom Levitate Renamed' } });
    expect(nameInput.value).toBe('Custom Levitate Renamed');
    expect(screen.getByText(/ID: custom-levitate/i)).toBeDefined();

    // Verify that "Duplicate as Copy" button appears
    const duplicateBtn = screen.getByRole('button', { name: /Duplicate as Copy/i });
    expect(duplicateBtn).toBeDefined();

    // Click "Duplicate as Copy"
    fireEvent.click(duplicateBtn);
    expect(useDialogStore.getState().dialog?.title).toBe('Duplicated');
    useDialogStore.getState().close(null);

    // Verify it switched back to Create Mode
    expect(screen.getByText(/Creating New Custom Ability Draft/i)).toBeDefined();
    expect(screen.getByText(/ID: custom-levitate-copy/i)).toBeDefined();
  });
});
