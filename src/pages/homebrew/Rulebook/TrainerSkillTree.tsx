import { Info } from 'lucide-react';
import DynamicRuleBuilder from '../../../components/organisms/DynamicRuleBuilder';
import { HomebrewWorkspace } from '../../../components/organisms/HomebrewWorkspace';
import { Card } from '../../../components/atoms/Card';
import { FormSection, FieldGroup } from '../../../components/molecules/FormSection';
import { Tabs } from '../../../components/molecules/Tabs';
import { Typography } from '../../../components/atoms/Typography';
import { Input } from '../../../components/atoms/Input';
import { Textarea } from '../../../components/atoms/Textarea';
import { useHomebrewWorkspace } from '../../../hooks/useHomebrewWorkspace';
import { TrainerSkillMechanics } from '../../../engine/data/skills';
import { slugify } from '../../../utils/slug';

const BLANK_SKILL = {
  id: 'new-trainer-skill',
  name: 'New Trainer Skill / Aura',
  type: 'aura', // aura, action, passive
  requirements: '',
  description: '',
  triggers: [] as any[]
};
type SkillDraft = typeof BLANK_SKILL;

const TYPES = [
  { value: 'aura', label: 'Party aura', hint: 'A constant buff on the field.' },
  { value: 'action', label: 'Combat action', hint: 'Uses the trainer\'s action economy.' },
  { value: 'passive', label: 'Narrative passive', hint: 'Out of combat; no battle effect.' }
];

/** A one-line note in a quiet well (SYSTEM.md §9 EmptyState, left-aligned). */
const EmptyNote = ({ children }: { children: React.ReactNode }) => (
  <Card variant="well" padding="md" className="flex gap-2 items-start">
    <Info size={16} className="text-[var(--text-subtle)] shrink-0 mt-0.5" />
    <Typography component="p" className="text-body text-[var(--text-subtle)]">{children}</Typography>
  </Card>
);

const officialSkill = (slug: string) => ({ id: slugify(slug), name: slug, type: 'aura', description: 'Official skill loaded from the engine data.', triggers: TrainerSkillMechanics[slug] || [] });

export default function TrainerSkillTree({ campaignId }: { campaignId: string }) {
  const ws = useHomebrewWorkspace<SkillDraft>({
    campaignId, kind: 'skills', noun: 'skill',
    blank: BLANK_SKILL, normalize: (raw: any) => ({ ...BLANK_SKILL, ...raw, triggers: raw.triggers || [] }),
    fromApi: officialSkill, offline: officialSkill,
    prepareSave: (d) => (d.name.trim() ? d : 'Skill name cannot be empty.')
  });
  const { draft: skill, setDraft: setSkill } = ws;

  return (
    <HomebrewWorkspace
      title="Trainer Skill Tree"
      subtitle="Design D&D-style classes, feats, and party synergies for the human players."
      noun="skill"
      ws={ws}
      blankId={BLANK_SKILL.id}
      baseIds={Object.keys(TrainerSkillMechanics)}
      customSubtitle={(sk) => sk.type}
      sidebarExtra={
        <FieldGroup title="Party synergies">
          <Typography component="p" className="text-meta text-[var(--text-subtle)]">
            Skills set as <strong>Auras</strong> apply their triggers to every active Pokémon controlled by the Trainer who equips the skill.
          </Typography>
        </FieldGroup>
      }
    >
      <FormSection title="Identity">
        <div className="space-y-4">
          <div>
            <Typography variant="label" className="mb-1 block">Skill / Perk Name</Typography>
            <Input
              type="text"
              value={skill.name}
              onChange={(e) => setSkill({...skill, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-')})}
              className="font-semibold"
              placeholder="e.g., Blaze Master, Rallying Cry"
            />
          </div>

          <div>
            <Typography variant="label" className="mb-1 block">Skill Type</Typography>
            <Tabs
              variant="segmented"
              aria-label="Skill type"
              value={skill.type}
              onChange={(v) => setSkill({ ...skill, type: v })}
              items={TYPES}
            />
            <Typography component="p" className="mt-1 text-meta text-[var(--text-subtle)]">{TYPES.find(t => t.value === skill.type)?.hint}</Typography>
          </div>

          <div>
            <Typography variant="label" className="mb-1 block">Unlock Requirements (Optional)</Typography>
            <Input
              type="text"
              value={skill.requirements}
              onChange={(e) => setSkill({...skill, requirements: e.target.value})}
              placeholder="e.g., Must have 6 Fire-types in party, Player Level 5"
            />
          </div>

          <div>
            <Typography variant="label" className="mb-1 block">Effect Description</Typography>
            <Textarea
              value={skill.description}
              onChange={(e) => setSkill({...skill, description: e.target.value})}
              rows={3}
              placeholder="Describe the narrative or mechanical benefit of this skill."
            />
          </div>
        </div>
      </FormSection>

      <FormSection title="Skill mechanics" description={skill.type === 'passive' ? undefined : 'What this skill does in combat.'}>
        {skill.type === 'passive' ? (
          <EmptyNote>Passive skills are narrative and need no triggers. They show on the Trainer's character sheet.</EmptyNote>
        ) : (
          <DynamicRuleBuilder owner={'skill'}
            campaignId={campaignId}
            rules={skill.triggers}
            onChange={(newRules: any[]) => setSkill({...skill, triggers: newRules})}
          />
        )}
      </FormSection>
    </HomebrewWorkspace>
  );
}
