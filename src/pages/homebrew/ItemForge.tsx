import { useState, useEffect } from 'react';
import { Search, Save, Copy, Shield, Sword, Zap, Trash2, Plus } from 'lucide-react';
import DynamicRuleBuilder from '../../components/organisms/DynamicRuleBuilder';
import { Button } from '../../components/atoms/Button';
import { Card } from '../../components/atoms/Card';
import { Typography } from '../../components/atoms/Typography';
import { Input } from '../../components/atoms/Input';
import { Select } from '../../components/atoms/Select';
import { Textarea } from '../../components/atoms/Textarea';
import { ItemSprite } from '../../components/atoms/ItemSprite';
import { saveCustom, getCustomList, deleteCustom } from '../../firebase/db';
import { ItemMechanics } from '../../engine/data/items';

export default function ItemForge({ campaignId }: { campaignId: string }) {
  const [customItems, setCustomItems] = useState<any[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [workspaceSearch, setWorkspaceSearch] = useState('');
  
  const [sidebarTab, setSidebarTab] = useState<'custom' | 'base'>('custom');
  const [baseSearch, setBaseSearch] = useState('');
  const [isFetchingBase, setIsFetchingBase] = useState(false);
  const [cloneError, setCloneError] = useState('');

  const [isEditingExisting, setIsEditingExisting] = useState(false);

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

  const fetchCustomItems = async () => {
    if (!campaignId) return;
    setIsLoadingList(true);
    try {
      const list = await getCustomList(campaignId, 'items');
      setCustomItems(list);
    } catch (err) {
      console.error("Failed to load custom items", err);
    } finally {
      setIsLoadingList(false);
    }
  };

  useEffect(() => {
    fetchCustomItems();
  }, [campaignId]);

  const handleNewItem = () => {
    setItem({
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
    setIsEditingExisting(false);
  };

  const handleDelete = async (docId: string, name: string) => {
    if (!campaignId) return;
    if (!confirm(`Are you sure you want to delete item "${name}"? This cannot be undone.`)) return;
    try {
      await deleteCustom(campaignId, 'items', docId);
      alert(`Deleted item "${name}" successfully.`);
      fetchCustomItems();
      if (item.id === docId) {
        handleNewItem();
      }
    } catch (error) {
      console.error(error);
      alert("Failed to delete item.");
    }
  };

  const handleLoadItem = (customItem: any, isExisting = true) => {
    setItem({
      id: customItem.id || '',
      name: customItem.name || '',
      category: customItem.category || 'held_item',
      sprite_url: customItem.sprite_url || '',
      effect_text: customItem.effect_text || '',
      modifiers: customItem.modifiers || {
        stat_target: 'none',
        multiplier: 1
      },
      triggers: customItem.triggers || []
    });
    setIsEditingExisting(isExisting);
  };

  const handleFetchItem = async (slug: string) => {
    if (!slug.trim()) return;
    setIsFetchingBase(true);
    setCloneError('');
    try {
      const cleanQuery = slug.toLowerCase().trim().replace(/\s+/g, '-');
      const response = await fetch(`https://pokeapi.co/api/v2/item/${cleanQuery}`);
      if (!response.ok) throw new Error('Item not found');
      const data = await response.json();

      const localTriggers = ItemMechanics[cleanQuery] || ItemMechanics[data.name] || [];
      const customIt: any = {
        id: data.name,
        name: data.name.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
        category: data.category?.name || 'held_item',
        sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${data.name}.png`,
        effect_text: data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect || "",
        modifiers: {
          stat_target: 'none',
          multiplier: 1
        },
        triggers: localTriggers
      };

      handleLoadItem(customIt, false);
    } catch (err) {
      const niceName = slug.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const customIt: any = {
        id: slug.toLowerCase().trim().replace(/\s+/g, '-'),
        name: niceName,
        category: 'held_item',
        sprite_url: '',
        effect_text: 'Base item loaded offline from predefined database.',
        modifiers: {
          stat_target: 'none',
          multiplier: 1
        },
        triggers: ItemMechanics[slug] || []
      };
      handleLoadItem(customIt, false);
    } finally {
      setIsFetchingBase(false);
    }
  };

  const handleSave = async () => {
    if (!campaignId) {
      alert("Error: No campaign context. Please enter the homebrew engine from within a campaign.");
      return;
    }
    try {
      await saveCustom(campaignId, 'items', item);
      alert(`Successfully saved item ${item.name} to campaign armory!`);
      fetchCustomItems();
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
          <div className="flex gap-2">
            {isEditingExisting && (
              <Button
                variant="primary"
                onClick={() => {
                  const copyName = `${item.name} (Copy)`;
                  setItem({
                    ...item,
                    name: copyName,
                    id: `${item.id}-copy`
                  });
                  setIsEditingExisting(false);
                  alert(`Duplicated as draft copy: "${copyName}". Change details, then click Save to save it to your campaign.`);
                }}
                className="gap-1.5"
              >
                <Copy size={18} />
                Duplicate as Copy
              </Button>
            )}
            <Button variant="primary" onClick={handleSave} className="gap-1.5">
              <Save size={18} />
              {isEditingExisting ? 'Save Changes' : 'Save to Campaign'}
            </Button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* Left Column: Workspace Sidebar & Tabs */}
          <div className="lg:col-span-1 space-y-6">
            <div className="flex flex-col gap-3">
              <Button variant="primary"
                className="w-full justify-center gap-2 py-3 text-sm font-bold shadow-md hover:shadow-lg transition-all p-3"
                onClick={handleNewItem}>
                <Plus size={18} />
                Create Custom Item
              </Button>

              <Card variant="panel" padding="md" className="p-3" elevation={1}>
                {/* Tabs */}
                <div className="flex bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-1 mb-4">
                  <button
                    type="button"
                    onClick={() => setSidebarTab('custom')}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${
                      sidebarTab === 'custom'
                        ? 'bg-[var(--color-primary)] text-white shadow-sm'
                        : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'
                    }`}
                  >
                    Campaign Custom ({customItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSidebarTab('base')}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${
                      sidebarTab === 'base'
                        ? 'bg-[var(--color-primary)] text-white shadow-sm'
                        : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'
                    }`}
                  >
                    Official Base ({Object.keys(ItemMechanics).length})
                  </button>
                </div>

                {sidebarTab === 'custom' ? (
                  <>
                    {/* Search bar for custom */}
                    <div className="relative mb-3 w-full">
                      <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 opacity-50 z-10" size={14} />
                      <Input
                        type="text"
                        placeholder="Filter saved custom items..."
                        className="text-xs w-full"
                        slotProps={{
                          htmlInput: {
                            className: 'pl-7'
                          }
                        }}
                        value={workspaceSearch}
                        onChange={(e) => setWorkspaceSearch(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5 max-h-[21.875rem] overflow-y-auto pr-1">
                      {isLoadingList ? (
                        <Typography variant="caption" color="subtle" className="block text-center py-4">
                          Loading custom items...
                        </Typography>
                      ) : customItems.filter(i =>
                        i.name?.toLowerCase().includes(workspaceSearch.toLowerCase()) ||
                        i.effect_text?.toLowerCase().includes(workspaceSearch.toLowerCase())
                      ).length === 0 ? (
                        <Typography variant="caption" color="subtle" className="block text-center py-4 italic">
                          {workspaceSearch ? 'No matching custom items.' : 'No custom items yet.'}
                        </Typography>
                      ) : (
                        customItems
                          .filter(i =>
                            i.name?.toLowerCase().includes(workspaceSearch.toLowerCase()) ||
                            i.effect_text?.toLowerCase().includes(workspaceSearch.toLowerCase())
                          )
                          .map((i) => {
                            const isActive = item.id === i.id && isEditingExisting;
                            return (
                              <div
                                key={i.id}
                                onClick={() => handleLoadItem(i)}
                                className={`flex justify-between items-center px-3 py-2 rounded-md cursor-pointer transition-all border ${
                                  isActive
                                    ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                                    : 'bg-[var(--bg-panel)] border-transparent hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                <div className="truncate flex-1">
                                  <Typography component="span" className="text-sm block truncate capitalize">{i.name}</Typography>
                                  <Typography component="span" className="text-[10px] text-[var(--text-subtle)] truncate block">
                                    {i.category}
                                  </Typography>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDelete(i.id, i.name);
                                  }}
                                  className="text-[var(--text-subtle)] hover:text-[var(--color-danger)] p-1 transition-colors ml-2"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            );
                          })
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    {/* Search bar for base */}
                    <div className="relative mb-3 w-full">
                      <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 opacity-50 z-10" size={14} />
                      <Input
                        type="text"
                        placeholder="Search official base items..."
                        className="text-xs w-full"
                        slotProps={{
                          htmlInput: {
                            className: 'pl-7'
                          }
                        }}
                        value={baseSearch}
                        onChange={(e) => setBaseSearch(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5 max-h-[21.875rem] overflow-y-auto pr-1">
                      {Object.keys(ItemMechanics)
                        .filter((slug) =>
                          slug.replace(/-/g, ' ').toLowerCase().includes(baseSearch.toLowerCase())
                        )
                        .sort()
                        .map((slug) => {
                          const isActive = item.id === slug && !isEditingExisting;
                          const niceName = slug.replace(/-/g, ' ');
                          return (
                            <div
                              key={slug}
                              onClick={() => handleFetchItem(slug)}
                              className={`flex justify-between items-center px-3 py-2 rounded-md cursor-pointer transition-all border ${
                                isActive
                                  ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                                  : 'bg-[var(--bg-panel)] border-transparent hover:bg-[var(--bg-hover)]'
                              }`}
                            >
                              <div className="truncate flex-1">
                                <Typography component="span" className="text-sm block truncate capitalize">{niceName}</Typography>
                                <Typography component="span" className="text-[10px] text-[var(--text-subtle)] truncate block">
                                  Predefined rule configuration
                                </Typography>
                              </div>
                              <Copy size={12} className="opacity-40" />
                            </div>
                          );
                        })}
                      {Object.keys(ItemMechanics).filter((slug) =>
                        slug.replace(/-/g, ' ').toLowerCase().includes(baseSearch.toLowerCase())
                      ).length === 0 && baseSearch && (
                        <div className="text-center py-4">
                          <Typography variant="caption" color="subtle" className="block mb-2 italic">
                            No predefined rules for "{baseSearch}"
                          </Typography>
                          <Button
                            variant="primary"
                            size="sm"
                            className="mx-auto animate-pulse"
                            onClick={() => handleFetchItem(baseSearch.toLowerCase().trim().replace(/\s+/g, '-'))}
                            disabled={isFetchingBase}
                          >
                            {isFetchingBase ? 'Fetching...' : 'Fetch from PokeAPI'}
                          </Button>
                          {cloneError && (
                            <Typography variant="caption" className="text-[var(--color-danger)] block mt-2">
                              {cloneError}
                            </Typography>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </Card>
            </div>

            <Card variant="panel" elevation={1}>
              <Typography variant="h3" className="mb-4 text-purple-400 flex items-center gap-2">
                <Shield size={20} />
                Bag Integration
              </Typography>
              <Typography variant="body" color="subtle" className="text-sm">
                Items created here will instantly appear in the <strong>DM's Master Database</strong> and the <strong>Trainer Inventory Search</strong>.
                <br /><br />
                Setting the category properly ensures the item sorts into the correct "Pocket" (e.g., Medicine, Pokéballs) on the player's screen!
              </Typography>
            </Card>
          </div>

          {/* Right Column: The Editor */}
          <div className="lg:col-span-2 space-y-6">
            <Card variant="panel" padding="lg" className="shadow-xl relative" elevation={1}>
              {isFetchingBase && (
                <div className="absolute inset-0 bg-black/50 z-50 flex flex-col items-center justify-center rounded-xl">
                  <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[var(--color-primary)] mb-3"></div>
                  <Typography variant="body" className="font-semibold text-white">Fetching base item data...</Typography>
                </div>
              )}

              {/* Mode Banner */}
              <div className={`mb-6 px-3.5 py-2.5 rounded-xl flex items-center justify-between text-xs font-semibold border ${
                isEditingExisting 
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200' 
                  : item.id !== 'new-custom-item' && ItemMechanics[item.id]
                    ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)]/30 text-[var(--color-primary)]'
                    : 'bg-[var(--color-success)]/10 border-[var(--color-success)]/30 text-[var(--color-success)]'
              }`}>
                <Typography component="span">
                  {isEditingExisting 
                    ? `✏️ Editing Campaign Custom Item: "${item.name}"` 
                    : item.id !== 'new-custom-item' && ItemMechanics[item.id]
                      ? `✨ Customizing Predefined Base Item: "${item.name}" (Draft Override)`
                      : `✨ Creating New Custom Item Draft`}
                </Typography>
                <Typography component="span" className="opacity-80 font-mono text-[10px]">
                  ID: {item.id}
                </Typography>
              </div>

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
                      onChange={(e) => setItem({ ...item, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                      className="text-lg font-bold"
                    />
                  </div>

                  <div className="flex gap-4">
                    <div className="flex-1">
                      <Typography variant="label" className="mb-1 block">Category / Bag Pocket</Typography>
                      <Select
                        value={item.category}
                        onChange={(e) => setItem({ ...item, category: e.target.value })}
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
                        onChange={(e) => setItem({ ...item, sprite_url: e.target.value })}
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
                  onChange={(e) => setItem({ ...item, effect_text: e.target.value })}
                  rows={3}
                  placeholder="e.g., An item to be held by a Pokémon. It boosts Attack but only allows the use of one move."
                />
              </div>

              {/* VTT Math Modifiers */}
              <div className="mb-8 border-t border-[var(--border-subtle)] pt-6">
                <Typography variant="h3" className="mb-1 flex items-center gap-2">
                  <Sword size={18} className="text-[var(--color-hp-low)]" />
                  Static Math Modifiers
                </Typography>
                <Typography variant="caption" className="mb-4 block">Passively applied by the VTT math engine when held.</Typography>

                <Card variant="surface" padding="md" className="flex gap-4 items-end" elevation={1}>
                  <div className="flex-1">
                    <Typography variant="label" className="mb-1 block">Stat Target</Typography>
                    <Select
                      value={item.modifiers.stat_target}
                      onChange={(e) => setItem({ ...item, modifiers: { ...item.modifiers, stat_target: e.target.value } })}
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
                      onChange={(e) => setItem({ ...item, modifiers: { ...item.modifiers, multiplier: parseFloat(e.target.value) || 1 } })}
                      disabled={item.modifiers.stat_target === 'none'}
                      className="w-full"
                    />
                  </div>
                </Card>
              </div>

              {/* Trigger Engine */}
              <div className="border-t border-[var(--border-subtle)] pt-6">
                <Typography variant="h3" className="mb-1 flex items-center gap-2">
                  <Zap size={18} className="text-[var(--color-hp-med)]" />
                  Event Triggers
                </Typography>
                <Typography variant="caption" className="mb-4 block">Visual Scripting: Tell the VTT when this item activates and what it does.</Typography>

                <DynamicRuleBuilder
                  rules={item.triggers}
                  onChange={(newRules: any[]) => setItem({ ...item, triggers: newRules })}
                  campaignId={campaignId}
                />
              </div>

            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
