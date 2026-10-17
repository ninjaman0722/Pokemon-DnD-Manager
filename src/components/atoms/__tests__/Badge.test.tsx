import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Badge } from '../Badge';

describe('Badge Atom Component', () => {
  it('renders children correctly', () => {
    render(<Badge>Test Badge</Badge>);
    expect(screen.getByText('Test Badge')).toBeInTheDocument();
  });

  it('uses the neutral tag style by default (type pills are the TypeBadge atom)', () => {
    render(<Badge>Trainer</Badge>);
    // The Tag fill (SYSTEM.md §6): --bg-raised vanished on white light-mode panels.
    expect(screen.getByTestId('badge')).toHaveClass('bg-[color-mix(in_oklab,var(--text-subtle)_16%,transparent)]');
  });

  it('applies custom colour classes', () => {
    render(<Badge color="bg-[var(--color-type-fire)] text-[var(--text-core)]">Hot</Badge>);
    const chip = screen.getByTestId('badge');
    expect(chip).toHaveClass('bg-[var(--color-type-fire)]');
  });

  it('applies status variant classes correctly', () => {
    render(<Badge variant="status">Burned</Badge>);
    const chip = screen.getByTestId('badge');
    expect(chip).toHaveClass('text-[var(--color-status-brn)]');
  });
});
