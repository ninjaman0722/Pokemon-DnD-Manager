import { describe, it, expect, afterEach, vi } from 'vitest';
import { evaluateMathExpression } from '../formulaEvaluator';
import { evaluateFormula } from '../../engine/rules/RuleEvaluator';

// Regression for security audit finding formulaEvaluator/non-numeric-env-to-new-Function
// and lead rule-engine/dice-notation-uncapped-count.
// The non-HP stat formula, as a stored formula string
const STAT = 'floor((floor((2 * base + 31) * level / 100) + 5) * nature)';
const g = globalThis as Record<string, unknown>;

describe('formula evaluator input hardening', () => {
  afterEach(() => { delete g.$; });

  it('evaluates normal numeric input', () => {
    expect(evaluateMathExpression(STAT, { base: 100, level: 50, nature: 1 })).toBe(120);
  });

  it('accepts numeric strings stored in Firestore', () => {
    expect(evaluateMathExpression(STAT, { base: '100', level: '50', nature: 1 } as never)).toBe(120);
  });

  it('rejects non-numeric stored values instead of executing them', () => {
    expect(evaluateMathExpression(STAT, { base: 100, level: '($=7,50)', nature: 1 } as never)).toBe(0);
    expect(evaluateMathExpression(STAT, { base: '($=8,100)', level: 50, nature: 1 } as never)).toBe(0);
    expect(g.$).toBeUndefined();
  });

  it('never rolls stored dice notation, so a huge count cannot freeze the tab', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const start = performance.now();
    const result = evaluateFormula('100000000d1', {} as never);
    expect(performance.now() - start).toBeLessThan(100);
    expect(result).toBe(0);
    warn.mockRestore();
  });
});
