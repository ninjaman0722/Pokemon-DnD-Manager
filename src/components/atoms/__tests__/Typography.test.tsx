import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Typography } from '../Typography';

describe('Typography Atom Component', () => {
  it('renders children correctly', () => {
    render(<Typography>Hello World</Typography>);
    expect(screen.getByText('Hello World')).toBeInTheDocument();
  });

  it('renders correct HTML tag based on variant', () => {
    const { container } = render(<Typography variant="h1">Header 1</Typography>);
    const header = container.querySelector('h1');
    expect(header).toBeInTheDocument();
    expect(header).toHaveTextContent('Header 1');
  });

  it('renders correct HTML tag when as override is specified', () => {
    const { container } = render(
      <Typography variant="h1" as="span">
        Header Span
      </Typography>
    );
    const span = container.querySelector('span');
    expect(span).toBeInTheDocument();
    expect(container.querySelector('h1')).not.toBeInTheDocument();
    expect(span).toHaveTextContent('Header Span');
  });

  it('inherits size and colour from its parent when no variant or color is given', () => {
    const { container } = render(<div className="text-[10px]"><Typography>Badge</Typography></div>);
    const p = container.querySelector('p')!;
    expect(p.className).not.toMatch(/text-base|text-\[var\(--text-core\)\]|font-display/);
  });

  it('applies color classes correctly', () => {
    const { container } = render(<Typography color="danger">Danger Text</Typography>);
    const p = container.querySelector('p');
    expect(p).toHaveClass('text-[var(--color-hp-low)]');
  });
});
