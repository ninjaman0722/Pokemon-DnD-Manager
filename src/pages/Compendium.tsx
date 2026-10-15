import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Shield, Sparkles, X, Layers, ShieldAlert, Swords, Sun, Info, Backpack, ArrowLeftRight } from 'lucide-react';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import { getCustomList, updateCampaignBlacklist, updateCampaignSpawnRarity, updateCampaignItemEconomics, updateCampaignBiomeOverride, updateCampaignMoveRestraint } from '../firebase/db';
import { fetchPokemonListWithIds, fetchPokemonData, fetchAbilityData } from '../utils/pokeApi/pokemon';
import { fetchSpeciesAndEvolutionChain } from '../utils/pokeApi/evolution';
import { fetchItemList, fetchItemData } from '../utils/pokeApi/items';
import { fetchMoveList, fetchMoveData } from '../utils/pokeApi/moves';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import type { Campaign } from '../schema';

import { slugify, titleCase } from '../utils/slug';

// Import Organism Components
import { CompendiumPokemonTab } from '../components/organisms/compendium/CompendiumPokemonTab';
import { CompendiumItemsTab } from '../components/organisms/compendium/CompendiumItemsTab';
import { CompendiumMovesTab } from '../components/organisms/compendium/CompendiumMovesTab';
import { CompendiumAbilitiesTab } from '../components/organisms/compendium/CompendiumAbilitiesTab';
import { CompendiumConditionsTab } from '../components/organisms/compendium/CompendiumConditionsTab';
import { CompendiumTypesTab } from '../components/organisms/compendium/CompendiumTypesTab';
import { CompendiumWeatherTab } from '../components/organisms/compendium/CompendiumWeatherTab';
import { CompendiumCompareTab } from '../components/organisms/compendium/CompendiumCompareTab';
import { CompendiumDetailDrawer } from '../components/organisms/compendium/CompendiumDetailDrawer';
import { CompendiumFilters, type CompendiumTab, type SourceFilter } from '../components/organisms/compendium/CompendiumFilters';
import { CompendiumModerationPanel, type BannedEntry } from '../components/organisms/compendium/CompendiumModerationPanel';

type Blacklist = Record<string, { teamBlocked: boolean; wildBlocked: boolean }>;

const blockedIn = (blacklist: Blacklist, slug: string) => {
  const entry = blacklist[slug] || { teamBlocked: false, wildBlocked: false };
  return { teamBlocked: entry.teamBlocked, wildBlocked: entry.wildBlocked };
};

const sourceMatches = (isCustom: boolean | undefined, filter: string) =>
  filter === 'all' || (filter === 'homebrew' && !!isCustom) || (filter === 'official' && !isCustom);

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

/** Players see banned entries at the bottom; the DM sees the plain order. */
const bannedLast = <T extends { teamBlocked: boolean; wildBlocked: boolean; name: string; id?: number }>(isDM: boolean, then: (a: T, b: T) => number) =>
  (a: T, b: T) => {
    if (!isDM) {
      const aBanned = a.teamBlocked || a.wildBlocked;
      const bBanned = b.teamBlocked || b.wildBlocked;
      if (aBanned !== bBanned) return aBanned ? 1 : -1;
    }
    return then(a, b);
  };

/** Campaign custom entries merged with the official name list (a custom entry overrides the official one of the same name). */
const mergeByName = <C extends { name: string }>(customs: C[], officialNames: string[], blacklist: Blacklist) =>
  [...new Set([...customs.map(c => c.name), ...officialNames])].map(name => {
    const custom = customs.find(c => c.name.toLowerCase() === name.toLowerCase());
    const slug = slugify(name);
    return { name: custom ? custom.name : titleCase(name), slug, isCustom: !!custom, custom, ...blockedIn(blacklist, slug) };
  });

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
  const [activeTab, setActiveTab] = useState<CompendiumTab>('pokemon');
  
  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  // Compare Deck State
  const [compareList, setCompareList] = useState<{ id: string; name: string; slug: string }[]>([]);

  const handleToggleCompare = (mon: { id: string; name: string; slug: string }) => {
    setCompareList(prev => {
      const exists = prev.some(item => item.slug === mon.slug || item.id === mon.id);
      if (exists) {
        return prev.filter(item => item.slug !== mon.slug && item.id !== mon.id);
      } else {
        if (prev.length >= 6) return prev;
        return [...prev, mon];
      }
    });
  };

  // Lists State
  const [pokemonList, setPokemonList] = useState<any[]>([]);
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

  // Escape closes the moderation and detail drawers.
  useEffect(() => {
    if (!isModPanelOpen && !isDetailDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setIsModPanelOpen(false); setIsDetailDrawerOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModPanelOpen, isDetailDrawerOpen]);

  // Type Matchup Calculator State
  const [selectedAttackType, setSelectedAttackType] = useState('Fire');

  // Load Initial Lists
  useEffect(() => {
    const loadLists = async () => {
      try {
        const pkmn = await fetchPokemonListWithIds(1025, campaignId);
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
          const cp = await getCustomList(campaignId, 'pokemon');
          setCustomPokemon(cp);
          const ci = await getCustomList(campaignId, 'items');
          setCustomItems(ci);
          const cm = await getCustomList(campaignId, 'moves');
          setCustomMoves(cm);
          const ca = await getCustomList(campaignId, 'abilities');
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

    setSelectedEntity(prev => (prev && (prev.slug === normalizedName || prev.name?.toLowerCase().trim().replace(/\s+/g, '-') === normalizedName)) 
      ? { ...prev, teamBlocked: newRules.teamBlocked, wildBlocked: newRules.wildBlocked } 
      : prev
    );

    try {
      await updateCampaignBlacklist(campaignId, normalizedName, newRules);
    } catch (err) {
      console.error("Failed to update blacklist", err);
    }
  };

  const handleUpdateRarity = async (slug: string, rarity: string) => {
    if (!isDM) return;
    setSelectedEntity(prev => prev ? { ...prev, rarity } : prev);
    try {
      await updateCampaignSpawnRarity(campaignId, slug, rarity);
    } catch (err) {
      console.error("Failed to update spawn rarity", err);
    }
  };

  const handleUpdateItemEconomics = async (slug: string, cost: number, availability: string) => {
    if (!isDM) return;
    const clampedCost = Math.max(0, cost);
    setSelectedEntity(prev => prev ? { ...prev, cost: clampedCost, availability } : prev);
    try {
      await updateCampaignItemEconomics(campaignId, slug, clampedCost, availability);
    } catch (err) {
      console.error("Failed to update item economics", err);
    }
  };

  const handleUpdateBiomeOverride = async (slug: string, biomes: string[]) => {
    if (!isDM) return;
    setSelectedEntity(prev => prev ? { ...prev, habitat: biomes } : prev);
    try {
      await updateCampaignBiomeOverride(campaignId, slug, biomes);
    } catch (err) {
      console.error("Failed to update biome override", err);
    }
  };

  const handleUpdateMoveRestraint = async (slug: string, restricted: boolean, specialTraining: boolean) => {
    if (!isDM) return;
    try {
      await updateCampaignMoveRestraint(campaignId, slug, restricted, specialTraining);
    } catch (err) {
      console.error("Failed to update move restraint", err);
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
          const speciesInfo = await fetchSpeciesAndEvolutionChain(data.species_id || data.name);
          data = { ...data, ...speciesInfo };
        }

        const slug = data.slug || name.toLowerCase().trim().replace(/\s+/g, '-');
        data.slug = slug;
        if (campaign?.spawnRarities && campaign.spawnRarities[slug]) {
          data.rarity = campaign.spawnRarities[slug];
        }
        if (campaign?.biomeOverrides && campaign.biomeOverrides[slug]) {
          data.habitat = campaign.biomeOverrides[slug];
        }
      } else if (category === 'item') {
        const custom = customItems.find(i => i.name.toLowerCase() === name.toLowerCase() || i.id.toLowerCase() === name.toLowerCase());
        if (custom) {
          data = { ...custom, isCustom: true };
        } else {
          data = await fetchItemData(name, campaignId);
          data.isCustom = false;
        }
        const slug = data.slug || name.toLowerCase().trim().replace(/\s+/g, '-');
        data.slug = slug;
        if (campaign?.itemEconomics && campaign.itemEconomics[slug]) {
          data.cost = campaign.itemEconomics[slug].cost ?? data.cost;
          data.availability = campaign.itemEconomics[slug].availability ?? data.availability;
        }
      } else if (category === 'move') {
        const custom = customMoves.find(m => m.name.toLowerCase() === name.toLowerCase() || m.id.toLowerCase() === name.toLowerCase());
        if (custom) {
          data = { ...custom, isCustom: true };
        } else {
          data = await fetchMoveData(name, campaignId);
          data.isCustom = false;
        }
        data.slug = data.slug || name.toLowerCase().trim().replace(/\s+/g, '-');
      } else if (category === 'ability') {
        const custom = customAbilities.find(a => a.name.toLowerCase() === name.toLowerCase() || a.id.toLowerCase() === name.toLowerCase());
        if (custom) {
          data = { ...custom, isCustom: true };
        } else {
          data = await fetchAbilityData(name, campaignId);
          data.isCustom = false;
        }
        data.slug = data.slug || name.toLowerCase().trim().replace(/\s+/g, '-');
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
    const customList = customPokemon.map((cp: any, idx: number) => {
      const slug = cp.slug || slugify(cp.name);
      return {
        id: 9000 + idx,
        name: cp.name,
        slug,
        sprite: cp.sprite_url || 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png',
        types: cp.types || ['normal'],
        isCustom: true,
        ...blockedIn(blacklist, slug)
      };
    });

    const officialList = pokemonList.map(item => {
      const slug = item.slug || slugify(item.name);
      return { ...item, slug, ...blockedIn(blacklist, slug) };
    });

    const combined = [...customList, ...officialList.filter(o => !customList.some(c => c.slug === o.slug))];

    return combined
      .filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase().trim()) &&
        sourceMatches(p.isCustom, sourceFilter) &&
        (typeFilter === 'All' || p.types.some((t: string) => t.toLowerCase() === typeFilter.toLowerCase())))
      .sort(bannedLast(isDM, (a, b) => (a.id || 0) - (b.id || 0)));
  }, [pokemonList, customPokemon, blacklist, searchQuery, sourceFilter, typeFilter, isDM]);

  // Master Items processing
  const filteredItems = useMemo(() => {
    return mergeByName(customItems, itemsList, blacklist)
      .map(({ custom, ...entry }) => {
        const econ = campaign?.itemEconomics?.[entry.slug];
        return { ...entry, category: custom ? custom.category : 'official', availability: econ?.availability, cost: econ?.cost };
      })
      .filter(i => i.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
        sourceMatches(i.isCustom, sourceFilter) &&
        (categoryFilter === 'All' || i.category === categoryFilter))
      .sort(bannedLast(isDM, byName));
  }, [itemsList, customItems, blacklist, campaign?.itemEconomics, searchQuery, sourceFilter, categoryFilter, isDM]);

  // Master Moves processing
  const filteredMoves = useMemo(() => {
    return mergeByName(customMoves, movesList, blacklist)
      .map(({ custom, ...entry }) => ({ ...entry, type: custom ? custom.type : 'Normal' }))
      .filter(m => m.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
        sourceMatches(m.isCustom, sourceFilter) &&
        (typeFilter === 'All' || m.type === typeFilter))
      .sort(bannedLast(isDM, byName));
  }, [movesList, customMoves, blacklist, searchQuery, sourceFilter, typeFilter, isDM]);

  // Master Abilities processing
  const filteredAbilities = useMemo(() => {
    return mergeByName(customAbilities, abilitiesList, blacklist)
      .map(({ custom: _custom, ...entry }) => entry)
      .filter(a => a.name.toLowerCase().includes(searchQuery.toLowerCase()) && sourceMatches(a.isCustom, sourceFilter))
      .sort(bannedLast(isDM, byName));
  }, [abilitiesList, customAbilities, blacklist, searchQuery, sourceFilter, isDM]);

  // Summary counts of banned elements inside the moderation list
  const bannedList = useMemo(() => {
    const list: BannedEntry[] = [];
    
    Object.entries(blacklist).forEach(([slug, rules]: any) => {
      if (rules.teamBlocked || rules.wildBlocked) {
        const matched = customPokemon.find(p => p.slug === slug || p.name?.toLowerCase() === slug) 
                     || pokemonList.find(p => p.slug === slug || p.name?.toLowerCase() === slug)
                     || customItems.find(i => i.slug === slug || i.name?.toLowerCase() === slug)
                     || customMoves.find(m => m.slug === slug || m.name?.toLowerCase() === slug)
                     || customAbilities.find(a => a.slug === slug || a.name?.toLowerCase() === slug);
        const rawName = matched?.name || slug;
        const niceName = rawName.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        
        let cat = 'Other';
        if (customPokemon.some(p => p.name.toLowerCase() === slug || p.slug === slug) || pokemonList.some(p => p.slug === slug || p.name?.toLowerCase() === slug)) cat = 'pokemon';
        else if (customItems.some(i => i.name.toLowerCase() === slug || i.slug === slug) || itemsList.includes(slug)) cat = 'item';
        else if (customMoves.some(m => m.name.toLowerCase() === slug || m.slug === slug) || movesList.includes(slug)) cat = 'move';
        else if (customAbilities.some(a => a.name.toLowerCase() === slug || a.slug === slug) || abilitiesList.includes(slug)) cat = 'ability';

        list.push({
          name: niceName,
          category: cat,
          slug,
          teamBlocked: rules.teamBlocked,
          wildBlocked: rules.wildBlocked,
          rarityOverride: campaign?.spawnRarities?.[slug]
        });
      }
    });

    Object.entries(campaign?.spawnRarities || {}).forEach(([slug, rarity]: any) => {
      if (rarity && !list.some(item => item.slug === slug)) {
        const matched = customPokemon.find(p => p.slug === slug || p.name?.toLowerCase() === slug) || pokemonList.find(p => p.slug === slug || p.name?.toLowerCase() === slug);
        const rawName = matched?.name || slug;
        const niceName = rawName.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        list.push({
          name: niceName,
          category: 'pokemon',
          slug,
          teamBlocked: false,
          wildBlocked: false,
          rarityOverride: rarity,
          type: 'rarity'
        });
      }
    });

    Object.entries(campaign?.itemEconomics || {}).forEach(([slug, econ]: any) => {
      if (econ && (econ.cost || econ.availability) && !list.some(item => item.slug === slug)) {
        const matched = customItems.find(i => i.slug === slug || i.name?.toLowerCase() === slug);
        const rawName = matched?.name || slug;
        const niceName = rawName.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        list.push({
          name: niceName,
          category: 'item',
          slug,
          teamBlocked: false,
          wildBlocked: false,
          type: 'itemEconomics'
        });
      }
    });

    Object.entries(campaign?.moveRestraints || {}).forEach(([slug, rest]: any) => {
      if (rest && (rest.restricted || rest.specialTraining) && !list.some(item => item.slug === slug)) {
        const matched = customMoves.find(m => m.slug === slug || m.name?.toLowerCase() === slug);
        const rawName = matched?.name || slug;
        const niceName = rawName.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        list.push({
          name: niceName,
          category: 'move',
          slug,
          teamBlocked: false,
          wildBlocked: false,
          type: 'moveRestraint'
        });
      }
    });

    return list;
  }, [campaign, blacklist, customPokemon, pokemonList, customItems, itemsList, customMoves, movesList, customAbilities, abilitiesList]);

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
            { id: 'weather', label: 'Environments', icon: Sun },
            { id: 'compare', label: 'Compare', icon: ArrowLeftRight }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => {
                setActiveTab(t.id as any);
                setSelectedEntity(null);
                setSearchQuery('');
              }}
              className={`flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl font-bold uppercase text-xs tracking-wider border transition-all duration-300 ${activeTab === t.id ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)] border-[var(--color-primary)] shadow-[var(--shadow-card)]' : 'bg-[var(--bg-surface)] text-[var(--text-core)] opacity-70 border-[var(--border-subtle)] hover:opacity-100'}`}
            >
              <t.icon size={14} />
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Body */}
      <main className="max-w-7xl mx-auto px-4 md:px-6 mt-8 flex-grow grid grid-cols-1 lg:grid-cols-4 gap-8">
        
        <CompendiumFilters
          activeTab={activeTab} isDM={isDM} searchQuery={searchQuery} setSearchQuery={setSearchQuery}
          typeFilter={typeFilter} setTypeFilter={setTypeFilter} categoryFilter={categoryFilter} setCategoryFilter={setCategoryFilter}
          sourceFilter={sourceFilter} setSourceFilter={setSourceFilter}
          selectedAttackType={selectedAttackType} setSelectedAttackType={setSelectedAttackType}
        />

        {/* Right Search Grid (List Column) */}
        <div className="lg:col-span-3 space-y-6">
          
          {activeTab === 'pokemon' && (
            <CompendiumPokemonTab
              filteredPokemon={filteredPokemon}
              isDM={isDM}
              handleSelectEntity={handleSelectEntity}
              handleToggleBlacklist={handleToggleBlacklist}
              onToggleCompare={handleToggleCompare}
              onOpenCompareTab={() => setActiveTab('compare')}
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

          {activeTab === 'compare' && (
            <CompendiumCompareTab
              pokemonList={pokemonList.map(p => p.name)}
              customPokemon={customPokemon}
              blacklist={blacklist}
              isDM={isDM}
              onSelectType={(type) => {
                setActiveTab('types');
                const formattedType = type ? type.charAt(0).toUpperCase() + type.slice(1).toLowerCase() : 'Normal';
                setSelectedAttackType(formattedType);
              }}
              campaignId={campaignId}
              compareList={compareList}
              onToggleCompare={handleToggleCompare}
              setCompareList={setCompareList}
            />
          )}

        </div>

      </main>

      <CompendiumDetailDrawer
        isOpen={isDetailDrawerOpen}
        onClose={() => setIsDetailDrawerOpen(false)}
        selectedEntity={selectedEntity}
        isLoading={entityDetailsLoading}
        isDM={isDM}
        onToggleBlacklist={handleToggleBlacklist}
        onUpdateRarity={handleUpdateRarity}
        onUpdateItemEconomics={handleUpdateItemEconomics}
        onUpdateBiomeOverride={handleUpdateBiomeOverride}
        onUpdateMoveRestraint={handleUpdateMoveRestraint}
        moveRestraints={campaign?.moveRestraints || {}}
      />

      {isModPanelOpen && isDM && (
        <CompendiumModerationPanel bannedList={bannedList} campaignId={campaignId} onClose={() => setIsModPanelOpen(false)} />
      )}

    </div>
  );
}
