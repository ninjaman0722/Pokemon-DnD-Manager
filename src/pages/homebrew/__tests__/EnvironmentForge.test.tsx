import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import EnvironmentForge from '../EnvironmentForge';
import { saveCustom } from '../../../firebase/db';
import { useDialogStore } from '../../../store/zustand/useDialogStore';


// Mock Firebase db save actions
vi.mock('../../../firebase/db', () => ({
  saveCustom: vi.fn(async () => {}),
  getCustomList: vi.fn(async () => []),
  deleteCustom: vi.fn(async () => {})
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

  it('side conditions save to custom_side_conditions; an official one (Tailwind) can be cloned and edited (CLEANUP_PLAN 3.11)', async () => {
    render(<EnvironmentForge campaignId="camp123" />);
    fireEvent.click(screen.getByRole('button', { name: /Side Condition/i }));
    fireEvent.click(screen.getByRole('button', { name: /Official Base/i }));
    fireEvent.click(screen.getByText('tailwind'));
    fireEvent.change(screen.getByDisplayValue('tailwind'), { target: { value: 'Gale Front' } });
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'side_conditions', expect.objectContaining({
      name: 'Gale Front', triggers: expect.arrayContaining([expect.objectContaining({ event: expect.objectContaining({ id: 'passive' }) })])
    })));
    useDialogStore.getState().close(null);
  });

  it('an official weather (Rain) clones with its kind and rules into custom_environments', async () => {
    render(<EnvironmentForge campaignId="camp123" />);
    fireEvent.click(screen.getByRole('button', { name: /Official Base/i }));
    fireEvent.click(screen.getByText('rain'));
    fireEvent.click(screen.getByRole('button', { name: /Save to Campaign/i }));
    await waitFor(() => expect(saveCustom).toHaveBeenCalledWith('camp123', 'environments', expect.objectContaining({ name: 'rain', type: 'weather' })));
    useDialogStore.getState().close(null);
  });
});
