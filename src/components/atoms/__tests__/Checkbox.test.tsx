import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { Checkbox } from '../Checkbox';

describe('Checkbox Atom Component', () => {
  it('renders checkbox correctly', () => {
    render(<Checkbox inputProps={{ 'aria-label': 'test-checkbox' }} />);
    expect(screen.getByRole('checkbox', { name: 'test-checkbox' })).toBeInTheDocument();
  });

  it('updates checked state and calls onChange when clicked', async () => {
    const handleChange = vi.fn();
    render(<Checkbox onChange={handleChange} inputProps={{ 'aria-label': 'test-checkbox' }} />);
    const checkbox = screen.getByRole('checkbox', { name: 'test-checkbox' }) as HTMLInputElement;

    expect(checkbox.checked).toBe(false);
    await userEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    expect(handleChange).toHaveBeenCalled();
  });

  it('is disabled and cannot be toggled when disabled prop is true', async () => {
    const handleChange = vi.fn();
    render(<Checkbox disabled onChange={handleChange} inputProps={{ 'aria-label': 'test-checkbox' }} />);
    const checkbox = screen.getByRole('checkbox', { name: 'test-checkbox' }) as HTMLInputElement;

    expect(checkbox).toBeDisabled();
    await userEvent.click(checkbox).catch(() => {});
    expect(checkbox.checked).toBe(false);
    expect(handleChange).not.toHaveBeenCalled();
  });

  it('applies custom className', () => {
    const { container } = render(<Checkbox className="custom-class" />);
    const element = container.querySelector('.custom-class');
    expect(element).toBeInTheDocument();
  });
});
