import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { Input } from '../Input';

describe('Input Atom Component', () => {
  it('renders input field correctly', () => {
    render(<Input placeholder="Enter text" />);
    expect(screen.getByPlaceholderText('Enter text')).toBeInTheDocument();
  });

  it('updates value and calls onChange when typed into', async () => {
    const handleChange = vi.fn();
    render(<Input placeholder="Enter text" onChange={handleChange} />);
    const input = screen.getByPlaceholderText('Enter text') as HTMLInputElement;

    await userEvent.type(input, 'hello');
    expect(input.value).toBe('hello');
    expect(handleChange).toHaveBeenCalled();
  });

  it('supports maxLength constraint', () => {
    render(<Input placeholder="Enter text" maxLength={5} />);
    const input = screen.getByPlaceholderText('Enter text') as HTMLInputElement;
    expect(input.maxLength).toBe(5);
  });
});
