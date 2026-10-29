// The campaign roster (DOCS/encounters/DESIGN.md §1, TARGET Decisions 21-22): every species grouped by evolution
// line, for setting the campaign's Team and Wild bans in bulk. It writes the same `blacklist.pokemon.<id>` entries
// the Compendium drawer toggles (utils/policy.ts), so the two always agree. A ban hides a species from a list; it
// never removes it (DM pickers have "Show hidden").
import LINES from '../engine/data/speciesLines.json';
import SPECIES from '../engine/data/pokeapiSpecies.json';
import { banOf, type BanRule } from './policy';
import { displayName } from './slug';

type LineRow = [chain: number, fromDex: number, gen: number, flags: number, dexes: string[]];
const LINE_ROWS = LINES.species as unknown as Record<string, LineRow>;
const BATTLE_FORMS = new Set(LINES.battleForms);

/** The regional Pokédexes the roster filters by (keys written by scripts/build-species-lines.mjs). */
export const REGIONAL_DEXES: { id: string; label: string }[] = [
  { id: 'kanto', label: 'Kanto' }, { id: 'johto', label: 'Johto' }, { id: 'hoenn', label: 'Hoenn' },
  { id: 'sinnoh', label: 'Sinnoh' }, { id: 'unova', label: 'Unova' }, { id: 'kalos', label: 'Kalos' },
  { id: 'alola', label: 'Alola' }, { id: 'galar', label: 'Galar' }, { id: 'isle-of-armor', label: 'Isle of Armor' },
  { id: 'crown-tundra', label: 'Crown Tundra' }, { id: 'hisui', label: 'Hisui' }, { id: 'paldea', label: 'Paldea' },
  { id: 'kitakami', label: 'Kitakami' }, { id: 'blueberry', label: 'Blueberry' },
];
export const GENERATIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export interface RosterSpecies {
  id: string;
  label: string;
  /** PokéAPI pokemon number (the sprite file); undefined for homebrew */
  pokemonId?: number;
  dex?: number;
  gen?: number;
  legendary: boolean;
  mythical: boolean;
  dexes: string[];
  types: string[];
  /** Megas, Primal, Gigantamax and other battle-only forms */
  battleForm: boolean;
  /** A form of another species in this line (Alolan Raichu, Mega Charizard X) */
  form: boolean;
  custom: boolean;
}
export interface RosterLine { id: string; label: string; species: RosterSpecies[] }

/** A homebrew species doc, as far as the roster reads it. */
export interface RosterCustomDoc { id: string; name?: string; types?: string[]; base_species_id?: string | null; pre_evolution?: string | null }

/**
 * Every species and form in lines: official ones by PokéAPI evolution chain (base species by stage, then their
 * forms), homebrew ones in the line of their base_species_id or pre-evolution (followed through other homebrew),
 * else in a line of their own. Lines are ordered by their lowest National Dex number, homebrew-only lines last.
 */
export function buildRoster(customDocs: RosterCustomDoc[] = []): RosterLine[] {
  const rows = SPECIES.pokemon as unknown as [string, number, number, string[]][];
  const slugOfDex = new Map<number, string>();
  for (const [slug, pid, dex] of rows) if (pid === dex) slugOfDex.set(dex, slug);

  const lineOfDex = (dex: number) => `chain-${LINE_ROWS[dex]?.[0] ?? `dex-${dex}`}`;
  const stage = (dex: number): number => { let n = 0, d = dex; while (LINE_ROWS[d]?.[1] && n < 9) { d = LINE_ROWS[d][1]; n++; } return n; };

  const lines = new Map<string, { order: number; species: (RosterSpecies & { sort: number })[] }>();
  const add = (lineId: string, order: number, s: RosterSpecies & { sort: number }) => {
    const line = lines.get(lineId) || { order, species: [] };
    line.order = Math.min(line.order, order);
    line.species.push(s);
    lines.set(lineId, line);
  };
  const lineOfSpecies = new Map<string, string>();

  for (const [slug, pid, dex, types] of rows) {
    const row = LINE_ROWS[dex];
    const lineId = lineOfDex(dex);
    const form = pid !== dex;
    lineOfSpecies.set(slug, lineId);
    add(lineId, dex, {
      id: slug, label: displayName(slug), pokemonId: pid, dex, gen: row?.[2], legendary: !!(row && row[3] & 1),
      mythical: !!(row && row[3] & 2), dexes: row?.[4] || [], types, battleForm: form && BATTLE_FORMS.has(slug), form,
      custom: false, sort: stage(dex) * 1e6 + dex * 10 + (form ? 1 : 0) + (form ? pid / 1e6 : 0),
    });
  }

  // homebrew: follow base_species_id / pre_evolution until an official species (or a loop / dead end)
  const byId = new Map(customDocs.map(d => [d.id, d]));
  const anchorOf = (doc: RosterCustomDoc): string => {
    let cur: RosterCustomDoc | undefined = doc;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      const next = cur.base_species_id || cur.pre_evolution;
      if (!next) return cur.id;
      if (lineOfSpecies.has(next)) return next;
      cur = byId.get(next);
      if (!cur) return next;
    }
    return doc.id;
  };
  customDocs.forEach((doc, i) => {
    const anchor = anchorOf(doc);
    const official = lineOfSpecies.get(anchor);
    add(official || `hb-line-${anchor}`, official ? lines.get(official)!.order : 1e5 + i, {
      id: doc.id, label: doc.name || displayName(doc.id), legendary: false, mythical: false, dexes: [], types: doc.types || [],
      battleForm: false, form: !!doc.base_species_id, custom: true, sort: 9e8 + i,
    });
  });

  return [...lines.entries()]
    .sort((a, b) => a[1].order - b[1].order)
    .map(([id, line]) => {
      const species = line.species.sort((a, b) => a.sort - b.sort).map(({ sort: _sort, ...s }) => s);
      return { id, label: species.filter(s => !s.form).map(s => s.label).join(' → ') || species[0].label, species };
    });
}

export type RosterGroup =
  | { kind: 'all' }
  | { kind: 'gen'; gen: number }
  | { kind: 'dex'; dex: string }
  | { kind: 'type'; type: string }
  | { kind: 'legendary' }
  | { kind: 'battle' };

/** Whether a species is in a bulk-action group. Homebrew has no generation or regional dex. */
export function inGroup(s: RosterSpecies, g: RosterGroup): boolean {
  switch (g.kind) {
    case 'all': return true;
    case 'gen': return s.gen === g.gen;
    case 'dex': return s.dexes.includes(g.dex);
    case 'type': return s.types.some(t => t.toLowerCase() === g.type.toLowerCase());
    case 'legendary': return s.legendary || s.mythical;
    case 'battle': return s.battleForm;
  }
}

/** The species and forms in every one of the groups ("Generation 1" and "legendaries and mythicals"). */
export const groupMembers = (lines: RosterLine[], ...groups: RosterGroup[]): string[] =>
  lines.flatMap(l => l.species.filter(s => groups.every(g => inGroup(s, g))).map(s => s.id));

/** What a bulk action or toggle sets: `true` = allowed (shown), `false` = hidden; leave one out to keep it. */
export interface RosterChange { team?: boolean; wild?: boolean }

/** The `blacklist.pokemon.<id>` values to write for a change to some species (unchanged ones left out). */
export function banWrites(blacklist: unknown, ids: string[], change: RosterChange): Record<string, BanRule> {
  const out: Record<string, BanRule> = {};
  for (const id of ids) {
    const was = banOf(blacklist, 'pokemon', id);
    const next: BanRule = {
      teamBlocked: change.team === undefined ? was.teamBlocked : !change.team,
      wildBlocked: change.wild === undefined ? was.wildBlocked : !change.wild,
    };
    if (next.teamBlocked !== was.teamBlocked || next.wildBlocked !== was.wildBlocked) out[id] = next;
  }
  return out;
}

/** A toggle's state over some species: all allowed, none, or some. */
export function allowedState(blacklist: unknown, ids: string[], side: 'team' | 'wild'): 'on' | 'off' | 'some' {
  const allowed = ids.filter(id => !banOf(blacklist, 'pokemon', id)[side === 'team' ? 'teamBlocked' : 'wildBlocked']).length;
  return allowed === ids.length ? 'on' : allowed === 0 ? 'off' : 'some';
}

/** Lines with a species whose label matches the search (case and punctuation folded). */
export function searchRoster(lines: RosterLine[], query: string): RosterLine[] {
  const fold = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const q = fold(query);
  if (!q) return lines;
  return lines.filter(l => l.species.some(s => fold(s.label).includes(q) || fold(s.id).includes(q)));
}
