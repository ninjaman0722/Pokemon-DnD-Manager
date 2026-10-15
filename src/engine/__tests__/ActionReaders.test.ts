import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ACTIONS } from '../rules/RuleDictionary';
import { ENGINE_PROPERTY_ACTIONS } from '../CombatantProperties';
import { ACTION_HANDLERS } from '../rules/RuleEvaluator';

// Every action the homebrew builder offers must be read somewhere (CLEANUP_PLAN 1.2): an id that only appears in its
// own dictionary entry or in an identity map does nothing for the DM who picks it.
const SRC = join(process.cwd(), 'src');

const sourceFiles = (dir: string): string[] => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
  return /\.tsx?$/.test(name) && !/\.(test|stories)\./.test(name) ? [path] : [];
});

/** Drops `const <name> ... = [ ... ];` / `{ ... };` blocks (definitions and identity maps are not readers). */
const withoutBlock = (text: string, name: string) => {
  const start = text.indexOf(name);
  if (start < 0) return text;
  const ends = [text.indexOf('\n}', start), text.indexOf('\n]', start)].filter(i => i >= 0);
  return text.slice(0, start) + text.slice(Math.min(...ends));
};

describe('RuleDictionary actions all have a reader', () => {
  it('no ACTIONS id is offered that the engine never reads', () => {
    const texts = sourceFiles(SRC).map(path => {
      let text = readFileSync(path, 'utf8');
      if (path.endsWith('RuleDictionary.ts')) text = withoutBlock(text, 'export const ACTIONS');
      if (path.endsWith('CombatantProperties.ts')) {
        text = withoutBlock(withoutBlock(text, 'export const ENGINE_PROPERTY_ACTIONS'), 'ACTION_TO_PROPERTY_MAP');
      }
      // Identity maps and labels that mirror the dictionary
      if (/(utils[\\/]abilityProperties|DynamicRuleBuilder|schema[\\/]index)\.tsx?$/.test(path)) return '';
      return text;
    });
    const ids = [...new Set([...ACTIONS, ...ENGINE_PROPERTY_ACTIONS].map((a: any) => a.id))];
    // An action handler (rules/actions/<kind>.ts, keyed by id) reads its action
    const unread = ids.filter(id => !(id in ACTION_HANDLERS) && !texts.some(t => new RegExp(`['"\`]${id}['"\`]`).test(t)));
    expect(unread).toEqual([]);
  });

  it('every action handler is offered by the homebrew builder (RuleDictionary ACTIONS)', () => {
    const offered = new Set(ACTIONS.map((a: any) => a.id));
    expect(Object.keys(ACTION_HANDLERS).filter(id => !offered.has(id))).toEqual([]);
  });
});
