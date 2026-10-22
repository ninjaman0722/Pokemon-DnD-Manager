import { useMemo, useState } from 'react';
import { HelpCircle, ChevronDown, ChevronUp } from 'lucide-react';
import DynamicRuleBuilder from '../../../components/organisms/DynamicRuleBuilder';
import { HomebrewWorkspace } from '../../../components/organisms/HomebrewWorkspace';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Input } from '../../../components/atoms/Input';
import { Textarea } from '../../../components/atoms/Textarea';
import { FormSection, FieldGroup } from '../../../components/molecules/FormSection';
import { AbilityMechanics } from '../../../engine/data/abilities';
import { CustomAbilitySchema } from '../../../schema';
import { useHomebrewWorkspace } from '../../../hooks/useHomebrewWorkspace';
import { slugify, titleCase } from '../../../utils/slug';
import { extractAbilityProperties, buildAbilityDocument } from '../../../utils/abilityProperties';

// The engine reads the triggers' rules (with their conditions); the derived properties only pick which battle-log
// templates to show, so the draft holds only what the form edits.
const BLANK_ABILITY = {
  id: 'new-custom-ability',
  name: 'New Custom Ability',
  description: '',
  triggers: [] as any[],
  custom_logs: {} as Record<string, string>
};
type CustomAbility = typeof BLANK_ABILITY;

const BASE_IDS = Object.keys(AbilityMechanics);

const hasItems = (v: unknown) => Array.isArray(v) && v.length > 0;

/** Battle-log templates the DM can override, shown when the ability's rules use the matching property. */
const LOG_TEMPLATES: { key: string; label: string; defaultVal: string; variables: string; show: (p: Record<string, any>) => boolean }[] = [
  { key: 'skip_turn', label: 'Loafing Turn Log (Truant)', defaultVal: '[name] is loafing around!', variables: '[name] = Pokémon Name', show: (p) => !!p.skip_every_other_turn },
  { key: 'slow_start_end', label: 'Slow Start End Log', defaultVal: '[name] finally got its act together!', variables: '[name] = Pokémon Name', show: (p) => !!p.has_duration_condition },
  { key: 'duration_end', label: 'Duration Expiration Log', defaultVal: "[name]'s [ability] expired!", variables: '[name] = Pokémon Name, [ability] = Ability Name', show: (p) => !!p.has_duration_condition },
  { key: 'illusion_disguise', label: 'Illusion Disguise Entry Log', defaultVal: '[name] disguised itself as [target]!', variables: '[name] = Pokémon Name, [target] = Target Name', show: (p) => !!p.illusion_on_entry },
  { key: 'illusion_break', label: 'Illusion Break Log', defaultVal: "[name]'s Illusion was broken! It was revealed to be [original]!", variables: '[name] = Pokémon Name, [original] = Original Pokémon Name', show: (p) => !!p.illusion_on_entry },
  { key: 'mimicry_type_change', label: 'Mimicry Type Change Log', defaultVal: "[name]'s Mimicry changed its type to [type] matching the Terrain!", variables: '[name] = Pokémon Name, [type] = Type', show: (p) => !!p.type_changes_with_terrain },
  { key: 'libero_type_change', label: 'Libero/Protean Type Change Log', defaultVal: "[name]'s [ability] changed its type to [type]!", variables: '[name] = Pokémon Name, [ability] = Ability Name, [type] = Type', show: (p) => !!p.type_change_on_move_use },
  { key: 'parental_bond_hit', label: 'Parental Bond Secondary Hit Log', defaultVal: 'Parental Bond secondary hit!', variables: 'None', show: (p) => !!p.multi_hit_parental_bond },
  { key: 'perish_body_trigger', label: 'Perish Body Contact Trigger Log', defaultVal: "Both Pokémon were cursed by [name]'s Perish Body! (Perish count: 3)", variables: '[name] = Pokémon Name', show: (p) => !!p.perish_body_contact_trigger },
  { key: 'suction_cups_block', label: 'Suction Cups Forced Phaze Block Log', defaultVal: 'But [name] is anchored by its [ability] and cannot be dragged out!', variables: '[name] = Pokémon Name, [ability] = Ability Name', show: (p) => !!p.suction_cups_anchored },
  { key: 'priority_block', label: 'Priority Move Block Log', defaultVal: "[attacker]'s [move] was blocked by [name]'s [ability]!", variables: '[attacker] = Attacker Name, [move] = Move Name, [name] = Pokémon Name, [ability] = Ability Name', show: (p) => !!p.priority_immunity },
  { key: 'powder_block', label: 'Powder Move Block Log', defaultVal: '[name] is immune to powder moves via its [ability]!', variables: '[name] = Pokémon Name, [ability] = Ability Name', show: (p) => !!p.powder_immunity },
  { key: 'magic_guard_block', label: 'Magic Guard Indirect Damage Block Log', defaultVal: "[name]'s [ability] protected it from indirect damage!", variables: '[name] = Pokémon Name, [ability] = Ability Name', show: (p) => !!p.magic_guard },
  { key: 'stat_drop_block', label: 'Stat Drop Block Log', defaultVal: "[name]'s [ability] blocked the stat reduction!", variables: '[name] = Pokémon Name, [ability] = Ability Name', show: (p) => hasItems(p.stat_drop_immunity) },
  { key: 'stat_drop_boost_instead', label: 'Stat Drop Defiant/Competitive Boost Log', defaultVal: "[name]'s [ability] boosted its [stat] instead!", variables: '[name] = Pokémon Name, [ability] = Ability Name, [stat] = Stat Name', show: (p) => hasItems(p.stat_drop_immunity) },
  { key: 'status_immunity_block', label: 'Status Immunity Block Log', defaultVal: "[name]'s [ability] prevented [status]!", variables: '[name] = Pokémon Name, [ability] = Ability Name, [status] = Status Name', show: (p) => hasItems(p.status_immunities) },
];

const normalize = (raw: any): CustomAbility => ({
  id: raw.id || '',
  name: raw.name || '',
  description: raw.description || '',
  triggers: raw.triggers || [],
  custom_logs: raw.custom_logs || {}
});

const fromApi = (data: any) => ({
  id: data.name,
  name: titleCase(data.name),
  description: data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect ||
    data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text || '',
  triggers: AbilityMechanics[data.name] || []
});

const offline = (slug: string) => ({
  id: slugify(slug),
  name: titleCase(slug),
  description: 'Base ability loaded offline from predefined engine schemas.',
  triggers: AbilityMechanics[slug] || []
});

const prepareSave = (ability: CustomAbility) => {
  const doc = buildAbilityDocument(ability);
  const result = CustomAbilitySchema.safeParse(doc);
  if (!result.success) {
    return result.error.issues.map((e) => `${e.path.join('.') || 'root'}: ${e.message}`).join('\n');
  }
  return doc;
};

const FORMULA_VARIABLES: [string, string][] = [
  ['[user.level]', "Attacker's level"],
  ['[user.max_hp]', "Attacker's max HP"],
  ['[user.current_hp]', "Attacker's current HP"],
  ['[target.max_hp]', "Target's max HP"],
  ['[target.current_hp]', "Target's current HP"],
  ['[turns_on_field]', 'Turns user has been active'],
  ['[damage_dealt]', 'Damage dealt in hit'],
  ['[damage_taken]', 'Damage taken in hit'],
  ['[status.turns_active]', 'Status condition duration'],
  ['[user.attack]', 'Effective user Attack (raw)'],
  ['[user.speed]', 'Effective user Speed (raw)'],
  ['[user.stat_stage.attack]', 'User Attack stage (-6 to +6)'],
];

export default function AbilityForge({ campaignId }: { campaignId: string }) {
  const ws = useHomebrewWorkspace<CustomAbility>({
    campaignId, kind: 'abilities', noun: 'ability', apiEndpoint: 'ability', blank: BLANK_ABILITY, normalize, fromApi, offline, prepareSave
  });
  const { draft: ability, setDraft: setAbility, isEditingExisting } = ws;
  const [isCheatSheetOpen, setIsCheatSheetOpen] = useState(false);

  const activeProps = useMemo(() => extractAbilityProperties(ability.triggers), [ability.triggers]);
  const visibleLogs = LOG_TEMPLATES.filter((cfg) => cfg.show(activeProps));

  return (
    <HomebrewWorkspace
      title="Ability Forge"
      subtitle="Create passive perks, reactive effects, and narrative rules for the VTT."
      noun="ability"
      ws={ws}
      blankId={BLANK_ABILITY.id}
      baseIds={BASE_IDS}
      customSubtitle={(ab) => ab.description || 'No description.'}
      sidebarExtra={
        <FieldGroup title="Rule breaking">
          <Typography component="p" className="text-meta text-[var(--text-subtle)]">
            Abilities break the standard rules of the game. Predefined schemas let you automate triggers, multipliers, and status immunities.
          </Typography>
        </FieldGroup>
      }
    >
      <FormSection title="Identity">
        <div className="space-y-4">
          <div>
            <Typography variant="label" className="mb-1 block">Ability Name</Typography>
            <Input
              type="text"
              value={ability.name}
              onChange={(e) => {
                const name = e.target.value;
                // An existing ability keeps its id so combatant sheets that reference it don't break.
                setAbility(isEditingExisting ? { ...ability, name } : { ...ability, name, id: slugify(name) });
              }}
              className="font-semibold"
            />
            {isEditingExisting ? (
              <Typography component="p" className="mt-1.5 text-meta text-[var(--text-subtle)]">
                ID is locked to <code className="bg-[var(--bg-surface)] px-1 py-0.5 rounded-chip font-mono text-meta text-[var(--text-core)]">{ability.id}</code> to prevent breaking existing combatant sheets. To change the ID, click <strong>Duplicate as Copy</strong>.
              </Typography>
            ) : (
              <Typography component="p" className="mt-1.5 text-meta text-[var(--text-subtle)]">
                Generated ID: <code className="bg-[var(--bg-surface)] px-1 py-0.5 rounded-chip font-mono text-meta text-[var(--text-core)]">{ability.id}</code> (based on name slug).
              </Typography>
            )}
          </div>

          <div>
            <Typography variant="label" className="mb-1 block">Effect Description (Player Facing)</Typography>
            <Textarea
              value={ability.description}
              onChange={(e) => setAbility({ ...ability, description: e.target.value })}
              rows={2}
              placeholder="e.g., Lowers the opposing Pokémon's Attack stat when entering the battle."
            />
          </div>
        </div>
      </FormSection>

      <FormSection title="Rules" description="Passive engine properties or reactive event actions for this ability.">
        <DynamicRuleBuilder owner={'ability'}
          campaignId={campaignId}
          rules={ability.triggers}
          onChange={(newRules: any[]) => setAbility({ ...ability, triggers: newRules })}
        />

        <Card variant="well" padding="none" className="mt-6 overflow-hidden">
          <button
            type="button"
            aria-expanded={isCheatSheetOpen}
            onClick={() => setIsCheatSheetOpen(!isCheatSheetOpen)}
            className="w-full flex items-center justify-between min-h-11 px-4 py-3 text-body font-semibold hover:bg-[var(--bg-raised)] transition-colors text-[var(--text-core)] cursor-pointer"
          >
            <Typography component="span" className="flex items-center gap-2">
              <HelpCircle size={16} className="text-[var(--text-subtle)]" />
              Rules engine cheat sheet and variables
            </Typography>
            {isCheatSheetOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          {isCheatSheetOpen && (
            <div className="p-4 border-t border-[var(--border-subtle)] space-y-4 text-meta text-[var(--text-subtle)] max-h-[25rem] overflow-y-auto">
              <div>
                <Typography variant="label" className="mb-1 block">Dynamic Formula Variables</Typography>
                <Typography component="p" className="mb-2">Put these bracketed tokens into any <strong>Amount</strong>, <strong>Stages</strong>, <strong>Chance</strong>, or <strong>Multiplier</strong> field to scale it:</Typography>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 bg-[var(--bg-panel)] p-2 rounded-control border border-[var(--border-subtle)]">
                  {FORMULA_VARIABLES.map(([token, meaning]) => (
                    <div key={token}><code className="font-mono font-semibold text-[var(--text-core)]">{token}</code> : {meaning}</div>
                  ))}
                </div>
              </div>

              <div>
                <Typography variant="label" className="mb-1 block">Formula Functions</Typography>
                <Typography component="p" className="mb-2">Standard operators (+, -, *, /) and parentheses work, alongside these helpers:</Typography>
                <div className="space-y-2 bg-[var(--bg-panel)] p-2 rounded-control border border-[var(--border-subtle)]">
                  <div><code className="font-mono font-semibold text-[var(--text-core)]">min(a, b)</code> : Returns the smaller of two values</div>
                  <div><code className="font-mono font-semibold text-[var(--text-core)]">max(a, b)</code> : Returns the larger of two values</div>
                  <div><code className="font-mono font-semibold text-[var(--text-core)]">abs(x)</code> : Returns the absolute/positive value of x</div>
                  <div>
                    <code className="font-mono font-semibold text-[var(--text-core)]">floor(x)</code> / <code className="font-mono font-semibold text-[var(--text-core)]">ceil(x)</code> / <code className="font-mono font-semibold text-[var(--text-core)]">round(x)</code> : Rounding operations
                  </div>
                </div>
              </div>

              <div>
                <Typography variant="label" className="mb-1 block">Example Formulas</Typography>
                <div className="space-y-1">
                  <div><strong>Level-Scaled Flat Damage:</strong> <code className="bg-[var(--bg-surface)] px-1 py-0.5 rounded-chip font-mono text-meta text-[var(--text-core)]">[user.level] * 2</code></div>
                  <div><strong>Stat-Dependent Healing:</strong> <code className="bg-[var(--bg-surface)] px-1 py-0.5 rounded-chip font-mono text-meta text-[var(--text-core)]">[user.special-attack] * 0.5</code></div>
                  <div><strong>Complex Threshold Boost:</strong> <code className="bg-[var(--bg-surface)] px-1 py-0.5 rounded-chip font-mono text-meta text-[var(--text-core)]">max(5, [user.level] * 3)</code></div>
                  <div><strong>Recoil scaled by base power:</strong> <code className="bg-[var(--bg-surface)] px-1 py-0.5 rounded-chip font-mono text-meta text-[var(--text-core)]">[user.max_hp] / 16 + ([move.base_power] / 10)</code></div>
                </div>
              </div>
            </div>
          )}
        </Card>
      </FormSection>

      {visibleLogs.length > 0 && (
        <FormSection title="Battle log lines" description="The combat log lines the engine prints for this ability.">
          <div className="space-y-3">
            {visibleLogs.map((cfg) => (
              <Card key={cfg.key} variant="well" padding="sm">
                <div className="flex flex-wrap justify-between items-center gap-x-3 mb-1">
                  <Typography component="span" className="text-body font-semibold text-[var(--text-core)]">{cfg.label}</Typography>
                  <Typography component="span" className="text-meta text-[var(--text-subtle)]">Variables: <code className="bg-[var(--bg-surface)] px-1 py-0.5 rounded-chip font-mono text-meta text-[var(--text-core)]">{cfg.variables}</code></Typography>
                </div>
                <Input
                  type="text"
                  aria-label={cfg.label}
                  placeholder={`Default: ${cfg.defaultVal}`}
                  value={ability.custom_logs?.[cfg.key] ?? ''}
                  onChange={(e: any) => {
                    const logs = { ...(ability.custom_logs || {}) };
                    if (e.target.value.trim() === '') delete logs[cfg.key];
                    else logs[cfg.key] = e.target.value;
                    setAbility({ ...ability, custom_logs: logs });
                  }}
                  className="w-full mt-1"
                />
              </Card>
            ))}
          </div>
        </FormSection>
      )}
    </HomebrewWorkspace>
  );
}
