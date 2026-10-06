// One source for the weather / terrain / room dropdowns: the engine's own names, then a campaign's
// custom environments of that kind. Values are what the engine looks up (lower-cased) in data/fields.ts.
import { WeatherMechanics, TerrainMechanics, RoomMechanics } from './data/fields';
import type { Rule } from './rules/RuleEvaluator';

type FieldKind = 'weather' | 'terrain' | 'room';

const REGISTRY: Record<FieldKind, Record<string, Rule[]>> = { weather: WeatherMechanics, terrain: TerrainMechanics, room: RoomMechanics };
const NONE: Record<FieldKind, string> = { weather: 'Clear', terrain: 'None', room: 'None' };

const titleCase = (s: string) => s.replace(/\b\w/g, c => c.toUpperCase());

// Sunny Day, Rain Dance... are only a counts_as rule (they share their base weather's rules): list only the base.
function isAlias(rules: Rule[]): boolean {
  const target = rules.flatMap(r => r.actions || []).find(a => a.id === 'counts_as')?.parameters?.weather;
  if (!target) return false;
  const rest = rules.filter(r => !r.actions?.some(a => a.id === 'counts_as'));
  return rest.length === 0 || JSON.stringify(rest) === JSON.stringify(WeatherMechanics[String(target).toLowerCase()]);
}

// Computed at import, before useHomebrewSync adds campaign entries to the registries.
const OFFICIAL: Record<FieldKind, string[]> = Object.fromEntries((Object.keys(REGISTRY) as FieldKind[]).map(kind => [
  kind,
  [NONE[kind], ...Object.entries(REGISTRY[kind]).filter(([key, rules]) => !key.includes('-') && !isAlias(rules)).map(([key]) => titleCase(key))]
])) as Record<FieldKind, string[]>;

/** Official options (the "none" value first) followed by the campaign's custom names of this kind, without duplicates. */
export function fieldOptions(kind: FieldKind, customNames: string[] = []): string[] {
  const seen = new Set(OFFICIAL[kind].map(n => n.toLowerCase()));
  return [...OFFICIAL[kind], ...customNames.filter(n => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()))];
}
