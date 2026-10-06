import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Badge } from '../Badge';

describe('Badge Atom Component', () => {
  it('renders children correctly', () => {
    render(<Badge>Test Badge</Badge>);
    expect(screen.getByText('Test Badge')).toBeInTheDocument();
  });

  it('applies type variant styles correctly', () => {
    render(<Badge variant="type">Fire</Badge>);
    const chip = screen.getByTestId('badge');
    expect(chip).toHaveClass('uppercase');
    expect(chip).toHaveClass('font-black');
  });

  it('applies custom type color styles correctly', () => {
    const customColor = 'bg-red-500 text-white';
    render(
      <Badge variant="type" color={customColor}>
        Fire
      </Badge>
    );
    const chip = screen.getByTestId('badge');
    expect(chip).toHaveClass('bg-red-500');
    expect(chip).toHaveClass('text-white');
  });

  it('applies status variant classes correctly', () => {
    render(<Badge variant="status">Burned</Badge>);
    const chip = screen.getByTestId('badge');
    expect(chip).toHaveClass('text-[var(--color-status-brn)]');
  });
});
