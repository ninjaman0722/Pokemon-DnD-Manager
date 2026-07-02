import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import EnvironmentForge from '../WorldMap/EnvironmentForge';

// Mock routing
vi.mock('react-router-dom', () => ({
  useSearchParams: vi.fn(() => [new URLSearchParams('?campaignId=camp123'), vi.fn()]),
}));

// Mock Firebase db save actions
vi.mock('../../../../firebase/db', () => ({
  saveCustomEnvironment: vi.fn(async () => {}),
  saveCustomHazard: vi.fn(async () => {})
}));

// Mock DynamicRuleBuilder
vi.mock('../../../organisms/DynamicRuleBuilder', () => ({
  default: () => <div data-testid="dynamic-rule-builder">Environment Triggers Mock</div>
}));

describe('EnvironmentForge Template', () => {
  it('renders EnvironmentForge with initial values and allows setting category', () => {
    render(<EnvironmentForge />);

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
    const alertMock = vi.spyOn(window, 'alert').mockImplementation(() => {});
    render(<EnvironmentForge />);

    // Switch Category to Entry Hazard
    const hazardBtn = screen.getByRole('button', { name: /Entry Hazard/i });
    fireEvent.click(hazardBtn);

    // Click Save
    const saveBtn = screen.getByRole('button', { name: /Save to Campaign/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(alertMock).toHaveBeenCalled();
    });
    alertMock.mockRestore();
  });
});
