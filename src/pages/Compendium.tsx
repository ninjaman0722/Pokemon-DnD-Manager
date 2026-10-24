import { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import { getCustomList, updateCampaignBlacklist, updateCampaignSpawnRarity, updateCampaignItemEconomics, updateCampaignBiomeOverride, updateCampaignMoveRestraint } from '../firebase/db';
import { fetchPokemonListWithIds, fetchPokemonData, fetchAbilityData } from '../utils/pokeApi/pokemon';
import { fetchSpeciesAndEvolutionChain } from '../utils/pokeApi/evolution';
import { fetchItemList, fetchItemData, fetchItemCategoryMap } from '../utils/pokeApi/items';
import { itemGroupOf } from '../utils/itemGroups';
import { fetchMoveList, fetchMoveData } from '../utils/pokeApi/moves';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { PageHeader } from '../components/molecules/PageHeader';
import { Tabs } from '../components/molecules/Tabs';
import type { Campaign } from '../schema';

import { slugify, titleCase, displayName } from '../utils/slug';
import { baseSpeciesIdOf, dexNumberOf, officialFormsOf } from '../engine/officialSpecies';

// Import Organism Components
import { CompendiumPokemonTab } from '../components/organisms/compendium/CompendiumPokemonTab';
import { CompendiumItemsTab } from '../components/organisms/compendium/CompendiumItemsTab';
import { CompendiumMovesTab } from '../components/organisms/compendium/CompendiumMovesTab';
import { CompendiumAbilitiesTab } from '../components/organisms/compendium/CompendiumAbilitiesTab';
import { CompendiumConditionsTab } from '../components/organisms/compendium/CompendiumConditionsTab';
import { CompendiumTypesTab } from '../components/organisms/compendium/CompendiumTypesTab';
import { CompendiumWeatherTab, type CustomFieldDocs } from '../components/organisms/compendium/CompendiumWeatherTab';
import { CompendiumCompareTab } from '../components/organisms/compendium/CompendiumCompareTab';
import { CompendiumDetailDrawer } from '../components/organisms/compendium/CompendiumDetailDrawer';
import { CompendiumFilters, type CompendiumTab, type SourceFilter } from '../components/organisms/compendium/CompendiumFilters';
import { CompendiumModerationPanel, type BannedEntry } from '../components/organisms/compendium/CompendiumModerationPanel';
import { banOf, bansIn, type BanKind, type Blacklist } from '../utils/policy';
import { useTypeOptions } from '../hooks/useTypeOptions';
import { useHomebrewSync } from '../hooks/useHomebrewSync';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
import { playerDiscoveries, visibleToPlayer } from '../utils/discovery';
import type { Trainer, PokemonInstance } from '../schema';
import { isHomebrewId } from '../utils/slug';

// Bans are kept per kind (utils/policy.ts): an official move and item sharing an id are banned separately
const blockedIn = (blacklist: Blacklist, kind: BanKind, slug: string) => banOf(blacklist, kind, slug);
// The tab a ban toggle sits on names the entry's kind (the compare tab and its drawer show Pokémon)
const TAB_KIND: Partial<Record<CompendiumTab, BanKind>> = { pokemon: 'pokemon', compare: 'pokemon', items: 'items', moves: 'moves', abilities: 'abilities' };
const KIND_CATEGORY: Record<BanKind, string> = { pokemon: 'pokemon', items: 'item', moves: 'move', abilities: 'ability' };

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

/**
 * Campaign custom entries merged with the official id list by id (an override keeps the official id). `slug` is the
 * entry's id: the key of every campaign policy map (blacklist, prices, restraints).
 */
const mergeById = <C extends { id: string; name: string }>(customs: C[], officialIds: string[], blacklist: Blacklist, kind: BanKind) =>
  [...new Set([...customs.map(c => c.id), ...officialIds])].map(id => {
    const custom = customs.find(c => c.id === id);
    return { name: custom ? custom.name : titleCase(id), slug: id, isCustom: !!custom, custom, ...blockedIn(blacklist, kind, id) };
  });

export default function Compendium() {
  const [searchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId') || '';
  // The campaign's homebrew in the engine registries (custom type matchups, balls) and every type picker's options
  useHomebrewSync(campaignId || undefined);
  const typeList = useTypeOptions(campaignId || undefined).all;
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  // Load Campaign via Firestore listener hook
  const { data: campaign } = useFirebaseSync<Campaign>('campaigns', campaignId);
  const isDM = useMemo(() => {
    return !!(user && campaign && (campaign.dm_id === user.uid || campaign.dm_id === user.displayName || campaign.dm_id === user.email));
  }, [user, campaign]);

  // Homebrew a player has discovered (TARGET Decision 3, utils/discovery.ts): their trainers' battle sightings and
  // bags, and what their Pokémon carry; the DM's homebrew_visibility overrides it per entry. The DM sees everything.
  const byCampaign = campaignId ? { field: 'campaign_id', operator: '==', value: campaignId } : undefined;
  const { data: campaignTrainers } = useFirebaseCollection<Trainer>('trainers', undefined, byCampaign);
  const { data: campaignPokemon } = useFirebaseCollection<PokemonInstance>('pokemon_instances', undefined, byCampaign);
  const discovered = useMemo(() => playerDiscoveries(campaignTrainers.filter(t => user && t.user_id === user.uid), campaignPokemon),
    [campaignTrainers, campaignPokemon, user]);
  const sees = useCallback((id: string) => isDM || visibleToPlayer(id, campaign?.homebrew_visibility, discovered),
    [isDM, campaign?.homebrew_visibility, discovered]);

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
  const [itemCategories, setItemCategories] = useState<Record<string, string>>({});
  const [customItems, setCustomItems] = useState<any[]>([]);
  const [movesList, setMovesList] = useState<string[]>([]);
  const [customMoves, setCustomMoves] = useState<any[]>([]);
  const [abilitiesList, setAbilitiesList] = useState<string[]>([]);
  const [customAbilities, setCustomAbilities] = useState<any[]>([]);
  const [customConditions, setCustomConditions] = useState<any[]>([]);
  const [customFields, setCustomFields] = useState<CustomFieldDocs>({});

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
        fetchItemCategoryMap().then(setItemCategories);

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
          setCustomConditions(await getCustomList(campaignId, 'conditions'));
          const [environments, hazards, side_conditions] = await Promise.all((['environments', 'hazards', 'side_conditions'] as const).map(k => getCustomList(campaignId, k)));
          setCustomFields({ environments, hazards, side_conditions });
        }
      } catch (err) {
        console.error("Failed to load compendium lists", err);
      }
    };
    loadLists();
  }, [campaignId]);

  // Read Blacklist from real-time campaign configuration
  const blacklist = useMemo((): Blacklist => campaign?.blacklist || {}, [campaign]);

  // Quick Action Toggles
  // `id` is the entry's id; its kind is the tab the toggle sits on
  const handleToggleBlacklist = async (id: string, type: 'team' | 'wild') => {
    const kind = TAB_KIND[activeTab];
    if (!campaignId || !isDM || !kind) return;
    const existing = banOf(blacklist, kind, id);
    
    const newRules = {
      teamBlocked: type === 'team' ? !existing.teamBlocked : existing.teamBlocked,
      wildBlocked: type === 'wild' ? !existing.wildBlocked : existing.wildBlocked
    };

    setSelectedEntity(prev => (prev && prev.slug === id) 
      ? { ...prev, teamBlocked: newRules.teamBlocked, wildBlocked: newRules.wildBlocked } 
      : prev
    );

    try {
      await updateCampaignBlacklist(campaignId, kind, id, newRules);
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
        // its forms: PokéAPI's official ones and the campaign's homebrew forms of it; a form names its base
        const id = data.isCustom ? data.id : data.species_id;
        data.forms = [...officialFormsOf(id), ...customPokemon.filter((c: any) => c.base_species_id === id).map((c: any) => c.id)];
        data.base_species_id = baseSpeciesIdOf({ species_id: id, base_species_id: data.base_species_id }) ?? null;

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
    // A form sorts right after its base (TARGET.md §1: forms are species rows grouped under their base)
    const orderOf = (id: string): number => {
      const custom = customPokemon.findIndex((c: any) => c.id === id);
      return custom >= 0 ? 9000 + custom : dexNumberOf(id) ?? 99999;
    };
    const customList = customPokemon.map((cp: any, idx: number) => {
      const slug = cp.id;
      return {
        id: cp.base_species_id ? orderOf(cp.base_species_id) + 0.5 : 9000 + idx,
        formOf: cp.base_species_id ? displayName(cp.base_species_id) : undefined,
        name: cp.name,
        slug,
        sprite: cp.sprite_url || 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png',
        types: cp.types || ['normal'],
        isCustom: true,
        ...blockedIn(blacklist, 'pokemon', slug)
      };
    });

    const officialList = pokemonList.map(item => {
      const slug = item.slug || slugify(item.name);
      return { ...item, slug, ...blockedIn(blacklist, 'pokemon', slug) };
    });

    const combined = [...customList, ...officialList.filter(o => !customList.some(c => c.slug === o.slug))];

    return combined
      .filter(p => sees(p.slug)) // the species list carries homebrew ids too
      .filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase().trim()) &&
        sourceMatches(p.isCustom, sourceFilter) &&
        (typeFilter === 'All' || p.types.some((t: string) => t.toLowerCase() === typeFilter.toLowerCase())))
      .sort(bannedLast(isDM, (a, b) => (a.id || 0) - (b.id || 0)));
  }, [pokemonList, customPokemon, blacklist, searchQuery, sourceFilter, typeFilter, isDM, sees]);

  // Master Items processing
  const filteredItems = useMemo(() => {
    return mergeById(customItems, itemsList, blacklist, 'items').filter(i => sees(i.slug))
      .map(({ custom, ...entry }) => {
        const econ = campaign?.itemEconomics?.[entry.slug];
        // official items carry their PokéAPI category; a homebrew doc (or an override that sets one) its own
        return { ...entry, category: custom?.category || itemCategories[entry.slug] || '', availability: econ?.availability, cost: econ?.cost };
      })
      .filter(i => i.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
        sourceMatches(i.isCustom, sourceFilter) &&
        (categoryFilter === 'All' || itemGroupOf(i.category)?.id === categoryFilter))
      .sort(bannedLast(isDM, byName));
  }, [itemsList, itemCategories, customItems, blacklist, campaign?.itemEconomics, searchQuery, sourceFilter, categoryFilter, isDM, sees]);

  // Master Moves processing
  const filteredMoves = useMemo(() => {
    return mergeById(customMoves, movesList, blacklist, 'moves').filter(m => sees(m.slug))
      .map(({ custom, ...entry }) => ({ ...entry, type: custom ? custom.type : 'Normal' }))
      .filter(m => m.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
        sourceMatches(m.isCustom, sourceFilter) &&
        (typeFilter === 'All' || m.type === typeFilter))
      .sort(bannedLast(isDM, byName));
  }, [movesList, customMoves, blacklist, searchQuery, sourceFilter, typeFilter, isDM, sees]);

  // Master Abilities processing
  const filteredAbilities = useMemo(() => {
    return mergeById(customAbilities, abilitiesList, blacklist, 'abilities').filter(a => sees(a.slug))
      .map(({ custom: _custom, ...entry }) => entry)
      .filter(a => a.name.toLowerCase().includes(searchQuery.toLowerCase()) && sourceMatches(a.isCustom, sourceFilter))
      .sort(bannedLast(isDM, byName));
  }, [abilitiesList, customAbilities, blacklist, searchQuery, sourceFilter, isDM, sees]);

  // Summary counts of banned elements inside the moderation list (policy maps are keyed by id)
  const bannedList = useMemo(() => {
    const list: BannedEntry[] = [];
    for (const { kind, id: slug, rule } of bansIn(blacklist)) {
      if (rule.teamBlocked || rule.wildBlocked) list.push({ name: displayName(slug), category: KIND_CATEGORY[kind], kind, slug, teamBlocked: rule.teamBlocked, wildBlocked: rule.wildBlocked, rarityOverride: kind === 'pokemon' ? campaign?.spawnRarities?.[slug] : undefined });
    }
    Object.entries(campaign?.spawnRarities || {}).forEach(([slug, rarity]: any) => {
      if (rarity && !list.some(item => item.slug === slug)) list.push({ name: displayName(slug), category: 'pokemon', slug, teamBlocked: false, wildBlocked: false, rarityOverride: rarity, type: 'rarity' });
    });
    Object.entries(campaign?.itemEconomics || {}).forEach(([slug, econ]: any) => {
      if (econ && (econ.cost || econ.availability) && !list.some(item => item.slug === slug)) list.push({ name: displayName(slug), category: 'item', slug, teamBlocked: false, wildBlocked: false, type: 'itemEconomics' });
    });
    Object.entries(campaign?.moveRestraints || {}).forEach(([slug, rest]: any) => {
      if (rest && (rest.restricted || rest.specialTraining) && !list.some(item => item.slug === slug)) list.push({ name: displayName(slug), category: 'move', slug, teamBlocked: false, wildBlocked: false, type: 'moveRestraint' });
    });
    return list;
  }, [campaign, blacklist]);

  // What a player may see of the Environments tab and the type list (custom types are 'hb-…' ids)
  const visibleFields = useMemo(() => ({
    environments: (customFields.environments || []).filter(d => sees(d.id)),
    hazards: (customFields.hazards || []).filter(d => sees(d.id)),
    side_conditions: (customFields.side_conditions || []).filter(d => sees(d.id)),
  }), [customFields, sees]);
  const visibleTypes = useMemo(() => typeList.filter(t => sees(t)), [typeList, sees]);

  // Every homebrew entry, for the moderation panel's visibility list
  const homebrewEntries = useMemo(() => [
    ...customPokemon.map((d: any) => ({ id: d.id, name: d.name, kind: 'Pokémon' })),
    ...customItems.map((d: any) => ({ id: d.id, name: d.name, kind: 'Item' })),
    ...customMoves.map((d: any) => ({ id: d.id, name: d.name, kind: 'Move' })),
    ...customAbilities.map((d: any) => ({ id: d.id, name: d.name, kind: 'Ability' })),
    ...customConditions.map((d: any) => ({ id: d.id, name: d.name, kind: 'Status' })),
    ...(customFields.environments || []).map((d: any) => ({ id: d.id, name: d.name, kind: displayName(d.type || 'weather') })),
    ...(customFields.hazards || []).map((d: any) => ({ id: d.id, name: d.name, kind: 'Hazard' })),
    ...(customFields.side_conditions || []).map((d: any) => ({ id: d.id, name: d.name, kind: 'Side condition' })),
    ...typeList.filter(isHomebrewId).map(t => ({ id: t, name: displayName(t), kind: 'Type' })),
  ].filter(e => isHomebrewId(e.id)), [customPokemon, customItems, customMoves, customAbilities, customConditions, customFields, typeList]);

  const tabs: { value: CompendiumTab; label: string }[] = [
    { value: 'pokemon', label: 'Pokémon' },
    { value: 'items', label: 'Items' },
    { value: 'moves', label: 'Moves' },
    { value: 'abilities', label: 'Abilities' },
    { value: 'conditions', label: 'Conditions' },
    { value: 'types', label: 'Types' },
    { value: 'weather', label: 'Environments' },
    { value: 'compare', label: 'Compare' },
  ];

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-surface)] text-[var(--text-core)] pb-12">
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-6">
        <PageHeader
          title="Compendium"
          description={<>Pokémon, items, moves and rules in <strong className="font-semibold text-[var(--text-core)]">{campaign?.name || 'your campaign'}</strong>.</>}
          onBack={() => navigate(-1)}
          backLabel="Exit"
          actions={isDM && (
            <Button variant="action" onClick={() => setIsModPanelOpen(true)}>
              <ShieldAlert size={18} />
              Moderation panel
              {bannedList.length > 0 && <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">{bannedList.length}</Typography>}
            </Button>
          )}
        />
        <Tabs
          aria-label="Compendium sections"
          items={tabs}
          value={activeTab}
          onChange={(t) => {
            setActiveTab(t);
            setSelectedEntity(null);
            setSearchQuery('');
          }}
        />
      </div>

      {/* Main Body */}
      <main className="max-w-7xl mx-auto px-4 md:px-6 mt-6 grid grid-cols-1 lg:grid-cols-4 gap-6">

        <CompendiumFilters
          activeTab={activeTab} isDM={isDM} searchQuery={searchQuery} setSearchQuery={setSearchQuery}
          typeFilter={typeFilter} setTypeFilter={setTypeFilter} categoryFilter={categoryFilter} setCategoryFilter={setCategoryFilter}
          sourceFilter={sourceFilter} setSourceFilter={setSourceFilter}
          selectedAttackType={selectedAttackType} setSelectedAttackType={setSelectedAttackType} typeList={visibleTypes}
        />

        {/* Right Search Grid (List Column) */}
        <div className="lg:col-span-3 flex flex-col gap-6 min-w-0">
          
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
            <CompendiumConditionsTab custom={customConditions.filter(c => sees(c.id))} />
          )}

          {activeTab === 'types' && (
            <CompendiumTypesTab
              selectedAttackType={selectedAttackType}
              typeList={visibleTypes}
            />
          )}

          {activeTab === 'weather' && (
            <CompendiumWeatherTab custom={visibleFields} />
          )}

          {activeTab === 'compare' && (
            <CompendiumCompareTab
              pokemonList={pokemonList.map(p => p.slug)}
              customPokemon={customPokemon.filter((cp: any) => sees(cp.id))}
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
        campaignId={campaignId}
      />

      {isModPanelOpen && isDM && (
        <CompendiumModerationPanel bannedList={bannedList} campaignId={campaignId} onClose={() => setIsModPanelOpen(false)}
          homebrew={homebrewEntries} visibility={campaign?.homebrew_visibility || {}} />
      )}

    </div>
  );
}
