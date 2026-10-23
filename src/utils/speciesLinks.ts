// Links between species rows (a form's base_species_id, a pre_evolution) must not loop: no self link, no A -> B -> A.

export type SpeciesLink = 'base_species_id' | 'pre_evolution';

/**
 * Why `id` may not link to `target` through `field`, or '' when it may. Follows `field` from the target through the
 * campaign's species docs; reaching `id` again means a loop. `id` is '' for a species not saved yet (nothing can
 * point at it, so only a self link by name is possible, and the picker lists ids).
 */
export function speciesLinkProblem(id: string, target: string, field: SpeciesLink, docs: { id: string; [k: string]: any }[]): string {
  if (!target || !id) return '';
  if (target === id) return field === 'base_species_id' ? "A species can't be a form of itself." : "A species can't evolve from itself.";
  const seen = new Set<string>();
  for (let cur: string | undefined = target; cur && !seen.has(cur); cur = docs.find(d => d.id === cur)?.[field] || undefined) {
    if (cur === id) return field === 'base_species_id' ? 'That species is already a form of this one, so this would loop.' : 'That species already evolves from this one, so this would loop.';
    seen.add(cur);
  }
  return '';
}
