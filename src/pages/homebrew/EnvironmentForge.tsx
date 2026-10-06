import { useState } from 'react';
import { Save, CloudRain, Mountain, Scissors, Zap } from 'lucide-react';
import DynamicRuleBuilder from '../../components/organisms/DynamicRuleBuilder';
import { Card } from '../../components/atoms/Card';
import { Typography } from '../../components/atoms/Typography';
import { Button } from '../../components/atoms/Button';
import { Input } from '../../components/atoms/Input';
import { NumberInput } from '../../components/atoms/NumberInput';
import { Textarea } from '../../components/atoms/Textarea';
import { saveCustom } from '../../firebase/db';
import { showAlert } from '../../store/zustand/useDialogStore';

export default function EnvironmentForge({ campaignId }: { campaignId: string }) {
  const [isSaving, setIsSaving] = useState(false);

  const [environment, setEnvironment] = useState({
    id: 'new-environment-effect',
    name: 'New Environment Effect',
    category: 'weather', // weather, terrain, hazard, lair_action
    duration: 5, // 0 means infinite
    description: '',
    triggers: [] as any[]
  });

  const CATEGORIES = [
    { value: 'weather', label: 'Weather Condition', icon: CloudRain },
    { value: 'terrain', label: 'Field Terrain', icon: Mountain },
    { value: 'hazard', label: 'Entry Hazard', icon: Scissors },
    { value: 'lair_action', label: 'Lair Action (Initiative 20)', icon: Zap }
  ];

  const handleSave = async () => {
    if (!campaignId) {
      showAlert('Error: No active campaign detected.');
      return;
    }
    if (!environment.name.trim()) {
      showAlert('Error: Environment name cannot be empty.');
      return;
    }
    setIsSaving(true);
    try {
      if (environment.category === 'hazard') {
        await saveCustom(campaignId, 'hazards', {
          name: environment.name,
          description: environment.description,
          triggers: environment.triggers
        });
      } else {
        await saveCustom(campaignId, 'environments', {
          name: environment.name,
          description: environment.description,
          triggers: environment.triggers,
          duration: environment.duration,
          type: environment.category
        });
      }
      showAlert(`Environment effect "${environment.name}" saved successfully!`);
    } catch (e) {
      console.error(e);
      showAlert('Failed to save environment effect.');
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
              🌍 Environment Forge
            </Typography>
            <Typography variant="body" color="subtle" className="mt-1">Shape the battlefield with custom Weather, Terrain, Entry Hazards, and Lair Actions.</Typography>
          </div>
          <Button variant="primary" onClick={handleSave} disabled={isSaving}>
            <Save size={18} />
            {isSaving ? 'Saving...' : 'Save to Campaign'}
          </Button>
        </header>


        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column: Categories & Info */}
          <div className="lg:col-span-1 space-y-6">
            <Card variant="panel" padding="lg" elevation={1}>
              <Typography variant="h3" className="mb-4">Effect Type</Typography>
              <div className="space-y-2">
                {CATEGORIES.map(cat => {
                  const Icon = cat.icon;
                  return (
                    <Button
                      key={cat.value}
                      variant="outline"
                      selected={environment.category === cat.value}
                      onClick={() => setEnvironment({...environment, category: cat.value})}
                      fullWidth
                      className="justify-start px-4 py-3"
                    >
                      <Icon size={18} />
                      {cat.label}
                    </Button>
                  );
                })}
              </div>
            </Card>

            <Card variant="surface" padding="md" className="border-l-4 border-l-[var(--color-hp-high)]" elevation={1}>
               <Typography variant="h4" className="text-[var(--color-hp-high)] flex items-center gap-2 mb-2">
                  <Mountain size={16} />
                  Tabletop Impact
               </Typography>
               <Typography variant="caption" color="subtle" className="block">
                 Global effects like Weather and Terrain automatically appear on the DM's Active Field Dashboard. Hazards are applied to specific sides of the field.
               </Typography>
            </Card>
          </div>

          {/* Right Column: The Editor */}
          <div className="lg:col-span-2 space-y-6">
            <Card variant="panel" padding="lg" className="shadow-xl" elevation={1}>
              
              {/* Core Identity */}
              <div className="flex gap-4 mb-6">
                <div className="flex-1">
                  <Typography variant="label" className="mb-1 block">Effect Name</Typography>
                  <Input 
                    type="text" 
                    value={environment.name}
                    onChange={(e) => setEnvironment({...environment, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-')})}
                    className="text-lg font-bold"
                    placeholder="e.g., Acid Rain, Caltrops"
                  />
                </div>
                <div className="w-1/3">
                  <Typography variant="label" className="mb-1 block">Duration (Turns)</Typography>
                  <div className="relative">
                    <NumberInput 
                      min={0}
                      value={environment.duration}
                      onChange={(val) => setEnvironment({...environment, duration: val || 0})}
                      className="font-bold font-mono text-center"
                    />
                    {environment.duration === 0 && (
                      <Typography component="span" className="absolute right-8 top-1/2 -translate-y-1/2 opacity-50 text-xs uppercase font-bold tracking-widest pointer-events-none">Infinite</Typography>
                    )}
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="mb-8">
                <Typography variant="label" className="mb-1 block">Environmental Description (Player Facing)</Typography>
                <Textarea 
                  value={environment.description}
                  onChange={(e) => setEnvironment({...environment, description: e.target.value})}
                  rows={2}
                  placeholder="e.g., A toxic downpour damages any non-Poison or Steel type Pokémon at the end of their turn."
                />
              </div>

              {/* Trigger Engine */}
              <div className="border-t border-[var(--border-subtle)] pt-6">
                <div className="flex justify-between items-end mb-4">
                  <div>
                    <Typography variant="h3" className="flex items-center gap-2 mb-1">
                      <Zap size={18} className="text-[var(--color-hp-med)]"/>
                      Environmental Mechanics
                    </Typography>
                    <Typography variant="caption" color="subtle" className="block">Advanced Node Builder: Define exactly how this environment interacts with combatants.</Typography>
                  </div>
                </div>
                
                {/* DYNAMIC RULE BUILDER COMPONENT */}
                <DynamicRuleBuilder
                  campaignId={campaignId}
                  rules={environment.triggers} 
                  onChange={(newRules: any[]) => setEnvironment({...environment, triggers: newRules})} 
                />

              </div>

            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
