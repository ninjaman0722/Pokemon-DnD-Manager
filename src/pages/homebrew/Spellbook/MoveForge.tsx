import { useState, useEffect } from 'react';
import { Search, Save, Copy, Zap, Swords, Map, Activity, Trash2, Plus } from 'lucide-react';
import DynamicRuleBuilder from '../../../components/organisms/DynamicRuleBuilder';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Button } from '../../../components/atoms/Button';
import { Input } from '../../../components/atoms/Input';
import { Select } from '../../../components/atoms/Select';
import { NumberInput } from '../../../components/atoms/NumberInput';
import { Textarea } from '../../../components/atoms/Textarea';
import { saveCustom, getCustomList, deleteCustom } from '../../../firebase/db';
import { MoveMechanics } from '../../../engine/data/MoveMechanics';

const OFFICIAL_TYPES = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison',
  'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'
];

export default function MoveForge({ campaignId }: { campaignId: string }) {
  const [customMoves, setCustomMoves] = useState<any[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [workspaceSearch, setWorkspaceSearch] = useState('');
  
  const [sidebarTab, setSidebarTab] = useState<'custom' | 'base'>('custom');
  const [baseSearch, setBaseSearch] = useState('');
  const [isFetchingBase, setIsFetchingBase] = useState(false);
  const [cloneError, setCloneError] = useState('');

  const [isEditingExisting, setIsEditingExisting] = useState(false);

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

  const fetchCustomMoves = async () => {
    if (!campaignId) return;
    setIsLoadingList(true);
    try {
      const list = await getCustomList(campaignId, 'moves');
      setCustomMoves(list);
    } catch (err) {
      console.error("Failed to load custom moves", err);
    } finally {
      setIsLoadingList(false);
    }
  };

  useEffect(() => {
    fetchCustomMoves();
  }, [campaignId]);

  const handleMechanicChange = (field: string, value: any) => {
    setMove({
      ...move,
      tabletop_mechanics: {
        ...move.tabletop_mechanics,
        [field]: value
      }
    });
  };

  const handleNewMove = () => {
    setMove({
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
        range_type: 'melee',
        range_distance: 5,
        is_aoe: false,
        aoe_shape: 'none',
        aoe_size: 0
      },
      triggers: [] as any[]
    });
    setIsEditingExisting(false);
  };

  const handleDelete = async (docId: string, name: string) => {
    if (!campaignId) return;
    if (!confirm(`Are you sure you want to delete move "${name}"? This cannot be undone.`)) return;
    try {
      await deleteCustom(campaignId, 'moves', docId);
      alert(`Deleted move "${name}" successfully.`);
      fetchCustomMoves();
      if (move.id === docId) {
        handleNewMove();
      }
    } catch (error) {
      console.error(error);
      alert("Failed to delete move.");
    }
  };

  const handleLoadMove = (customMove: any, isExisting = true) => {
    setMove({
      id: customMove.id || '',
      name: customMove.name || '',
      type: customMove.type || 'Normal',
      category: customMove.category || 'physical',
      base_power: customMove.base_power || 0,
      accuracy: customMove.accuracy || 100,
      pp: customMove.pp || 20,
      priority: customMove.priority || 0,
      description: customMove.description || customMove.effect_text || '',
      tabletop_mechanics: customMove.tabletop_mechanics || {
        range_type: 'melee',
        range_distance: 5,
        is_aoe: false,
        aoe_shape: 'none',
        aoe_size: 0
      },
      triggers: customMove.triggers || []
    });
    setIsEditingExisting(isExisting);
  };

  const handleFetchMove = async (slug: string) => {
    if (!slug.trim()) return;
    setIsFetchingBase(true);
    setCloneError('');
    try {
      const cleanQuery = slug.toLowerCase().trim().replace(/\s+/g, '-');
      const response = await fetch(`https://pokeapi.co/api/v2/move/${cleanQuery}`);
      if (!response.ok) throw new Error('Move not found');
      const data = await response.json();

      const niceName = data.name.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const typeNice = data.type.name.charAt(0).toUpperCase() + data.type.name.slice(1);
      const desc = data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect ||
        data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text || '';

      const localTriggers = MoveMechanics[data.name] || [];

      const customM: any = {
        id: data.name,
        name: niceName,
        type: OFFICIAL_TYPES.includes(typeNice) ? typeNice : 'Normal',
        category: data.damage_class?.name || 'physical',
        base_power: data.power || 0,
        accuracy: data.accuracy || 100,
        pp: data.pp || 20,
        priority: data.priority || 0,
        description: desc,
        tabletop_mechanics: {
          range_type: 'melee',
          range_distance: 5,
          is_aoe: false,
          aoe_shape: 'none',
          aoe_size: 0
        },
        triggers: localTriggers
      };

      handleLoadMove(customM, false);
    } catch (err) {
      const niceName = slug.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const customM: any = {
        id: slug.toLowerCase().trim().replace(/\s+/g, '-'),
        name: niceName,
        type: 'Normal',
        category: 'physical',
        base_power: 40,
        accuracy: 100,
        pp: 35,
        priority: 0,
        description: 'Base move loaded offline from predefined engine schemas.',
        tabletop_mechanics: {
          range_type: 'melee',
          range_distance: 5,
          is_aoe: false,
          aoe_shape: 'none',
          aoe_size: 0
        },
        triggers: MoveMechanics[slug] || []
      };
      handleLoadMove(customM, false);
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
      await saveCustom(campaignId, 'moves', move);
      alert(`Successfully saved move ${move.name} to campaign spellbook!`);
      fetchCustomMoves();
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
          <div className="flex gap-2">
            {isEditingExisting && (
              <Button
                variant="primary"
                onClick={() => {
                  const copyName = `${move.name} (Copy)`;
                  setMove({
                    ...move,
                    name: copyName,
                    id: `${move.id}-copy`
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
                onClick={handleNewMove}>
                <Plus size={18} />
                Create Custom Move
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
                    Campaign Custom ({customMoves.length})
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
                    Official Base ({Object.keys(MoveMechanics).length})
                  </button>
                </div>

                {sidebarTab === 'custom' ? (
                  <>
                    {/* Search bar for custom */}
                    <div className="relative mb-3 w-full">
                      <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 opacity-50 z-10" size={14} />
                      <Input
                        type="text"
                        placeholder="Filter saved custom moves..."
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
                          Loading custom moves...
                        </Typography>
                      ) : customMoves.filter(m =>
                        m.name?.toLowerCase().includes(workspaceSearch.toLowerCase()) ||
                        m.description?.toLowerCase().includes(workspaceSearch.toLowerCase())
                      ).length === 0 ? (
                        <Typography variant="caption" color="subtle" className="block text-center py-4 italic">
                          {workspaceSearch ? 'No matching custom moves.' : 'No custom moves yet.'}
                        </Typography>
                      ) : (
                        customMoves
                          .filter(m =>
                            m.name?.toLowerCase().includes(workspaceSearch.toLowerCase()) ||
                            m.description?.toLowerCase().includes(workspaceSearch.toLowerCase())
                          )
                          .map((m) => {
                            const isActive = move.id === m.id && isEditingExisting;
                            return (
                              <div
                                key={m.id}
                                onClick={() => handleLoadMove(m)}
                                className={`flex justify-between items-center px-3 py-2 rounded-md cursor-pointer transition-all border ${
                                  isActive
                                    ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                                    : 'bg-[var(--bg-panel)] border-transparent hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                <div className="truncate flex-1">
                                  <Typography component="span" className="text-sm block truncate capitalize">{m.name}</Typography>
                                  <Typography component="span" className="text-[10px] text-[var(--text-subtle)] truncate block">
                                    {m.type} • {m.category}
                                  </Typography>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDelete(m.id, m.name);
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
                        placeholder="Search official base moves..."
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
                      {Object.keys(MoveMechanics)
                        .filter((slug) =>
                          slug.replace(/-/g, ' ').toLowerCase().includes(baseSearch.toLowerCase())
                        )
                        .sort()
                        .map((slug) => {
                          const isActive = move.id === slug && !isEditingExisting;
                          const niceName = slug.replace(/-/g, ' ');
                          return (
                            <div
                              key={slug}
                              onClick={() => handleFetchMove(slug)}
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
                      {Object.keys(MoveMechanics).filter((slug) =>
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
                            onClick={() => handleFetchMove(baseSearch.toLowerCase().trim().replace(/\s+/g, '-'))}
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

            <Card variant="surface" padding="md" elevation={1}>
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
                      Raw Damage = <br />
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
            <Card variant="panel" padding="lg" className="relative" elevation={1}>
              {isFetchingBase && (
                <div className="absolute inset-0 bg-black/50 z-50 flex flex-col items-center justify-center rounded-xl">
                  <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[var(--color-primary)] mb-3"></div>
                  <Typography variant="body" className="font-semibold text-white">Fetching base move data...</Typography>
                </div>
              )}

              {/* Mode Banner */}
              <div className={`mb-6 px-3.5 py-2.5 rounded-xl flex items-center justify-between text-xs font-semibold border ${
                isEditingExisting 
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200' 
                  : move.id !== 'new-custom-move' && MoveMechanics[move.id]
                    ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)]/30 text-[var(--color-primary)]'
                    : 'bg-[var(--color-success)]/10 border-[var(--color-success)]/30 text-[var(--color-success)]'
              }`}>
                <Typography component="span">
                  {isEditingExisting 
                    ? `✏️ Editing Campaign Custom Move: "${move.name}"` 
                    : move.id !== 'new-custom-move' && MoveMechanics[move.id]
                      ? `✨ Customizing Predefined Base Move: "${move.name}" (Draft Override)`
                      : `✨ Creating New Custom Move Draft`}
                </Typography>
                <Typography component="span" className="opacity-80 font-mono text-[10px]">
                  ID: {move.id}
                </Typography>
              </div>

              {/* Core Identity */}
              <div className="flex gap-4 mb-6">
                <div className="flex-1">
                  <Typography variant="label" className="mb-1 block">Move Name</Typography>
                  <Input
                    type="text"
                    value={move.name}
                    onChange={(e) => setMove({ ...move, name: e.target.value, id: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                    className="text-lg font-bold"
                  />
                </div>
                <div className="w-1/3">
                  <Typography variant="label" className="mb-1 block">Type</Typography>
                  <Select
                    value={move.type}
                    onChange={(e) => setMove({ ...move, type: e.target.value })}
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
                  onChange={(e) => setMove({ ...move, description: e.target.value })}
                  rows={2}
                  placeholder="e.g., A powerful physical attack that may leave the target burned."
                />
              </div>

              {/* Core Combat Math */}
              <div className="mb-8 border-t border-[var(--border-subtle)] pt-6">
                <Typography variant="h3" className="mb-4 flex items-center gap-2">
                  <Swords size={18} className="text-[var(--color-hp-low)]" />
                  Core Combat Math
                </Typography>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                  <div className="col-span-2">
                    <Typography variant="label" className="mb-1 block">Category</Typography>
                    <Select
                      value={move.category}
                      onChange={(e) => setMove({ ...move, category: e.target.value })}
                    >
                      {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </Select>
                  </div>

                  <div>
                    <Typography variant="label" className="mb-1 block">Power</Typography>
                    <NumberInput
                      value={move.base_power}
                      onChange={(val) => setMove({ ...move, base_power: val || 0 })}
                      disabled={move.category === 'status'}
                      className="font-mono text-center disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <Typography variant="label" className="mb-1 block">Acc. (%)</Typography>
                    <NumberInput
                      value={move.accuracy}
                      onChange={(val) => setMove({ ...move, accuracy: val || 0 })}
                      className="font-mono text-center"
                    />
                  </div>

                  <div>
                    <Typography variant="label" className="mb-1 block">PP</Typography>
                    <NumberInput
                      value={move.pp}
                      onChange={(val) => setMove({ ...move, pp: val || 0 })}
                      className="font-mono text-center"
                    />
                  </div>
                </div>

                <Card variant="surface" padding="sm" className="mt-4 flex items-center gap-4" elevation={1}>
                  <div className="flex-1">
                    <Typography variant="h4" className="mb-1">Initiative Priority</Typography>
                    <Typography variant="caption" color="subtle" className="block">Normal moves are 0. Quick Attack is +1. Roar is -6.</Typography>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setMove({ ...move, priority: move.priority - 1 })} className="border border-[var(--border-subtle)]">-</Button>
                    <Typography component="span" className="w-8 text-center font-mono font-bold text-lg">{move.priority > 0 ? `+${move.priority}` : move.priority}</Typography>
                    <Button variant="ghost" size="sm" onClick={() => setMove({ ...move, priority: move.priority + 1 })} className="border border-[var(--border-subtle)]">+</Button>
                  </div>
                </Card>
              </div>

              {/* Tabletop & Grid Mechanics */}
              <div className="mb-8 border-t border-[var(--border-subtle)] pt-6">
                <Typography variant="h3" className="mb-4 flex items-center gap-2">
                  <Map size={18} className="text-[var(--color-hp-high)]" />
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
                      <Zap size={18} className="text-[var(--color-hp-med)]" />
                      Secondary Effects & Triggers
                    </Typography>
                    <Typography variant="caption" color="subtle" className="block">Advanced Node Builder: Apply status conditions, heal, or alter stats when this move connects.</Typography>
                  </div>
                </div>

                <DynamicRuleBuilder
                  rules={move.triggers}
                  onChange={(newRules: any[]) => setMove({ ...move, triggers: newRules })}
                />

              </div>

            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
