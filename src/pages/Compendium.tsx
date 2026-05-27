import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  Search, Sliders, Shield, Zap, Sparkles, AlertTriangle, 
  X, Unlock, Eye, Layers, ShieldAlert, Swords,
  Wind, Sun, Snowflake, CloudRain, Trash, Info, Backpack
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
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

// Static Conditions
const STATIC_CONDITIONS = [
  { id: 'burn', name: 'Burn', abbr: 'BRN', color: '#f97316', isVolatile: false, cure: 'Medicine / Full Heal', catchModifier: -2, desc: 'Halves physical Attack damage. Deals 1/16th of maximum HP at the end of each combat round.' },
  { id: 'freeze', name: 'Freeze', abbr: 'FRZ', color: '#38bdf8', isVolatile: false, cure: 'Fire move / Start of turn (20% check)', catchModifier: -4, desc: 'Target is completely incapacitated. 20% chance to thaw each round. Applying fire moves to the frozen Pokémon instantly cures it.' },
  { id: 'paralysis', name: 'Paralysis', abbr: 'PAR', color: '#eab308', isVolatile: false, cure: 'Cheri Berry / Paralyze Heal', catchModifier: -2, desc: 'Decreases Speed by 50%. 25% chance each turn to be "fully paralyzed" and lose the ability to move.' },
  { id: 'poison', name: 'Poison', abbr: 'PSN', color: '#a855f7', isVolatile: false, cure: 'Pecha Berry / Antidote', catchModifier: -2, desc: 'Deals 1/8th of maximum HP at the end of each combat round.' },
  { id: 'toxic', name: 'Toxic Poison', abbr: 'TOX', color: '#c084fc', isVolatile: false, cure: 'Full Restore / Antidote', catchModifier: -3, desc: 'Deals escalating poison damage at the end of each round (1/16th max HP, then 2/16th, 3/16th...).' },
  { id: 'sleep', name: 'Sleep', abbr: 'SLP', color: '#94a3b8', isVolatile: false, cure: 'Chesto Berry / Awakening', catchModifier: -5, desc: 'Target is completely incapacitated. Rolls a d3/d4 on sleep entry to determine duration. Cured upon wake up.' },
  { id: 'confusion', name: 'Confusion', abbr: 'CNF', color: '#fb7185', isVolatile: true, cure: 'Switch out / Persim Berry', catchModifier: 0, desc: 'At the start of its turn, 33% chance to hit self instead, dealing 40 BP physical neutral damage. Clears upon switching.' },
  { id: 'infatuation', name: 'Infatuation', abbr: 'INF', color: '#ec4899', isVolatile: true, cure: 'Switch out / Mental Herb', catchModifier: 0, desc: '50% chance to fail to attack an opponent of the opposite gender. Clears upon switching.' },
  { id: 'flinch', name: 'Flinch', abbr: 'FLN', color: '#cbd5e1', isVolatile: true, cure: 'End of current round', catchModifier: 0, desc: 'Target cannot perform any actions this turn. Only occurs if the attacker acts before the target.' }
];

// Static Environments (Weather / Terrains / Hazards)
const ENVIRONMENTS = [
  { id: 'clear', category: 'weather', name: 'Clear Sky', icon: Sun, color: 'from-amber-400/20 to-orange-500/10', desc: 'No active battlefield modifications. Default conditions.' },
  { id: 'sunny', category: 'weather', name: 'Harsh Sunlight', icon: Sun, color: 'from-orange-500/30 to-red-600/10', desc: 'Boosts Fire-type moves by 50%. Weakens Water-type moves by 50%. Solar Beam charges instantly. Synthesis heals 2/3 maximum HP. Prevents Freeze.' },
  { id: 'rain', category: 'weather', name: 'Heavy Rain', icon: CloudRain, color: 'from-blue-500/30 to-indigo-600/10', desc: 'Boosts Water-type moves by 50%. Weakens Fire-type moves by 50%. Thunder and Hurricane never miss.' },
  { id: 'sandstorm', category: 'weather', name: 'Sandstorm', icon: Wind, color: 'from-yellow-600/30 to-amber-700/10', desc: 'Deals 1/16th max HP damage at the end of each round to non-Rock/Ground/Steel Pokémon. Boosts Special Defense of Rock Pokémon by 50%. Shore Up heals 2/3 HP.' },
  { id: 'snow', category: 'weather', name: 'Snow / Hail', icon: Snowflake, color: 'from-sky-300/30 to-blue-400/10', desc: 'Boosts Defense of Ice-type Pokémon by 50%. Blizzard never misses. Allows the activation of Aurora Veil.' },
  { id: 'fog', category: 'weather', name: 'Thick Fog', icon: Wind, color: 'from-slate-500/30 to-zinc-600/10', desc: 'Reduces accuracy of all Pokémon moves.' },
  
  { id: 'electric-terrain', category: 'terrain', name: 'Electric Terrain', icon: Zap, color: 'from-yellow-400/30 to-yellow-600/10', desc: 'Boosts Electric moves by 30% for ground-bound Pokémon. Prevents ground-bound Pokémon from falling asleep. Rest fails. Triggers Quark Drive.' },
  { id: 'grassy-terrain', category: 'terrain', name: 'Grassy Terrain', icon: Sparkles, color: 'from-green-500/30 to-emerald-600/10', desc: 'Boosts Grass moves by 30% for ground-bound Pokémon. Ground-bound Pokémon heal 1/16th max HP at the end of each round. Halves Earthquake/Magnmagnitude damage.' },
  { id: 'misty-terrain', category: 'terrain', name: 'Misty Terrain', icon: Wind, color: 'from-pink-400/30 to-purple-500/10', desc: 'Halves Dragon-type damage. Ground-bound Pokémon are immune to status conditions and confusion.' },
  { id: 'psychic-terrain', category: 'terrain', name: 'Psychic Terrain', icon: Eye, color: 'from-purple-500/30 to-pink-500/10', desc: 'Boosts Psychic moves by 30% for ground-bound Pokémon. Ground-bound Pokémon become immune to priority moves (e.g. Quick Attack). Boosts Expanding Force.' },

  { id: 'stealth-rock', category: 'hazard', name: 'Stealth Rock', icon: ShieldAlert, color: 'from-stone-500/30 to-stone-700/10', desc: 'Deals entry damage to switching-in Pokémon based on their weakness to the Rock type. Ranges from 3.125% to 50% max HP.' },
  { id: 'spikes', category: 'hazard', name: 'Spikes', icon: AlertTriangle, color: 'from-red-500/30 to-red-700/10', desc: 'Deals fixed entry damage to ground-bound Pokémon (1 layer: 12.5%, 2 layers: 16.6%, 3 layers: 25% max HP).' },
  { id: 'toxic-spikes', category: 'hazard', name: 'Toxic Spikes', icon: Zap, color: 'from-purple-500/30 to-purple-700/10', desc: 'Poisons ground-bound Pokémon upon entering. 1 layer causes normal Poison; 2 layers cause Badly Poisoned (Toxic).' },
  { id: 'sticky-web', category: 'hazard', name: 'Sticky Web', icon: Wind, color: 'from-amber-500/30 to-amber-700/10', desc: 'Decreases the Speed of all entering ground-bound Pokémon by 1 stage.' }
];

// Official Types List
const TYPE_LIST = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 
  'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'
];

// HSL curated Type colors for high fidelity
const TYPE_COLORS: Record<string, string> = {
  Normal: '#a8a878', Fire: '#f08030', Water: '#6890f0', Electric: '#f8d030', Grass: '#78c850', Ice: '#98d8d8',
  Fighting: '#c03028', Poison: '#a040a0', Ground: '#e0c068', Flying: '#a890f0', Psychic: '#f85888', Bug: '#a8b820',
  Rock: '#b8a038', Ghost: '#705898', Dragon: '#7038f8', Dark: '#705848', Steel: '#b8b8d0', Fairy: '#ee99ac'
};

const MATCHUPS: Record<string, { double_to: string[], half_to: string[], zero_to: string[] }> = {
  Normal: { double_to: [], half_to: ['Rock', 'Steel'], zero_to: ['Ghost'] },
  Fire: { double_to: ['Grass', 'Ice', 'Bug', 'Steel'], half_to: ['Fire', 'Water', 'Rock', 'Dragon'], zero_to: [] },
  Water: { double_to: ['Fire', 'Ground', 'Rock'], half_to: ['Water', 'Grass', 'Dragon'], zero_to: [] },
  Electric: { double_to: ['Water', 'Flying'], half_to: ['Electric', 'Grass', 'Dragon'], zero_to: ['Ground'] },
  Grass: { double_to: ['Water', 'Ground', 'Rock'], half_to: ['Fire', 'Grass', 'Poison', 'Flying', 'Bug', 'Dragon', 'Steel'], zero_to: [] },
  Ice: { double_to: ['Grass', 'Ground', 'Flying', 'Dragon'], half_to: ['Fire', 'Water', 'Ice', 'Steel'], zero_to: [] },
  Fighting: { double_to: ['Normal', 'Ice', 'Rock', 'Dark', 'Steel'], half_to: ['Poison', 'Flying', 'Psychic', 'Bug', 'Fairy'], zero_to: ['Ghost'] },
  Poison: { double_to: ['Grass', 'Fairy'], half_to: ['Poison', 'Ground', 'Rock', 'Ghost'], zero_to: ['Steel'] },
  Ground: { double_to: ['Fire', 'Electric', 'Poison', 'Rock', 'Steel'], half_to: ['Grass', 'Bug'], zero_to: ['Flying'] },
  Flying: { double_to: ['Grass', 'Fighting', 'Bug'], half_to: ['Electric', 'Rock', 'Steel'], zero_to: [] },
  Psychic: { double_to: ['Fighting', 'Poison'], half_to: ['Psychic', 'Steel'], zero_to: ['Dark'] },
  Bug: { double_to: ['Grass', 'Psychic', 'Dark'], half_to: ['Fire', 'Fighting', 'Poison', 'Flying', 'Ghost', 'Steel', 'Fairy'], zero_to: [] },
  Rock: { double_to: ['Fire', 'Ice', 'Flying', 'Bug'], half_to: ['Fighting', 'Ground', 'Steel'], zero_to: [] },
  Ghost: { double_to: ['Psychic', 'Ghost'], half_to: ['Dark'], zero_to: ['Normal'] },
  Dragon: { double_to: ['Dragon'], half_to: ['Steel'], zero_to: ['Fairy'] },
  Dark: { double_to: ['Psychic', 'Ghost'], half_to: ['Fighting', 'Dark', 'Fairy'], zero_to: [] },
  Steel: { double_to: ['Ice', 'Rock', 'Fairy'], half_to: ['Fire', 'Water', 'Electric', 'Steel'], zero_to: [] },
  Fairy: { double_to: ['Fighting', 'Dragon', 'Dark'], half_to: ['Fire', 'Poison', 'Steel'], zero_to: [] }
};

export default function Compendium() {
  const [searchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId') || '';
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  // Load Campaign via Firestore listener hook
  const { data: campaign } = useFirebaseSync<Campaign>('campaigns', campaignId);
  const isDM = useMemo(() => {
    return user && campaign && (campaign.dm_id === user.uid || campaign.dm_id === user.displayName || campaign.dm_id === user.email);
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

  // Type Matchup lookup helper
  const selectedTypeMatchups = useMemo(() => {
    return MATCHUPS[selectedAttackType] || { double_to: [], half_to: [], zero_to: [] };
  }, [selectedAttackType]);

  const defenderMatchups = useMemo(() => {
    const list: Record<string, number> = {};
    TYPE_LIST.forEach(t => {
      list[t] = 1;
    });

    // Loop all attack types and see what multipliers apply to defender
    TYPE_LIST.forEach(atkType => {
      const match = MATCHUPS[atkType];
      if (match) {
        if (match.double_to.includes(selectedAttackType)) {
          // Attacking selectedAttackType deals double damage to those
        }
      }
    });

    // Let's compute defensively: how do other types hit SelectedType?
    const defenseMultipliers: Record<string, number> = {};
    TYPE_LIST.forEach(atk => {
      defenseMultipliers[atk] = 1;
      const match = MATCHUPS[atk];
      if (match) {
        if (match.double_to.includes(selectedAttackType)) defenseMultipliers[atk] = 2;
        if (match.half_to.includes(selectedAttackType)) defenseMultipliers[atk] = 0.5;
        if (match.zero_to.includes(selectedAttackType)) defenseMultipliers[atk] = 0;
      }
    });

    return defenseMultipliers;
  }, [selectedAttackType]);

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
                className="relative shadow-[0_0_15px_rgba(var(--color-brand-rgb),0.2)]"
              >
                <ShieldAlert size={18} />
                Moderation Panel
                {bannedList.length > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white font-black text-xs w-5 h-5 rounded-full flex items-center justify-center animate-bounce border border-white">
                    {bannedList.length}
                  </span>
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
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold uppercase text-xs tracking-wider border transition-all duration-300 ${activeTab === t.id ? 'bg-[var(--color-brand)] text-white border-[var(--color-brand)] shadow-[0_4px_15px_rgba(59,130,246,0.3)]' : 'bg-[var(--bg-surface)] text-[var(--text-core)] opacity-70 border-[var(--border-subtle)] hover:opacity-100'}`}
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
            <Card variant="panel" padding="md" className="space-y-4">
              <Typography variant="h3" className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2">
                <Sliders size={18} className="text-[var(--color-brand)]" />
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
                        className={`text-xs font-bold py-1.5 rounded-lg capitalize transition-colors ${sourceFilter === src ? 'bg-[var(--bg-panel)] text-[var(--color-brand)] shadow-sm' : 'opacity-60 hover:opacity-100'}`}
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
            <Card variant="panel" padding="md" className="space-y-4">
              <Typography variant="h3" className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2">
                <Layers size={18} className="text-[var(--color-brand)]" />
                Select Attack Type
              </Typography>
              <div className="grid grid-cols-2 gap-2 max-h-[400px] overflow-y-auto pr-1">
                {TYPE_LIST.map(t => (
                  <button
                    key={t}
                    onClick={() => setSelectedAttackType(t)}
                    style={{ backgroundColor: selectedAttackType === t ? TYPE_COLORS[t] : undefined }}
                    className={`px-3 py-2 rounded-xl text-center text-xs font-bold border tracking-wider uppercase transition-all duration-300 ${selectedAttackType === t ? 'text-white border-transparent shadow-md scale-105' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--color-brand)]'}`}
                  >
                    <span style={{ color: selectedAttackType !== t ? TYPE_COLORS[t] : '#fff' }}>{t}</span>
                  </button>
                ))}
              </div>
            </Card>
          )}

          <Card variant="surface" padding="md" className="text-sm border-l-4 border-l-[var(--color-brand)]">
             <Typography variant="h4" className="text-[var(--color-brand)] mb-1 flex items-center gap-2">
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
          
          {/* 1. POKÉMON LIST */}
          {activeTab === 'pokemon' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPokemon.map(p => {
                const isBanned = p.teamBlocked || p.wildBlocked;
                return (
                  <Card 
                    key={p.slug}
                    variant={isBanned ? 'surface' : 'panel'}
                    className={`relative border transition-all duration-300 group flex flex-col justify-between ${isBanned ? 'opacity-55 hover:opacity-80 border-red-500/20' : 'hover:border-[var(--color-brand)] hover:shadow-lg'}`}
                  >
                    <div className="flex justify-between items-start gap-4 p-4">
                      <div className="flex-1 cursor-pointer" onClick={() => handleSelectEntity(p.slug, 'pokemon')}>
                        <div className="flex items-center gap-2 mb-1">
                          <Typography variant="h3" className="font-extrabold group-hover:text-[var(--color-brand)] transition-colors">
                            {p.name}
                          </Typography>
                          {p.isCustom && <Badge variant="secondary" className="text-[10px] py-0">HOMEBREW</Badge>}
                          {isBanned && <Badge variant="status" className="text-[10px] py-0">Banned by DM</Badge>}
                        </div>
                        <Typography variant="caption" color="subtle">#{p.slug}</Typography>
                      </div>

                      {/* DM Checkbox Controls */}
                      {isDM && (
                        <div className="flex flex-col gap-2 shrink-0 bg-black/10 p-2 rounded-xl border border-[var(--border-subtle)]">
                          <label className="flex items-center gap-2 cursor-pointer text-xs">
                            <input 
                              type="checkbox" 
                              checked={p.teamBlocked} 
                              onChange={() => handleToggleBlacklist(p.slug, 'team')}
                              className="w-4 h-4 accent-red-500 rounded cursor-pointer"
                            />
                            <span className={p.teamBlocked ? 'text-red-400 font-bold' : 'opacity-60'}>Ban Party</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer text-xs">
                            <input 
                              type="checkbox" 
                              checked={p.wildBlocked} 
                              onChange={() => handleToggleBlacklist(p.slug, 'wild')}
                              className="w-4 h-4 accent-orange-500 rounded cursor-pointer"
                            />
                            <span className={p.wildBlocked ? 'text-orange-400 font-bold' : 'opacity-60'}>Ban Wild</span>
                          </label>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
              {filteredPokemon.length === 0 && (
                <div className="col-span-2 text-center py-12">
                  <Typography variant="body" color="subtle" className="italic">No Pokémon found matching current search queries.</Typography>
                </div>
              )}
            </div>
          )}

          {/* 2. ITEMS LIST */}
          {activeTab === 'items' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredItems.map(i => {
                const isBanned = i.teamBlocked || i.wildBlocked;
                return (
                  <Card 
                    key={i.slug}
                    variant={isBanned ? 'surface' : 'panel'}
                    className={`relative border transition-all duration-300 group flex flex-col justify-between ${isBanned ? 'opacity-55 hover:opacity-80 border-red-500/20' : 'hover:border-[var(--color-brand)] hover:shadow-lg'}`}
                  >
                    <div className="flex justify-between items-start gap-4 p-4">
                      <div className="flex-1 cursor-pointer flex gap-3 items-center" onClick={() => handleSelectEntity(i.slug, 'item')}>
                        <div className="w-12 h-12 bg-black/20 rounded-xl flex items-center justify-center overflow-hidden shrink-0 border border-[var(--border-subtle)]">
                          <img 
                            src={i.isCustom ? 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png' : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${i.slug}.png`}
                            alt={i.name}
                            className="w-8 h-8 object-contain scale-110"
                            onError={(e) => {
                              (e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';
                            }}
                          />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <Typography variant="h3" className="font-extrabold group-hover:text-[var(--color-brand)] transition-colors">
                              {i.name}
                            </Typography>
                            {i.isCustom && <Badge variant="secondary" className="text-[10px] py-0">HOMEBREW</Badge>}
                            {isBanned && <Badge variant="status" className="text-[10px] py-0">Banned</Badge>}
                          </div>
                          <Badge variant="default" className="text-[10px] py-0 capitalize opacity-75">{i.category.replace(/-/g, ' ')}</Badge>
                        </div>
                      </div>

                      {isDM && (
                        <div className="flex flex-col gap-2 shrink-0 bg-black/10 p-2 rounded-xl border border-[var(--border-subtle)]">
                          <label className="flex items-center gap-2 cursor-pointer text-xs">
                            <input 
                              type="checkbox" 
                              checked={i.teamBlocked} 
                              onChange={() => handleToggleBlacklist(i.slug, 'team')}
                              className="w-4 h-4 accent-red-500 rounded cursor-pointer"
                            />
                            <span className={i.teamBlocked ? 'text-red-400 font-bold' : 'opacity-60'}>Ban Party</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer text-xs">
                            <input 
                              type="checkbox" 
                              checked={i.wildBlocked} 
                              onChange={() => handleToggleBlacklist(i.slug, 'wild')}
                              className="w-4 h-4 accent-orange-500 rounded cursor-pointer"
                            />
                            <span className={i.wildBlocked ? 'text-orange-400 font-bold' : 'opacity-60'}>Ban Wild</span>
                          </label>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
              {filteredItems.length === 0 && (
                <div className="col-span-2 text-center py-12">
                  <Typography variant="body" color="subtle" className="italic">No Items found matching filters.</Typography>
                </div>
              )}
            </div>
          )}

          {/* 3. MOVES LIST */}
          {activeTab === 'moves' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMoves.map(m => {
                const isBanned = m.teamBlocked || m.wildBlocked;
                return (
                  <Card 
                    key={m.slug}
                    variant={isBanned ? 'surface' : 'panel'}
                    className={`relative border transition-all duration-300 group flex flex-col justify-between ${isBanned ? 'opacity-55 hover:opacity-80 border-red-500/20' : 'hover:border-[var(--color-brand)] hover:shadow-lg'}`}
                  >
                    <div className="flex justify-between items-start gap-4 p-4">
                      <div className="flex-1 cursor-pointer flex gap-3 items-center" onClick={() => handleSelectEntity(m.slug, 'move')}>
                        <span 
                          style={{ backgroundColor: TYPE_COLORS[m.type] || '#a8a878' }}
                          className="w-4 h-8 rounded-full shadow shrink-0 block"
                        />
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <Typography variant="h3" className="font-extrabold group-hover:text-[var(--color-brand)] transition-colors">
                              {m.name}
                            </Typography>
                            {m.isCustom && <Badge variant="secondary" className="text-[10px] py-0">HOMEBREW</Badge>}
                            {isBanned && <Badge variant="status" className="text-[10px] py-0">Banned</Badge>}
                          </div>
                          <Badge variant="default" className="text-[10px] py-0 capitalize opacity-75">{m.type}</Badge>
                        </div>
                      </div>

                      {isDM && (
                        <div className="flex flex-col gap-2 shrink-0 bg-black/10 p-2 rounded-xl border border-[var(--border-subtle)]">
                          <label className="flex items-center gap-2 cursor-pointer text-xs">
                            <input 
                              type="checkbox" 
                              checked={m.teamBlocked} 
                              onChange={() => handleToggleBlacklist(m.slug, 'team')}
                              className="w-4 h-4 accent-red-500 rounded cursor-pointer"
                            />
                            <span className={m.teamBlocked ? 'text-red-400 font-bold' : 'opacity-60'}>Ban Party</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer text-xs">
                            <input 
                              type="checkbox" 
                              checked={m.wildBlocked} 
                              onChange={() => handleToggleBlacklist(m.slug, 'wild')}
                              className="w-4 h-4 accent-orange-500 rounded cursor-pointer"
                            />
                            <span className={m.wildBlocked ? 'text-orange-400 font-bold' : 'opacity-60'}>Ban Wild</span>
                          </label>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
              {filteredMoves.length === 0 && (
                <div className="col-span-2 text-center py-12">
                  <Typography variant="body" color="subtle" className="italic">No Moves found matching filter criteria.</Typography>
                </div>
              )}
            </div>
          )}

          {/* 4. ABILITIES LIST */}
          {activeTab === 'abilities' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAbilities.map(a => {
                const isBanned = a.teamBlocked || a.wildBlocked;
                return (
                  <Card 
                    key={a.slug}
                    variant={isBanned ? 'surface' : 'panel'}
                    className={`relative border transition-all duration-300 group flex flex-col justify-between ${isBanned ? 'opacity-55 hover:opacity-80 border-red-500/20' : 'hover:border-[var(--color-brand)] hover:shadow-lg'}`}
                  >
                    <div className="flex justify-between items-start gap-4 p-4">
                      <div className="flex-1 cursor-pointer" onClick={() => handleSelectEntity(a.slug, 'ability')}>
                        <div className="flex items-center gap-2 mb-1">
                          <Typography variant="h3" className="font-extrabold group-hover:text-[var(--color-brand)] transition-colors">
                            {a.name}
                          </Typography>
                          {a.isCustom && <Badge variant="secondary" className="text-[10px] py-0">HOMEBREW</Badge>}
                          {isBanned && <Badge variant="status" className="text-[10px] py-0">Banned</Badge>}
                        </div>
                        <Typography variant="caption" color="subtle">#{a.slug}</Typography>
                      </div>

                      {isDM && (
                        <div className="flex flex-col gap-2 shrink-0 bg-black/10 p-2 rounded-xl border border-[var(--border-subtle)]">
                          <label className="flex items-center gap-2 cursor-pointer text-xs">
                            <input 
                              type="checkbox" 
                              checked={a.teamBlocked} 
                              onChange={() => handleToggleBlacklist(a.slug, 'team')}
                              className="w-4 h-4 accent-red-500 rounded cursor-pointer"
                            />
                            <span className={a.teamBlocked ? 'text-red-400 font-bold' : 'opacity-60'}>Ban Party</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer text-xs">
                            <input 
                              type="checkbox" 
                              checked={a.wildBlocked} 
                              onChange={() => handleToggleBlacklist(a.slug, 'wild')}
                              className="w-4 h-4 accent-orange-500 rounded cursor-pointer"
                            />
                            <span className={a.wildBlocked ? 'text-orange-400 font-bold' : 'opacity-60'}>Ban Wild</span>
                          </label>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
              {filteredAbilities.length === 0 && (
                <div className="col-span-2 text-center py-12">
                  <Typography variant="body" color="subtle" className="italic">No Abilities found.</Typography>
                </div>
              )}
            </div>
          )}

          {/* 5. CONDITIONS TAB */}
          {activeTab === 'conditions' && (
            <div className="space-y-4">
              {STATIC_CONDITIONS.map(c => (
                <Card key={c.id} variant="panel" padding="md" className="border-l-4" style={{ borderLeftColor: c.color }}>
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <span 
                          style={{ backgroundColor: c.color }}
                          className="px-2.5 py-0.5 rounded text-[10px] font-black uppercase text-white shadow-sm"
                        >
                          {c.abbr}
                        </span>
                        <Typography variant="h3" className="font-extrabold">{c.name}</Typography>
                        {c.isVolatile && <Badge variant="default" className="text-[10px]">VOLATILE</Badge>}
                      </div>
                      
                      <Typography variant="body" color="subtle" className="text-sm mb-4 leading-relaxed">
                        {c.desc}
                      </Typography>

                      <div className="grid grid-cols-2 gap-4 text-xs bg-black/10 p-3 rounded-xl border border-[var(--border-subtle)]">
                        <div>
                          <span className="opacity-50 block uppercase text-[9px] font-bold">Cure Trigger</span>
                          <span className="font-bold">{c.cure}</span>
                        </div>
                        <div>
                          <span className="opacity-50 block uppercase text-[9px] font-bold">Catch DC Modifier</span>
                          <span className="font-bold text-yellow-400">{c.catchModifier === 0 ? 'None' : `${c.catchModifier}`}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* 6. TYPES TAB (INTERACTIVE CHART) */}
          {activeTab === 'types' && (
            <div className="space-y-6">
              <Card variant="panel" padding="lg">
                <Typography variant="h2" className="mb-4">
                  Matchups for <span style={{ color: TYPE_COLORS[selectedAttackType] }}>{selectedAttackType}</span> Type
                </Typography>
                
                <div className="space-y-6">
                  {/* Offensive Matchups */}
                  <div>
                    <Typography variant="h3" className="text-emerald-400 mb-3 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-1">
                      <Swords size={18} />
                      Offensive: Attacking as {selectedAttackType}
                    </Typography>
                    
                    <div className="space-y-3">
                      <div>
                        <Typography variant="label" className="mb-1 text-[10px] block font-black uppercase opacity-60">Super Effective (2x Damage)</Typography>
                        <div className="flex flex-wrap gap-2">
                          {selectedTypeMatchups.double_to.length > 0 ? (
                            selectedTypeMatchups.double_to.map(t => (
                              <span key={t} style={{ backgroundColor: TYPE_COLORS[t] }} className="px-3 py-1 rounded-xl text-white font-bold text-xs tracking-wider uppercase shadow-sm">
                                {t}
                              </span>
                            ))
                          ) : (
                            <Typography variant="caption" className="italic opacity-50">None</Typography>
                          )}
                        </div>
                      </div>

                      <div>
                        <Typography variant="label" className="mb-1 text-[10px] block font-black uppercase opacity-60">Not Very Effective (0.5x Damage)</Typography>
                        <div className="flex flex-wrap gap-2">
                          {selectedTypeMatchups.half_to.length > 0 ? (
                            selectedTypeMatchups.half_to.map(t => (
                              <span key={t} style={{ backgroundColor: TYPE_COLORS[t] }} className="px-3 py-1 rounded-xl text-white font-bold text-xs tracking-wider uppercase shadow-sm">
                                {t}
                              </span>
                            ))
                          ) : (
                            <Typography variant="caption" className="italic opacity-50">None</Typography>
                          )}
                        </div>
                      </div>

                      <div>
                        <Typography variant="label" className="mb-1 text-[10px] block font-black uppercase opacity-60">No Effect (0x Damage)</Typography>
                        <div className="flex flex-wrap gap-2">
                          {selectedTypeMatchups.zero_to.length > 0 ? (
                            selectedTypeMatchups.zero_to.map(t => (
                              <span key={t} style={{ backgroundColor: TYPE_COLORS[t] }} className="px-3 py-1 rounded-xl text-white font-bold text-xs tracking-wider uppercase shadow-sm">
                                {t}
                              </span>
                            ))
                          ) : (
                            <Typography variant="caption" className="italic opacity-50">None</Typography>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Defensive Matchups */}
                  <div>
                    <Typography variant="h3" className="text-purple-400 mb-3 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-1">
                      <Shield size={18} />
                      Defensive: Defending as {selectedAttackType}
                    </Typography>

                    <div className="space-y-4">
                      <div>
                        <Typography variant="label" className="mb-1.5 text-[10px] block font-black uppercase opacity-60">Damage Multipliers from incoming attacks</Typography>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {Object.entries(defenderMatchups).map(([t, mult]) => (
                            <div key={t} className="flex justify-between items-center bg-black/20 p-2.5 rounded-xl border border-[var(--border-subtle)]">
                              <span style={{ color: TYPE_COLORS[t] }} className="font-bold text-xs uppercase tracking-wider">{t}</span>
                              <span className={`font-mono font-black text-xs px-2 py-0.5 rounded ${mult === 2 ? 'bg-red-500/20 text-red-400' : mult === 0.5 ? 'bg-green-500/20 text-green-400' : mult === 0 ? 'bg-slate-500/20 text-slate-400' : 'bg-transparent text-slate-300'}`}>
                                {mult === 0.5 ? '½x' : `${mult}x`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                </div>
              </Card>
            </div>
          )}

          {/* 7. ENVIRONMENTS TAB (WEATHER/TERRAINS/HAZARDS) */}
          {activeTab === 'weather' && (
            <div className="space-y-6">
              
              {/* Weather Section */}
              <div>
                <Typography variant="h2" className="mb-4 flex items-center gap-2 text-yellow-400">
                  <Sun size={22} />
                  Weather Environments
                </Typography>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {ENVIRONMENTS.filter(e => e.category === 'weather').map(e => (
                    <Card key={e.id} variant="panel" className={`relative bg-gradient-to-br ${e.color} border border-[var(--border-subtle)] overflow-hidden p-5 flex gap-4`}>
                      <div className="w-12 h-12 bg-black/30 rounded-2xl flex items-center justify-center shrink-0 border border-white/10 shadow-inner">
                        <e.icon size={24} className="text-white opacity-85" />
                      </div>
                      <div>
                        <Typography variant="h3" className="font-black mb-1">{e.name}</Typography>
                        <Typography variant="body" color="subtle" className="text-xs leading-relaxed">{e.desc}</Typography>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>

              {/* Terrains Section */}
              <div className="pt-4 border-t border-[var(--border-subtle)]">
                <Typography variant="h2" className="mb-4 flex items-center gap-2 text-green-400">
                  <Sparkles size={22} />
                  Battle Terrains
                </Typography>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {ENVIRONMENTS.filter(e => e.category === 'terrain').map(e => (
                    <Card key={e.id} variant="panel" className={`relative bg-gradient-to-br ${e.color} border border-[var(--border-subtle)] overflow-hidden p-5 flex gap-4`}>
                      <div className="w-12 h-12 bg-black/30 rounded-2xl flex items-center justify-center shrink-0 border border-white/10 shadow-inner">
                        <e.icon size={24} className="text-white opacity-85" />
                      </div>
                      <div>
                        <Typography variant="h3" className="font-black mb-1">{e.name}</Typography>
                        <Typography variant="body" color="subtle" className="text-xs leading-relaxed">{e.desc}</Typography>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>

              {/* Hazards Section */}
              <div className="pt-4 border-t border-[var(--border-subtle)]">
                <Typography variant="h2" className="mb-4 flex items-center gap-2 text-red-400">
                  <ShieldAlert size={22} />
                  Entry Hazards
                </Typography>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {ENVIRONMENTS.filter(e => e.category === 'hazard').map(e => (
                    <Card key={e.id} variant="panel" className={`relative bg-gradient-to-br ${e.color} border border-[var(--border-subtle)] overflow-hidden p-5 flex gap-4`}>
                      <div className="w-12 h-12 bg-black/30 rounded-2xl flex items-center justify-center shrink-0 border border-white/10 shadow-inner">
                        <e.icon size={24} className="text-white opacity-85" />
                      </div>
                      <div>
                        <Typography variant="h3" className="font-black mb-1">{e.name}</Typography>
                        <Typography variant="body" color="subtle" className="text-xs leading-relaxed">{e.desc}</Typography>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>

            </div>
          )}

        </div>

      </main>

      {/* ----------------------------------------------------
          DETAIL DRAWER PANEL
      ---------------------------------------------------- */}
      {isDetailDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          {/* Overlay backdrop */}
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity" onClick={() => setIsDetailDrawerOpen(false)} />
          
          {/* Drawer content */}
          <div className="relative w-full max-w-lg bg-[var(--bg-panel)] h-full shadow-2xl flex flex-col justify-between border-l border-[var(--border-subtle)] animate-in slide-in-from-right duration-300">
            
            {/* Header */}
            <div className="p-6 border-b border-[var(--border-subtle)] flex justify-between items-center">
              <div>
                <Typography variant="h2" className="flex items-center gap-2 capitalize">
                  {selectedEntity ? selectedEntity.name : 'Detail Viewer'}
                </Typography>
                 {selectedEntity?.isCustom && <Badge variant="secondary" className="mt-1 text-[10px]">HOMEBREW DEFINITION</Badge>}
              </div>
              <Button variant="ghost" size="sm" onClick={() => setIsDetailDrawerOpen(false)} className="w-10 h-10 rounded-full p-0 flex items-center justify-center border border-[var(--border-subtle)]">
                <X size={18} />
              </Button>
            </div>

            {/* Scrollable details */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {entityDetailsLoading ? (
                <div className="h-48 flex items-center justify-center flex-col gap-3">
                  <div className="w-8 h-8 rounded-full border-4 border-[var(--color-brand)] border-t-transparent animate-spin" />
                  <Typography variant="caption" color="subtle">Hydrating metadata...</Typography>
                </div>
              ) : selectedEntity?.error ? (
                <div className="text-center py-12">
                  <AlertTriangle className="mx-auto text-red-400 mb-2" size={48} />
                  <Typography variant="h4">Failed to fetch detailed info</Typography>
                  <Typography variant="caption" color="subtle" className="mt-1 block">Check your internet connection or verify custom DB integrity.</Typography>
                </div>
              ) : selectedEntity ? (
                <>
                  {/* Pokémon specifics */}
                  {selectedEntity.typeCategory === 'pokemon' && (
                    <div className="space-y-6">
                      <div className="flex justify-center items-center py-6 bg-black/25 rounded-2xl border border-[var(--border-subtle)] shadow-inner">
                        <img 
                          src={selectedEntity.sprite_url || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${selectedEntity.id}.png`}
                          alt={selectedEntity.name}
                          className="w-40 h-40 object-contain scale-110"
                          onError={(e) => {
                            (e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/0.png';
                          }}
                        />
                      </div>

                      {/* Type Badges */}
                      <div className="flex gap-2 justify-center">
                        {selectedEntity.types?.map((t: string) => (
                          <span 
                            key={t}
                            style={{ backgroundColor: TYPE_COLORS[t] || '#a8a878' }}
                            className="px-4 py-1.5 rounded-full text-white font-extrabold text-xs uppercase tracking-wider shadow-md"
                          >
                            {t}
                          </span>
                        ))}
                      </div>

                      {/* Base Stats Matrix */}
                      <div>
                        <Typography variant="h3" className="mb-3 border-b border-[var(--border-subtle)] pb-1">Base Stats Matrix</Typography>
                        <div className="space-y-3">
                          {Object.entries(selectedEntity.base_stats || {}).map(([stat, val]: any) => (
                            <div key={stat} className="space-y-1">
                              <div className="flex justify-between text-xs font-bold uppercase">
                                <span className="opacity-70">{stat.replace('-', ' ')}</span>
                                <span className="font-mono text-[var(--color-brand)]">{val}</span>
                              </div>
                              <div className="w-full bg-black/30 h-2.5 rounded-full overflow-hidden border border-white/5">
                                <div 
                                  className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full" 
                                  style={{ width: `${Math.min(100, (val / 200) * 100)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* General Tabletop Mechanics */}
                      <div className="grid grid-cols-2 gap-4 bg-black/15 p-4 rounded-2xl border border-[var(--border-subtle)]">
                        <div>
                          <span className="opacity-50 block uppercase text-[10px] font-bold">Catch Rate DC</span>
                          <span className="font-extrabold text-lg text-yellow-400">
                            DC {Math.max(1, 30 - Math.floor((selectedEntity.catch_rate || 45) / 10))}
                          </span>
                        </div>
                        <div>
                          <span className="opacity-50 block uppercase text-[10px] font-bold">Grid Movement</span>
                          <span className="font-extrabold text-lg text-green-400">
                            {selectedEntity.tabletop_mechanics?.grid_movement || 30} ft
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Items specifics */}
                  {selectedEntity.typeCategory === 'item' && (
                    <div className="space-y-6">
                      <div className="flex justify-center items-center py-6 bg-black/25 rounded-2xl border border-[var(--border-subtle)] shadow-inner">
                        <img 
                          src={selectedEntity.sprite_url || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${selectedEntity.id}.png`}
                          alt={selectedEntity.name}
                          className="w-24 h-24 object-contain scale-125"
                          onError={(e) => {
                            (e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';
                          }}
                        />
                      </div>

                      <div>
                        <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">Item Description</Typography>
                        <Typography variant="body" color="subtle" className="leading-relaxed text-sm">
                          {selectedEntity.effect_text || 'No description available.'}
                        </Typography>
                      </div>

                      {selectedEntity.modifiers?.stat_target && selectedEntity.modifiers.stat_target !== 'none' && (
                        <div>
                          <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">VTT Math Modifiers</Typography>
                          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3.5 flex justify-between items-center">
                            <span className="font-bold text-xs uppercase tracking-wider text-emerald-400">Passive {selectedEntity.modifiers.stat_target.replace('-', ' ')}</span>
                            <span className="font-mono font-black text-emerald-400">x{selectedEntity.modifiers.multiplier}</span>
                          </div>
                        </div>
                      )}

                      {/* Visual Triggers */}
                      {selectedEntity.triggers?.length > 0 && (
                        <div>
                          <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">Visual Script Triggers</Typography>
                          <div className="space-y-2">
                            {selectedEntity.triggers.map((t: any, idx: number) => (
                              <div key={idx} className="bg-black/20 border border-[var(--border-subtle)] p-3 rounded-xl font-mono text-[11px] opacity-80 leading-relaxed">
                                <span className="text-yellow-400 uppercase font-black">WHEN {t.trigger_event}</span>
                                <div className="mt-1 pl-4 border-l-2 border-slate-700">
                                  <span className="text-indigo-400">Target:</span> {t.target}<br/>
                                  <span className="text-green-400">Action:</span> {t.action_type}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Moves specifics */}
                  {selectedEntity.typeCategory === 'move' && (
                    <div className="space-y-6">
                      <div className="flex gap-4 items-center bg-black/15 p-4 rounded-xl border border-[var(--border-subtle)]">
                        <span 
                          style={{ backgroundColor: TYPE_COLORS[selectedEntity.type] }}
                          className="w-6 h-12 rounded-full shadow shrink-0 block animate-pulse"
                        />
                        <div>
                          <Typography variant="h3" className="font-black capitalize">{selectedEntity.name}</Typography>
                          <Badge variant="default" className="text-[10px] py-0 tracking-wider uppercase opacity-75">{selectedEntity.type}</Badge>
                        </div>
                      </div>

                      <div>
                        <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">Move Effect</Typography>
                        <Typography variant="body" color="subtle" className="leading-relaxed text-sm">
                          {selectedEntity.effect_text || selectedEntity.description || 'No custom description provided.'}
                        </Typography>
                      </div>

                      {/* Stats Grid */}
                      <div className="grid grid-cols-3 gap-3">
                        <div className="bg-black/20 border border-[var(--border-subtle)] p-3 rounded-xl text-center">
                          <span className="opacity-50 block uppercase text-[9px] font-bold">Power</span>
                          <span className="font-mono text-lg font-black text-red-400">
                            {selectedEntity.power || selectedEntity.base_power || '--'}
                          </span>
                        </div>
                        <div className="bg-black/20 border border-[var(--border-subtle)] p-3 rounded-xl text-center">
                          <span className="opacity-50 block uppercase text-[9px] font-bold">Accuracy</span>
                          <span className="font-mono text-lg font-black text-green-400">
                            {selectedEntity.accuracy ? `${selectedEntity.accuracy}%` : '--'}
                          </span>
                        </div>
                        <div className="bg-black/20 border border-[var(--border-subtle)] p-3 rounded-xl text-center">
                          <span className="opacity-50 block uppercase text-[9px] font-bold">PP</span>
                          <span className="font-mono text-lg font-black text-blue-400">
                            {selectedEntity.pp || '--'}
                          </span>
                        </div>
                      </div>

                      {/* Grid Range Tabletop rules */}
                      {selectedEntity.tabletop_mechanics && (
                        <div>
                          <Typography variant="h3" className="mb-3 border-b border-[var(--border-subtle)] pb-1">Tabletop Grid Mechanics</Typography>
                          <div className="space-y-3 bg-black/15 p-4 rounded-xl border border-[var(--border-subtle)] text-xs">
                            <div className="flex justify-between">
                              <span className="opacity-60">Range Type:</span>
                              <span className="font-bold uppercase tracking-wider">{selectedEntity.tabletop_mechanics.range_type}</span>
                            </div>
                            {selectedEntity.tabletop_mechanics.range_type === 'ranged' && (
                              <div className="flex justify-between">
                                <span className="opacity-60">Distance:</span>
                                <span className="font-bold">{selectedEntity.tabletop_mechanics.range_distance} ft ({Math.floor(selectedEntity.tabletop_mechanics.range_distance / 5)} squares)</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="opacity-60">Area of Effect (AoE):</span>
                              <span className="font-bold uppercase tracking-wider">{selectedEntity.tabletop_mechanics.is_aoe ? 'Yes' : 'No'}</span>
                            </div>
                            {selectedEntity.tabletop_mechanics.is_aoe && (
                              <>
                                <div className="flex justify-between">
                                  <span className="opacity-60">AoE Shape:</span>
                                  <span className="font-bold uppercase tracking-wider text-purple-400">{selectedEntity.tabletop_mechanics.aoe_shape}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="opacity-60">AoE Size:</span>
                                  <span className="font-bold">{selectedEntity.tabletop_mechanics.aoe_size} ft</span>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Abilities specifics */}
                  {selectedEntity.typeCategory === 'ability' && (
                    <div className="space-y-6">
                      <div>
                        <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">Ability Effect</Typography>
                        <Typography variant="body" color="subtle" className="leading-relaxed text-sm">
                          {selectedEntity.effect_text || selectedEntity.description || 'No description available.'}
                        </Typography>
                      </div>

                      {selectedEntity.is_narrative_only && (
                        <div className="bg-purple-900/20 border border-purple-500/30 rounded-xl p-4 flex items-center gap-3">
                          <ShieldAlert className="text-purple-400 shrink-0" size={24} />
                          <div>
                            <span className="text-xs uppercase font-black tracking-widest text-purple-300 block">Narrative Override Active</span>
                            <span className="text-xs text-purple-200 mt-1 block font-mono">{selectedEntity.narrative_badge || 'Pin custom badge.'}</span>
                          </div>
                        </div>
                      )}

                      {selectedEntity.passive_modifiers?.stat_target && selectedEntity.passive_modifiers.stat_target !== 'none' && (
                        <div>
                          <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">Passive Stat Modifiers</Typography>
                          <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-xl p-3.5 flex justify-between items-center">
                            <span className="font-bold text-xs uppercase tracking-wider text-indigo-400">Passive {selectedEntity.passive_modifiers.stat_target.replace('-', ' ')}</span>
                            <span className="font-mono font-black text-indigo-400">x{selectedEntity.passive_modifiers.multiplier}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : null}
            </div>

            {/* Bottom Actions */}
            <div className="p-6 border-t border-[var(--border-subtle)] flex gap-4">
              <Button variant="ghost" onClick={() => setIsDetailDrawerOpen(false)} className="flex-1 border border-[var(--border-subtle)]">
                Close Viewer
              </Button>
            </div>

          </div>
        </div>
      )}

      {/* ----------------------------------------------------
          MODERATION PANEL DRAWER (DMs ONLY)
      ---------------------------------------------------- */}
      {isModPanelOpen && isDM && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity" onClick={() => setIsModPanelOpen(false)} />
          
          <div className="relative w-full max-w-lg bg-[var(--bg-panel)] h-full shadow-2xl flex flex-col justify-between border-l border-[var(--border-subtle)] animate-in slide-in-from-right duration-300">
            
            <div className="p-6 border-b border-[var(--border-subtle)] flex justify-between items-center">
              <div>
                <Typography variant="h2" className="flex items-center gap-2">
                  <ShieldAlert size={22} className="text-red-400" />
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
                  <Unlock size={48} className="text-green-400" />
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
                      className="p-2 bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white rounded-lg border border-red-500/30 transition-all"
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
