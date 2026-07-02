import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { NumberInput } from '../NumberInput';

describe('NumberInput Atom Component', () => {
  it('renders input with numeric value', () => {
    const handleChange = vi.fn();
    render(<NumberInput value={10} onChange={handleChange} />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;
    expect(input.value).toBe('10');
  });

  it('updates local value and calls onChange on valid changes', async () => {
    const handleChange = vi.fn();
    render(<NumberInput value={10} onChange={handleChange} min={0} max={100} />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;

    await userEvent.clear(input);
    await userEvent.type(input, '15');

    expect(input.value).toBe('15');
    expect(handleChange).toHaveBeenCalledWith(15);
  });

  it('enforces min constraint on blur if left empty', () => {
    const handleChange = vi.fn();
    render(<NumberInput value={10} onChange={handleChange} min={5} />);
    const input = screen.getByRole('spinbutton') as HTMLInputElement;

    // Simulate empty text and blur
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);

    expect(input.value).toBe('5');
    expect(handleChange).toHaveBeenCalledWith(5);
  });

  it('prevents non-numeric characters e, E, +, -, .', () => {
    const handleChange = vi.fn();
    render(<NumberInput value={10} onChange={handleChange} />);
    const input = screen.getByRole('spinbutton');

    const prevented = fireEvent.keyDown(input, { key: 'e' });
    expect(prevented).toBe(false);

    const allowed = fireEvent.keyDown(input, { key: '1' });
    expect(allowed).toBe(true);
  });
});
