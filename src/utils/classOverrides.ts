/**
 * Drops the classes in `base` that a caller's `className` overrides, so the caller wins.
 *
 * Two Tailwind classes for the same property (text-base and text-xs, or two text-[var(--…)]
 * colours) are decided by their order in the generated CSS, not by their order in the
 * class string, so an atom's default can silently beat what the caller asked for.
 * Only unprefixed caller classes count: `sm:text-lg` leaves the base `text-base` alone.
 */
const SIZE = /^text-(xs|sm|base|lg|\d?xl|(title|section|card|body|meta|label)$|\[(clamp|calc|\d))/;
const NOT_COLOUR = /^text-(left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)$/;
const WEIGHT = /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/;

const groupOf = (cls: string): string | null => {
  const c = cls.replace(/^!/, '');
  if (SIZE.test(c)) return 'size';
  if (c.startsWith('text-') && !NOT_COLOUR.test(c)) return 'colour';
  if (WEIGHT.test(c)) return 'weight';
  for (const g of ['tracking-', 'leading-', 'opacity-']) if (c.startsWith(g)) return g;
  return null;
};

export const withOverrides = (base: string, className = ''): string => {
  const callerGroups = new Set(
    className.split(/\s+/).filter(c => c && !c.includes(':')).map(groupOf).filter(Boolean),
  );
  const kept = base.split(/\s+/).filter(c => {
    if (!c || c.includes(':')) return !!c;
    const g = groupOf(c);
    return !g || !callerGroups.has(g);
  });
  return `${kept.join(' ')} ${className}`.trim();
};
