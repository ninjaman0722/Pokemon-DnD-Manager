#!/usr/bin/env node
// Design-token ratchet (proposal, not wired in). Copy to scripts/check-design-tokens.mjs and add to `npm run lint`.
// Fails when a .tsx file outside src/components/atoms gains ad-hoc shadow / radius / accent-border / gradient /
// arbitrary text size / tracking / blur classes beyond its baseline count. `--update` rewrites the baseline.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.env.DESIGN_ROOT || path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(ROOT, 'src');
const BASELINE = process.env.DESIGN_BASELINE || path.join(ROOT, 'scripts', 'design-tokens-baseline.json');
const PATTERN = /\b(?:shadow-(?:sm|md|lg|xl|2xl|inner|\[)|rounded-(?:sm|md|lg|xl|2xl|3xl|\[)|border-[tblr]-[2-8]\b|bg-gradient-to-|text-\[\d+px\]|tracking-(?:wide|wider|widest)\b|backdrop-blur)/g;
const skip = (p) => p.includes(`${path.sep}components${path.sep}atoms${path.sep}`) || /__tests__|__stories__|\.stories\.tsx$|\.test\.tsx$/.test(p);

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
  const p = path.join(dir, d.name);
  return d.isDirectory() ? walk(p) : p.endsWith('.tsx') && !skip(p) ? [p] : [];
});

const counts = {};
const hits = {};
for (const file of walk(SRC)) {
  const rel = path.relative(ROOT, file);
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
    const m = line.match(PATTERN);
    if (m) { counts[rel] = (counts[rel] || 0) + m.length; (hits[rel] ||= []).push(`${rel}:${i + 1}  ${m.join(' ')}`); }
  });
}

if (process.argv.includes('--update')) {
  fs.writeFileSync(BASELINE, JSON.stringify(counts, null, 2) + '\n');
  console.log(`design-tokens: baseline written (${Object.values(counts).reduce((a, b) => a + b, 0)} hits in ${Object.keys(counts).length} files)`);
  process.exit(0);
}

const base = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')) : {};
const worse = Object.entries(counts).filter(([f, n]) => n > (base[f] || 0));
if (worse.length) {
  console.error('design-tokens: ad-hoc geometry classes outside atoms grew. Use Card/Tag/TypeBadge/rounded-card/rounded-control/shadow-pop instead:');
  for (const [f, n] of worse) { console.error(`  ${f}: ${base[f] || 0} -> ${n}`); hits[f].forEach((h) => console.error(`    ${h}`)); }
  process.exit(1);
}
const total = Object.values(counts).reduce((a, b) => a + b, 0);
const baseTotal = Object.values(base).reduce((a, b) => a + b, 0);
console.log(`design-tokens: ok (${total} hits, baseline ${baseTotal}${total < baseTotal ? ' — run with --update to lock in the improvement' : ''})`);
