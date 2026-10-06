// Form changes (Disguise, Ice Face, Gulp Missile, Battle Bond, Zero to Hero, homebrew forms) all run through here.
// The `change_form` rule action builds a FormChange; nothing in the engine switches forms by species name.

export interface FormChange {
  speciesId?: string;      // the new form's species id
  suffix?: string;         // or: the base form's species id + this suffix (e.g. '-busted')
  revert?: boolean;        // or: go back to the base form
  hpChange?: number;       // added to max and current HP (Power Construct)
  hpCostPercent?: number;  // % of max HP lost on changing (at least 1)
  stats?: Record<string, number>;
  types?: string[];
  spriteUrl?: string;
  revertOn?: string;       // 'Faint', 'Switch Out' or 'Faint or Switch Out'
}

/**
 * Moves `c` into another form. The first change remembers the base form in `form_base`, so revertForm, the
 * revert_on triggers and the battle-start cleanup can restore it. Species, base stats, types and sprite come from
 * the prefetched `form_stats[species]` when there is one; explicit stats / types / sprite override them.
 */
export function applyFormChange(c: any, fc: FormChange): boolean {
  if (fc.revert) return revertForm(c);
  const speciesId = fc.speciesId || (fc.suffix ? `${c.form_base?.species_id ?? c.species_id}${fc.suffix}` : '');

  if (!c.form_base) {
    c.form_base = {
      species_id: c.species_id,
      base_stats: c.base_stats ? { ...c.base_stats } : null,
      stats: c.stats ? { ...c.stats } : null,
      types: [...(c.types || [])],
      sprite_url: c.sprite_url ?? null
    };
  }
  if (fc.revertOn) c.form_base.revert_on = fc.revertOn;

  if (speciesId) {
    c.species_id = speciesId;
    const data = c.form_stats?.[speciesId];
    if (data) {
      c.base_stats = { ...data.base_stats };
      c.types = [...(data.types || [])];
      if (data.sprite_url) c.sprite_url = data.sprite_url;
      if (c.stats) c.stats = { ...c.base_stats };
    }
  }
  if (fc.stats) {
    c.base_stats = { ...(c.base_stats || {}), ...fc.stats };
    c.stats = { ...(c.stats || {}), ...fc.stats };
  }
  if (fc.types) c.types = [...fc.types];
  if (fc.spriteUrl) c.sprite_url = fc.spriteUrl;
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
  delete c.form_base;
  return true;
}

/** Whether `c`'s current form reverts on `when` ('Faint' or 'Switch Out'). */
export const formRevertsOn = (c: any, when: 'Faint' | 'Switch Out'): boolean =>
  String(c?.form_base?.revert_on || '').includes(when);
