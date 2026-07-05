import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  Search, Sliders, Shield, Sparkles, 
  X, Unlock, Layers, ShieldAlert, Swords,
  Sun, Trash, Info, Backpack
} from 'lucide-react';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import { 
  getCustomPokemonList, getCustomItemsList, getCustomMovesList, getCustomAbilitiesList,
  updateCampaignBlacklist
} from '../firebase/db';
import { 
  fetchPokemonList, fetchPokemonData, 
  fetchItemList, fetchItemData, 
  fetchMoveList, fetchMoveData, 
  fetchAbilityData 
} from '../utils/pokeApi';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { Input } from '../components/atoms/Input';
import { Select } from '../components/atoms/Select';
import { Badge } from '../components/atoms/Badge';
import type { Campaign } from '../schema';

// Import Constants
import {
  TYPE_LIST,
  TYPE_COLORS
} from '../constants/compendium';

// Import Organism Components
import { CompendiumPokemonTab } from '../components/organisms/compendium/CompendiumPokemonTab';
import { CompendiumItemsTab } from '../components/organisms/compendium/CompendiumItemsTab';
import { CompendiumMovesTab } from '../components/organisms/compendium/CompendiumMovesTab';
import { CompendiumAbilitiesTab } from '../components/organisms/compendium/CompendiumAbilitiesTab';
import { CompendiumConditionsTab } from '../components/organisms/compendium/CompendiumConditionsTab';
import { CompendiumTypesTab } from '../components/organisms/compendium/CompendiumTypesTab';
import { CompendiumWeatherTab } from '../components/organisms/compendium/CompendiumWeatherTab';
import { CompendiumDetailDrawer } from '../components/organisms/compendium/CompendiumDetailDrawer';

export default function Compendium() {
  const [searchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId') || '';
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  // Load Campaign via Firestore listener hook
  const { data: campaign } = useFirebaseSync<Campaign>('campaigns', campaignId);
  const isDM = useMemo(() => {
    return !!(user && campaign && (campaign.dm_id === user.uid || campaign.dm_id === user.displayName || campaign.dm_id === user.email));
  }, [user, campaign]);

  // Tab State
  const [activeTab, setActiveTab] = useState<'pokemon' | 'items' | 'moves' | 'abilities' | 'conditions' | 'types' | 'weather'>('pokemon');
  
  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'official' | 'homebrew'>('all');

  // Lists State
  const [pokemonList, setPokemonList] = useState<string[]>([]);
  const [customPokemon, setCustomPokemon] = useState<any[]>([]);
  const [itemsList, setItemsList] = useState<string[]>([]);
  const [customItems, setCustomItems] = useState<any[]>([]);
  const [movesList, setMovesList] = useState<string[]>([]);
  const [customMoves, setCustomMoves] = useState<any[]>([]);
  const [abilitiesList, setAbilitiesList] = useState<string[]>([]);
  const [customAbilities, setCustomAbilities] = useState<any[]>([]);

  // Detailed view Cache
  const [selectedEntity, setSelectedEntity] = useState<any | null>(null);
  const [entityDetailsLoading, setEntityDetailsLoading] = useState(false);
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
  const [isModPanelOpen, setIsModPanelOpen] = useState(false);

  // Type Matchup Calculator State
  const [selectedAttackType, setSelectedAttackType] = useState('Fire');

  // Load Initial Lists
  useEffect(() => {
    const loadLists = async () => {
      try {
        const pkmn = await fetchPokemonList(1500, campaignId);
        setPokemonList(pkmn);

        const items = await fetchItemList(2000, campaignId);
        setItemsList(items);

        const moves = await fetchMoveList(1000, campaignId);
        setMovesList(moves);

        // Fetch abilities list
        const res = await fetch('https://pokeapi.co/api/v2/ability?limit=500');
        if (res.ok) {
          const abData = await res.json();
          setAbilitiesList(abData.results.map((a: any) => a.name));
        }

        if (campaignId) {
          const cp = await getCustomPokemonList(campaignId);
          setCustomPokemon(cp);
          const ci = await getCustomItemsList(campaignId);
          setCustomItems(ci);
          const cm = await getCustomMovesList(campaignId);
          setCustomMoves(cm);
          const ca = await getCustomAbilitiesList(campaignId);
          setCustomAbilities(ca);
        }
      } catch (err) {
        console.error("Failed to load compendium lists", err);
      }
    };
    loadLists();
  }, [campaignId]);

  // Read Blacklist from real-time campaign configuration
  const blacklist = useMemo(() => {
    return campaign?.blacklist || {};
  }, [campaign]);

  // Quick Action Toggles
  const handleToggleBlacklist = async (name: string, type: 'team' | 'wild') => {
    if (!campaignId || !isDM) return;
    const normalizedName = name.toLowerCase().trim().replace(/\s+/g, '-');
    const existing = blacklist[normalizedName] || { teamBlocked: false, wildBlocked: false };
    
    const newRules = {
      teamBlocked: type === 'team' ? !existing.teamBlocked : existing.teamBlocked,
      wildBlocked: type === 'wild' ? !existing.wildBlocked : existing.wildBlocked
    };

    try {
      await updateCampaignBlacklist(campaignId, normalizedName, newRules);
    } catch (err) {
      console.error("Failed to update blacklist", err);
    }
  };

  const handleSelectEntity = async (name: string, category: 'pokemon' | 'item' | 'move' | 'ability') => {
    setEntityDetailsLoading(true);
    setIsDetailDrawerOpen(true);
    try {
      let data: any = null;
      if (category === 'pokemon') {
        const custom = customPokemon.find(p => p.name.toLowerCase() === name.toLowerCase() || p.id.toLowerCase() === name.toLowerCase());
        if (custom) {
          data = { ...custom, isCustom: true };
        } else {
          data = await fetchPokemonData(name, 5, campaignId);
          data.isCustom = false;
        }
      } else if (category === 'item') {
        const custom = customItems.find(i => i.name.toLowerCase() === name.toLowerCase() || i.id.toLowerCase() === name.toLowerCase());
        if (custom) {
          data = { ...custom, isCustom: true };
        } else {
          data = await fetchItemData(name, campaignId);
          data.isCustom = false;
        }
      } else if (category === 'move') {
        const custom = customMoves.find(m => m.name.toLowerCase() === name.toLowerCase() || m.id.toLowerCase() === name.toLowerCase());
        if (custom) {
          data = { ...custom, isCustom: true };
        } else {
          data = await fetchMoveData(name, campaignId);
          data.isCustom = false;
        }
      } else if (category === 'ability') {
        const custom = customAbilities.find(a => a.name.toLowerCase() === name.toLowerCase() || a.id.toLowerCase() === name.toLowerCase());
        if (custom) {
          data = { ...custom, isCustom: true };
        } else {
          data = await fetchAbilityData(name, campaignId);
          data.isCustom = false;
        }
      }
      setSelectedEntity({ ...data, typeCategory: category });
    } catch (e) {
      console.error(e);
      setSelectedEntity({ name, error: true, typeCategory: category });
    } finally {
      setEntityDetailsLoading(false);
    }
  };

  // ----------------------------------------------------
  // TABS FILTERING & MAPPING
  // ----------------------------------------------------

  // Master Pokémon processing
  const filteredPokemon = useMemo(() => {
    const combined = [...new Set([...customPokemon.map(p => p.name), ...pokemonList])];
    
    return combined.map(name => {
      const custom = customPokemon.find(p => p.name.toLowerCase() === name.toLowerCase());
      const normalizedName = name.toLowerCase().trim().replace(/\s+/g, '-');
      const blEntry = blacklist[normalizedName] || { teamBlocked: false, wildBlocked: false };
      
      return {
        name: custom ? custom.name : name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
        slug: normalizedName,
        isCustom: !!custom,
        types: custom ? custom.types : [], // Details resolved on fetch
        teamBlocked: blEntry.teamBlocked,
        wildBlocked: blEntry.wildBlocked
      };
    })
    .filter(p => {
      const matchText = p.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchSource = sourceFilter === 'all' || 
                          (sourceFilter === 'homebrew' && p.isCustom) || 
                          (sourceFilter === 'official' && !p.isCustom);
      return matchText && matchSource;
    })
    .sort((a, b) => {
      // Sort banned elements strictly to the bottom for Trainers
      if (!isDM) {
        const aBanned = a.teamBlocked || a.wildBlocked;
        const bBanned = b.teamBlocked || b.wildBlocked;
        if (aBanned && !bBanned) return 1;
        if (!aBanned && bBanned) return -1;
      }
      return a.name.localeCompare(b.name);
    });
  }, [pokemonList, customPokemon, blacklist, searchQuery, sourceFilter, isDM]);

  // Master Items processing
  const filteredItems = useMemo(() => {
    const combined = [...new Set([...customItems.map(i => i.name), ...itemsList])];

    return combined.map(name => {
      const custom = customItems.find(i => i.name.toLowerCase() === name.toLowerCase());
      const normalizedName = name.toLowerCase().trim().replace(/\s+/g, '-');
      const blEntry = blacklist[normalizedName] || { teamBlocked: false, wildBlocked: false };

      return {
        name: custom ? custom.name : name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
        slug: normalizedName,
        isCustom: !!custom,
        category: custom ? custom.category : 'official',
        teamBlocked: blEntry.teamBlocked,
        wildBlocked: blEntry.wildBlocked
      };
    })
    .filter(i => {
      const matchText = i.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchSource = sourceFilter === 'all' || 
                          (sourceFilter === 'homebrew' && i.isCustom) || 
                          (sourceFilter === 'official' && !i.isCustom);
      const matchCategory = categoryFilter === 'All' || i.category === categoryFilter;
      return matchText && matchSource && matchCategory;
    })
    .sort((a, b) => {
      if (!isDM) {
        const aBanned = a.teamBlocked || a.wildBlocked;
        const bBanned = b.teamBlocked || b.wildBlocked;
        if (aBanned && !bBanned) return 1;
        if (!aBanned && bBanned) return -1;
      }
      return a.name.localeCompare(b.name);
    });
  }, [itemsList, customItems, blacklist, searchQuery, sourceFilter, categoryFilter, isDM]);

  // Master Moves processing
  const filteredMoves = useMemo(() => {
    const combined = [...new Set([...customMoves.map(m => m.name), ...movesList])];

    return combined.map(name => {
      const custom = customMoves.find(m => m.name.toLowerCase() === name.toLowerCase());
      const normalizedName = name.toLowerCase().trim().replace(/\s+/g, '-');
      const blEntry = blacklist[normalizedName] || { teamBlocked: false, wildBlocked: false };

      return {
        name: custom ? custom.name : name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
        slug: normalizedName,
        isCustom: !!custom,
        type: custom ? custom.type : 'Normal',
        teamBlocked: blEntry.teamBlocked,
        wildBlocked: blEntry.wildBlocked
      };
    })
    .filter(m => {
      const matchText = m.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchSource = sourceFilter === 'all' || 
                          (sourceFilter === 'homebrew' && m.isCustom) || 
                          (sourceFilter === 'official' && !m.isCustom);
      const matchType = typeFilter === 'All' || m.type === typeFilter;
      return matchText && matchSource && matchType;
    })
    .sort((a, b) => {
      if (!isDM) {
        const aBanned = a.teamBlocked || a.wildBlocked;
        const bBanned = b.teamBlocked || b.wildBlocked;
        if (aBanned && !bBanned) return 1;
        if (!aBanned && bBanned) return -1;
      }
      return a.name.localeCompare(b.name);
    });
  }, [movesList, customMoves, blacklist, searchQuery, sourceFilter, typeFilter, isDM]);

  // Master Abilities processing
  const filteredAbilities = useMemo(() => {
    const combined = [...new Set([...customAbilities.map(a => a.name), ...abilitiesList])];

    return combined.map(name => {
      const custom = customAbilities.find(a => a.name.toLowerCase() === name.toLowerCase());
      const normalizedName = name.toLowerCase().trim().replace(/\s+/g, '-');
      const blEntry = blacklist[normalizedName] || { teamBlocked: false, wildBlocked: false };

      return {
        name: custom ? custom.name : name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
        slug: normalizedName,
        isCustom: !!custom,
        teamBlocked: blEntry.teamBlocked,
        wildBlocked: blEntry.wildBlocked
      };
    })
    .filter(a => {
      const matchText = a.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchSource = sourceFilter === 'all' || 
                          (sourceFilter === 'homebrew' && a.isCustom) || 
                          (sourceFilter === 'official' && !a.isCustom);
      return matchText && matchSource;
    })
    .sort((a, b) => {
      if (!isDM) {
        const aBanned = a.teamBlocked || a.wildBlocked;
        const bBanned = b.teamBlocked || b.wildBlocked;
        if (aBanned && !bBanned) return 1;
        if (!aBanned && bBanned) return -1;
      }
      return a.name.localeCompare(b.name);
    });
  }, [abilitiesList, customAbilities, blacklist, searchQuery, sourceFilter, isDM]);

  // Summary counts of banned elements inside the moderation list
  const bannedList = useMemo(() => {
    const list: { name: string, category: string, slug: string, teamBlocked: boolean, wildBlocked: boolean }[] = [];
    Object.entries(blacklist).forEach(([slug, rules]: any) => {
      if (rules.teamBlocked || rules.wildBlocked) {
        // Clean display name capitalization
        const niceName = slug.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        
        // Infer category based on database lists
        let cat = 'Other';
        if (customPokemon.some(p => p.name.toLowerCase() === slug) || pokemonList.includes(slug)) cat = 'pokemon';
        else if (customItems.some(i => i.name.toLowerCase() === slug) || itemsList.includes(slug)) cat = 'item';
        else if (customMoves.some(m => m.name.toLowerCase() === slug) || movesList.includes(slug)) cat = 'move';
        else if (customAbilities.some(a => a.name.toLowerCase() === slug) || abilitiesList.includes(slug)) cat = 'ability';

        list.push({
          name: niceName,
          category: cat,
          slug,
          teamBlocked: rules.teamBlocked,
          wildBlocked: rules.wildBlocked
        });
      }
    });
    return list;
  }, [blacklist, customPokemon, pokemonList, customItems, itemsList, customMoves, movesList, customAbilities, abilitiesList]);

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-surface)] text-[var(--text-core)] pb-12 flex flex-col font-sans transition-colors duration-300">
      
      {/* Header Presets */}
      <header className="bg-[var(--bg-panel)] border-b border-[var(--border-subtle)] px-6 py-6 sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <Typography variant="h1" className="flex items-center gap-3 tracking-tight">
              🎒 Campaign Compendium
            </Typography>
            <Typography variant="body" color="subtle" className="mt-1">
              Explore monsters, items, actions, and custom rules active in <strong>{campaign?.name || 'Your Campaign'}</strong>.
            </Typography>
          </div>

          <div className="flex gap-3 w-full md:w-auto">
            {isDM && (
              <Button 
                variant="primary" 
                onClick={() => setIsModPanelOpen(true)}
                className="relative shadow-[var(--shadow-card)]"
              >
                <ShieldAlert size={18} />
                Moderation Panel
                {bannedList.length > 0 && (
                  <Typography component="span" className="absolute -top-1.5 -right-1.5 bg-[var(--color-danger)] text-white font-black text-xs w-5 h-5 rounded-full flex items-center justify-center animate-bounce border border-white">
                    {bannedList.length}
                  </Typography>
                )}
              </Button>
            )}
            <Button variant="ghost" onClick={() => navigate(-1)} className="border border-[var(--border-subtle)]">
              <X size={18} />
              Exit
            </Button>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="max-w-7xl mx-auto mt-6 flex space-x-1.5 overflow-x-auto pb-2 scrollbar-none">
          {[
            { id: 'pokemon', label: 'Pokémon', icon: Shield },
            { id: 'items', label: 'Items', icon: Backpack },
            { id: 'moves', label: 'Moves', icon: Swords },
            { id: 'abilities', label: 'Abilities', icon: Sparkles },
            { id: 'conditions', label: 'Conditions', icon: Info },
            { id: 'types', label: 'Types', icon: Layers },
            { id: 'weather', label: 'Environments', icon: Sun }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => {
                setActiveTab(t.id as any);
                setSelectedEntity(null);
                setSearchQuery('');
              }}
              className={`flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl font-bold uppercase text-xs tracking-wider border transition-all duration-300 ${activeTab === t.id ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)] shadow-[var(--shadow-card)]' : 'bg-[var(--bg-surface)] text-[var(--text-core)] opacity-70 border-[var(--border-subtle)] hover:opacity-100'}`}
            >
              <t.icon size={14} />
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Body */}
      <main className="max-w-7xl mx-auto px-4 md:px-6 mt-8 flex-grow grid grid-cols-1 lg:grid-cols-4 gap-8">
        
        {/* Left Search / Filters sidebar */}
        <div className="lg:col-span-1 space-y-6">
          
          {activeTab !== 'types' && activeTab !== 'weather' && (
            <Card variant="panel" padding="md" className="space-y-4" elevation={1}>
              <Typography variant="h3" className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2">
                <Sliders size={18} className="text-[var(--color-primary)]" />
                Refine Search
              </Typography>
              
              <div className="space-y-3">
                <div>
                  <Typography variant="label" className="mb-1 block">Keywords</Typography>
                  <div className="relative">
                    <Search size={16} className="absolute left-3 top-3 opacity-50" />
                    <Input 
                      type="text"
                      placeholder="Type to filter..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                {activeTab === 'moves' && (
                  <div>
                    <Typography variant="label" className="mb-1 block">Filter by Type</Typography>
                    <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                      <option value="All">All Types</option>
                      {TYPE_LIST.map(t => <option key={t} value={t}>{t}</option>)}
                    </Select>
                  </div>
                )}

                {activeTab === 'items' && (
                  <div>
                    <Typography variant="label" className="mb-1 block">Filter by Category</Typography>
                    <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                      <option value="All">All Categories</option>
                      <option value="held_item">Held Item</option>
                      <option value="healing">Medicine (Healing)</option>
                      <option value="status-cures">Medicine (Status Cure)</option>
                      <option value="standard-balls">Pokéball</option>
                      <option value="berries">Berry</option>
                      <option value="key-items">Key Item</option>
                    </Select>
                  </div>
                )}

                <div>
                  <Typography variant="label" className="mb-1 block">Content Source</Typography>
                  <div className="grid grid-cols-3 bg-[var(--bg-surface)] p-1 rounded-xl border border-[var(--border-subtle)]">
                    {['all', 'official', 'homebrew'].map((src) => (
                      <button
                        key={src}
                        onClick={() => setSourceFilter(src as any)}
                        className={`text-xs font-bold py-1.5 rounded-lg capitalize transition-colors ${sourceFilter === src ? 'bg-[var(--bg-panel)] text-[var(--color-primary)] shadow-sm' : 'opacity-60 hover:opacity-100'}`}
                      >
                        {src}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          )}

          {activeTab === 'types' && (
            <Card variant="panel" padding="md" className="space-y-4" elevation={1}>
              <Typography variant="h3" className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2">
                <Layers size={18} className="text-[var(--color-primary)]" />
                Select Attack Type
              </Typography>
              <div className="grid grid-cols-2 gap-2 max-h-[25rem] overflow-y-auto pr-1">
                {TYPE_LIST.map(t => (
                  <button
                    key={t}
                    onClick={() => setSelectedAttackType(t)}
                    style={{ backgroundColor: selectedAttackType === t ? TYPE_COLORS[t] : undefined }}
                    className={`px-3 py-2 rounded-xl text-center text-xs font-bold border tracking-wider uppercase transition-all duration-300 ${selectedAttackType === t ? 'text-white border-transparent shadow-md scale-105' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--color-primary)]'}`}
                  >
                    <Typography component="span" style={{ color: selectedAttackType !== t ? TYPE_COLORS[t] : 'white' }}>{t}</Typography>
                  </button>
                ))}
              </div>
            </Card>
          )}

          <Card variant="surface" padding="md" className="text-sm border-l-4 border-l-[var(--color-primary)]" elevation={1}>
             <Typography variant="h4" className="text-[var(--color-primary)] mb-1 flex items-center gap-2">
                <Info size={16} />
                DM Rules Override
             </Typography>
             <Typography variant="caption" color="subtle" className="block leading-relaxed">
               {isDM ? 
                 "Use the direct Team / Wild toggles on the cards below to instantly moderate which options are available to your players." : 
                 "Certain species, custom content, or item forge files may have been restricted or modified by your Game Master to match campaign lore."
               }
             </Typography>
          </Card>
        </div>

        {/* Right Search Grid (List Column) */}
        <div className="lg:col-span-3 space-y-6">
          
          {activeTab === 'pokemon' && (
            <CompendiumPokemonTab
              filteredPokemon={filteredPokemon}
              isDM={isDM}
              handleSelectEntity={handleSelectEntity}
              handleToggleBlacklist={handleToggleBlacklist}
            />
          )}

          {activeTab === 'items' && (
            <CompendiumItemsTab
              filteredItems={filteredItems}
              isDM={isDM}
              handleSelectEntity={handleSelectEntity}
              handleToggleBlacklist={handleToggleBlacklist}
            />
          )}

          {activeTab === 'moves' && (
            <CompendiumMovesTab
              filteredMoves={filteredMoves}
              isDM={isDM}
              handleSelectEntity={handleSelectEntity}
              handleToggleBlacklist={handleToggleBlacklist}
            />
          )}

          {activeTab === 'abilities' && (
            <CompendiumAbilitiesTab
              filteredAbilities={filteredAbilities}
              isDM={isDM}
              handleSelectEntity={handleSelectEntity}
              handleToggleBlacklist={handleToggleBlacklist}
            />
          )}

          {activeTab === 'conditions' && (
            <CompendiumConditionsTab />
          )}

          {activeTab === 'types' && (
            <CompendiumTypesTab
              selectedAttackType={selectedAttackType}
            />
          )}

          {activeTab === 'weather' && (
            <CompendiumWeatherTab />
          )}

        </div>

      </main>

      <CompendiumDetailDrawer
        isOpen={isDetailDrawerOpen}
        onClose={() => setIsDetailDrawerOpen(false)}
        selectedEntity={selectedEntity}
        isLoading={entityDetailsLoading}
      />

      {/* Moderation Panel Drawer */}
      {isModPanelOpen && isDM && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity" onClick={() => setIsModPanelOpen(false)} />
          
          <div className="relative w-full max-w-lg bg-[var(--bg-panel)] h-full shadow-2xl flex flex-col justify-between border-l border-[var(--border-subtle)] animate-in slide-in-from-right duration-300">
            
            <div className="p-6 border-b border-[var(--border-subtle)] flex justify-between items-center">
              <div>
                <Typography variant="h2" className="flex items-center gap-2">
                  <ShieldAlert size={22} className="text-[var(--color-danger)]" />
                  Moderation Summary
                </Typography>
                <Typography variant="caption" color="subtle" className="mt-0.5 block">Manage banned species, items, and spells in this campaign.</Typography>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setIsModPanelOpen(false)} className="w-10 h-10 rounded-full p-0 flex items-center justify-center border border-[var(--border-subtle)]">
                <X size={18} />
              </Button>
            </div>

            {/* Scrollable blacklist */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {bannedList.length === 0 ? (
                <div className="text-center py-16 opacity-60 flex flex-col items-center justify-center gap-3">
                  <Unlock size={48} className="text-[var(--color-success)]" />
                  <Typography variant="body" className="italic">All clear! No elements are restricted in this campaign.</Typography>
                </div>
              ) : (
                bannedList.map(item => (
                  <div key={item.slug} className="bg-black/20 p-4 rounded-xl border border-[var(--border-subtle)] flex justify-between items-center gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Typography variant="h4" className="font-extrabold">{item.name}</Typography>
                        <Badge variant="default" className="text-[9px] uppercase tracking-wider py-0 opacity-70">{item.category}</Badge>
                      </div>
                      <div className="flex gap-2">
                        {item.teamBlocked && <Badge variant="status" className="text-[9px] py-0">BANNED ON TEAMS</Badge>}
                        {item.wildBlocked && <Badge variant="secondary" className="text-[9px] py-0">BANNED IN WILD</Badge>}
                      </div>
                    </div>
                    
                    <button 
                      onClick={async () => {
                        try {
                          await updateCampaignBlacklist(campaignId, item.slug, { teamBlocked: false, wildBlocked: false });
                        } catch (e) {
                          console.error(e);
                        }
                      }}
                      className="p-2 bg-[var(--color-danger)]/10 text-[var(--color-danger)] hover:bg-[var(--color-danger)] hover:text-white rounded-lg border border-[var(--color-danger)]/30 transition-all"
                    >
                      <Trash size={16} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="p-6 border-t border-[var(--border-subtle)]">
              <Button variant="primary" onClick={() => setIsModPanelOpen(false)} className="w-full">
                Close Moderation Summary
              </Button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
