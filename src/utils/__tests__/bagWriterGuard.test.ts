// Guard for DOCS/homebrew/BAG_MONEY.md: every change to a trainer's money or bag goes through the logged bag writer
// (firebase/bagLog.ts commitBagChange, used by hooks/useBagWriter), which writes the campaigns/{id}/bag_log entry in
// the same transaction. A direct write skips the log, and firestore.rules refuse it for players.
import { describe, it, expect, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const updateDoc = vi.fn(async (..._a: unknown[]) => {});
vi.mock('firebase/firestore', async (orig) => ({ ...(await orig<typeof import('firebase/firestore')>()), updateDoc: (...a: unknown[]) => updateDoc(...a), doc: vi.fn(() => ({})) }));
vi.mock('../../firebase/config', () => ({ db: {} }));

import { updateTrainer } from '../../firebase/db';

const SRC = join(__dirname, '..', '..');
const sources = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const p = join(dir, name);
  if (statSync(p).isDirectory()) return name === '__tests__' || name === '__stories__' ? [] : sources(p);
  return /\.(ts|tsx)$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name) ? [p] : [];
});
const files = sources(SRC).map((p) => ({ path: relative(SRC, p).replace(/\\/g, '/'), text: readFileSync(p, 'utf8') }));

/** The argument text of every `name(` call (to the matching parenthesis). */
const callArgs = (text: string, name: string): string[] => {
  const out: string[] = [];
  const re = new RegExp(`\\b${name}\\s*\\(`, 'g');
  for (const m of text.matchAll(re)) {
    let depth = 1, i = m.index! + m[0].length;
    const start = i;
    for (; i < text.length && depth > 0; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')') depth--;
    }
    out.push(text.slice(start, i - 1));
  }
  return out;
};

describe('money and bag writes go through the bag writer', () => {
  it('no updateTrainer call passes inventory or money', () => {
    const offenders = files.flatMap((f) => callArgs(f.text, 'updateTrainer')
      .filter((args) => /\b(inventory|money)\b/.test(args))
      .map((args) => `${f.path}: updateTrainer(${args.replace(/\s+/g, ' ').slice(0, 80)})`));
    expect(offenders).toEqual([]);
  });

  it('only the db layer, the bag writer and the id migration touch trainer docs with Firestore calls', () => {
    // the id migration (data_version 2/5) renames bag keys to ids; quantities and money are copied unchanged
    const allowed = ['firebase/bagLog.ts', 'firebase/db.ts', 'firebase/migrations/idsMigration.ts'];
    const trainerDoc = /\b(doc|collection)\(\s*db\s*,\s*['"]trainers['"]|\[\s*['"]trainers['"]\s*,/;
    expect(files.filter((f) => trainerDoc.test(f.text)).map((f) => f.path).filter((p) => !allowed.includes(p))).toEqual([]);
  });

  it('updateTrainer refuses money and inventory at run time (a variable can hide them from the scan)', async () => {
    updateDoc.mockClear();
    await expect(updateTrainer('t1', { inventory: {} } as never)).rejects.toThrow(/bag writer/);
    await expect(updateTrainer('t1', { money: 5 } as never)).rejects.toThrow(/bag writer/);
    expect(updateDoc).not.toHaveBeenCalled();
    await updateTrainer('t1', { active_party: [] } as never);
    expect(updateDoc).toHaveBeenCalledTimes(1);
  });
});
