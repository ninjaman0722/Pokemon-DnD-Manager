import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Sprite } from '../PokemonSprite';

describe('PokemonSprite (Sprite) Atom Component', () => {
  it('renders image with default url', () => {
    render(<Sprite url="pikachu-url.png" name="Pikachu" />);
    const img = screen.getByRole('img', { name: /pikachu/i }) as HTMLImageElement;
    expect(img.src).toContain('pikachu-url.png');
  });

  it('renders shiny sprites when isShiny is true', () => {
    const sprites = {
      front_default: 'pika-default.png',
      front_shiny: 'pika-shiny.png',
    };
    render(<Sprite url="pikachu-url.png" name="Pikachu" isShiny={true} sprites={sprites} />);
    const img = screen.getByRole('img', { name: /pikachu/i }) as HTMLImageElement;
    expect(img.src).toContain('pika-shiny.png');
  });

  it('renders female sprites when gender is Female', () => {
    const sprites = {
      front_default: 'pika-default.png',
      front_female: 'pika-female.png',
    };
    render(<Sprite url="pikachu-url.png" name="Pikachu" gender="Female" sprites={sprites} />);
    const img = screen.getByRole('img', { name: /pikachu/i }) as HTMLImageElement;
    expect(img.src).toContain('pika-female.png');
  });

  it('shows fainted overlay when isFainted is true', () => {
    render(<Sprite url="pikachu-url.png" name="Pikachu" isFainted={true} />);
    expect(screen.getByText('FNT')).toBeInTheDocument();
  });

  it('falls back to default fallback on error', () => {
    render(<Sprite url="http://localhost:3000/pikachu-url.png" name="Pikachu" />);
    const img = screen.getByRole('img', { name: /pikachu/i }) as HTMLImageElement;

    // Simulate error
    fireEvent.error(img);
    expect(img.src).toContain('poke-ball.png');
  });
});
