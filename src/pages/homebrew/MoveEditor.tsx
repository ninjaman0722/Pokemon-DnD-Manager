import { Minus, Plus } from 'lucide-react';
import DynamicRuleBuilder from '../../components/organisms/DynamicRuleBuilder';
import { HomebrewWorkspace } from '../../components/organisms/HomebrewWorkspace';
import { Card } from '../../components/atoms/Card';
import { Button } from '../../components/atoms/Button';
import { Typography } from '../../components/atoms/Typography';
import { Input } from '../../components/atoms/Input';
import { Select } from '../../components/atoms/Select';
import { NumberInput } from '../../components/atoms/NumberInput';
import { Textarea } from '../../components/atoms/Textarea';
import { useHomebrewWorkspace } from '../../hooks/useHomebrewWorkspace';
import { displayName, slugify, titleCase } from '../../utils/slug';
import { MoveMechanics } from '../../engine/data/MoveMechanics';
import { getPsMove } from '../../engine/psMoves';
import { Checkbox } from '../../components/atoms/Checkbox';
import { FormSection, FieldGroup } from '../../components/molecules/FormSection';
import { Tabs } from '../../components/molecules/Tabs';
import { OFFICIAL_TYPES, useTypeOptions } from '../../hooks/useTypeOptions';

const CATEGORIES = [
  { value: 'physical', label: 'Physical (Uses Attack/Defense)' },
  { value: 'special', label: 'Special (Uses Sp.Atk/Sp.Def)' },
  { value: 'status', label: 'Status (Non-damaging)' }
];

const RANGE_TYPES = [
  { value: 'self', label: 'Self' },
  { value: 'melee', label: 'Melee (5ft)' },
  { value: 'ranged', label: 'Ranged' }
];

const AOE_SHAPES = [
  { value: 'none', label: 'Single Target' },
  { value: 'radius', label: 'Radius (Sphere)' },
  { value: 'cone', label: 'Cone' },
  { value: 'line', label: 'Line (Beam)' }
];

const DEFAULT_MECHANICS = {
  range_type: 'melee', // self, melee, ranged
  range_distance: 5,
  is_aoe: false,
  aoe_shape: 'none', // radius, cone, line
  aoe_size: 0
};

const BLANK_MOVE = {
  id: '',
  name: 'New Custom Move',
  type: 'Normal',
  category: 'physical',
  base_power: 40,
  accuracy: 100,
  pp: 35,
  priority: 0,
  // Who the move hits (PokéAPI target ids; battleSetup getTargetOptions picks targets from it, spread moves x0.75)
  target: 'selected-pokemon',
  // PS move flags (data/moves.ts): what Protect, contact abilities, Iron Fist, Soundproof... react to
  flags: ['contact', 'protect'] as string[],
  // PS move fields the engine reads: crit stage (1 normal, 2 Slash), always crits, Protect's stall counter, Feint
  critRatio: 1,
  willCrit: false,
  stallingMove: false,
  breaksProtect: false,
  // A status move that still checks type immunity (PS ignoreImmunity: false, Thunder Wave vs Ground)
  checksTypeImmunity: false,
  description: '',
  tabletop_mechanics: DEFAULT_MECHANICS,
  triggers: [] as any[]
};
type MoveDraft = typeof BLANK_MOVE;

/** Move targets (PokéAPI ids, as official moves carry them), with an official example of each. */
const TARGETS = [
  { value: 'selected-pokemon', label: 'One Pokémon the user picks (Tackle)' },
  { value: 'all-opponents', label: 'All foes, spread x0.75 (Rock Slide)' },
  { value: 'all-other-pokemon', label: 'Everyone else, allies too, spread x0.75 (Earthquake)' },
  { value: 'random-opponent', label: 'One foe the table rolls for (Outrage)' },
  { value: 'user', label: 'The user (Swords Dance)' },
  { value: 'ally', label: 'An ally (Helping Hand)' },
  { value: 'user-or-ally', label: 'The user or an ally (Acupressure)' },
  { value: 'user-and-allies', label: "The user's side, each Pokémon (Life Dew)" },
  { value: 'users-field', label: "The user's side of the field (Reflect)" },
  { value: 'opponents-field', label: "The foes' side of the field (Spikes)" },
  { value: 'entire-field', label: 'The whole field (Rain Dance)' }
];

/** The PS flags a DM can tick on a homebrew move, with what reads them. */
const MOVE_FLAGS = [
  { value: 'contact', label: 'Contact (Rough Skin, Static, Tough Claws)' },
  { value: 'protect', label: 'Blocked by Protect' },
  { value: 'punch', label: 'Punch (Iron Fist)' },
  { value: 'bite', label: 'Bite (Strong Jaw)' },
  { value: 'slicing', label: 'Slicing (Sharpness)' },
  { value: 'sound', label: 'Sound (Soundproof)' },
  { value: 'pulse', label: 'Pulse (Mega Launcher)' },
  { value: 'bullet', label: 'Ball / Bomb (Bulletproof)' },
  { value: 'powder', label: 'Powder (Grass types, Overcoat)' },
  { value: 'wind', label: 'Wind (Wind Rider)' },
  { value: 'dance', label: 'Dance (Dancer)' },
  { value: 'heal', label: 'Healing (Triage)' },
  { value: 'recoil', label: 'Recoil (Reckless)' },
  { value: 'defrost', label: 'Thaws the User (Flame Wheel)' },
  { value: 'thawstarget', label: 'Thaws the Target (Scald)' },
  { value: 'bypasssub', label: 'Goes Through Substitute (sound moves)' },
  { value: 'sleepusable', label: 'Usable While Asleep (Snore, Sleep Talk)' },
  { value: 'multihit', label: 'Multi-Hit (Parental Bond skips it; hits come from a Multi-Hit rule)' },
  { value: 'ohko', label: 'One-Hit KO (Anticipation, Forewarn)' },
  { value: 'self_destruct', label: 'Self-Destructing (Anticipation option)' },
  { value: 'direct_damage', label: 'Direct / Fixed Damage (the Move Is Direct Damage condition)' },
  { value: 'ability_overwrite', label: "Overwrites the Target's Ability (fails on unsuppressable ones)" },
  { value: 'ability_swap', label: 'Swaps or Copies Abilities (fails on uncopyable ones)' },
  { value: 'ignores_priority_block', label: 'Never Blocked by Priority Blockers (Dazzling)' },
  { value: 'priority_blockable_field_move', label: 'Whole-Field Move Priority Blockers Still Stop (Perish Song)' },
  { value: 'counter', label: 'Returns Damage Like Counter (Forewarn ranks it 120)' }
];

/** PS critRatio stages (sim/battle-actions.ts getDamage) and willCrit, as one choice. */
const CRIT_CHOICES = [
  { value: '1', label: 'Normal' },
  { value: '2', label: 'High (Slash, Stone Edge: +1 stage)' },
  { value: '3', label: 'Very High (+2 stages)' },
  { value: 'always', label: 'Always Crits (Wicked Blow)' }
];

/** PS data/moves.ts protect: priority 4, stallingMove, the user gets '<Move> Protected' (its rules: Status editor). */
const protectPreset = (draft: MoveDraft): MoveDraft => ({
  ...draft,
  category: 'status',
  base_power: 0,
  accuracy: 100,
  priority: 4,
  flags: [],
  stallingMove: true,
  breaksProtect: false,
  triggers: [{
    event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } },
    conditions: [],
    actions: [
      { id: 'display_badge', parameters: { text: `[name] protected itself with ${draft.name}!` } },
      { id: 'apply_status', parameters: { target: 'self', status_name: `${draft.name} Protected`, chance: 100 } }
    ]
  }]
});

const BASE_IDS = Object.keys(MoveMechanics);

const normalizeMove = (raw: any): MoveDraft => ({
  id: raw.id || '',
  name: raw.name || '',
  type: raw.type || 'Normal',
  category: raw.category || 'physical',
  base_power: raw.base_power || 0,
  accuracy: raw.accuracy || 100,
  pp: raw.pp || 20,
  priority: raw.priority || 0,
  target: raw.target || 'selected-pokemon',
  // Moves saved before flags existed: Protect blocks them and physical ones make contact (as fetchMoveData loads them)
  flags: raw.flags ?? ['protect', ...((raw.category || 'physical') === 'physical' ? ['contact'] : [])],
  description: raw.description || raw.effect_text || '',
  tabletop_mechanics: raw.tabletop_mechanics || DEFAULT_MECHANICS,
  critRatio: Number(raw.critRatio) || 1,
  willCrit: !!raw.willCrit,
  stallingMove: !!raw.stallingMove,
  breaksProtect: !!raw.breaksProtect,
  checksTypeImmunity: !!raw.checksTypeImmunity,
  triggers: raw.triggers || []
});

const moveFromApi = (data: any) => {
  const typeNice = titleCase(data.type.name);
  return {
    id: data.name,
    name: titleCase(data.name),
    type: OFFICIAL_TYPES.includes(typeNice) ? typeNice : 'Normal',
    category: data.damage_class?.name || 'physical',
    base_power: data.power || 0,
    accuracy: data.accuracy || 100,
    pp: data.pp || 20,
    priority: data.priority || 0,
    target: data.target?.name || 'selected-pokemon',
    flags: getPsMove(data.name)?.flags || [],
    critRatio: getPsMove(data.name)?.critRatio ?? 1,
    willCrit: !!getPsMove(data.name)?.willCrit,
    stallingMove: !!getPsMove(data.name)?.stallingMove,
    breaksProtect: !!getPsMove(data.name)?.breaksProtect,
    checksTypeImmunity: getPsMove(data.name)?.ignoreImmunity === false,
    description: data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect ||
      data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text || '',
    triggers: MoveMechanics[data.name] || []
  };
};

const moveOffline = (slug: string) => ({
  ...BLANK_MOVE,
  id: slugify(slug),
  name: titleCase(slug),
  description: 'Base move loaded offline from predefined engine schemas.',
  triggers: MoveMechanics[slug] || []
});

export default function MoveEditor({ campaignId }: { campaignId: string }) {
  const types = useTypeOptions(campaignId);
  const ws = useHomebrewWorkspace<MoveDraft>({
    campaignId, kind: 'moves', noun: 'move', apiEndpoint: 'move',
    blank: BLANK_MOVE, normalize: normalizeMove, fromApi: moveFromApi, offline: moveOffline,
  });
  const { draft, setDraft } = ws;

  const handleMechanicChange = (field: string, value: any) => {
    setDraft({ ...draft, tabletop_mechanics: { ...draft.tabletop_mechanics, [field]: value } });
  };

  return (
    <HomebrewWorkspace
      title="Move editor"
      subtitle="Build custom moves with raw Pokémon math and tabletop grid mechanics."
      noun="move"
      ws={ws}
      blankId={BLANK_MOVE.id}
      baseIds={BASE_IDS}
      customSubtitle={(m) => <>{m.type} • {m.category}</>}
      sidebarExtra={
        <FieldGroup title="Damage preview" description="STAB and type effectiveness are applied during battle.">
          <Typography component="p" className="text-meta text-[var(--text-subtle)] mb-1">Expected output</Typography>
          <div className="bg-[var(--bg-panel)] p-3 rounded-control border border-[var(--border-subtle)] font-mono text-meta text-[var(--text-core)]">
            {draft.category === 'status' ? (
              "No raw damage calculation. Uses Effect Triggers only."
            ) : (
              <>
                Raw Damage = <br />
                ((LevelFactor × {draft.base_power || 0} × (A/D)) / 50) + 2
              </>
            )}
          </div>
        </FieldGroup>
      }
    >
      <FormSection title="Identity">
        <div className="flex flex-col sm:flex-row gap-4 mb-4">
          <div className="flex-1">
            <Typography variant="label" className="mb-1 block">Move Name</Typography>
            <Input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="font-semibold"
            />
          </div>
          <div className="sm:w-1/3">
            <Typography variant="label" className="mb-1 block">Type</Typography>
            <Select
              value={draft.type}
              onChange={(e) => setDraft({ ...draft, type: e.target.value })}
            >
              {types.official.map(t => <option key={t} value={t}>{displayName(t)}</option>)}
              {types.custom.length > 0 && (
                <optgroup label="Campaign types">
                  {types.custom.map(t => <option key={t} value={t}>{displayName(t)}</option>)}
                </optgroup>
              )}
              {draft.type && ![...types.official, ...types.custom].some(t => t.toLowerCase() === String(draft.type).toLowerCase()) && (
                <option value={draft.type}>{displayName(draft.type)} (missing type)</option>
              )}
            </Select>
          </div>
        </div>

        <div>
          <Typography variant="label" className="mb-1 block">Effect Description (Player Facing)</Typography>
          <Textarea
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            rows={2}
            placeholder="e.g., A powerful physical attack that may leave the target burned."
          />
        </div>
      </FormSection>

      <FormSection title="Core combat math">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div className="col-span-2">
            <Typography variant="label" className="mb-1 block">Category</Typography>
            <Select
              value={draft.category}
              onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            >
              {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
          </div>

          <div className="col-span-2 sm:col-span-5">
            <Typography variant="label" className="mb-1 block">Target</Typography>
            <Select
              value={draft.target}
              aria-label="Target"
              onChange={(e) => setDraft({ ...draft, target: e.target.value })}
            >
              {TARGETS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
          </div>

          <div>
            <Typography variant="label" className="mb-1 block">Power</Typography>
            <NumberInput
              value={draft.base_power}
              onChange={(val) => setDraft({ ...draft, base_power: val || 0 })}
              disabled={draft.category === 'status'}
              className="tabular-nums text-center disabled:opacity-40"
            />
          </div>

          <div>
            <Typography variant="label" className="mb-1 block">Acc. (%)</Typography>
            <NumberInput
              value={draft.accuracy}
              onChange={(val) => setDraft({ ...draft, accuracy: val || 0 })}
              className="tabular-nums text-center"
            />
          </div>

          <div>
            <Typography variant="label" className="mb-1 block">PP</Typography>
            <NumberInput
              value={draft.pp}
              onChange={(val) => setDraft({ ...draft, pp: val || 0 })}
              className="tabular-nums text-center"
            />
          </div>
        </div>

        <div className="mt-4 space-y-4">
          <FieldGroup
            title="Initiative priority"
            description="Normal moves are 0. Quick Attack is +1. Roar is -6."
            actions={
              <div className="flex items-center gap-1">
                <Button variant="action" aria-label="Lower priority" className="w-11 min-w-11 h-11 p-0" onClick={() => setDraft({ ...draft, priority: draft.priority - 1 })}><Minus size={16} /></Button>
                <Typography component="span" aria-live="polite" className="w-10 text-center tabular-nums text-card text-[var(--text-core)]">{draft.priority > 0 ? `+${draft.priority}` : draft.priority}</Typography>
                <Button variant="action" aria-label="Raise priority" className="w-11 min-w-11 h-11 p-0" onClick={() => setDraft({ ...draft, priority: draft.priority + 1 })}><Plus size={16} /></Button>
              </div>
            }
          />

          <FieldGroup title="Move flags" description="What abilities, items and Protect react to (Showdown's move flags).">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
              {MOVE_FLAGS.map(f => (
                <label key={f.value} className="flex items-center gap-1 min-h-11 cursor-pointer">
                  <Checkbox
                    checked={draft.flags.includes(f.value)}
                    onChange={(e) => setDraft({
                      ...draft,
                      flags: e.target.checked ? [...draft.flags, f.value] : draft.flags.filter(x => x !== f.value)
                    })}
                    inputProps={{ 'aria-label': f.label }}
                  />
                  <Typography component="span" className="text-body text-[var(--text-core)]">{f.label}</Typography>
                </label>
              ))}
            </div>
          </FieldGroup>

          <FieldGroup title="Crits and Protect">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 items-center">
              <div>
                <Typography variant="label" className="mb-1 block">Critical-Hit Rate</Typography>
                <Select
                  aria-label="Critical-Hit Rate"
                  value={draft.willCrit ? 'always' : String(draft.critRatio || 1)}
                  onChange={(e) => setDraft({ ...draft, willCrit: e.target.value === 'always', critRatio: e.target.value === 'always' ? 1 : Number(e.target.value) })}
                >
                  {CRIT_CHOICES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </Select>
              </div>
              <label className="flex items-center gap-1 min-h-11 cursor-pointer">
                <Checkbox checked={draft.breaksProtect} onChange={(e) => setDraft({ ...draft, breaksProtect: e.target.checked })} inputProps={{ 'aria-label': 'Breaks Protect' }} />
                <Typography component="span" className="text-body text-[var(--text-core)]">Breaks Protect and side guards (Feint; untick Blocked by Protect)</Typography>
              </label>
              <label className="flex items-center gap-1 min-h-11 cursor-pointer">
                <Checkbox checked={draft.stallingMove} onChange={(e) => setDraft({ ...draft, stallingMove: e.target.checked })} inputProps={{ 'aria-label': 'Stalling Move' }} />
                <Typography component="span" className="text-body text-[var(--text-core)]">Stalling move (Protect's counter: fails more in a row)</Typography>
              </label>
              <label className="flex items-center gap-1 min-h-11 cursor-pointer">
                <Checkbox checked={draft.checksTypeImmunity} onChange={(e) => setDraft({ ...draft, checksTypeImmunity: e.target.checked })} inputProps={{ 'aria-label': 'Checks Type Immunity' }} />
                <Typography component="span" className="text-body text-[var(--text-core)]">Status move still checks type immunity (Thunder Wave: Ground types are immune)</Typography>
              </label>
              <div>
                <Button variant="action" size="sm" onClick={() => setDraft(protectPreset(draft))}>
                  Make It a Protect Variant
                </Button>
                <Typography component="p" className="text-meta text-[var(--text-subtle)] mt-1">
                  The user gets "{draft.name} Protected" this turn. Give that status its effects in Status editor
                  (When Its Protection Stops a Move; Status Moves Get Through).
                </Typography>
              </div>
            </div>
          </FieldGroup>
        </div>
      </FormSection>

      <FormSection title="Tabletop grid mechanics" description="Tabletop only: for play on a grid. The battle engine reads Target above (and a Self range for priority blockers), not these.">
        <Card variant="well" padding="md" className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div>
              <Typography variant="label" className="mb-1 block">Range Type</Typography>
              <Tabs
                variant="segmented"
                aria-label="Range type"
                value={draft.tabletop_mechanics.range_type}
                onChange={(v) => handleMechanicChange('range_type', v)}
                items={RANGE_TYPES}
              />
            </div>
            {draft.tabletop_mechanics.range_type === 'ranged' && (
              <div className="flex items-center gap-3">
                <Typography component="span" className="text-body text-[var(--text-subtle)]">Distance (ft)</Typography>
                <NumberInput
                  min={0}
                  step={5}
                  value={draft.tabletop_mechanics.range_distance}
                  onChange={(val) => handleMechanicChange('range_distance', val || 0)}
                  className="w-24 tabular-nums text-center"
                  aria-label="Distance (ft)"
                />
                <Typography component="span" className="text-meta text-[var(--text-subtle)] tabular-nums">{Math.floor(draft.tabletop_mechanics.range_distance / 5)} squares</Typography>
              </div>
            )}
          </div>

          <div className="space-y-3 md:pl-6 md:border-l border-[var(--border-subtle)]">
            <label className="flex items-center gap-1 min-h-11 cursor-pointer">
              <Checkbox checked={!!draft.tabletop_mechanics.is_aoe} onChange={(e) => handleMechanicChange('is_aoe', e.target.checked)} inputProps={{ 'aria-label': 'Area of Effect (AoE)' }} />
              <Typography component="span" className="text-body text-[var(--text-core)]">Area of Effect (AoE)</Typography>
            </label>

            {draft.tabletop_mechanics.is_aoe && (
              <div className="space-y-3">
                <div>
                  <Typography variant="label" className="mb-1 block">Shape</Typography>
                  <Select
                    value={draft.tabletop_mechanics.aoe_shape}
                    onChange={(e) => handleMechanicChange('aoe_shape', e.target.value)}
                  >
                    {AOE_SHAPES.filter(s => s.value !== 'none').map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </Select>
                </div>
                <div className="flex items-center gap-3">
                  <Typography component="span" className="text-body text-[var(--text-subtle)]">Size (ft)</Typography>
                  <NumberInput
                    min={0}
                    step={5}
                    value={draft.tabletop_mechanics.aoe_size}
                    onChange={(val) => handleMechanicChange('aoe_size', val || 0)}
                    className="w-24 tabular-nums text-center"
                    aria-label="Size (ft)"
                  />
                </div>
              </div>
            )}
          </div>
        </Card>
      </FormSection>

      <FormSection title="Secondary effects and triggers" description="Apply status conditions, heal, or alter stats when this move connects.">
        <DynamicRuleBuilder owner={'move'}
          campaignId={campaignId}
          rules={draft.triggers}
          onChange={(newRules: any[]) => setDraft({ ...draft, triggers: newRules })}
        />
      </FormSection>
    </HomebrewWorkspace>
  );
}
