import { useState } from 'react';
import { Search, Save, Copy, Shield, Sword, Zap } from 'lucide-react';
import DynamicRuleBuilder from '../../../organisms/DynamicRuleBuilder';
import { Button } from '../../../atoms/Button';
import { Card } from '../../../atoms/Card';
import { Typography } from '../../../atoms/Typography';
import { Input } from '../../../atoms/Input';
import { Select } from '../../../atoms/Select';
import { Textarea } from '../../../atoms/Textarea';
import { ItemSprite } from '../../../atoms/ItemSprite';
import { saveCustomItem } from '../../../../firebase/db';

export default function ItemForge({ campaignId }: { campaignId: string }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState('');

  const [item, setItem] = useState({
    id: 'new-custom-item',
    name: 'New Custom Item',
    category: 'held_item',
    sprite_url: '',
    effect_text: '',
    modifiers: {
      stat_target: 'none',
      multiplier: 1
    },
    triggers: [] as any[]
  });

  const CATEGORIES = [
    { value: 'held_item', label: 'Held Item (Combat)' },
    { value: 'healing', label: 'Medicine (Healing)' },
    { value: 'status-cures', label: 'Medicine (Status Cure)' },
    { value: 'standard-balls', label: 'Pokéball' },
    { value: 'berries', label: 'Berry' },
    { value: 'key-items', label: 'Key Item / Narrative' }
  ];

  const STAT_TARGETS = [
    { value: 'none', label: 'None' },
    { value: 'attack', label: 'Attack' },
    { value: 'defense', label: 'Defense' },
    { value: 'special-attack', label: 'Special Attack' },
    { value: 'special-defense', label: 'Special Defense' },
    { value: 'speed', label: 'Speed' },
    { value: 'catch_rate', label: 'Catch Rate (DC Modifier)' }
  ];

  const handleFetch = async () => {
    if (!searchQuery.trim()) return;
    setIsCloning(true);
    setCloneError('');
    try {
      const cleanQuery = searchQuery.toLowerCase().trim().replace(/\s+/g, '-');
      const response = await fetch(`https://pokeapi.co/api/v2/item/${cleanQuery}`);
      if (!response.ok) throw new Error('Item not found');
      const data = await response.json();
      
      setItem({
        ...item,
        id: data.name,
        name: data.name.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
        category: data.category.name,
        sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${data.name}.png`,
        effect_text: data.effect_entries.find((e: any) => e.language.name === 'en')?.short_effect || ""
      });
    } catch (err) {
      setCloneError('Item not found. Check spelling.');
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
      await saveCustomItem(campaignId, item);
      alert(`Successfully saved item ${item.name} to campaign armory!`);
    } catch (error) {
      console.error(error);
      alert("Failed to save item. See console.");
    }
  };

  return (
    <div className="mt-4 relative">
      <div className="max-w-5xl mx-auto pb-12">
        {/* Header */}
        <header className="flex justify-between items-center mb-6 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <Typography variant="h1" className="flex items-center gap-2">
              ⚔️ Armory Lab (Item Forge)
            </Typography>
            <Typography variant="body" color="subtle" className="mt-1">
              Design Custom Items, Consumables, and VTT Mechanical Triggers.
            </Typography>
          </div>
          <Button variant="success" onClick={handleSave}>
            <Save size={18} />
            Save to Campaign
          </Button>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column: Search & Clone */}
          <div className="lg:col-span-1 space-y-6">
            <Card variant="panel">
              <Typography variant="h3" className="mb-4 flex items-center gap-2">
                <Copy size={20} className="text-blue-400" />
                Clone Official Base
              </Typography>
              <div className="relative mb-2">
                <Search className="absolute left-3 top-3 opacity-50" size={18} />
                <Input 
                  type="text" 
                  placeholder="Search PokéAPI (e.g., Leftovers)..."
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
              <Typography variant="caption" className="mt-3 block text-[var(--text-subtle)]">
                Fetching an official item will populate its sprite, basic description, and category. You must add the VTT custom math manually.
              </Typography>
            </Card>

            <Card variant="panel">
              <Typography variant="h3" className="mb-4 text-purple-400 flex items-center gap-2">
                <Shield size={20} />
                Bag Integration
              </Typography>
              <Typography variant="body" color="subtle" className="text-sm">
                Items created here will instantly appear in the <strong>DM's Master Database</strong> and the <strong>Trainer Inventory Search</strong>.
                <br/><br/>
                Setting the category properly ensures the item sorts into the correct "Pocket" (e.g., Medicine, Pokéballs) on the player's screen!
              </Typography>
            </Card>
          </div>

          {/* Right Column: The Editor */}
          <div className="lg:col-span-2 space-y-6">
            <Card variant="panel" padding="lg" className="shadow-xl">
              
              {/* Top Row: Sprite and Basic Info */}
              <div className="flex flex-col sm:flex-row gap-6 mb-8">
                {/* Sprite Preview */}
                <div className="w-24 h-24 bg-[var(--bg-surface)] border-2 border-dashed border-[var(--border-subtle)] rounded-lg flex items-center justify-center overflow-hidden shrink-0 mx-auto sm:mx-0 p-2">
                  {item.sprite_url ? (
                    <ItemSprite url={item.sprite_url} id={item.id} name={item.name} size="lg" className="scale-150 object-contain animate-pulse" />
                  ) : (
                    <Typography variant="caption" className="opacity-50 text-xs text-center px-1 block">Item Sprite (Drop URL)</Typography>
                  )}
                </div>
                
                {/* Core Identity */}
                <div className="flex-1 space-y-4">
                  <div>
                    <Typography variant="label" className="mb-1 block">Item Name</Typography>
                    <Input 
                      type="text" 
                      value={item.name}
                      onChange={(e) => setItem({...item, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-')})}
                      className="text-lg font-bold"
                    />
                  </div>
                  
                  <div className="flex gap-4">
                    <div className="flex-1">
                      <Typography variant="label" className="mb-1 block">Category / Bag Pocket</Typography>
                      <Select 
                        value={item.category}
                        onChange={(e) => setItem({...item, category: e.target.value})}
                      >
                        {CATEGORIES.map(cat => (
                          <option key={cat.value} value={cat.value}>{cat.label}</option>
                        ))}
                      </Select>
                    </div>
                    <div className="flex-1">
                       <Typography variant="label" className="mb-1 block">Sprite URL</Typography>
                      <Input 
                        type="text" 
                        placeholder="https://raw.github..."
                        value={item.sprite_url}
                        onChange={(e) => setItem({...item, sprite_url: e.target.value})}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="mb-8">
                <Typography variant="label" className="mb-1 block">Effect Description (Player Facing)</Typography>
                <Textarea 
                  value={item.effect_text}
                  onChange={(e) => setItem({...item, effect_text: e.target.value})}
                  rows={3}
                  placeholder="e.g., An item to be held by a Pokémon. It boosts Attack but only allows the use of one move."
                />
              </div>

              {/* VTT Math Modifiers */}
              <div className="mb-8 border-t border-[var(--border-subtle)] pt-6">
                <Typography variant="h3" className="mb-1 flex items-center gap-2">
                  <Sword size={18} className="text-[var(--color-hp-low)]"/>
                  Static Math Modifiers
                </Typography>
                <Typography variant="caption" className="mb-4 block">Passively applied by the VTT math engine when held.</Typography>
                
                <Card variant="surface" padding="md" className="flex gap-4 items-end">
                  <div className="flex-1">
                    <Typography variant="label" className="mb-1 block">Stat Target</Typography>
                    <Select 
                      value={item.modifiers.stat_target}
                      onChange={(e) => setItem({...item, modifiers: {...item.modifiers, stat_target: e.target.value}})}
                    >
                      {STAT_TARGETS.map(t => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </Select>
                  </div>
                  
                  <div className="w-32">
                    <Typography variant="label" className="mb-1 block">Multiplier</Typography>
                    <Input 
                      type="number" 
                      step="0.1"
                      value={item.modifiers.multiplier}
                      onChange={(e) => setItem({...item, modifiers: {...item.modifiers, multiplier: parseFloat(e.target.value) || 1}})}
                      disabled={item.modifiers.stat_target === 'none'}
                      className="w-full"
                    />
                  </div>
                </Card>
              </div>

              {/* Trigger Engine */}
              <div className="border-t border-[var(--border-subtle)] pt-6">
                <Typography variant="h3" className="mb-1 flex items-center gap-2">
                  <Zap size={18} className="text-[var(--color-hp-med)]"/>
                  Event Triggers
                </Typography>
                <Typography variant="caption" className="mb-4 block">Visual Scripting: Tell the VTT when this item activates and what it does.</Typography>
                
                <DynamicRuleBuilder 
                  rules={item.triggers} 
                  onChange={(newRules: any[]) => setItem({...item, triggers: newRules})} 
                />
              </div>

            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
