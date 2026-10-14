import { Activity, Map, Swords, Zap } from 'lucide-react';
import DynamicRuleBuilder from '../../../components/organisms/DynamicRuleBuilder';
import { HomebrewWorkspace } from '../../../components/organisms/HomebrewWorkspace';
import { Card } from '../../../components/atoms/Card';
import { Button } from '../../../components/atoms/Button';
import { Typography } from '../../../components/atoms/Typography';
import { Input } from '../../../components/atoms/Input';
import { Select } from '../../../components/atoms/Select';
import { NumberInput } from '../../../components/atoms/NumberInput';
import { Textarea } from '../../../components/atoms/Textarea';
import { useHomebrewWorkspace } from '../../../hooks/useHomebrewWorkspace';
import { slugify, titleCase } from '../../../utils/slug';
import { MoveMechanics } from '../../../engine/data/MoveMechanics';
import { getPsMove } from '../../../engine/psMoves';
import { Checkbox } from '../../../components/atoms/Checkbox';

const OFFICIAL_TYPES = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison',
  'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'
];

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
  id: 'new-custom-move',
  name: 'New Custom Move',
  type: 'Normal',
  category: 'physical',
  base_power: 40,
  accuracy: 100,
  pp: 35,
  priority: 0,
  // PS move flags (data/moves.ts): what Protect, contact abilities, Iron Fist, Soundproof... react to
  flags: ['contact', 'protect'] as string[],
  // PS move fields the engine reads: crit stage (1 normal, 2 Slash), always crits, Protect's stall counter, Feint
  critRatio: 1,
  willCrit: false,
  stallingMove: false,
  breaksProtect: false,
  description: '',
  tabletop_mechanics: DEFAULT_MECHANICS,
  triggers: [] as any[]
};
type MoveDraft = typeof BLANK_MOVE;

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

/** PS data/moves.ts protect: priority 4, stallingMove, the user gets '<Move> Protected' (its rules: Condition Clinic). */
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
  // Moves saved before flags existed: Protect blocks them and physical ones make contact (as fetchMoveData loads them)
  flags: raw.flags ?? ['protect', ...((raw.category || 'physical') === 'physical' ? ['contact'] : [])],
  description: raw.description || raw.effect_text || '',
  tabletop_mechanics: raw.tabletop_mechanics || DEFAULT_MECHANICS,
  critRatio: Number(raw.critRatio) || 1,
  willCrit: !!raw.willCrit,
  stallingMove: !!raw.stallingMove,
  breaksProtect: !!raw.breaksProtect,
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
    flags: getPsMove(data.name)?.flags || [],
    critRatio: getPsMove(data.name)?.critRatio ?? 1,
    willCrit: !!getPsMove(data.name)?.willCrit,
    stallingMove: !!getPsMove(data.name)?.stallingMove,
    breaksProtect: !!getPsMove(data.name)?.breaksProtect,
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

export default function MoveForge({ campaignId }: { campaignId: string }) {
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
      title="📖 Spellbook Lab (Move Forge)"
      subtitle="Forge custom attacks with raw Pokémon math and tabletop grid mechanics."
      noun="move"
      ws={ws}
      blankId={BLANK_MOVE.id}
      baseIds={BASE_IDS}
      customSubtitle={(m) => <>{m.type} • {m.category}</>}
      sidebarExtra={
        <Card variant="surface" padding="md" elevation={1}>
          <Typography variant="h4" className="text-[var(--color-hp-med)] flex items-center gap-2 mb-4">
            <Activity size={20} />
            VTT Math Preview
          </Typography>
          <div className="space-y-3">
            <Typography variant="label">Expected Output:</Typography>
            <div className="bg-[var(--bg-panel)] shadow-inner p-3 rounded-xl border border-[var(--border-subtle)] font-mono text-xs opacity-70">
              {draft.category === 'status' ? (
                "No raw damage calculation. Uses Effect Triggers only."
              ) : (
                <>
                  Raw Damage = <br />
                  ((LevelFactor × {draft.base_power || 0} × (A/D)) / 50) + 2
                </>
              )}
            </div>
            <Typography variant="caption" color="subtle" className="italic block">
              Damage Engine applies STAB and Type Effectiveness dynamically during battle.
            </Typography>
          </div>
        </Card>
      }
    >
      {/* Core Identity */}
      <div className="flex gap-4 mb-6">
        <div className="flex-1">
          <Typography variant="label" className="mb-1 block">Move Name</Typography>
          <Input
            type="text"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
            className="text-lg font-bold"
          />
        </div>
        <div className="w-1/3">
          <Typography variant="label" className="mb-1 block">Type</Typography>
          <Select
            value={draft.type}
            onChange={(e) => setDraft({ ...draft, type: e.target.value })}
            className="font-bold h-11"
          >
            {OFFICIAL_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            <optgroup label="Custom Types">
              <option value="Cosmic">Cosmic (Example)</option>
            </optgroup>
          </Select>
        </div>
      </div>

      {/* Description */}
      <div className="mb-8">
        <Typography variant="label" className="mb-1 block">Effect Description (Player Facing)</Typography>
        <Textarea
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          rows={2}
          placeholder="e.g., A powerful physical attack that may leave the target burned."
        />
      </div>

      {/* Core Combat Math */}
      <div className="mb-8 border-t border-[var(--border-subtle)] pt-6">
        <Typography variant="h3" className="mb-4 flex items-center gap-2">
          <Swords size={18} className="text-[var(--color-hp-low)]" />
          Core Combat Math
        </Typography>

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

          <div>
            <Typography variant="label" className="mb-1 block">Power</Typography>
            <NumberInput
              value={draft.base_power}
              onChange={(val) => setDraft({ ...draft, base_power: val || 0 })}
              disabled={draft.category === 'status'}
              className="font-mono text-center disabled:opacity-50"
            />
          </div>

          <div>
            <Typography variant="label" className="mb-1 block">Acc. (%)</Typography>
            <NumberInput
              value={draft.accuracy}
              onChange={(val) => setDraft({ ...draft, accuracy: val || 0 })}
              className="font-mono text-center"
            />
          </div>

          <div>
            <Typography variant="label" className="mb-1 block">PP</Typography>
            <NumberInput
              value={draft.pp}
              onChange={(val) => setDraft({ ...draft, pp: val || 0 })}
              className="font-mono text-center"
            />
          </div>
        </div>

        <Card variant="surface" padding="sm" className="mt-4 flex items-center gap-4" elevation={1}>
          <div className="flex-1">
            <Typography variant="h4" className="mb-1">Initiative Priority</Typography>
            <Typography variant="caption" color="subtle" className="block">Normal moves are 0. Quick Attack is +1. Roar is -6.</Typography>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, priority: draft.priority - 1 })} className="border border-[var(--border-subtle)]">-</Button>
            <Typography component="span" className="w-8 text-center font-mono font-bold text-lg">{draft.priority > 0 ? `+${draft.priority}` : draft.priority}</Typography>
            <Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, priority: draft.priority + 1 })} className="border border-[var(--border-subtle)]">+</Button>
          </div>
        </Card>

        <Card variant="surface" padding="sm" className="mt-4" elevation={1}>
          <Typography variant="h4" className="mb-1">Move Flags</Typography>
          <Typography variant="caption" color="subtle" className="block mb-2">What abilities, items and Protect react to (Showdown's move flags).</Typography>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
            {MOVE_FLAGS.map(f => (
              <label key={f.value} className="flex items-center gap-1 min-h-[44px] cursor-pointer">
                <Checkbox
                  checked={draft.flags.includes(f.value)}
                  onChange={(e) => setDraft({
                    ...draft,
                    flags: e.target.checked ? [...draft.flags, f.value] : draft.flags.filter(x => x !== f.value)
                  })}
                  inputProps={{ 'aria-label': f.label }}
                />
                <Typography component="span" className="text-sm">{f.label}</Typography>
              </label>
            ))}
          </div>
        </Card>

        <Card variant="surface" padding="sm" className="mt-4" elevation={1}>
          <Typography variant="h4" className="mb-2">Crits and Protect</Typography>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 items-center">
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
            <label className="flex items-center gap-1 min-h-[44px] cursor-pointer">
              <Checkbox checked={draft.breaksProtect} onChange={(e) => setDraft({ ...draft, breaksProtect: e.target.checked })} inputProps={{ 'aria-label': 'Breaks Protect' }} />
              <Typography component="span" className="text-sm">Breaks Protect and side guards (Feint; untick Blocked by Protect)</Typography>
            </label>
            <label className="flex items-center gap-1 min-h-[44px] cursor-pointer">
              <Checkbox checked={draft.stallingMove} onChange={(e) => setDraft({ ...draft, stallingMove: e.target.checked })} inputProps={{ 'aria-label': 'Stalling Move' }} />
              <Typography component="span" className="text-sm">Stalling move (Protect's counter: fails more in a row)</Typography>
            </label>
            <div>
              <Button variant="ghost" size="sm" className="border border-[var(--border-subtle)] min-h-[44px]" onClick={() => setDraft(protectPreset(draft))}>
                Make It a Protect Variant
              </Button>
              <Typography variant="caption" color="subtle" className="block mt-1">
                The user gets "{draft.name} Protected" this turn. Give that status its effects in Condition Clinic
                (When Its Protection Stops a Move; Status Moves Get Through).
              </Typography>
            </div>
          </div>
        </Card>
      </div>

      {/* Tabletop & Grid Mechanics */}
      <div className="mb-8 border-t border-[var(--border-subtle)] pt-6">
        <Typography variant="h3" className="mb-4 flex items-center gap-2">
          <Map size={18} className="text-[var(--color-hp-high)]" />
          Tabletop Grid Mechanics
        </Typography>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-black/20 p-4 rounded-xl border border-[var(--border-subtle)] shadow-inner">
          {/* Range */}
          <div className="space-y-3">
            <div>
              <Typography variant="label" className="mb-1 block">Range Type</Typography>
              <div className="flex bg-[var(--bg-surface)] rounded-lg p-1 border border-[var(--border-subtle)]">
                {RANGE_TYPES.map(r => (
                  <Button
                    key={r.value}
                    variant={draft.tabletop_mechanics.range_type === r.value ? 'primary' : 'ghost'}
                    size="sm"
                    onClick={() => handleMechanicChange('range_type', r.value)}
                    className="flex-1 py-1.5"
                  >
                    {r.label}
                  </Button>
                ))}
              </div>
            </div>
            {draft.tabletop_mechanics.range_type === 'ranged' && (
              <div className="flex items-center gap-3">
                <Typography variant="body" color="subtle">Distance (ft):</Typography>
                <NumberInput
                  min={0}
                  step={5}
                  value={draft.tabletop_mechanics.range_distance}
                  onChange={(val) => handleMechanicChange('range_distance', val || 0)}
                  className="w-24 font-mono text-center"
                />
                <Typography variant="caption" color="subtle">({Math.floor(draft.tabletop_mechanics.range_distance / 5)} squares)</Typography>
              </div>
            )}
          </div>

          {/* AoE */}
          <div className="space-y-3 pl-0 md:pl-6 md:border-l border-[var(--border-subtle)]">
            <label className="flex items-center gap-2 cursor-pointer group">
              <div className={`w-10 h-5 rounded-full p-1 transition-colors flex items-center shadow-inner ${draft.tabletop_mechanics.is_aoe ? 'bg-[var(--color-hp-high)]' : 'bg-[var(--bg-panel)] border border-[var(--border-subtle)]'}`}>
                <div className={`bg-[var(--text-core)] w-3 h-3 rounded-full shadow-md transform transition-transform ${draft.tabletop_mechanics.is_aoe ? 'translate-x-5' : ''}`}></div>
              </div>
              <Typography variant="body" className={`group-hover:text-[var(--color-hp-high)] transition-colors ${draft.tabletop_mechanics.is_aoe ? 'text-[var(--color-hp-high)] font-bold' : 'opacity-70'}`}>Area of Effect (AoE)</Typography>
            </label>

            {draft.tabletop_mechanics.is_aoe && (
              <div className="space-y-3 mt-2 animate-in fade-in slide-in-from-top-2">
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
                  <Typography variant="body" color="subtle">Size (ft):</Typography>
                  <NumberInput
                    min={0}
                    step={5}
                    value={draft.tabletop_mechanics.aoe_size}
                    onChange={(val) => handleMechanicChange('aoe_size', val || 0)}
                    className="w-24 font-mono text-center"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Secondary Effects / Triggers */}
      <div className="border-t border-[var(--border-subtle)] pt-6">
        <div className="flex justify-between items-end mb-4">
          <div>
            <Typography variant="h3" className="flex items-center gap-2 mb-1">
              <Zap size={18} className="text-[var(--color-hp-med)]" />
              Secondary Effects & Triggers
            </Typography>
            <Typography variant="caption" color="subtle" className="block">Advanced Node Builder: Apply status conditions, heal, or alter stats when this move connects.</Typography>
          </div>
        </div>

        <DynamicRuleBuilder
          campaignId={campaignId}
          rules={draft.triggers}
          onChange={(newRules: any[]) => setDraft({ ...draft, triggers: newRules })}
        />

      </div>
    </HomebrewWorkspace>
  );
}
