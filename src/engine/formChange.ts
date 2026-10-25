// Form changes (Disguise, Ice Face, Gulp Missile, Battle Bond, Zero to Hero, homebrew forms) all run through here.
// The `change_form` rule action builds a FormChange; nothing in the engine switches forms by species name.
import { getPsForm, speciesWeight } from './pokedex';
import { toPsId } from './psMoves';
import { calcHp } from '../utils/pokemonUtils';
import { isOfficialSpecies } from './officialSpecies';


export interface FormChange {
  speciesId?: string;      // the new form's species id
  suffix?: string;         // or: the base form's species id + this suffix (e.g. '-busted'; see suffixedSpecies)
  stripSuffix?: string;    // or: the base form's species id without this suffix (Minior: '-meteor' -> its core)
  revert?: boolean;        // or: go back to the base form
  hpChange?: number;       // added to max and current HP (homebrew; a new base HP is handled by updateMaxHp)
  hpCostPercent?: number;  // % of max HP lost on changing (at least 1)
  stats?: Record<string, number>;
  types?: string[];
  spriteUrl?: string;
  ability?: string;        // the new form's ability id (PS formeChange isPermanent: Mega Evolution, Tera Shift...)
  weight?: number;         // the new form's weight in kg
  revertOn?: string;       // 'Faint', 'Switch Out' or 'Faint or Switch Out'
  moves?: Record<string, Record<string, any>>; // PS id of a known move -> the move it becomes (Iron Head -> Behemoth Blade)
  toggle?: boolean;        // already in that form: go back to the base form instead (Hunger Switch)
}

/**
 * The species id a form suffix gives (PokéAPI rows): the base id + the suffix when that is a row (cramorant-gulping)
 * or the base isn't official (homebrew); otherwise the suffix replaces the base's form segments, last first
 * (mimikyu-disguised -> mimikyu-busted, eiscue-ice -> eiscue-noice, mimikyu-totem-disguised -> mimikyu-totem-busted).
 */
export function suffixedSpecies(base: string, suffix: string): string {
  const appended = `${base}${suffix}`;
  if (isOfficialSpecies(appended) || !isOfficialSpecies(base)) return appended;
  for (let stem = base; stem.includes('-'); ) {
    stem = stem.slice(0, stem.lastIndexOf('-'));
    if (isOfficialSpecies(`${stem}${suffix}`)) return `${stem}${suffix}`;
  }
  return appended;
}

/**
 * Moves `c` into another form. The first change remembers the base form in `form_base`, so revertForm, the
 * revert_on triggers and the battle-start cleanup can restore it. Species, base stats, types and sprite come from
 * the prefetched `form_stats[species]` when there is one; explicit stats / types / sprite override them.
 * Weight follows the form (PS sim/pokemon.ts setSpecies: `this.weighthg = species.weighthg`): explicit, else the
 * prefetched form's, else PS's weight for the species id; a form PS doesn't know keeps the current weight.
 */
export function applyFormChange(c: any, fc: FormChange): boolean {
  if (fc.revert) return revertForm(c);
  const base = String(c.form_base?.species_id ?? c.species_id ?? '');
  const speciesId = fc.speciesId || (fc.suffix ? suffixedSpecies(base, fc.suffix)
    : fc.stripSuffix ? (base.endsWith(fc.stripSuffix) ? base.slice(0, -fc.stripSuffix.length) : base) : '');
  // PS hungerswitch.onResidual: Morpeko <-> Morpeko-Hangry
  if (fc.toggle && c.form_base && speciesId && String(c.species_id).toLowerCase() === speciesId.toLowerCase()) return revertForm(c);

  const oldHpBase = Number(c.base_stats?.hp) || 0;
  if (!c.form_base) {
    c.form_base = {
      species_id: c.species_id,
      base_stats: c.base_stats ? { ...c.base_stats } : null,
      stats: c.stats ? { ...c.stats } : null,
      types: [...(c.types || [])],
      sprite_url: c.sprite_url ?? null,
      weight: c.weight ?? null
    };
  }
  if (fc.revertOn) c.form_base.revert_on = fc.revertOn;

  if (speciesId) {
    c.species_id = speciesId;
    // The prefetched form (PokéAPI, or a homebrew species), each field falling back to PS's data for the battle-only
    // forms (Terapagos-Terastal...) when PokéAPI has none
    const api = c.form_stats?.[speciesId];
    const ps = getPsForm(speciesId);
    const baseStats = api?.base_stats ?? ps?.base_stats;
    const types = api?.types?.length ? api.types : ps?.types;
    if (baseStats || types) {
      if (baseStats) c.base_stats = { ...baseStats };
      c.types = [...(types || [])];
      if (api?.sprite_url) c.sprite_url = api.sprite_url;
      if (c.stats) c.stats = { ...c.base_stats };
    }
    const weight = fc.weight ?? (api?.weight || ps?.weight) ?? speciesWeight(speciesId);
    if (weight) c.weight = weight;
  } else if (fc.weight) {
    c.weight = fc.weight;
  }
  if (fc.ability) {
    if (c.form_base.ability_id === undefined) c.form_base.ability_id = c.ability_id ?? null;
    c.ability_id = fc.ability;
  }
  if (fc.stats) {
    c.base_stats = { ...(c.base_stats || {}), ...fc.stats };
    c.stats = { ...(c.stats || {}), ...fc.stats };
  }
  if (fc.types) c.types = [...fc.types];
  for (const [from, to] of Object.entries(fc.moves || {})) {
    const key = Object.keys(c.moves_details || {}).find(k => toPsId(k) === from);
    if (!key) continue;
    if (c.form_base.moves_details === undefined) c.form_base.moves_details = { ...c.moves_details };
    if (c.form_base.moveset === undefined && Array.isArray(c.moveset)) c.form_base.moveset = [...c.moveset];
    // keep the key style ('iron-head' -> 'behemoth-blade', 'Iron Head' -> 'Behemoth Blade') and the slot order
    const newKey = key === key.toLowerCase() && key.includes('-') ? String(to.name).toLowerCase().replace(/[^a-z0-9]+/g, '-') : String(to.name);
    c.moves_details = Object.fromEntries(Object.entries(c.moves_details).map(([k, m]: [string, any]) =>
      k === key ? [newKey, { ...m, ...to, pp: Math.min(m?.pp ?? Infinity, Number(to.pp) || 5) }] : [k, m]));
    if (Array.isArray(c.moveset)) c.moveset = c.moveset.map((m: any) => (typeof m === 'string' && toPsId(m) === from ? newKey : m));
  }
  if (fc.spriteUrl) c.sprite_url = fc.spriteUrl;
  // PS sim/pokemon.ts updateMaxHp (formeChange isPermanent: Power Construct, Tera Shift, Mega): a new base HP gives a new
  // max HP at the app's stat formula (31 IVs) and the damage taken is kept
  const newHpBase = Number(c.base_stats?.hp) || 0;
  if (oldHpBase && newHpBase && newHpBase !== oldHpBase && c.max_hp) {
    const newMax = c.max_hp + calcHp(newHpBase, c.level || 50) - calcHp(oldHpBase, c.level || 50);
    c.current_hp = c.current_hp <= 0 ? 0 : Math.max(1, newMax - (c.max_hp - c.current_hp));
    c.max_hp = newMax;
  }
  if (fc.hpChange) {
    c.max_hp = (c.max_hp || 0) + fc.hpChange;
    c.current_hp = Math.min(c.max_hp, (c.current_hp || 0) + fc.hpChange);
  }
  if (fc.hpCostPercent && fc.hpCostPercent > 0) {
    const cost = Math.max(1, Math.floor((c.max_hp || 0) * fc.hpCostPercent / 100));
    c.current_hp = Math.max(0, (c.current_hp || 0) - cost);
  }
  return true;
}

/** Restores the base form saved by applyFormChange. Returns false when `c` is already in its base form. */
export function revertForm(c: any): boolean {
  const base = c.form_base;
  if (!base) return false;
  c.species_id = base.species_id;
  if (base.base_stats) c.base_stats = { ...base.base_stats };
  if (base.stats) c.stats = { ...base.stats };
  else delete c.stats;
  c.types = [...(base.types || [])];
  if (base.sprite_url == null) delete c.sprite_url;
  else c.sprite_url = base.sprite_url;
  if (base.weight != null) c.weight = base.weight;
  if (base.ability_id !== undefined) c.ability_id = base.ability_id ?? '';
  if (base.moves_details) c.moves_details = { ...base.moves_details };
  if (base.moveset) c.moveset = [...base.moveset];
  delete c.form_base;
  return true;
}

/** Whether `c`'s current form reverts on `when` ('Faint' or 'Switch Out'). */
export const formRevertsOn = (c: any, when: 'Faint' | 'Switch Out'): boolean =>
  String(c?.form_base?.revert_on || '').includes(when);
