// "Used by" for a homebrew entry before it is deleted (IDS_PLAN phase 4, GAPS C2 fix 2).
// A homebrew id ('hb-' + a Firestore auto-id) is unique, so any stored string equal to it is a reference to it:
// a deep scan finds species abilities, learnsets, rule parameters, held items, movesets, bags and statuses alike.
import { isHomebrewId } from './slug';

const KIND_LABEL: Record<string, string> = {
  pokemon: 'species', items: 'item', moves: 'move', abilities: 'ability', types: 'type', conditions: 'status',
  environments: 'field effect', hazards: 'hazard', skills: 'trainer skill', side_conditions: 'side condition',
};

/** Whether `value` holds `id` anywhere (as a value or an object key). */
function mentions(value: unknown, id: string): boolean {
  if (typeof value === 'string') return value.trim().toLowerCase() === id;
  if (Array.isArray(value)) return value.some(v => mentions(v, id));
  if (value && typeof value === 'object') return Object.entries(value).some(([k, v]) => k.toLowerCase() === id || mentions(v, id));
  return false;
}

export interface ReferenceSources {
  /** the campaign's custom docs by kind (custom_<kind>) */
  custom: Record<string, any[]>;
  pokemon: any[];
  trainers: any[];
}

/** Everything in the campaign that refers to the homebrew entry `id` ("species Voltmouse", "Pokémon Sparky"). */
export function findReferences(id: string, sources: ReferenceSources): string[] {
  if (!isHomebrewId(id)) return []; // an override: deleting it brings the official entry back, nothing dangles
  const key = id.trim().toLowerCase();
  const out: string[] = [];
  for (const [kind, docs] of Object.entries(sources.custom)) {
    for (const d of docs || []) if (String(d?.id).toLowerCase() !== key && mentions(d, key)) out.push(`${KIND_LABEL[kind] ?? kind} ${d.name ?? d.id}`);
  }
  for (const p of sources.pokemon) if (mentions(p, key)) out.push(`Pokémon ${p.nickname || p.name || p.id}`);
  for (const t of sources.trainers) if (mentions(t, key)) out.push(`trainer ${t.name || t.id}`);
  return out;
}

/** The delete confirmation text: what uses the entry, and what happens to it. */
export function deleteMessage(noun: string, name: string, usedBy: string[]): string {
  if (!usedBy.length) return `Delete ${noun} "${name}"? This cannot be undone.`;
  const list = usedBy.slice(0, 12).map(u => `• ${u}`).join('\n') + (usedBy.length > 12 ? `\n…and ${usedBy.length - 12} more` : '');
  return `"${name}" is used by:\n${list}\n\nAfter deleting it, those references do nothing in battle and show as "Missing". Delete anyway?`;
}
