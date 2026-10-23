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
export const displayName = (raw: string | null | undefined): string => {
  const id = (raw ?? '').trim();
  if (isHomebrewId(id)) return labels.get(id.toLowerCase()) ?? `Missing: ${id}`;
  return id.split(/[\s_-]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
};

/** A homebrew entry's id ('hb-' + a Firestore auto-id; DOCS/homebrew/IDS_PLAN.md). Its name is only a label. */
export const isHomebrewId = (id: unknown): boolean => typeof id === 'string' && /^hb-/i.test(id.trim());

// Homebrew labels (id -> name), recorded whenever the app reads a campaign's custom docs (getCustomList, the
// homebrew sync, rule-builder lists), so `displayName(id)` shows the name and a deleted entry shows "Missing: <id>".
const labels = new Map<string, string>();
export const rememberLabels = (docs: { id?: unknown; name?: unknown }[]) => {
  for (const d of docs) if (isHomebrewId(d?.id) && typeof d.name === 'string') labels.set(String(d.id).trim().toLowerCase(), d.name);
};
export const forgetLabel = (id: string) => { labels.delete(String(id).trim().toLowerCase()); };

/** A Pokémon's shown name: nickname or species as stored, first letter capitalised (SYSTEM.md §4 card title). */
export const pokemonName = (p: { nickname?: string | null; name?: string | null }): string => {
  const n = (p.nickname || p.name || '').trim();
  return n.charAt(0).toUpperCase() + n.slice(1);
};
