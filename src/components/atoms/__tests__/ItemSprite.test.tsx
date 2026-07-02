import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ItemSprite } from '../ItemSprite';

describe('ItemSprite Atom Component', () => {
  it('renders image with default url when no custom url provided', () => {
    render(<ItemSprite id="potion" name="Potion" />);
    const img = screen.getByRole('img', { name: /potion/i }) as HTMLImageElement;
    expect(img.src).toContain('potion.png');
  });

  it('renders custom url when provided', () => {
    render(<ItemSprite id="potion" name="Potion" url="custom-potion.png" />);
    const img = screen.getByRole('img', { name: /potion/i }) as HTMLImageElement;
    expect(img.src).toContain('custom-potion.png');
  });

  it('falls back to pokeball icon on error', () => {
    render(<ItemSprite id="potion" name="Potion" />);
    const img = screen.getByRole('img', { name: /potion/i }) as HTMLImageElement;

    fireEvent.error(img);
    expect(img.src).toContain('poke-ball.png');
  });
});
