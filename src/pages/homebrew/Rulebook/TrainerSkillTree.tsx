import { useState } from 'react';
import { Save, GraduationCap, Medal, Star, Users, Zap } from 'lucide-react';
import DynamicRuleBuilder from '../../../components/organisms/DynamicRuleBuilder';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Button } from '../../../components/atoms/Button';
import { Input } from '../../../components/atoms/Input';
import { Textarea } from '../../../components/atoms/Textarea';
import { saveCustom } from '../../../firebase/db';
import { showAlert } from '../../../store/zustand/useDialogStore';

export default function TrainerSkillTree({ campaignId }: { campaignId: string }) {
  const [isSaving, setIsSaving] = useState(false);

  const [skill, setSkill] = useState({
    id: 'new-trainer-skill',
    name: 'New Trainer Skill / Aura',
    type: 'aura', // aura, action, passive
    requirements: '',
    description: '',
    triggers: [] as any[]
  });

  const TYPES = [
    { value: 'aura', label: 'Party Aura (Constant Field Buff)', icon: Star },
    { value: 'action', label: 'Combat Action (Uses Action Economy)', icon: Zap },
    { value: 'passive', label: 'Out-of-Combat Passive (Narrative)', icon: Medal }
  ];

  const handleSave = async () => {
    if (!campaignId) {
      showAlert('Error: No active campaign detected.');
      return;
    }
    if (!skill.name.trim()) {
      showAlert('Error: Skill name cannot be empty.');
      return;
    }
    setIsSaving(true);
    try {
      await saveCustom(campaignId, 'skills', skill);
      showAlert(`Trainer Skill "${skill.name}" saved successfully!`);
    } catch (e) {
      console.error(e);
      showAlert('Failed to save custom trainer skill.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mt-4 relative">
      <div className="max-w-5xl mx-auto pb-12">
        {/* Header */}
        <header className="flex justify-between items-center mb-6 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <Typography variant="h1" className="flex items-center gap-2">
              <GraduationCap size={28} className="text-[var(--color-primary)]" /> Trainer Skill Tree
            </Typography>
            <Typography variant="body" color="subtle" className="mt-1">Design D&D-style classes, feats, and party synergies for the human players.</Typography>
          </div>
          <Button variant="primary" onClick={handleSave} disabled={isSaving}>
            <Save size={18} />
            {isSaving ? 'Saving...' : 'Save Skill'}
          </Button>
        </header>


        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column: Types & Info */}
          <div className="lg:col-span-1 space-y-6">
            <Card variant="panel" padding="lg" elevation={1}>
              <Typography variant="h3" className="mb-4">Skill Type</Typography>
              <div className="space-y-2">
                {TYPES.map(t => {
                  const Icon = t.icon;
                  return (
                    <Button
                      key={t.value}
                      variant="outline"
                      selected={skill.type === t.value}
                      onClick={() => setSkill({...skill, type: t.value})}
                      fullWidth
                      className="justify-start px-4 py-3"
                    >
                      <Icon size={18} className="shrink-0" />
                      <Typography component="span" className="text-left">{t.label}</Typography>
                    </Button>
                  );
                })}
              </div>
            </Card>

            <Card variant="surface" padding="md" className="border-l-4 border-l-[var(--color-primary)]" elevation={1}>
               <Typography variant="h4" className="text-[var(--color-primary)] flex items-center gap-2 mb-2">
                  <Users size={16} />
                  Party Synergies
               </Typography>
               <Typography variant="caption" color="subtle" className="block">
                 Skills categorized as <strong>Auras</strong> will automatically apply their math engine triggers to all active Pokémon controlled by the Trainer who equips this skill!
               </Typography>
            </Card>
          </div>

          {/* Right Column: The Editor */}
          <div className="lg:col-span-2 space-y-6">
            <Card variant="panel" padding="lg" elevation={1}>
              
              <div className="flex gap-4 mb-6">
                <div className="flex-1">
                  <Typography variant="label" className="mb-1 block">Skill / Perk Name</Typography>
                  <Input 
                    type="text" 
                    value={skill.name}
                    onChange={(e) => setSkill({...skill, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-')})}
                    className="text-lg font-bold"
                    placeholder="e.g., Blaze Master, Rallying Cry"
                  />
                </div>
              </div>

              <div className="mb-6">
                <Typography variant="label" className="mb-1 block">Unlock Requirements (Optional)</Typography>
                <Input 
                  type="text" 
                  value={skill.requirements}
                  onChange={(e) => setSkill({...skill, requirements: e.target.value})}
                  className="font-mono"
                  placeholder="e.g., Must have 6 Fire-types in party, Player Level 5"
                />
              </div>

              <div className="mb-8">
                <Typography variant="label" className="mb-1 block">Effect Description</Typography>
                <Textarea 
                  value={skill.description}
                  onChange={(e) => setSkill({...skill, description: e.target.value})}
                  rows={3}
                  placeholder="Describe the narrative or mechanical benefit of this skill."
                />
              </div>

              {skill.type !== 'passive' && (
                <div className="border-t border-[var(--border-subtle)] pt-6">
                  <div className="flex justify-between items-end mb-4">
                    <div>
                      <Typography variant="h3" className="flex items-center gap-2 mb-1">
                        <Zap size={18} className="text-[var(--color-hp-med)]"/>
                        Skill Mechanics (VTT Injection)
                      </Typography>
                      <Typography variant="caption" color="subtle" className="block">Advanced Node Builder: Define exactly what this skill does in combat.</Typography>
                    </div>
                  </div>
                  
                  <DynamicRuleBuilder
                    campaignId={campaignId}
                    rules={skill.triggers} 
                    onChange={(newRules: any[]) => setSkill({...skill, triggers: newRules})} 
                  />
                </div>
              )}

              {skill.type === 'passive' && (
                <div className="border-t border-[var(--border-subtle)] pt-6 mt-6">
                  <Card variant="ghost" padding="lg" className="flex flex-col items-center justify-center text-center opacity-70" elevation={1}>
                    <Typography variant="body" color="subtle" className="italic">
                      Passive skills are purely narrative and do not require VTT math triggers. 
                      <br/>They simply display on the Trainer's digital character sheet.
                    </Typography>
                  </Card>
                </div>
              )}

            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
