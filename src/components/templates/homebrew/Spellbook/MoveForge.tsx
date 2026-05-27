import { useState } from 'react';
import { Search, Save, Copy, Zap, Swords, Map, Activity } from 'lucide-react';
import DynamicRuleBuilder from '../../../organisms/DynamicRuleBuilder';
import { Card } from '../../../atoms/Card';
import { Typography } from '../../../atoms/Typography';
import { Button } from '../../../atoms/Button';
import { Input } from '../../../atoms/Input';
import { Select } from '../../../atoms/Select';
import { NumberInput } from '../../../atoms/NumberInput';
import { Textarea } from '../../../atoms/Textarea';
import { saveCustomMove } from '../../../../firebase/db';

const OFFICIAL_TYPES = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 
  'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'
];

export default function MoveForge({ campaignId }: { campaignId: string }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState('');

  const [move, setMove] = useState({
    id: 'new-custom-move',
    name: 'New Custom Move',
    type: 'Normal',
    category: 'physical',
    base_power: 40,
    accuracy: 100,
    pp: 35,
    priority: 0,
    description: '',
    tabletop_mechanics: {
      range_type: 'melee', // self, melee, ranged
      range_distance: 5,
      is_aoe: false,
      aoe_shape: 'none', // radius, cone, line
      aoe_size: 0
    },
    triggers: [] as any[]
  });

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

  const handleMechanicChange = (field: string, value: any) => {
    setMove({
      ...move,
      tabletop_mechanics: {
        ...move.tabletop_mechanics,
        [field]: value
      }
    });
  };

  const handleFetch = async () => {
    if (!searchQuery.trim()) return;
    setIsCloning(true);
    setCloneError('');
    try {
      const cleanQuery = searchQuery.toLowerCase().trim().replace(/\s+/g, '-');
      const response = await fetch(`https://pokeapi.co/api/v2/move/${cleanQuery}`);
      if (!response.ok) throw new Error('Move not found');
      const data = await response.json();
      
      const niceName = data.name.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const typeNice = data.type.name.charAt(0).toUpperCase() + data.type.name.slice(1);
      const desc = data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect || 
                   data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text || '';

      setMove({
        ...move,
        id: data.name,
        name: niceName,
        type: OFFICIAL_TYPES.includes(typeNice) ? typeNice : 'Normal',
        category: data.damage_class?.name || 'physical',
        base_power: data.power || 0,
        accuracy: data.accuracy || 100,
        pp: data.pp || 20,
        priority: data.priority || 0,
        description: desc
      });
    } catch (err) {
      setCloneError('Move not found. Check spelling.');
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
      await saveCustomMove(campaignId, move);
      alert(`Successfully saved move ${move.name} to campaign spellbook!`);
    } catch (error) {
      console.error(error);
      alert("Failed to save move. See console.");
    }
  };

  return (
    <div className="mt-4 relative">
      <div className="max-w-5xl mx-auto pb-12">
        {/* Header */}
        <header className="flex justify-between items-center mb-6 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <Typography variant="h1" className="flex items-center gap-2">
              📖 Spellbook Lab (Move Forge)
            </Typography>
            <Typography variant="body" color="subtle" className="mt-1">Forge custom attacks with raw Pokémon math and tabletop grid mechanics.</Typography>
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
                <Copy size={20} className="text-[var(--color-brand)]" />
                Clone Official Base
              </Typography>
              <div className="relative mb-2 flex">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 opacity-50" size={18} />
                <Input 
                  type="text" 
                  placeholder="Search PokéAPI (e.g., Flamethrower)..."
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
              <Typography variant="caption" color="subtle" className="mt-3 block">
                Fetching an official move will populate its power, accuracy, PP, and basic description.
              </Typography>
            </Card>

            <Card variant="surface" padding="md">
              <Typography variant="h4" className="text-[var(--color-hp-med)] flex items-center gap-2 mb-4">
                <Activity size={20} />
                VTT Math Preview
              </Typography>
              <div className="space-y-3">
                <Typography variant="label">Expected Output:</Typography>
                <div className="bg-[var(--bg-panel)] shadow-inner p-3 rounded-xl border border-[var(--border-subtle)] font-mono text-xs opacity-70">
                  {move.category === 'status' ? (
                    "No raw damage calculation. Uses Effect Triggers only."
                  ) : (
                    <>
                      Raw Damage = <br/>
                      ((LevelFactor × {move.base_power || 0} × (A/D)) / 50) + 2
                    </>
                  )}
                </div>
                <Typography variant="caption" color="subtle" className="italic block">
                  Damage Engine applies STAB and Type Effectiveness dynamically during battle.
                </Typography>
              </div>
            </Card>
          </div>

          {/* Right Column: The Editor */}
          <div className="lg:col-span-2 space-y-6">
            <Card variant="panel" padding="lg">
              
              {/* Core Identity */}
              <div className="flex gap-4 mb-6">
                <div className="flex-1">
                  <Typography variant="label" className="mb-1 block">Move Name</Typography>
                  <Input 
                    type="text" 
                    value={move.name}
                    onChange={(e) => setMove({...move, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-')})}
                    className="text-lg font-bold"
                  />
                </div>
                <div className="w-1/3">
                  <Typography variant="label" className="mb-1 block">Type</Typography>
                  <Select 
                    value={move.type}
                    onChange={(e) => setMove({...move, type: e.target.value})}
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
                  value={move.description}
                  onChange={(e) => setMove({...move, description: e.target.value})}
                  rows={2}
                  placeholder="e.g., A powerful physical attack that may leave the target burned."
                />
              </div>

              {/* Core Combat Math */}
              <div className="mb-8 border-t border-[var(--border-subtle)] pt-6">
                <Typography variant="h3" className="mb-4 flex items-center gap-2">
                  <Swords size={18} className="text-[var(--color-hp-low)]"/>
                  Core Combat Math
                </Typography>
                
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                  <div className="col-span-2">
                    <Typography variant="label" className="mb-1 block">Category</Typography>
                    <Select 
                      value={move.category}
                      onChange={(e) => setMove({...move, category: e.target.value})}
                    >
                      {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </Select>
                  </div>
                  
                  <div>
                    <Typography variant="label" className="mb-1 block">Power</Typography>
                    <NumberInput 
                      value={move.base_power}
                      onChange={(val) => setMove({...move, base_power: val || 0})}
                      disabled={move.category === 'status'}
                      className="font-mono text-center disabled:opacity-50"
                    />
                  </div>
                  
                  <div>
                    <Typography variant="label" className="mb-1 block">Acc. (%)</Typography>
                    <NumberInput 
                      value={move.accuracy}
                      onChange={(val) => setMove({...move, accuracy: val || 0})}
                      className="font-mono text-center"
                    />
                  </div>
                  
                  <div>
                    <Typography variant="label" className="mb-1 block">PP</Typography>
                    <NumberInput 
                      value={move.pp}
                      onChange={(val) => setMove({...move, pp: val || 0})}
                      className="font-mono text-center"
                    />
                  </div>
                </div>
                
                <Card variant="surface" padding="sm" className="mt-4 flex items-center gap-4">
                  <div className="flex-1">
                    <Typography variant="h4" className="mb-1">Initiative Priority</Typography>
                    <Typography variant="caption" color="subtle" className="block">Normal moves are 0. Quick Attack is +1. Roar is -6.</Typography>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setMove({...move, priority: move.priority - 1})} className="border border-[var(--border-subtle)]">-</Button>
                    <span className="w-8 text-center font-mono font-bold text-lg">{move.priority > 0 ? `+${move.priority}` : move.priority}</span>
                    <Button variant="ghost" size="sm" onClick={() => setMove({...move, priority: move.priority + 1})} className="border border-[var(--border-subtle)]">+</Button>
                  </div>
                </Card>
              </div>

              {/* Tabletop & Grid Mechanics */}
              <div className="mb-8 border-t border-[var(--border-subtle)] pt-6">
                <Typography variant="h3" className="mb-4 flex items-center gap-2">
                  <Map size={18} className="text-[var(--color-hp-high)]"/>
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
                            variant={move.tabletop_mechanics.range_type === r.value ? 'primary' : 'ghost'}
                            size="sm"
                            onClick={() => handleMechanicChange('range_type', r.value)}
                            className="flex-1 py-1.5"
                          >
                            {r.label}
                          </Button>
                        ))}
                      </div>
                    </div>
                    {move.tabletop_mechanics.range_type === 'ranged' && (
                      <div className="flex items-center gap-3">
                        <Typography variant="body" color="subtle">Distance (ft):</Typography>
                        <NumberInput 
                          min={0}
                          step={5}
                          value={move.tabletop_mechanics.range_distance}
                          onChange={(val) => handleMechanicChange('range_distance', val || 0)}
                          className="w-24 font-mono text-center"
                        />
                        <Typography variant="caption" color="subtle">({Math.floor(move.tabletop_mechanics.range_distance / 5)} squares)</Typography>
                      </div>
                    )}
                  </div>
                  
                  {/* AoE */}
                  <div className="space-y-3 pl-0 md:pl-6 md:border-l border-[var(--border-subtle)]">
                    <label className="flex items-center gap-2 cursor-pointer group">
                      <div className={`w-10 h-5 rounded-full p-1 transition-colors flex items-center shadow-inner ${move.tabletop_mechanics.is_aoe ? 'bg-[var(--color-hp-high)]' : 'bg-[var(--bg-panel)] border border-[var(--border-subtle)]'}`}>
                        <div className={`bg-[var(--text-core)] w-3 h-3 rounded-full shadow-md transform transition-transform ${move.tabletop_mechanics.is_aoe ? 'translate-x-5' : ''}`}></div>
                      </div>
                      <Typography variant="body" className={`group-hover:text-[var(--color-hp-high)] transition-colors ${move.tabletop_mechanics.is_aoe ? 'text-[var(--color-hp-high)] font-bold' : 'opacity-70'}`}>Area of Effect (AoE)</Typography>
                    </label>
                    
                    {move.tabletop_mechanics.is_aoe && (
                      <div className="space-y-3 mt-2 animate-in fade-in slide-in-from-top-2">
                        <div>
                          <Typography variant="label" className="mb-1 block">Shape</Typography>
                          <Select 
                            value={move.tabletop_mechanics.aoe_shape}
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
                            value={move.tabletop_mechanics.aoe_size}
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
                      <Zap size={18} className="text-[var(--color-hp-med)]"/>
                      Secondary Effects & Triggers
                    </Typography>
                    <Typography variant="caption" color="subtle" className="block">Advanced Node Builder: Apply status conditions, heal, or alter stats when this move connects.</Typography>
                  </div>
                </div>
                
                <DynamicRuleBuilder 
                  rules={move.triggers} 
                  onChange={(newRules: any[]) => setMove({...move, triggers: newRules})} 
                />

              </div>

            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
