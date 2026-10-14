import { useState } from 'react';
import { CloudRain, Mountain, Scissors, Shield, Zap } from 'lucide-react';
import DynamicRuleBuilder from '../../components/organisms/DynamicRuleBuilder';
import { HomebrewWorkspace } from '../../components/organisms/HomebrewWorkspace';
import { Card } from '../../components/atoms/Card';
import { Typography } from '../../components/atoms/Typography';
import { Button } from '../../components/atoms/Button';
import { Input } from '../../components/atoms/Input';
import { NumberInput } from '../../components/atoms/NumberInput';
import { Select } from '../../components/atoms/Select';
import { Textarea } from '../../components/atoms/Textarea';
import { useHomebrewWorkspace } from '../../hooks/useHomebrewWorkspace';
import { WeatherMechanics, TerrainMechanics, RoomMechanics, HazardMechanics, SideConditionMechanics } from '../../engine/data/fields';
import { slugify } from '../../utils/slug';

/** The three field collections: weather / terrain / room (custom_environments, `type` routes it), entry hazards and
 *  side conditions (Tailwind, Reflect, Wish-likes: custom_side_conditions). */
type FieldKind = 'environments' | 'hazards' | 'side_conditions';

const KINDS: { value: FieldKind; label: string; icon: typeof CloudRain; noun: string }[] = [
  { value: 'environments', label: 'Weather / Terrain / Room', icon: CloudRain, noun: 'environment' },
  { value: 'hazards', label: 'Entry Hazard', icon: Scissors, noun: 'hazard' },
  { value: 'side_conditions', label: 'Side Condition (Tailwind, Reflect)', icon: Shield, noun: 'side condition' }
];

const ENV_TYPES = [
  { value: 'weather', label: 'Weather', registry: WeatherMechanics },
  { value: 'terrain', label: 'Terrain', registry: TerrainMechanics },
  { value: 'room', label: 'Room', registry: RoomMechanics }
];

const BLANK = { id: 'new-environment-effect', name: 'New Environment Effect', type: 'weather', duration: 5, description: '', triggers: [] as any[] };
type FieldDraft = typeof BLANK;

const officialIds = (kind: FieldKind): string[] => kind === 'hazards' ? Object.keys(HazardMechanics)
  : kind === 'side_conditions' ? Object.keys(SideConditionMechanics)
    : ENV_TYPES.flatMap(t => Object.keys(t.registry));

/** An official entry as a draft: its rules (and for weather / terrain / room, which one it is). */
const officialEntry = (kind: FieldKind) => (slug: string) => {
  const key = slug.toLowerCase();
  const env = ENV_TYPES.find(t => key in t.registry);
  const registry = kind === 'hazards' ? HazardMechanics : kind === 'side_conditions' ? SideConditionMechanics : env?.registry || {};
  return { id: slugify(key), name: key, type: env?.value || 'weather', description: 'Official entry loaded from the engine data.', triggers: registry[key] || [] };
};

function FieldEditor({ campaignId, kind }: { campaignId: string; kind: FieldKind }) {
  const meta = KINDS.find(k => k.value === kind)!;
  const official = officialEntry(kind);
  const ws = useHomebrewWorkspace<FieldDraft>({
    campaignId, kind, noun: meta.noun,
    blank: BLANK, normalize: (raw: any) => ({ ...BLANK, ...raw, triggers: raw.triggers || [] }), fromApi: official, offline: official,
    prepareSave: (d) => {
      if (!d.name.trim()) return 'Name cannot be empty.';
      const base = { id: d.id, name: d.name, description: d.description, triggers: d.triggers };
      return kind === 'environments' ? { ...base, type: d.type, duration: d.duration } : base;
    }
  });
  const { draft, setDraft } = ws;

  return (
    <HomebrewWorkspace
      title="🌍 Environment Forge"
      subtitle="Shape the battlefield with custom Weather, Terrain, Rooms, Entry Hazards and Side Conditions, or change an official one."
      noun={meta.noun}
      ws={ws}
      blankId={BLANK.id}
      baseIds={officialIds(kind)}
      customSubtitle={(e) => e.type || meta.label}
      sidebarExtra={
        <Card variant="surface" padding="md" className="border-l-4 border-l-[var(--color-hp-high)]" elevation={1}>
          <Typography variant="h4" className="text-[var(--color-hp-high)] flex items-center gap-2 mb-2">
            <Mountain size={16} />
            Tabletop Impact
          </Typography>
          <Typography variant="caption" color="subtle" className="block">
            Weather, Terrain and Rooms appear on the DM's field controls. Hazards and side conditions sit on one side of the
            field: a move sets them with "Set Side Condition" or "Add Hazard", and their passive rules apply to that side.
          </Typography>
        </Card>
      }
    >
      <div className="flex flex-wrap gap-4 mb-6">
        <div className="flex-1 min-w-[12rem]">
          <Typography variant="label" className="mb-1 block">Effect Name</Typography>
          <Input
            type="text"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
            className="text-lg font-bold"
            placeholder="e.g., Acid Rain, Caltrops, Tailwind"
          />
        </div>
        {kind === 'environments' && (
          <>
            <div>
              <Typography variant="label" className="mb-1 block">Kind</Typography>
              <Select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })} aria-label="Environment kind" fullWidth={false}>
                {ENV_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Select>
            </div>
            <div className="w-32">
              <Typography variant="label" className="mb-1 block">Duration (Turns)</Typography>
              <NumberInput min={0} value={draft.duration} onChange={(val) => setDraft({ ...draft, duration: val || 0 })} className="font-bold font-mono text-center" aria-label="Duration" />
              {draft.duration === 0 && <Typography variant="caption" color="subtle" className="block">Infinite</Typography>}
            </div>
          </>
        )}
      </div>

      <div className="mb-8">
        <Typography variant="label" className="mb-1 block">Description (Player Facing)</Typography>
        <Textarea
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          rows={2}
          placeholder="e.g., A toxic downpour damages any non-Poison or Steel type Pokémon at the end of their turn."
        />
      </div>

      <div className="border-t border-[var(--border-subtle)] pt-6">
        <Typography variant="h3" className="flex items-center gap-2 mb-1">
          <Zap size={18} className="text-[var(--color-hp-med)]" />
          Mechanics
        </Typography>
        <Typography variant="caption" color="subtle" className="block mb-4">Advanced Node Builder: Define exactly how this effect interacts with combatants.</Typography>
        <DynamicRuleBuilder
          campaignId={campaignId}
          rules={draft.triggers}
          onChange={(newRules: any[]) => setDraft({ ...draft, triggers: newRules })}
        />
      </div>
    </HomebrewWorkspace>
  );
}

export default function EnvironmentForge({ campaignId }: { campaignId: string }) {
  const [kind, setKind] = useState<FieldKind>('environments');
  return (
    <div>
      <div className="flex flex-wrap justify-center gap-2 mt-4">
        {KINDS.map(({ value, label, icon: Icon }) => (
          <Button key={value} variant="outline" selected={kind === value} onClick={() => setKind(value)} className="px-4 py-3">
            <Icon size={18} />
            {label}
          </Button>
        ))}
      </div>
      <FieldEditor key={kind} campaignId={campaignId} kind={kind} />
    </div>
  );
}
