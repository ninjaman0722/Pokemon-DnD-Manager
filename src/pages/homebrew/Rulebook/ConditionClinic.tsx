import { useState } from 'react';
import { Save, Syringe, Zap, AlertTriangle } from 'lucide-react';
import DynamicRuleBuilder from '../../../components/organisms/DynamicRuleBuilder';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Button } from '../../../components/atoms/Button';
import { Input } from '../../../components/atoms/Input';
import { Textarea } from '../../../components/atoms/Textarea';
import { saveCustom } from '../../../firebase/db';
import { showAlert } from '../../../store/zustand/useDialogStore';

export default function ConditionClinic({ campaignId }: { campaignId: string }) {
  const [isSaving, setIsSaving] = useState(false);

  const [condition, setCondition] = useState({
    id: 'new-custom-condition',
    name: 'New Custom Condition',
    color_hex: '#ef4444',
    abbreviation: 'CST',
    is_volatile: false, // Volatile clears on switch out (like confusion)
    cure_condition: 'DC 15 Medicine Check or Full Heal',
    description: '',
    catch_dc_modifier: -2,
    triggers: [] as any[]
  });

  const handleSave = async () => {
    if (!campaignId) {
      showAlert('Error: No active campaign detected.');
      return;
    }
    if (!condition.name.trim()) {
      showAlert('Error: Condition name cannot be empty.');
      return;
    }
    setIsSaving(true);
    try {
      await saveCustom(campaignId, 'conditions', condition);
      showAlert(`Condition "${condition.name}" saved successfully!`);
    } catch (e) {
      console.error(e);
      showAlert('Failed to save custom condition.');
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
              <Syringe size={28} className="text-[var(--color-hp-low)]" /> Condition Clinic
            </Typography>
            <Typography variant="body" color="subtle" className="mt-1">Invent custom status afflictions, D&D exhaustion mechanics, and narrative ailments.</Typography>
          </div>
          <Button variant="primary" onClick={handleSave} disabled={isSaving}>
            <Save size={18} />
            {isSaving ? 'Saving...' : 'Save Condition'}
          </Button>
        </header>


        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column: Properties & Preview */}
          <div className="lg:col-span-1 space-y-6">
            <Card variant="panel" padding="lg" elevation={1}>
              <Typography variant="h3" className="mb-4">
                Core Identity
              </Typography>
              
              <div className="space-y-4">
                <div>
                  <Typography variant="label" className="mb-1 block">Status Name</Typography>
                  <Input 
                    type="text" 
                    value={condition.name}
                    onChange={(e) => setCondition({...condition, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-')})}
                    className="capitalize font-bold"
                    placeholder="e.g., Bleed, Frightened"
                  />
                </div>
                
                <div className="flex gap-4">
                  <div className="flex-1">
                    <Typography variant="label" className="mb-1 block">Abbreviation (3 Letters)</Typography>
                    <Input 
                      type="text" 
                      maxLength={3}
                      value={condition.abbreviation}
                      onChange={(e) => setCondition({...condition, abbreviation: e.target.value.toUpperCase()})}
                      className="font-mono font-bold uppercase"
                    />
                  </div>
                  <div>
                    <Typography variant="label" className="mb-1 block">Badge Color</Typography>
                    <div className="flex gap-2">
                      <input 
                        type="color" 
                        value={condition.color_hex}
                        onChange={(e) => setCondition({...condition, color_hex: e.target.value})}
                        className="w-12 h-12 rounded cursor-pointer bg-[var(--bg-surface)] border-2 border-[var(--border-subtle)] p-1 shadow-inner"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            <Card variant="surface" padding="md" elevation={1}>
              <Typography variant="h4" className="mb-4">
                VTT Preview
              </Typography>
              <div className="flex justify-center items-center gap-3 py-6 bg-black/40 rounded-lg border-2 border-[var(--border-subtle)] shadow-inner">
                <Typography 
                  variant="caption"
                  className="px-3 py-1 rounded text-xs font-black uppercase tracking-widest border border-white/20 shadow-[var(--shadow-card)] block"
                  style={{ backgroundColor: condition.color_hex, color: 'white', textShadow: '0 1px 2px rgba(0,0,0,0.8)' }}
                >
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
                 This status will automatically be injected into the Catch Mechanics engine, modifying the target's DC by the value you set.
               </Typography>
            </Card>
          </div>

          {/* Right Column: The Editor */}
          <div className="lg:col-span-2 space-y-6">
            <Card variant="panel" padding="lg" elevation={1}>
              
              <div className="mb-6">
                <Typography variant="label" className="mb-1 block">Status Description</Typography>
                <Textarea 
                  value={condition.description}
                  onChange={(e) => setCondition({...condition, description: e.target.value})}
                  rows={2}
                  placeholder="e.g., The target is bleeding and loses 1/16 of its max HP at the end of each turn."
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div>
                  <Typography variant="label" className="mb-1 block">Cure Requirement</Typography>
                  <Input 
                    type="text" 
                    value={condition.cure_condition}
                    onChange={(e) => setCondition({...condition, cure_condition: e.target.value})}
                    placeholder="e.g., DC 15 Medicine Check or Full Heal"
                  />
                  <Typography variant="caption" color="subtle" className="mt-1 block">Visible to the DM as a reminder for how to clear the status.</Typography>
                </div>

                <div>
                  <Typography variant="label" className="mb-1 block">Catch DC Modifier</Typography>
                  <Input 
                    type="number" 
                    min={0} max={20}
                    value={Math.abs(condition.catch_dc_modifier)}
                    onChange={(e) => setCondition({...condition, catch_dc_modifier: -(parseInt(e.target.value) || 0)})}
                    className="w-full"
                    slotProps={{
                      input: {
                        startAdornment: <Typography variant="caption" className="opacity-50 pl-3 font-mono font-bold">-</Typography>
                      }
                    }}
                  />
                  <Typography variant="caption" color="subtle" className="mt-1 block">How much this condition lowers a Pokémon's Catch DC (e.g., Sleep is -5).</Typography>
                </div>
              </div>

              <Card variant="surface" padding="md" className="mb-8 border-2" elevation={1}>
                <label className="flex items-start gap-3 cursor-pointer group">
                  <div className="mt-1">
                    <div className={`w-10 h-5 rounded-full p-1 transition-colors flex items-center shadow-inner ${condition.is_volatile ? 'bg-[var(--color-primary)]' : 'bg-[var(--bg-panel)] border border-[var(--border-subtle)]'}`}>
                      <div className={`bg-[var(--text-core)] w-3 h-3 rounded-full shadow-md transform transition-transform ${condition.is_volatile ? 'translate-x-5' : ''}`}></div>
                    </div>
                  </div>
                  <div className="flex-1">
                    <Typography variant="h4">
                      Volatile Condition
                    </Typography>
                    <Typography variant="caption" color="subtle" className="mt-1 block">If checked, this status automatically cures itself when the Pokémon switches out of battle or combat ends (e.g., Confusion, Flinch, Infatuation).</Typography>
                  </div>
                  <input 
                    type="checkbox" 
                    className="hidden" 
                    checked={condition.is_volatile} 
                    onChange={(e) => setCondition({...condition, is_volatile: e.target.checked})} 
                  />
                </label>
              </Card>

              {/* Trigger Engine */}
              <div className="border-t border-[var(--border-subtle)] pt-6">
                <div className="flex justify-between items-end mb-4">
                  <div>
                    <Typography variant="h3" className="flex items-center gap-2 mb-1">
                      <Zap size={18} className="text-[var(--color-hp-med)]"/>
                      Status Mechanics
                    </Typography>
                    <Typography variant="caption" color="subtle" className="block">Advanced Node Builder: Define exactly what this affliction does to the host.</Typography>
                  </div>
                </div>
                
                <DynamicRuleBuilder
                  campaignId={campaignId}
                  rules={condition.triggers} 
                  onChange={(newRules: any[]) => setCondition({...condition, triggers: newRules})} 
                />

              </div>

            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
