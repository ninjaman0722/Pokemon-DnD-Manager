import { useId } from 'react';
import { Typography } from '../../../components/atoms/Typography';
import { TypeBadge } from '../../../components/atoms/TypeBadge';
import { FormSection, FieldGroup, ToggleChip } from '../../../components/molecules/FormSection';
import { Input } from '../../../components/atoms/Input';
import { HomebrewWorkspace } from '../../../components/organisms/HomebrewWorkspace';
import { useHomebrewWorkspace } from '../../../hooks/useHomebrewWorkspace';
import { TypeEffectiveness } from '../../../engine/TypeDictionary';
import { useTypeOptions } from '../../../hooks/useTypeOptions';
import { useDynamicList } from '../../../hooks/useDynamicList';


const BLANK_TYPE = {
  id: 'new-type',
  name: 'New Type',
  color_hex: '#ffffff',
  weak_to: [] as string[],
  resistant_to: [] as string[],
  immune_to: [] as string[],
  strong_against: [] as string[],
  weak_against: [] as string[],
  no_effect_against: [] as string[],
  status_immunities: [] as string[]
};
type TypeDraft = typeof BLANK_TYPE;
type TypeList = Exclude<keyof TypeDraft, 'id' | 'name' | 'color_hex'>;

const DEFENSIVE: { field: TypeList; label: string }[] = [
  { field: 'weak_to', label: 'Weak to (takes 2× damage)' },
  { field: 'resistant_to', label: 'Resists (takes 0.5× damage)' },
  { field: 'immune_to', label: 'Immune to (takes no damage)' },
];
const OFFENSIVE: { field: TypeList; label: string }[] = [
  { field: 'strong_against', label: 'Super effective against (deals 2× damage)' },
  { field: 'weak_against', label: 'Not very effective against (deals 0.5× damage)' },
  { field: 'no_effect_against', label: 'No effect against (deals no damage)' },
];

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();

/** An official type as a draft: its defensive chart, and the offensive one read from every other type's chart. */
const officialType = (slug: string) => {
  const id = slug.toLowerCase();
  const own = TypeEffectiveness[id] || { weak_to: [], resistant_to: [], immune_to: [] };
  const against = (field: 'weak_to' | 'resistant_to' | 'immune_to') =>
    Object.entries(TypeEffectiveness).filter(([, rel]) => (rel[field] || []).includes(id)).map(([t]) => cap(t));
  return {
    id, name: cap(id), color_hex: BLANK_TYPE.color_hex,
    weak_to: own.weak_to.map(cap), resistant_to: own.resistant_to.map(cap), immune_to: own.immune_to.map(cap),
    strong_against: against('weak_to'), weak_against: against('resistant_to'), no_effect_against: against('immune_to'),
    status_immunities: own.status_immunities || []
  };
};

export default function TypeForge({ campaignId }: { campaignId: string }) {
  const ws = useHomebrewWorkspace<TypeDraft>({
    campaignId, kind: 'types', noun: 'type',
    blank: BLANK_TYPE, normalize: (raw: any) => ({ ...BLANK_TYPE, ...raw }), fromApi: officialType, offline: officialType,
    prepareSave: (d) => (d.name.trim() ? d : 'Type name cannot be empty.')
  });
  const { draft: type, setDraft } = ws;
  // Matchups can name any official or campaign type; immunities any status the rule builder offers (GAPS B2)
  const typeOptions = useTypeOptions(campaignId);
  const allTypes = [...typeOptions.official, ...typeOptions.custom];
  const statuses = [...new Set([...useDynamicList('status', campaignId), ...type.status_immunities].map(s => s.toLowerCase()))];
  const has = (field: TypeList, t: string) => type[field].some(x => x.toLowerCase() === t.toLowerCase());
  const toggle = (field: TypeList, t: string) =>
    setDraft({ ...type, [field]: has(field, t) ? type[field].filter(x => x.toLowerCase() !== t.toLowerCase()) : [...type[field], t] });

  const colorId = useId();
  // One picker per matchup list: a type is a TypeBadge when picked, plain text when not.
  const matchupGroup = ({ field, label }: { field: TypeList; label: string }) => (
    <FieldGroup key={field} title={label}>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {allTypes.map(t => {
          const on = has(field, t);
          return (
            <ToggleChip key={`${field}-${t}`} pressed={on} onClick={() => toggle(field, t)} aria-label={t}>
              {on ? <TypeBadge type={t} /> : t}
            </ToggleChip>
          );
        })}
      </div>
    </FieldGroup>
  );

  return (
    <HomebrewWorkspace
      title="Type Forge"
      subtitle="Invent new Pokémon Typings and define their combat matchups, or change an official type for this campaign."
      noun="type"
      ws={ws}
      blankId={BLANK_TYPE.id}
      baseIds={Object.keys(TypeEffectiveness)}
      customSubtitle={(t) => `Weak to ${(t.weak_to || []).length} types`}
      sidebarExtra={<>
        <FieldGroup title="Preview" description="Appears in the Bestiary and Move Forge dropdowns once saved.">
          <div className="flex justify-center py-6 bg-[var(--bg-panel)] rounded-control border border-[var(--border-subtle)]">
            <TypeBadge type={type.name || 'Type name'} color={type.color_hex} />
          </div>
        </FieldGroup>
        <FieldGroup title="Campaign scoped">
          <Typography component="p" className="text-meta text-[var(--text-subtle)]">
            This custom type is saved only to your current <strong>Campaign Database</strong>, so your homebrew doesn't bleed into other campaigns.
          </Typography>
        </FieldGroup>
      </>}
    >
      <FormSection title="Identity">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-4">
            <div>
              <Typography variant="label" className="mb-1 block">Type Name</Typography>
              <Input
                type="text"
                value={type.name}
                onChange={(e) => setDraft({ ...type, name: e.target.value })}
                className="capitalize font-semibold"
              />
            </div>

            <div>
              <label htmlFor={colorId} className="flex mb-1"><Typography variant="label">UI Color (Hex)</Typography></label>
              <div className="flex gap-2">
                <input
                  id={colorId}
                  type="color"
                  value={type.color_hex}
                  onChange={(e) => setDraft({ ...type, color_hex: e.target.value })}
                  className="size-11 shrink-0 rounded-control cursor-pointer bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1"
                />
                <Input
                  type="text"
                  aria-label="UI color hex value"
                  value={type.color_hex}
                  onChange={(e) => setDraft({ ...type, color_hex: e.target.value })}
                  className="flex-1 font-mono"
                />
              </div>
            </div>
          </div>

          <FieldGroup title="Status immunities" description="Pokémon of this type can never get these (like Fire can't be burned).">
            <div className="flex flex-wrap gap-2">
              {statuses.map(s => (
                <ToggleChip key={s} pressed={has('status_immunities', s)} onClick={() => toggle('status_immunities', s)} className="capitalize">
                  {s}
                </ToggleChip>
              ))}
            </div>
          </FieldGroup>
        </div>
      </FormSection>

      <FormSection title="Defensive profile" description={<>How <strong className="text-[var(--text-core)] capitalize">{type.name}</strong> takes damage from other types.</>}>
        <div className="space-y-4">
          {DEFENSIVE.map(g => matchupGroup(g))}
        </div>
      </FormSection>

      <FormSection title="Offensive profile" description={<>How <strong className="text-[var(--text-core)] capitalize">{type.name}</strong>-type moves deal damage to other types.</>}>
        <div className="space-y-4">
          {OFFENSIVE.map(g => matchupGroup(g))}
        </div>
      </FormSection>
    </HomebrewWorkspace>
  );
}
