// Which forms a combatant can turn into during a battle, so the DM battle page can prefetch their data (form_stats)
// before a change_form rule or a transformation needs it (formChange.ts applyFormChange reads form_stats[form]).
import { getAbilityTriggers, getItemTriggers } from './rules/triggers';
import { moveOwnRules } from './data/MoveMechanics';
import { statusRules } from './rules/ruleHelpers';
import { transformationsOf } from './transformations';
import { getPsForm } from './pokedex';
import { psMoveDetails } from './psMoves';
import { suffixedSpecies } from './formChange';

const actionsOf = (rules: any[]): any[] => (rules || []).flatMap((r: any) => r?.actions || []);
const movesOf = (c: any): any[] => Object.values(c?.moves_details || {});

/** Every rule that can act on `c`: its ability, held item and moves, and the given statuses (official or campaign). */
const rulesFor = (c: any, statuses: string[]) => [
  ...getAbilityTriggers(c),
  ...getItemTriggers(c),
  ...movesOf(c).flatMap(moveOwnRules),
  ...statuses.flatMap(statusRules)
];

/**
 * The statuses that can reach a Pokémon in this battle: the ones it has, and every status named by an apply_status in
 * any combatant's ability, item or move rules (a foe's move can give it a status whose rule changes its form).
 */
export function statusesInPlay(combatants: any[]): string[] {
  const names = new Set<string>();
  for (const c of combatants) {
    for (const s of c?.status_conditions || []) if (s?.type) names.add(String(s.type));
    for (const a of actionsOf(rulesFor(c, []))) if (a.id === 'apply_status' && a.parameters?.status_name) names.add(String(a.parameters.status_name));
  }
  return [...names];
}

/** The form a special transformation goes into, by name (PokéAPI's form name for an official one). */
const transformForm = (into: string) => getPsForm(into)?.name.toLowerCase() || into;

/**
 * Every form `c` can move into: a change_form (an explicit species, or base species + suffix) in its ability, item,
 * move or status rules, and its special transformations (Ogerpon's Tera forms have no PokéAPI entry, so none).
 */
export function formChangeTargets(c: any, statuses: string[] = statusesInPlay([c])): string[] {
  const base = String(c?.form_base?.species_id || c?.species_id || '').toLowerCase().trim();
  const forms = actionsOf(rulesFor(c, statuses))
    .filter((a: any) => a.id === 'change_form')
    .map((a: any) => {
      const p = a.parameters || {};
      const strip = String(p.strip_suffix || '').toLowerCase();
      return String(p.species_id || (p.form_suffix ? suffixedSpecies(base, String(p.form_suffix).toLowerCase())
        : strip && base.endsWith(strip) ? base.slice(0, -strip.length) : '')).toLowerCase().trim();
    })
    .filter((form: string) => form && form !== base);
  const transforms = transformationsOf(c).map(t => transformForm(t.into)).filter(f => !f.endsWith('-tera'));
  return [...new Set([...forms, ...transforms])];
}

/** The moves a transformation into `form` swaps in (Crowned Zacian's Behemoth Blade). */
export const formSwapMoves = (c: any, form: string): string[] => transformationsOf(c)
  .filter(t => transformForm(t.into) === form)
  .flatMap(t => Object.values(t.moves || {}).map(to => psMoveDetails(to as string).name));
