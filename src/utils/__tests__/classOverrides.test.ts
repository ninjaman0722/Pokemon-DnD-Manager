import { describe, it, expect } from 'vitest';
import { withOverrides } from '../classOverrides';

describe('withOverrides', () => {
  it('drops the base colour when the caller sets one', () => {
    expect(withOverrides('font-display text-base text-[var(--text-core)]', 'text-[var(--color-hp-high)]'))
      .toBe('font-display text-base text-[var(--color-hp-high)]');
  });

  it('drops the base size when the caller sets one, keeping the colour', () => {
    expect(withOverrides('text-base text-[var(--text-core)]', 'text-xs'))
      .toBe('text-[var(--text-core)] text-xs');
    expect(withOverrides('text-xs opacity-50', 'text-[10px] opacity-80')).toBe('text-[10px] opacity-80');
  });

  it('ignores responsive caller classes and alignment', () => {
    expect(withOverrides('text-base font-bold', 'sm:text-lg text-center font-black'))
      .toBe('text-base sm:text-lg text-center font-black');
  });

  it('treats the design-system type tokens as sizes, not colours', () => {
    expect(withOverrides('text-body text-[var(--text-core)]', 'text-label'))
      .toBe('text-[var(--text-core)] text-label');
    expect(withOverrides('text-meta', 'text-[var(--text-subtle)]')).toBe('text-meta text-[var(--text-subtle)]');
  });

  it('treats !important caller classes as overrides', () => {
    expect(withOverrides('text-xs text-[var(--text-core)]', '!text-white')).toBe('text-xs !text-white');
  });
});
