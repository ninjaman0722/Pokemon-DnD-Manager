/**
 * Safely parses and evaluates mathematical expression template strings.
 * Replaces named variables with values from a provided environment object.
 *
 * @param formula - The math formula string (e.g. "floor((2 * base + 31) * level / 100)")
 * @param env - A key-value dictionary containing numeric variable substitutions
 * @returns The evaluated result as a number
 */
export function evaluateMathExpression(formula: string, env: Record<string, number>): number {
  if (!formula) return 0;
  let parsed = String(formula).trim();

  // 1. Substitute variable names
  // Sort variables by length descending to prevent partial matches (e.g. replacing 'atk' inside 'satk')
  const sortedKeys = Object.keys(env).sort((a, b) => b.length - a.length);
  for (const key of sortedKeys) {
    // env values come from Firestore docs any owner can write with any type: only finite numbers may reach new Function
    const value = Number(env[key]);
    if (!Number.isFinite(value)) {
      console.error(`[FormulaEvaluator] Non-numeric value for "${key}" in formula "${formula}"`);
      return 0;
    }
    const regex = new RegExp(`\\b${key}\\b`, 'g');
    parsed = parsed.replace(regex, `(${value})`);
  }

  // 2. Map mathematical function tokens to JavaScript Math properties
  parsed = parsed.replace(/\bmin\b/gi, 'Math.min');
  parsed = parsed.replace(/\bmax\b/gi, 'Math.max');
  parsed = parsed.replace(/\babs\b/gi, 'Math.abs');
  parsed = parsed.replace(/\bfloor\b/gi, 'Math.floor');
  parsed = parsed.replace(/\bceil\b/gi, 'Math.ceil');
  parsed = parsed.replace(/\bround\b/gi, 'Math.round');
  parsed = parsed.replace(/\bpow\b/gi, 'Math.pow');

  // 3. Safe evaluation
  try {
    // Validate: only allowed math functions, numbers, operators, commas, parentheses, spaces
    const check = parsed.replace(/\b(Math\.min|Math\.max|Math\.abs|Math\.floor|Math\.ceil|Math\.round|Math\.pow)\b/g, '')
                        .replace(/[0-9.+\-*/(),\s]/g, '');
    if (check !== '') {
      console.error(`[FormulaEvaluator] Blocked unauthorized tokens in formula "${formula}" (unresolved: "${check}")`);
      return 0;
    }
    
    const result = new Function(`return (${parsed});`)();
    return typeof result === 'number' && !isNaN(result) ? result : 0;
  } catch (err) {
    console.error(`[FormulaEvaluator] Error evaluating formula "${formula}" (parsed: "${parsed}"):`, err);
    return 0;
  }
}
