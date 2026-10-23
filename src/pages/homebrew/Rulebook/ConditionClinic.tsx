import { useId } from 'react';
import DynamicRuleBuilder from '../../../components/organisms/DynamicRuleBuilder';
import { HomebrewWorkspace } from '../../../components/organisms/HomebrewWorkspace';
import { StatusDurationFields } from '../../../components/molecules/StatusDurationFields';
import { FormSection, FieldGroup } from '../../../components/molecules/FormSection';
import { Typography } from '../../../components/atoms/Typography';
import { Input } from '../../../components/atoms/Input';
import { Textarea } from '../../../components/atoms/Textarea';
import { Checkbox } from '../../../components/atoms/Checkbox';
import { StatusTag } from '../../../components/atoms/StatusTag';
import { useHomebrewWorkspace } from '../../../hooks/useHomebrewWorkspace';
import { StatusMechanics, StatusDurations, type StatusDuration } from '../../../engine/data/statuses';
import { statusId, isVolatileStatus } from '../../../engine/rules/ruleHelpers';
import { slugify } from '../../../utils/slug';

const BLANK_CONDITION = {
  id: 'new-custom-condition',
  name: 'New Custom Condition',
  color_hex: '#ef4444',
  abbreviation: 'CST',
  is_volatile: false, // Volatile clears on switch out (like confusion)
  cure_condition: 'DC 15 Medicine Check or Full Heal',
  description: '',
  catch_dc_modifier: -2,
  duration: undefined as StatusDuration | undefined,
  triggers: [] as any[]
};
type ConditionDraft = typeof BLANK_CONDITION;

const BASE_IDS = Object.keys(StatusMechanics);

const normalizeCondition = (raw: any): ConditionDraft => ({ ...BLANK_CONDITION, ...raw, triggers: raw.triggers || [], duration: raw.duration || undefined });

/** An official condition as a draft: its rules and its PS length (StatusDurations). */
const officialCondition = (slug: string) => ({
  id: slugify(slug),
  name: slug,
  abbreviation: slug.slice(0, 3).toUpperCase(),
  is_volatile: isVolatileStatus(slug),
  // The official pill colour, cure and catch effect stay unless the DM sets them (a copy adds no catch DC change)
  color_hex: '',
  cure_condition: '',
  catch_dc_modifier: 0,
  description: 'Official condition loaded from the engine data.',
  triggers: StatusMechanics[slug] || [],
  duration: StatusDurations[statusId(slug)]
});

export default function ConditionClinic({ campaignId }: { campaignId: string }) {
  const ws = useHomebrewWorkspace<ConditionDraft>({
    campaignId, kind: 'conditions', noun: 'condition',
    blank: BLANK_CONDITION, normalize: normalizeCondition, fromApi: officialCondition, offline: officialCondition,
    prepareSave: (d) => {
      if (!d.name.trim()) return 'Condition name cannot be empty.';
      const { duration, ...rest } = d;
      return duration ? { ...rest, duration } : rest;
    }
  });
  const { draft: condition, setDraft: setCondition } = ws;
  const colorId = useId();

  return (
    <HomebrewWorkspace
      title="Condition Clinic"
      subtitle="Invent custom status afflictions, or start from an official one (burn, confusion...) and change it for this campaign."
      noun="condition"
      ws={ws}
      blankId={BLANK_CONDITION.id}
      baseIds={BASE_IDS}
      customSubtitle={(c) => (c.is_volatile ? 'Volatile' : 'Major')}
      sidebarExtra={<>
        <FieldGroup title="Preview">
          <div className="flex justify-center items-center gap-3 p-4 bg-[var(--bg-panel)] rounded-control border border-[var(--border-subtle)]">
            <StatusTag status={condition.name || 'Status'} abbreviation={condition.abbreviation} color={condition.color_hex} />
            <Typography component="span" className="text-card text-[var(--text-core)] capitalize">{condition.name || 'Status Name'}</Typography>
          </div>
        </FieldGroup>
        <FieldGroup title="Engine injection">
          <Typography component="p" className="text-meta text-[var(--text-subtle)]">
            A saved condition with an official name (e.g. a copy of "confusion") replaces the official rules and length in this campaign only.
          </Typography>
        </FieldGroup>
      </>}
    >
      <FormSection title="Identity">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <Typography variant="label" className="mb-1 block">Status Name</Typography>
            <Input
              type="text"
              value={condition.name}
              onChange={(e) => setCondition({ ...condition, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
              className="capitalize font-semibold"
              placeholder="e.g., Bleed, Frightened"
            />
          </div>
          <div className="flex gap-4">
            <div className="flex-1">
              <Typography variant="label" className="mb-1 block">Abbreviation (3 Letters)</Typography>
              <Input
                type="text"
                slotProps={{ htmlInput: { maxLength: 3 } }}
                value={condition.abbreviation}
                onChange={(e) => setCondition({ ...condition, abbreviation: e.target.value.toUpperCase() })}
                className="font-semibold uppercase"
              />
            </div>
            <div>
              <label htmlFor={colorId} className="flex mb-1"><Typography variant="label">Badge Color</Typography></label>
              <input
                id={colorId}
                type="color"
                value={condition.color_hex || '#808080'}
                onChange={(e) => setCondition({ ...condition, color_hex: e.target.value })}
                className="size-11 rounded-control cursor-pointer bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1"
              />
            </div>
          </div>
        </div>

        <div className="mb-4">
          <Typography variant="label" className="mb-1 block">Status Description</Typography>
          <Textarea
            value={condition.description}
            onChange={(e) => setCondition({ ...condition, description: e.target.value })}
            rows={2}
            placeholder="e.g., The target is bleeding and loses 1/16 of its max HP at the end of each turn."
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <Typography variant="label" className="mb-1 block">Cure Requirement</Typography>
            <Input
              type="text"
              value={condition.cure_condition}
              onChange={(e) => setCondition({ ...condition, cure_condition: e.target.value })}
              placeholder="e.g., DC 15 Medicine Check or Full Heal"
            />
            <Typography component="p" className="mt-1 text-meta text-[var(--text-subtle)]">Shown on the condition's card in the Compendium, as the official cures are.</Typography>
          </div>
          <div>
            <Typography variant="label" className="mb-1 block">Catch DC Modifier</Typography>
            <Input
              type="number"
              value={Math.abs(condition.catch_dc_modifier)}
              onChange={(e) => setCondition({ ...condition, catch_dc_modifier: -(parseInt(e.target.value) || 0) })}
              className="w-full tabular-nums"
            />
            <Typography component="p" className="mt-1 text-meta text-[var(--text-subtle)]">How much this condition lowers a Pokémon's Catch DC in the catch assistant (on top of an official status's catch bonus).</Typography>
          </div>
        </div>

        <label className="flex items-start gap-1 cursor-pointer">
          <Checkbox checked={condition.is_volatile} onChange={(e) => setCondition({ ...condition, is_volatile: e.target.checked })} inputProps={{ 'aria-label': 'Volatile condition' }} />
          <div className="pt-2.5">
            <Typography component="span" className="block text-body font-semibold text-[var(--text-core)]">Volatile condition</Typography>
            <Typography component="span" className="block text-meta text-[var(--text-subtle)]">Cures itself when the Pokémon switches out or combat ends (Confusion, Flinch, Infatuation).</Typography>
          </div>
        </label>
      </FormSection>

      <FormSection title="Duration" description="How long it lasts and what ends it (the same data the official statuses use).">
        <StatusDurationFields value={condition.duration} onChange={(duration) => setCondition({ ...condition, duration })} />
      </FormSection>

      <FormSection title="Status mechanics" description="What this affliction does to the host.">
        <DynamicRuleBuilder owner={'status'}
          campaignId={campaignId}
          rules={condition.triggers}
          onChange={(newRules: any[]) => setCondition({ ...condition, triggers: newRules })}
        />
      </FormSection>
    </HomebrewWorkspace>
  );
}
