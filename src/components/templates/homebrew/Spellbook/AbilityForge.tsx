import { useState } from 'react';
import { Search, Save, Copy, Zap, ShieldAlert, Sparkles, MessageSquare } from 'lucide-react';
import DynamicRuleBuilder from '../../../organisms/DynamicRuleBuilder';
import { Card } from '../../../atoms/Card';
import { Typography } from '../../../atoms/Typography';
import { Button } from '../../../atoms/Button';
import { Input } from '../../../atoms/Input';
import { Select } from '../../../atoms/Select';
import { Textarea } from '../../../atoms/Textarea';
import { saveCustomAbility } from '../../../../firebase/db';

export default function AbilityForge({ campaignId }: { campaignId: string }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState('');

  const [ability, setAbility] = useState({
    id: 'new-custom-ability',
    name: 'New Custom Ability',
    description: '',
    is_narrative_only: false,
    narrative_badge: '',
    passive_modifiers: {
      stat_target: 'none',
      multiplier: 1
    },
    triggers: [] as any[]
  });

  const STAT_TARGETS = [
    { value: 'none', label: 'None' },
    { value: 'attack', label: 'Attack' },
    { value: 'defense', label: 'Defense' },
    { value: 'special-attack', label: 'Special Attack' },
    { value: 'special-defense', label: 'Special Defense' },
    { value: 'speed', label: 'Speed' },
    { value: 'evasion', label: 'Evasion' },
    { value: 'accuracy', label: 'Accuracy' }
  ];

  const handleFetch = async () => {
    if (!searchQuery.trim()) return;
    setIsCloning(true);
    setCloneError('');
    try {
      const cleanQuery = searchQuery.toLowerCase().trim().replace(/\s+/g, '-');
      const response = await fetch(`https://pokeapi.co/api/v2/ability/${cleanQuery}`);
      if (!response.ok) throw new Error('Ability not found');
      const data = await response.json();
      
      const niceName = data.name.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const desc = data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect || 
                   data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text || '';

      setAbility({
        ...ability,
        id: data.name,
        name: niceName,
        description: desc
      });
    } catch (err) {
      setCloneError('Ability not found. Check spelling.');
    } finally {
      setIsCloning(false);
    }
  };

  const handleSave = async () => {
    if (!campaignId) {
      alert("Error: No campaign context. Please enter the homebrew engine from within a campaign.");
      return;
    }
    try {
      await saveCustomAbility(campaignId, ability);
      alert(`Successfully saved ability ${ability.name} to campaign abilities!`);
    } catch (error) {
      console.error(error);
      alert("Failed to save ability. See console.");
    }
  };

  return (
    <div className="mt-4 relative">
      <div className="max-w-5xl mx-auto pb-12">
        {/* Header */}
        <header className="flex justify-between items-center mb-6 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <Typography variant="h1" className="flex items-center gap-2">
              🧬 Ability Forge
            </Typography>
            <Typography variant="body" color="subtle" className="mt-1">Create passive perks, reactive effects, and narrative rules for the VTT.</Typography>
          </div>
          <Button variant="success" onClick={handleSave}>
            <Save size={18} />
            Save to Campaign
          </Button>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column: Search & Clone */}
          <div className="lg:col-span-1 space-y-6">
            <Card variant="panel" padding="lg">
              <Typography variant="h3" className="mb-4 flex items-center gap-2">
                <Copy size={20} className="text-blue-400" />
                Clone Official Base
              </Typography>
              <div className="relative mb-2 flex">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 opacity-50" size={18} />
                <Input 
                  type="text" 
                  placeholder="Search PokéAPI (e.g., Intimidate)..."
                  className="pl-10 pr-24"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <Button 
                  variant="primary"
                  size="sm"
                  className="absolute right-1 top-1 bottom-1 px-3"
                  onClick={handleFetch}
                  disabled={isCloning}
                >
                  {isCloning ? '...' : 'Fetch'}
                </Button>
              </div>
              {cloneError && <Typography variant="caption" className="text-red-400 block mt-1">{cloneError}</Typography>}
            </Card>

            <Card variant="surface" padding="md" className="border-l-4 border-l-[var(--color-brand)]">
               <Typography variant="h4" className="text-[var(--color-brand)] flex items-center gap-2 mb-2">
                  <ShieldAlert size={16} />
                  Rule Breaking
               </Typography>
               <Typography variant="caption" color="subtle" className="block">
                 Abilities fundamentally break the standard rules of the game. If an effect is too complex to automate (like <em>Illusion</em> or <em>Trace</em>), check the <strong>Narrative Override</strong> box to simply display a sticky reminder for the DM.
               </Typography>
            </Card>
          </div>

          {/* Right Column: The Editor */}
          <div className="lg:col-span-2 space-y-6">
            <Card variant="panel" padding="lg">
              
              {/* Core Identity */}
              <div className="space-y-4 mb-8">
                <div>
                  <Typography variant="label" className="mb-1 block">Ability Name</Typography>
                  <Input 
                    type="text" 
                    value={ability.name}
                    onChange={(e) => setAbility({...ability, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-')})}
                    className="text-lg font-bold"
                  />
                </div>
                
                <div>
                  <Typography variant="label" className="mb-1 block">Effect Description (Player Facing)</Typography>
                  <Textarea 
                    value={ability.description}
                    onChange={(e) => setAbility({...ability, description: e.target.value})}
                    rows={2}
                    placeholder="e.g., Lowers the opposing Pokémon's Attack stat when entering the battle."
                  />
                </div>
              </div>

              {/* The Narrative Override */}
              <div className={`mb-8 p-4 rounded-xl border-2 transition-colors ${ability.is_narrative_only ? 'bg-purple-900/20 border-purple-500/50' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)]'}`}>
                <div className="flex items-start gap-3">
                  <div className="mt-1">
                    <label className="flex items-center cursor-pointer group">
                      <div className={`w-10 h-5 rounded-full p-1 transition-colors flex items-center shadow-inner ${ability.is_narrative_only ? 'bg-purple-500' : 'bg-[var(--bg-panel)] border border-[var(--border-subtle)]'}`}>
                        <div className={`bg-[var(--text-core)] w-3 h-3 rounded-full shadow-md transform transition-transform ${ability.is_narrative_only ? 'translate-x-5' : ''}`}></div>
                      </div>
                      <input 
                        type="checkbox" 
                        className="hidden" 
                        checked={ability.is_narrative_only} 
                        onChange={(e) => setAbility({...ability, is_narrative_only: e.target.checked})} 
                      />
                    </label>
                  </div>
                  <div className="flex-1">
                    <Typography variant="h3" className="flex items-center gap-2">
                      <MessageSquare size={16} className={ability.is_narrative_only ? 'text-purple-400' : 'opacity-50'} />
                      Narrative Override Only
                    </Typography>
                    <Typography variant="caption" color="subtle" className="mt-1 mb-3 block">Check this if the ability is purely narrative or too complex to code. It disables math automation and instead pins a highly visible badge to the DM's VTT screen.</Typography>
                    
                    {ability.is_narrative_only && (
                      <div className="animate-in fade-in slide-in-from-top-2">
                        <Typography variant="label" className="text-purple-300 mb-1 block">DM Badge Text</Typography>
                        <Input 
                          type="text" 
                          value={ability.narrative_badge}
                          onChange={(e) => setAbility({...ability, narrative_badge: e.target.value})}
                          placeholder="e.g., [ABILITY: ILLUSION - User is disguised. Click here to reveal.]"
                          className="!bg-purple-950/50 !border-purple-800 !text-purple-200 focus:!border-purple-400 font-mono"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {!ability.is_narrative_only && (
                <>
                  {/* Passive Modifiers */}
                  <div className="mb-8 border-t border-[var(--border-subtle)] pt-6">
                    <Typography variant="h3" className="mb-1 flex items-center gap-2">
                      <Sparkles size={18} className="text-[var(--color-brand)]"/>
                      Passive Stat Modifiers
                    </Typography>
                    <Typography variant="caption" color="subtle" className="mb-4 block">Always active while the Pokémon is conscious (e.g., Huge Power doubles Attack).</Typography>
                    
                    <Card variant="surface" padding="md" className="flex gap-4 items-end">
                      <div className="flex-1">
                        <Typography variant="label" className="mb-1 block">Stat Target</Typography>
                        <Select 
                          value={ability.passive_modifiers.stat_target}
                          onChange={(e) => setAbility({...ability, passive_modifiers: {...ability.passive_modifiers, stat_target: e.target.value}})}
                        >
                          {STAT_TARGETS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                        </Select>
                      </div>
                      
                      <div className="w-32">
                        <Typography variant="label" className="mb-1 block">Multiplier</Typography>
                        <Input 
                          type="number" 
                          step="0.5"
                          value={ability.passive_modifiers.multiplier}
                          onChange={(e) => setAbility({...ability, passive_modifiers: {...ability.passive_modifiers, multiplier: parseFloat(e.target.value) || 1}})}
                          disabled={ability.passive_modifiers.stat_target === 'none'}
                          className="w-full"
                          slotProps={{
                            input: {
                              startAdornment: <Typography variant="caption" className="opacity-50 pl-3 font-mono text-sm">x</Typography>
                            }
                          }}
                        />
                      </div>
                    </Card>
                  </div>

                  {/* Trigger Engine */}
                  <div className="border-t border-[var(--border-subtle)] pt-6">
                    <Typography variant="h3" className="mb-1 flex items-center gap-2">
                      <Zap size={18} className="text-[var(--color-hp-med)]"/>
                      Reactive Event Triggers
                    </Typography>
                    <Typography variant="caption" color="subtle" className="mb-4 block">Advanced Node Builder: Define exactly what this ability does in combat.</Typography>
                    
                    <DynamicRuleBuilder 
                      rules={ability.triggers} 
                      onChange={(newRules: any[]) => setAbility({...ability, triggers: newRules})} 
                    />

                  </div>
                </>
              )}

            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
