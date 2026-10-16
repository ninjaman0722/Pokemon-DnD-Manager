import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { TypeBadge } from '../TypeBadge';

describe('TypeBadge', () => {
  it('shows the type in Title case whatever the stored case', () => {
    render(<><TypeBadge type="fire" /><TypeBadge type="GRASS" /></>);
    expect(screen.getByText('Fire')).toBeInTheDocument();
    expect(screen.getByText('Grass')).toBeInTheDocument();
  });

  it('fills with the type variable and lets .type-badge pick the readable text colour', () => {
    render(<TypeBadge type="Electric" />);
    const pill = screen.getByTestId('type-badge');
    expect(pill.style.getPropertyValue('--type-c')).toBe('var(--color-type-electric)');
    expect(pill).toHaveClass('type-badge', 'rounded-chip');
    expect(pill.className).not.toMatch(/text-white|shadow|uppercase/);
  });

  it('uses the given colour for a custom type, and Normal when there is none', () => {
    render(<><TypeBadge type="Cosmic" color="hsl(200 60% 50%)" /><TypeBadge type="Sound" /></>);
    const [cosmic, sound] = screen.getAllByTestId('type-badge');
    expect(cosmic.style.getPropertyValue('--type-c')).toBe('hsl(200 60% 50%)');
    expect(sound.style.getPropertyValue('--type-c')).toBe('var(--color-type-normal)');
  });

  it('renders extra content after the name', () => {
    render(<TypeBadge type="water"><button aria-label="Remove water type">x</button></TypeBadge>);
    expect(screen.getByRole('button', { name: 'Remove water type' })).toBeInTheDocument();
  });
});
