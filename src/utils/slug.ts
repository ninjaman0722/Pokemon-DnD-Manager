/** "Ice Beam" -> "ice-beam" */
export const slugify = (name: string) => name.toLowerCase().trim().replace(/\s+/g, '-');

/** "ice-beam" -> "Ice Beam" */
export const titleCase = (slug: string) =>
  slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/**
 * The single label rule (DOCS/design/SYSTEM.md §4): raw data shown in the UI is title-cased once, here.
 * "modest" -> "Modest", "miracle-seed" -> "Miracle Seed", "solar_power" -> "Solar Power". Words already capitalised
 * inside ("McDonald", "TM12") keep their case.
 */
export const displayName = (raw: string | null | undefined): string =>
  (raw ?? '').trim().split(/[\s_-]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
