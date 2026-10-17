/** Opaque bounding boxes of sprite images, for the Sprite atom's auto-trim (DOCS/design/SYSTEM.md §7). */
export interface TrimBox { x: number; y: number; w: number; h: number; nw: number; nh: number }

const trimCache = new Map<string, TrimBox | null>();
const trimPending = new Map<string, Promise<TrimBox | null>>();

/** The opaque bounding box of an image, measured once per URL. Null when it can't be read (CORS, no canvas). */
export function loadTrimBox(src: string): Promise<TrimBox | null> {
  if (trimCache.has(src)) return Promise.resolve(trimCache.get(src)!);
  if (!trimPending.has(src)) {
    trimPending.set(src, new Promise((resolve) => {
      const done = (box: TrimBox | null) => { trimCache.set(src, box); trimPending.delete(src); resolve(box); };
      if (typeof Image === 'undefined' || typeof document === 'undefined') return done(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const nw = img.naturalWidth, nh = img.naturalHeight;
        const full = { x: 0, y: 0, w: nw, h: nh, nw, nh };
        try {
          const canvas = document.createElement('canvas');
          canvas.width = nw; canvas.height = nh;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx || !nw || !nh) return done(full);
          ctx.drawImage(img, 0, 0);
          const data = ctx.getImageData(0, 0, nw, nh).data;
          let x0 = nw, y0 = nh, x1 = -1, y1 = -1;
          for (let y = 0; y < nh; y++) {
            for (let x = 0; x < nw; x++) {
              if (data[(y * nw + x) * 4 + 3] > 0) {
                if (x < x0) x0 = x;
                if (x > x1) x1 = x;
                if (y < y0) y0 = y;
                if (y > y1) y1 = y;
              }
            }
          }
          done(x1 < 0 ? full : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, nw, nh });
        } catch {
          done(full); // a tainted canvas (no CORS): show the untrimmed sprite
        }
      };
      img.onerror = () => done(null);
      img.src = src;
    }));
  }
  return trimPending.get(src)!;
}

/** The cached box for a URL, or null if it hasn't been measured yet. */
export const peekTrimBox = (src: string): TrimBox | null => trimCache.get(src) ?? null;
