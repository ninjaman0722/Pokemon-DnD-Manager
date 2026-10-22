import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { withOverrides } from '../../utils/classOverrides';
import { loadTrimBox, peekTrimBox, type TrimBox } from '../../utils/spriteTrim';
import { Typography } from './Typography';

/**
 * The one Pokémon sprite (DOCS/design/SYSTEM.md §7). Classic pixel art only: `front_default` and friends,
 * never Showdown GIFs, HOME renders or official artwork.
 *
 *   icon – list rows, chips, small cells: the Gen VII menu icon (40×30), made for this size.
 *   tile – party tiles, battle cards, PC cells: a box of up to 128px.
 *   hero – summary panel, editor, compendium detail: a box of up to 192px.
 *
 * tile and hero trim the sprite to its opaque bounding box (once per URL, cached) and scale it by the largest
 * whole number that fits the box, with `image-rendering: pixelated`, so a 35×33 Bulbasaur no longer sits in a
 * mostly empty 96×96 canvas. The box shrinks with its container (max-w/max-h-full) and the scale follows.
 * Callers never set a size: they pick a slot.
 */
export type SpriteSlot = 'icon' | 'tile' | 'hero';

interface SpriteProps {
  url: string;
  name: string;
  isShiny?: boolean;
  gender?: 'Male' | 'Female' | 'Genderless';
  isFainted?: boolean;
  /** Layout classes only (margins, self-alignment). Sizes come from the slot. */
  className?: string;
  slot?: SpriteSlot;
  /** National Dex number for the icon slot; read from a PokéAPI sprite URL when omitted. */
  speciesId?: string | number;
  sprites?: {
    front_default?: string;
    front_shiny?: string;
    front_female?: string;
    front_shiny_female?: string;
  };
}

const POKEBALL_SPRITE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';
const ICON_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-vii/icons/';

const BOX: Record<SpriteSlot, string> = {
  icon: 'w-10 h-[1.875rem]',
  tile: 'size-32',
  hero: 'size-48',
};

const dexIdFrom = (url?: string) => url?.match(/\/sprites\/pokemon\/(?:[a-z-]+\/)*(\d+)\.png$/)?.[1];

/** The sprite sources to try in order (the onError chain), ending in the Poké Ball. */
function spriteSources({ url, isShiny, gender, sprites, slot, speciesId }: SpriteProps): string[] {
  let main = url;
  if (sprites) {
    main = gender === 'Female'
      ? (isShiny ? sprites.front_shiny_female : sprites.front_female) || url
      : (isShiny ? sprites.front_shiny : sprites.front_default) || url;
  }
  const id = speciesId ?? dexIdFrom(sprites?.front_default || url);
  const icon = slot === 'icon' && id && !isShiny ? `${ICON_BASE}${id}.png` : undefined;
  return [...new Set([icon, main, sprites?.front_default, url, POKEBALL_SPRITE].filter((s): s is string => !!s))];
}

/**
 * Tiles cap the scale at 2×: tiles sit side by side, and a 35px Bulbasaur at 3× would dwarf an 80px Venusaur at
 * 1×. The cap keeps species' relative size roughly right. A hero shows one Pokémon, so it scales as far as it fits.
 */
const MAX_SCALE: Record<SpriteSlot, number> = { icon: 1, tile: 2, hero: Infinity };

/** Largest whole-number scale that fits (up to the slot's cap); below 1 only when the sprite is bigger than the box. */
const fitScale = (w: number, h: number, bw: number, bh: number, max: number) => {
  const s = Math.min(bw / w, bh / h);
  return s >= 1 ? Math.min(max, Math.floor(s)) : s;
};

/** Sprites already reported by the dev-only scale check (per URL and rendered scale). */
const warnedScales = new Set<string>();

export const Sprite: React.FC<SpriteProps> = (props) => {
  const { name, isFainted = false, className = '', slot = 'tile' } = props;
  const sources = spriteSources({ ...props, slot });
  const key = sources.join('|');
  const [attempt, setAttempt] = useState({ key, index: 0 });
  const index = attempt.key === key ? attempt.index : 0;
  const src = sources[Math.min(index, sources.length - 1)];
  const isIcon = src.startsWith(ICON_BASE);

  const [trim, setTrim] = useState<TrimBox | null>(() => peekTrimBox(src));
  useEffect(() => {
    let alive = true;
    setTrim(peekTrimBox(src));
    if (!isIcon) loadTrimBox(src).then((box) => { if (alive) setTrim(box); });
    return () => { alive = false; };
  }, [src, isIcon]);

  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => setBox((prev) => {
      const w = el.clientWidth, h = el.clientHeight;
      return prev && prev.w === w && prev.h === h ? prev : { w, h };
    });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Dev only: a whole-number scale can still blur if something above the sprite scales it (a CSS transform, zoom).
  // Checked a second after layout so open/close animations don't count; warns once per sprite and size.
  const imgRef = useRef<HTMLImageElement>(null);
  const scale = !isIcon && trim && box && box.w > 0 && box.h > 0 ? fitScale(trim.w, trim.h, box.w, box.h, MAX_SCALE[slot]) : null;
  useEffect(() => {
    if (!import.meta.env.DEV || !scale || !trim || scale < 1) return;
    const timer = setTimeout(() => {
      const el = imgRef.current;
      if (!el) return;
      const rendered = el.getBoundingClientRect().width / trim.nw;
      const tag = `${src}@${rendered.toFixed(2)}`;
      if (rendered > 0 && Math.abs(rendered - Math.round(rendered)) > 0.01 && !warnedScales.has(tag)) {
        warnedScales.add(tag);
        console.warn(`Sprite "${name}" renders at ${rendered.toFixed(2)}x, not a whole number, so its pixels blur. Look for a transform or zoom on an ancestor.`, el);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [scale, trim, src, name, box]);

  const handleError = () => setAttempt({ key, index: index + 1 });
  const faded = isFainted ? 'grayscale opacity-50' : '';

  let image: React.ReactNode;
  if (isIcon) {
    image = (
      <img src={src} alt={name} onError={handleError} draggable={false}
        className={`w-10 h-[1.875rem] max-w-none [image-rendering:pixelated] ${faded}`} />
    );
  } else if (trim && scale) {
    const s = scale;
    image = (
      <div className="relative overflow-hidden shrink-0" style={{ width: trim.w * s, height: trim.h * s }}>
        <img ref={imgRef} src={src} alt={name} onError={handleError} draggable={false}
          className={`absolute max-w-none [image-rendering:pixelated] ${faded}`}
          style={{ width: trim.nw * s, height: trim.nh * s, left: -trim.x * s, top: -trim.y * s }} />
      </div>
    );
  } else {
    // Untrimmed fallback while the box is measured, or when the image can't be read.
    image = (
      <img src={src} alt={name} onError={handleError} draggable={false}
        className={`max-w-full max-h-full object-contain [image-rendering:pixelated] ${faded}`} />
    );
  }

  return (
    <div
      ref={boxRef}
      data-slot={slot}
      className={withOverrides(`relative inline-flex items-center justify-center shrink-0 max-w-full max-h-full ${BOX[slot]}`, className)}
    >
      {image}
      {isFainted && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <Typography component="span" className="type-badge rounded-chip px-1.5 text-label leading-5 [--type-c:var(--color-status-fnt)]">
            FNT
          </Typography>
        </div>
      )}
    </div>
  );
};
