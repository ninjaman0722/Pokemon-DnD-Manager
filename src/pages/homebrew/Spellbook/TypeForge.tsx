import { useState } from 'react';
import { Save, Shield, Zap, AlertTriangle } from 'lucide-react';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Button } from '../../../components/atoms/Button';
import { Input } from '../../../components/atoms/Input';
import { saveCustom } from '../../../firebase/db';
import { showAlert } from '../../../store/zustand/useDialogStore';

const OFFICIAL_TYPES = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 
  'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'
];

const STATUSES = ['burn', 'paralysis', 'freeze', 'poison', 'sleep'];

export default function TypeForge({ campaignId }: { campaignId: string }) {
  const [isSaving, setIsSaving] = useState(false);

  const [typeName, setTypeName] = useState('New Type');
  const [colorHex, setColorHex] = useState('#ffffff');
  
  const [weaknesses, setWeaknesses] = useState<string[]>([]);
  const [resistances, setResistances] = useState<string[]>([]);
  const [immunities, setImmunities] = useState<string[]>([]);

  const [superEffective, setSuperEffective] = useState<string[]>([]);
  const [notVeryEffective, setNotVeryEffective] = useState<string[]>([]);
  const [noEffect, setNoEffect] = useState<string[]>([]);
  const [statusImmunities, setStatusImmunities] = useState<string[]>([]);

  const handleToggle = (list: string[], setList: Function, type: string) => {
    if (list.includes(type)) {
      setList(list.filter(t => t !== type));
    } else {
      setList([...list, type]);
    }
  };

  const handleSave = async () => {
    if (!campaignId) {
      showAlert('Error: No active campaign detected.');
      return;
    }
    if (!typeName.trim()) {
      showAlert('Error: Type name cannot be empty.');
      return;
    }
    setIsSaving(true);
    try {
      await saveCustom(campaignId, 'types', {
        name: typeName,
        color_hex: colorHex,
        weak_to: weaknesses,
        resistant_to: resistances,
        immune_to: immunities,
        strong_against: superEffective,
        weak_against: notVeryEffective,
        no_effect_against: noEffect,
        status_immunities: statusImmunities
      });
      showAlert(`Type "${typeName}" saved successfully!`);
    } catch (e) {
      console.error(e);
      showAlert('Failed to save custom type.');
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
              🔮 Type Forge
            </Typography>
            <Typography variant="body" color="subtle" className="mt-1">Invent new Pokémon Typings and define their combat matchups.</Typography>
          </div>
          <Button variant="primary" onClick={handleSave} disabled={isSaving}>
            <Save size={18} />
            {isSaving ? 'Saving...' : 'Save Type'}
          </Button>
        </header>


        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column: Core Identity & Preview */}
          <div className="lg:col-span-1 space-y-6">
            <Card variant="panel" padding="lg" elevation={1}>
              <Typography variant="h3" className="mb-4">
                Core Identity
              </Typography>
              
              <div className="space-y-4">
                <div>
                  <Typography variant="label" className="mb-1 block">Type Name</Typography>
                  <Input 
                    type="text" 
                    value={typeName}
                    onChange={(e) => setTypeName(e.target.value)}
                    className="capitalize font-bold"
                  />
                </div>
                
                <div>
                  <Typography variant="label" className="mb-1 block">UI Color (Hex)</Typography>
                  <div className="flex gap-2">
                    <input 
                      type="color" 
                      value={colorHex}
                      onChange={(e) => setColorHex(e.target.value)}
                      className="w-12 h-12 rounded cursor-pointer bg-[var(--bg-surface)] border-2 border-[var(--border-subtle)] p-1 shadow-inner"
                    />
                    <Input 
                      type="text" 
                      value={colorHex}
                      onChange={(e) => setColorHex(e.target.value)}
                      className="flex-1 font-mono"
                    />
                  </div>
                </div>
              </div>
            </Card>

            <Card variant="panel" padding="lg" elevation={1}>
              <Typography variant="h3" className="mb-1">Status Immunities</Typography>
              <Typography variant="caption" color="subtle" className="mb-3 block">Pokémon of this type can never get these (like Fire can't be burned).</Typography>
              <div className="flex flex-wrap gap-2">
                {STATUSES.map(s => (
                  <Button key={s} variant={statusImmunities.includes(s) ? 'primary' : 'outline'} aria-pressed={statusImmunities.includes(s)}
                    onClick={() => handleToggle(statusImmunities, setStatusImmunities, s)} className="capitalize">
                    {s}
                  </Button>
                ))}
              </div>
            </Card>

            <Card variant="surface" padding="md" elevation={1}>
              <Typography variant="h4" className="mb-4">
                VTT Preview
              </Typography>
              <div className="flex justify-center py-6 bg-black/40 rounded-lg border-2 border-[var(--border-subtle)] shadow-inner">
                <Typography component="span" className="px-6 py-2 rounded-full font-bold uppercase tracking-widest border border-white/20 shadow-[var(--shadow-card)] text-sm bg-[var(--type-color)] text-white drop-shadow-md"
                  style={{ '--type-color': colorHex } as React.CSSProperties}>
                  {typeName || 'Type Name'}
                </Typography>
              </div>
              <Typography variant="caption" color="subtle" className="mt-4 text-center block">
                This type will automatically appear in the Bestiary and Move Forge dropdowns once saved.
              </Typography>
            </Card>
            
            <Card variant="surface" padding="md" className="border-l-4 border-l-[var(--color-hp-med)]" elevation={1}>
               <Typography variant="h4" className="text-[var(--color-hp-med)] flex items-center gap-2 mb-2">
                  <AlertTriangle size={16} />
                  Campaign Scoped
               </Typography>
               <Typography variant="caption" color="subtle" className="block">
                 This custom type is saved exclusively to your current <strong>Campaign Database</strong>. It injects into your local session's math engine, ensuring your homebrew doesn't bleed into other campaigns.
               </Typography>
            </Card>
          </div>

          {/* Right Column: The Matchup Matrix */}
          <div className="lg:col-span-2 space-y-6">
            <Card variant="panel" padding="lg" elevation={1}>
              
              {/* DEFENSIVE PROFILE */}
              <div className="mb-10">
                <Typography variant="h3" className="mb-1 flex items-center gap-2">
                  <Shield size={22} className="text-[var(--color-primary)]"/>
                  Defensive Profile
                </Typography>
                <Typography variant="caption" color="subtle" className="mb-6 block text-sm">How does <strong className="text-[var(--text-core)] capitalize">{typeName}</strong> take damage when attacked by other types?</Typography>
                
                <div className="space-y-6">
                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="text-[var(--color-hp-low)] mb-3 border-b border-[var(--color-hp-low)]/30 pb-2 block">Weak To (Takes 2x Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`weak-${t}`} 
                          size="sm"
                          variant={weaknesses.includes(t) ? 'danger' : 'ghost'} 
                          onClick={() => handleToggle(weaknesses, setWeaknesses, t)}
                          className={weaknesses.includes(t) ? '!border-[var(--color-hp-low)]' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>

                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="text-[var(--color-hp-high)] mb-3 border-b border-[var(--color-hp-high)]/30 pb-2 block">Resists (Takes 0.5x Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`resist-${t}`} 
                          size="sm"
                          variant={resistances.includes(t) ? 'success' : 'ghost'} 
                          onClick={() => handleToggle(resistances, setResistances, t)}
                          className={resistances.includes(t) ? '!text-[var(--color-hp-high)] !bg-[var(--color-hp-high)]/20 !border-[var(--color-hp-high)]' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>

                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="mb-3 border-b border-[var(--border-subtle)] pb-2 block">Immune To (Takes 0 Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`immune-${t}`} 
                          size="sm"
                          variant={immunities.includes(t) ? 'action' : 'ghost'} 
                          onClick={() => handleToggle(immunities, setImmunities, t)}
                          className={immunities.includes(t) ? '!bg-[var(--text-core)] !text-[var(--bg-surface)]' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>
                </div>
              </div>

              {/* OFFENSIVE PROFILE */}
              <div className="border-t border-[var(--border-subtle)] pt-8">
                <Typography variant="h3" className="mb-1 flex items-center gap-2">
                  <Zap size={22} className="text-[var(--color-hp-med)]"/>
                  Offensive Profile
                </Typography>
                <Typography variant="caption" color="subtle" className="mb-6 block text-sm">How do <strong className="text-[var(--text-core)] capitalize">{typeName}</strong>-type moves deal damage against other types?</Typography>
                
                <div className="space-y-6">
                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="text-[var(--color-hp-med)] mb-3 border-b border-[var(--color-hp-med)]/30 pb-2 block">Super Effective Against (Deals 2x Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`super-${t}`} 
                          size="sm"
                          variant={superEffective.includes(t) ? 'outline' : 'ghost'} 
                          selected={superEffective.includes(t)}
                          onClick={() => handleToggle(superEffective, setSuperEffective, t)}
                          className={superEffective.includes(t) ? '!border-[var(--color-hp-med)] !bg-[var(--color-hp-med)]/20 !text-[var(--color-hp-med)]' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>

                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="text-orange-400 mb-3 border-b border-orange-900/50 pb-2 block">Not Very Effective Against (Deals 0.5x Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`notvery-${t}`} 
                          size="sm"
                          variant={notVeryEffective.includes(t) ? 'outline' : 'ghost'} 
                          onClick={() => handleToggle(notVeryEffective, setNotVeryEffective, t)}
                          className={notVeryEffective.includes(t) ? '!border-orange-500 !bg-orange-500/20 !text-orange-400' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>

                  <Card variant="surface" padding="md" elevation={1}>
                    <Typography variant="label" className="mb-3 border-b border-[var(--border-subtle)] pb-2 block">No Effect Against (Deals 0 Damage)</Typography>
                    <div className="flex flex-wrap gap-2">
                      {OFFICIAL_TYPES.map(t => (
                        <Button 
                          key={`noeff-${t}`} 
                          size="sm"
                          variant={noEffect.includes(t) ? 'action' : 'ghost'} 
                          onClick={() => handleToggle(noEffect, setNoEffect, t)}
                          className={noEffect.includes(t) ? '!bg-[var(--text-core)] !text-[var(--bg-surface)]' : 'border border-[var(--border-subtle)]'}
                        >
                          {t}
                        </Button>
                      ))}
                    </div>
                  </Card>
                </div>
              </div>

            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
