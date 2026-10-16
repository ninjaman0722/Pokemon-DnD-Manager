import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import type { ReactElement } from 'react';
import { Card } from '../Card';

const cls = (ui: ReactElement) => (render(ui).container.firstChild as HTMLElement).className;

describe('Card Atom Component', () => {
  it('renders children correctly', () => {
    render(
      <Card>
        <div data-testid="child-element">Card Content</div>
      </Card>
    );
    expect(screen.getByTestId('child-element')).toBeInTheDocument();
    expect(screen.getByText('Card Content')).toBeInTheDocument();
  });

  describe('Padding (SYSTEM.md §10: none / 12 / 16 / 20)', () => {
    it('applies default padding (md = 16px)', () => {
      expect(cls(<Card>Content</Card>)).toContain('p-card');
    });

    it('applies none padding', () => {
      expect(cls(<Card padding="none">Content</Card>)).not.toMatch(/\bp-(card|panel)/);
    });

    it('applies sm padding (12px)', () => {
      expect(cls(<Card padding="sm">Content</Card>)).toContain('p-card-sm');
    });

    it('applies lg padding (20px)', () => {
      expect(cls(<Card padding="lg">Content</Card>)).toContain('p-panel');
    });
  });

  describe('Surfaces are flat (SYSTEM.md §1)', () => {
    it('panel: panel background, subtle border, card radius, no shadow', () => {
      const c = cls(<Card>Content</Card>);
      expect(c).toContain('bg-[var(--bg-panel)]');
      expect(c).toContain('border-[var(--border-subtle)]');
      expect(c).toContain('rounded-card');
      expect(c).not.toMatch(/shadow/);
    });

    it('surface / well: surface background, no inset shadow', () => {
      for (const variant of ['surface', 'well'] as const) {
        const c = cls(<Card variant={variant}>Content</Card>);
        expect(c).toContain('bg-[var(--bg-surface)]');
        expect(c).not.toMatch(/shadow/);
      }
    });

    it('ghost / dashed: transparent with a dashed border', () => {
      for (const variant of ['ghost', 'dashed'] as const) {
        const c = cls(<Card variant={variant}>Content</Card>);
        expect(c).toContain('bg-transparent');
        expect(c).toContain('border-dashed');
      }
    });

    it('glass is a plain panel: no blur, no translucency, no shadow, whatever the accent', () => {
      for (const accent of ['primary', 'secondary', 'none'] as const) {
        const c = cls(<Card variant="glass" accent={accent}>Content</Card>);
        expect(c).toContain('bg-[var(--bg-panel)]');
        expect(c).not.toMatch(/backdrop-blur|shadow|\/80/);
      }
    });

    it('overlay is the only variant with an elevation token', () => {
      const c = cls(<Card variant="overlay">Content</Card>);
      expect(c).toContain('shadow-overlay');
      expect(c).toContain('rounded-overlay');
    });
  });

  describe('Interactive Styles', () => {
    it('applies no interactive styles by default', () => {
      expect(cls(<Card>Content</Card>)).not.toContain('cursor-pointer');
    });

    it('hovers by background and accent border, never by lifting or casting a shadow', () => {
      const cases = { primary: 'var(--color-primary)', secondary: 'var(--color-secondary)', none: 'var(--text-subtle)' } as const;
      for (const [accent, colour] of Object.entries(cases)) {
        const c = cls(<Card interactive accent={accent as keyof typeof cases}>Content</Card>);
        expect(c).toContain('cursor-pointer');
        expect(c).toContain(`hover:border-[${colour}]`);
        expect(c).not.toMatch(/translate|shadow/);
      }
    });
  });

  describe('Event Handlers and Custom Classes', () => {
    it('calls onClick handler when clicked', async () => {
      const handleClick = vi.fn();
      render(<Card onClick={handleClick}>Clickable Card</Card>);

      const card = screen.getByText('Clickable Card');
      await userEvent.click(card);

      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it('merges custom className correctly', () => {
      const c = cls(<Card className="custom-class-1 custom-class-2">Content</Card>);
      expect(c).toContain('custom-class-1');
      expect(c).toContain('custom-class-2');
      expect(c).toContain('p-card'); // keeps default classes too
    });

    it('passes down other HTML attributes', () => {
      render(<Card id="my-card-id" data-custom-attribute="hello">Content</Card>);
      const card = screen.getByText('Content');
      expect(card).toHaveAttribute('id', 'my-card-id');
      expect(card).toHaveAttribute('data-custom-attribute', 'hello');
    });
  });
});
