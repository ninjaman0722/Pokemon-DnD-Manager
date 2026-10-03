import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CompendiumTeamTab } from '../CompendiumTeamTab';

describe('CompendiumTeamTab - Responsive and Accessibility Verification', () => {
  const mockParty = [
    {
      id: '25',
      name: 'Pikachu',
      types: ['electric'],
      sprite: 'pikachu.png'
    }
  ];

  const defaultProps = {
    party: mockParty,
    onToggleParty: vi.fn(),
    onNavigateToDex: vi.fn(),
  };

  it('renders active party pokemon and touch-accessible delete button', () => {
    render(<CompendiumTeamTab {...defaultProps} />);

    // Find the delete button
    const deleteBtn = screen.getByRole('button', { name: /remove from party/i });
    expect(deleteBtn).toBeDefined();

    // Check responsive classes for delete button opacity
    // - opacity-100: visible on mobile layout/touch screens by default
    // - md:opacity-0: hidden initially on desktop md and above
    // - md:group-hover:opacity-100: visible on hover on desktop md and above
    const className = deleteBtn.className;
    expect(className).toContain('opacity-100');
    expect(className).toContain('md:opacity-0');
    expect(className).toContain('md:group-hover:opacity-100');

    // Check size properties for touch targets
    // w-11 h-11 provides a 44x44px target size, compliant with WCAG touch target recommendations
    expect(className).toContain('w-11');
    expect(className).toContain('h-11');
  });
});
