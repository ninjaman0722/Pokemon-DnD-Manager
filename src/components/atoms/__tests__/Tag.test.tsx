import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Tag } from '../Tag';
import { withOverrides } from '../../../utils/classOverrides';

describe('Tag atom', () => {
  it('renders a visible neutral chip with core-colour text', () => {
    render(<Tag>Trainer</Tag>);
    const tag = screen.getByTestId('tag');
    expect(tag).toHaveTextContent('Trainer');
    expect(tag).toHaveClass('text-[var(--text-core)]', 'rounded-chip');
  });
});

describe('withOverrides and type tokens', () => {
  it('a text-title token drops the base tracking, leading and weight (page titles were squeezed by tracking-tight)', () => {
    const merged = withOverrides('font-black tracking-tight leading-none text-[clamp(1rem,2vw,3rem)]', 'text-title');
    expect(merged).toBe('text-title');
  });
});
