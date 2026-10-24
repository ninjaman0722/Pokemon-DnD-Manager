// Guards for the homebrew UI audit (DOCS/homebrew/UI_AUDIT.md): every picker of a kind reads ONE source that
// includes the campaign's homebrew, and a picker never shows an id as its label (a homebrew id is 'hb-…').
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { render, screen } from '@testing-library/react';
import { TypeBadge } from '../../components/atoms/TypeBadge';
import { rememberLabels } from '../slug';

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

  it('no picker says custom entries "automatically appear" (it must be true or not said)', () => {
    expect(files.filter((f) => /will automatically appear here/i.test(f.text)).map((f) => f.path)).toEqual([]);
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
