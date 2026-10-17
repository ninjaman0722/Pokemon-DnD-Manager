import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Sprite } from '../PokemonSprite';
import { loadTrimBox } from '../../../utils/spriteTrim';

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

  it('walks the onError chain: chosen sprite, then front_default, then the Poké Ball', () => {
    const sprites = { front_default: 'http://x/default.png', front_shiny: 'http://x/shiny.png' };
    render(<Sprite url="http://x/default.png" name="Pikachu" isShiny sprites={sprites} />);
    const img = () => screen.getByRole('img', { name: /pikachu/i }) as HTMLImageElement;
    expect(img().src).toBe('http://x/shiny.png');
    fireEvent.error(img());
    expect(img().src).toBe('http://x/default.png');
    fireEvent.error(img());
    expect(img().src).toContain('items/poke-ball.png');
  });

  it('the icon slot uses the Gen VII menu icon for the Dex number in the sprite URL, never a 3D sprite', () => {
    render(<Sprite slot="icon" url="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/1.png" name="Bulbasaur" />);
    const img = screen.getByRole('img', { name: /bulbasaur/i }) as HTMLImageElement;
    expect(img.src).toBe('https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-vii/icons/1.png');
    // A missing icon falls back to the classic front sprite.
    fireEvent.error(img);
    expect((screen.getByRole('img', { name: /bulbasaur/i }) as HTMLImageElement).src).toBe('https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/1.png');
  });

  it('the tile and hero slots use the classic front sprite', () => {
    render(<Sprite slot="hero" url="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/1.png" name="Bulbasaur" />);
    const img = screen.getByRole('img', { name: /bulbasaur/i }) as HTMLImageElement;
    expect(img.src).toBe('https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/1.png');
  });
});

describe('Sprite trimming and whole-number scaling', () => {
  const restore: (() => void)[] = [];
  afterEach(() => { restore.splice(0).forEach((f) => f()); });

  /** A 96×96 image whose opaque pixels fill x 30..64, y 40..72 (35×33, like Bulbasaur). */
  const stubImage = () => {
    const OrigImage = globalThis.Image;
    class FakeImage {
      naturalWidth = 96; naturalHeight = 96; crossOrigin = '';
      onload: (() => void) | null = null; onerror: (() => void) | null = null;
      set src(_v: string) { setTimeout(() => this.onload?.(), 0); }
    }
    (globalThis as any).Image = FakeImage;
    const data = new Uint8ClampedArray(96 * 96 * 4);
    for (let y = 40; y <= 72; y++) for (let x = 30; x <= 64; x++) data[(y * 96 + x) * 4 + 3] = 255;
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: () => {},
      getImageData: () => ({ data }),
    } as any);
    restore.push(() => { (globalThis as any).Image = OrigImage; getContext.mockRestore(); });
  };

  it('finds the opaque bounding box once per URL', async () => {
    stubImage();
    const box = await loadTrimBox('http://x/trim-test.png');
    expect(box).toEqual({ x: 30, y: 40, w: 35, h: 33, nw: 96, nh: 96 });
  });

  it('crops to the box and scales by the largest whole number that fits the slot', async () => {
    stubImage();
    const OrigRO = (globalThis as any).ResizeObserver;
    (globalThis as any).ResizeObserver = class { observe() {} disconnect() {} };
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(96);
    const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(96);
    restore.push(() => { (globalThis as any).ResizeObserver = OrigRO; width.mockRestore(); height.mockRestore(); });

    render(<Sprite slot="tile" url="http://x/trim-scale.png" name="Bulbasaur" />);
    // 96 / 35 = 2.7 -> scale 2: the crop is 70×66 and the full image is drawn at 192×192, shifted by -60,-80.
    await waitFor(() => expect((screen.getByRole('img') as HTMLImageElement).style.width).toBe('192px'));
    const img = screen.getByRole('img') as HTMLImageElement;
    expect(img.style.left).toBe('-60px');
    expect(img.style.top).toBe('-80px');
    expect(img.className).toContain('[image-rendering:pixelated]');
    expect((img.parentElement as HTMLElement).style.width).toBe('70px');
    expect((img.parentElement as HTMLElement).style.height).toBe('66px');
  });
});
