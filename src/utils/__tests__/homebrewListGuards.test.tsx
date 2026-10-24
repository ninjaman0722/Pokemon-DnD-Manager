// Guards for the homebrew UI audit (DOCS/homebrew/UI_AUDIT.md): every picker of a kind reads ONE source that
// includes the campaign's homebrew, and a picker never shows an id as its label (a homebrew id is 'hb-…').
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { render, screen } from '@testing-library/react';
import { TypeBadge } from '../../components/atoms/TypeBadge';
import { rememberLabels } from '../slug';
import { ITEM_GROUPS } from '../itemGroups';

const SRC = join(__dirname, '..', '..');
const sources = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const p = join(dir, name);
  if (statSync(p).isDirectory()) return name === '__tests__' || name === '__stories__' ? [] : sources(p);
  return /\.(ts|tsx)$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name) ? [p] : [];
});
const files = sources(SRC).map((p) => ({ path: relative(SRC, p).replace(/\\/g, '/'), text: readFileSync(p, 'utf8') }));

describe('one source per kind', () => {
  it('the 18 official types are listed only in hooks/useTypeOptions.ts (OFFICIAL_TYPES)', () => {
    // three official types in a row as string literals = a hand-written type list
    const typeArray = /['"]normal['"]\s*,\s*['"]fire['"]\s*,\s*['"]water['"]/i;
    const offenders = files.filter((f) => typeArray.test(f.text)).map((f) => f.path);
    expect(offenders).toEqual(['hooks/useTypeOptions.ts']);
  });

  it('item categories are offered only from utils/itemGroups.ts (ITEM_GROUPS), never as a hand-written option list', () => {
    // two option values (`value="…"` / `value: '…'`) that are item categories or old homebrew values = a second list
    const known = new Set([...ITEM_GROUPS.flatMap((g) => g.categories), 'held_item', 'berries', 'key-items']);
    const optionValue = /value\s*[:=]\s*\{?\s*['"]([\w-]+)['"]/g;
    const offenders = files.filter((f) => f.path !== 'utils/itemGroups.ts')
      .filter((f) => new Set([...f.text.matchAll(optionValue)].map((m) => m[1]).filter((v) => known.has(v))).size >= 2)
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  it('no picker says custom entries "automatically appear" (it must be true or not said)', () => {
    expect(files.filter((f) => /will automatically appear here/i.test(f.text)).map((f) => f.path)).toEqual([]);
  });
});

// Every fetch that can return homebrew must be given the campaign id, or it falls back to PokéAPI and never finds the
// campaign doc (UI_AUDIT #8: Edit Pokémon's move stuck on "Loading…"). The number is the campaign argument's index.
const CAMPAIGN_ARG: Record<string, number> = {
  fetchMoveData: 1, fetchAbilityData: 1, fetchItemData: 1, fetchPokemonLearnset: 1, fetchEvolutionOptions: 1,
  fetchEvolutionTree: 1, fetchPokemonData: 2, fetchFormData: 2, fetchMoveList: 1, fetchItemList: 1,
  fetchPokemonList: 1, fetchPokemonListWithIds: 1,
};
// Lists that load official ids only on purpose: the campaign's own come from a Firestore listener next to them.
const OFFICIAL_ONLY = ['hooks/useDynamicList.ts'];

/** The top-level argument count of each call to `name(` in `text` (skips declarations and imports). */
const callArgCounts = (text: string, name: string): number[] => {
  const counts: number[] = [];
  const re = new RegExp(`(?<![\\w.])${name}\\(`, 'g');
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const before = text.slice(Math.max(0, m.index - 30), m.index);
    if (/(const|function|async)\s*$/.test(before)) continue;
    let depth = 1, args = 0, sawArg = false;
    for (let i = m.index + m[0].length; i < text.length && depth > 0; i++) {
      const c = text[i];
      if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) depth--;
      else if (c === ',' && depth === 1) args++;
      if (depth === 1 && !/\s|,/.test(c)) sawArg = true;
    }
    counts.push(sawArg ? args + 1 : 0);
  }
  return counts;
};

describe('homebrew fetchers get the campaign', () => {
  it('every call of a fetcher that can return homebrew passes the campaign id', () => {
    const offenders = files.filter((f) => !OFFICIAL_ONLY.includes(f.path))
      .flatMap((f) => Object.entries(CAMPAIGN_ARG).flatMap(([name, idx]) =>
        callArgCounts(f.text, name).filter((n) => n <= idx).map(() => `${f.path}: ${name}`)));
    expect(offenders).toEqual([]);
  });
});

describe('ids are never shown as labels', () => {
  it('no <option> uses its value as its label (`value={x}>{x}<`): an id needs displayName', () => {
    const rawOption = /value=\{(\w+)\}>\{\1\}<\/option>/;
    expect(files.filter((f) => rawOption.test(f.text)).map((f) => f.path)).toEqual([]);
  });

  it("TypeBadge shows a homebrew type's name, not its id", () => {
    rememberLabels([{ id: 'hb-cosmic123', name: 'Cosmic' }]);
    render(<TypeBadge type="hb-cosmic123" />);
    expect(screen.getByTestId('type-badge').textContent).toBe('Cosmic');
  });
});
