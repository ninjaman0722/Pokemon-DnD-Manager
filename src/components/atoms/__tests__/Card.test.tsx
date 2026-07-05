import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { Card } from '../Card';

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

  describe('Padding Styles', () => {
    it('applies default padding (md)', () => {
      const { container } = render(<Card>Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).toContain('p-4');
    });

    it('applies none padding', () => {
      const { container } = render(<Card padding="none">Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).not.toContain('p-2');
      expect(cardDiv.className).not.toContain('p-4');
      expect(cardDiv.className).not.toContain('p-6');
    });

    it('applies sm padding', () => {
      const { container } = render(<Card padding="sm">Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).toContain('p-2');
    });

    it('applies lg padding', () => {
      const { container } = render(<Card padding="lg">Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).toContain('p-6');
    });
  });

  describe('Variants and Accents', () => {
    it('applies default panel style', () => {
      const { container } = render(<Card>Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).toContain('bg-[var(--bg-panel)]');
      expect(cardDiv.className).toContain('shadow-[var(--shadow-card)]');
    });

    it('applies surface style', () => {
      const { container } = render(<Card variant="surface">Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).toContain('bg-[var(--bg-surface)]');
      expect(cardDiv.className).toContain('shadow-inner');
    });

    it('applies ghost style', () => {
      const { container } = render(<Card variant="ghost">Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).toContain('bg-transparent');
      expect(cardDiv.className).toContain('border-dashed');
    });

    describe('glass variant', () => {
      it('applies default/primary brand glass style', () => {
        const { container } = render(<Card variant="glass" accent="primary">Content</Card>);
        const cardDiv = container.firstChild as HTMLElement;
        expect(cardDiv.className).toContain('backdrop-blur-xl');
        expect(cardDiv.className).toContain('border-[var(--color-primary)]/30');
      });

      it('applies secondary glass style', () => {
        const { container } = render(<Card variant="glass" accent="secondary">Content</Card>);
        const cardDiv = container.firstChild as HTMLElement;
        expect(cardDiv.className).toContain('backdrop-blur-xl');
        expect(cardDiv.className).toContain('border-[var(--color-secondary)]/30');
      });

      it('applies none glass style', () => {
        const { container } = render(<Card variant="glass" accent="none">Content</Card>);
        const cardDiv = container.firstChild as HTMLElement;
        expect(cardDiv.className).toContain('backdrop-blur-xl');
        expect(cardDiv.className).toContain('border-[var(--border-subtle)]/75');
      });
    });
  });

  describe('Interactive Styles', () => {
    it('applies no interactive styles by default', () => {
      const { container } = render(<Card>Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).not.toContain('cursor-pointer');
      expect(cardDiv.className).not.toContain('hover:-translate-y-1');
    });

    it('applies primary interactive style', () => {
      const { container } = render(<Card interactive accent="primary">Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).toContain('cursor-pointer');
      expect(cardDiv.className).toContain('hover:-translate-y-1');
      expect(cardDiv.className).toContain('var(--color-primary)');
    });

    it('applies secondary interactive style', () => {
      const { container } = render(<Card interactive accent="secondary">Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).toContain('cursor-pointer');
      expect(cardDiv.className).toContain('hover:-translate-y-1');
      expect(cardDiv.className).toContain('var(--color-secondary)');
    });

    it('applies none accent interactive style', () => {
      const { container } = render(<Card interactive accent="none">Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).toContain('cursor-pointer');
      expect(cardDiv.className).toContain('hover:-translate-y-1');
      expect(cardDiv.className).toContain('shadow-[var(--shadow-card)]');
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
      const { container } = render(<Card className="custom-class-1 custom-class-2">Content</Card>);
      const cardDiv = container.firstChild as HTMLElement;
      expect(cardDiv.className).toContain('custom-class-1');
      expect(cardDiv.className).toContain('custom-class-2');
      expect(cardDiv.className).toContain('p-4'); // keeps default classes too
    });

    it('passes down other HTML attributes', () => {
      render(<Card id="my-card-id" data-custom-attribute="hello">Content</Card>);
      const card = screen.getByText('Content');
      expect(card).toHaveAttribute('id', 'my-card-id');
      expect(card).toHaveAttribute('data-custom-attribute', 'hello');
    });
  });
});
