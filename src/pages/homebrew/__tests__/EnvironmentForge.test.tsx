import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import EnvironmentForge from '../EnvironmentForge';
import { useDialogStore } from '../../../store/zustand/useDialogStore';


// Mock Firebase db save actions
vi.mock('../../../firebase/db', () => ({
  saveCustom: vi.fn(async () => {})
}));

// Mock DynamicRuleBuilder
vi.mock('../../../components/organisms/DynamicRuleBuilder', () => ({
  default: () => <div data-testid="dynamic-rule-builder">Environment Triggers Mock</div>
}));

describe('EnvironmentForge Template', () => {
  it('renders EnvironmentForge with initial values and allows setting category', () => {
    render(<EnvironmentForge campaignId="camp123" />);

    // Name Input by default value
    const nameInput = screen.getByDisplayValue('New Environment Effect');
    expect(nameInput).toBeDefined();
    fireEvent.change(nameInput, { target: { value: 'Toxic Spikes' } });
    expect((nameInput as HTMLInputElement).value).toBe('Toxic Spikes');

    // Switch Category to Entry Hazard
    const hazardBtn = screen.getByRole('button', { name: /Entry Hazard/i });
    expect(hazardBtn).toBeDefined();
    fireEvent.click(hazardBtn);
  });

  it('triggers save callback for custom environment or hazard', async () => {
    render(<EnvironmentForge campaignId="camp123" />);

    // Switch Category to Entry Hazard
    const hazardBtn = screen.getByRole('button', { name: /Entry Hazard/i });
    fireEvent.click(hazardBtn);

    // Click Save
    const saveBtn = screen.getByRole('button', { name: /Save to Campaign/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(useDialogStore.getState().dialog?.kind).toBe('alert');
    });
    useDialogStore.getState().close(null);
  });
});
