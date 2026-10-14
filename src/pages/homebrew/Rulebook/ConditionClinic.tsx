import { Syringe, Zap, AlertTriangle, Timer } from 'lucide-react';
import DynamicRuleBuilder from '../../../components/organisms/DynamicRuleBuilder';
import { HomebrewWorkspace } from '../../../components/organisms/HomebrewWorkspace';
import { StatusDurationFields } from '../../../components/molecules/StatusDurationFields';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Input } from '../../../components/atoms/Input';
import { Textarea } from '../../../components/atoms/Textarea';
import { Checkbox } from '../../../components/atoms/Checkbox';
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

  return (
    <HomebrewWorkspace
      title={<><Syringe size={28} className="text-[var(--color-hp-low)]" /> Condition Clinic</>}
      subtitle="Invent custom status afflictions, or start from an official one (burn, confusion...) and change it for this campaign."
      noun="condition"
      ws={ws}
      blankId={BLANK_CONDITION.id}
      baseIds={BASE_IDS}
      customSubtitle={(c) => (c.is_volatile ? 'Volatile' : 'Major')}
      sidebarExtra={<>
        <Card variant="surface" padding="md" elevation={1}>
          <Typography variant="h4" className="mb-4">VTT Preview</Typography>
          <div className="flex justify-center items-center gap-3 py-6 bg-black/40 rounded-lg border-2 border-[var(--border-subtle)] shadow-inner">
            <Typography variant="caption" className="px-3 py-1 rounded text-xs font-black uppercase tracking-widest border border-white/20 block text-white"
              style={{ backgroundColor: condition.color_hex }}>
              {condition.abbreviation || 'CST'}
            </Typography>
            <Typography variant="h4" className="capitalize">{condition.name || 'Status Name'}</Typography>
          </div>
        </Card>
        <Card variant="surface" padding="md" className="border-l-4 border-l-[var(--color-hp-med)]" elevation={1}>
          <Typography variant="h4" className="text-[var(--color-hp-med)] flex items-center gap-2 mb-2">
            <AlertTriangle size={16} />
            Engine Injection
          </Typography>
          <Typography variant="caption" color="subtle" className="block">
            A saved condition with an official name (e.g. a copy of "confusion") replaces the official rules and length in this campaign only.
          </Typography>
        </Card>
      </>}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div>
          <Typography variant="label" className="mb-1 block">Status Name</Typography>
          <Input
            type="text"
            value={condition.name}
            onChange={(e) => setCondition({ ...condition, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
            className="capitalize font-bold"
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
              className="font-mono font-bold uppercase"
            />
          </div>
          <div>
            <Typography variant="label" className="mb-1 block">Badge Color</Typography>
            <input
              type="color"
              aria-label="Badge color"
              value={condition.color_hex}
              onChange={(e) => setCondition({ ...condition, color_hex: e.target.value })}
              className="w-12 h-12 rounded cursor-pointer bg-[var(--bg-surface)] border-2 border-[var(--border-subtle)] p-1 shadow-inner"
            />
          </div>
        </div>
      </div>

      <div className="mb-6">
        <Typography variant="label" className="mb-1 block">Status Description</Typography>
        <Textarea
          value={condition.description}
          onChange={(e) => setCondition({ ...condition, description: e.target.value })}
          rows={2}
          placeholder="e.g., The target is bleeding and loses 1/16 of its max HP at the end of each turn."
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div>
          <Typography variant="label" className="mb-1 block">Cure Requirement</Typography>
          <Input
            type="text"
            value={condition.cure_condition}
            onChange={(e) => setCondition({ ...condition, cure_condition: e.target.value })}
            placeholder="e.g., DC 15 Medicine Check or Full Heal"
          />
          <Typography variant="caption" color="subtle" className="mt-1 block">Visible to the DM as a reminder for how to clear the status.</Typography>
        </div>
        <div>
          <Typography variant="label" className="mb-1 block">Catch DC Modifier</Typography>
          <Input
            type="number"
            value={Math.abs(condition.catch_dc_modifier)}
            onChange={(e) => setCondition({ ...condition, catch_dc_modifier: -(parseInt(e.target.value) || 0) })}
            className="w-full"
          />
          <Typography variant="caption" color="subtle" className="mt-1 block">How much this condition lowers a Pokémon's Catch DC (e.g., Sleep is -5).</Typography>
        </div>
      </div>

      <label className="flex items-start gap-2 mb-8 cursor-pointer">
        <Checkbox checked={condition.is_volatile} onChange={(e) => setCondition({ ...condition, is_volatile: e.target.checked })} inputProps={{ 'aria-label': 'Volatile condition' }} />
        <span>
          <Typography variant="h4">Volatile Condition</Typography>
          <Typography variant="caption" color="subtle" className="mt-1 block">Cures itself when the Pokémon switches out or combat ends (Confusion, Flinch, Infatuation).</Typography>
        </span>
      </label>

      <div className="border-t border-[var(--border-subtle)] pt-6 mb-8">
        <Typography variant="h3" className="flex items-center gap-2 mb-1">
          <Timer size={18} className="text-[var(--color-primary)]" />
          Duration
        </Typography>
        <Typography variant="caption" color="subtle" className="block mb-4">How long it lasts and what ends it (the same data the official statuses use).</Typography>
        <StatusDurationFields value={condition.duration} onChange={(duration) => setCondition({ ...condition, duration })} />
      </div>

      <div className="border-t border-[var(--border-subtle)] pt-6">
        <Typography variant="h3" className="flex items-center gap-2 mb-1">
          <Zap size={18} className="text-[var(--color-hp-med)]" />
          Status Mechanics
        </Typography>
        <Typography variant="caption" color="subtle" className="block mb-4">Advanced Node Builder: Define exactly what this affliction does to the host.</Typography>
        <DynamicRuleBuilder
          campaignId={campaignId}
          rules={condition.triggers}
          onChange={(newRules: any[]) => setCondition({ ...condition, triggers: newRules })}
        />
      </div>
    </HomebrewWorkspace>
  );
}
