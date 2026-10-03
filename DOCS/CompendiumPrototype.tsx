import React, { useState, useEffect } from 'react';
import { 
  Search, ArrowLeft, ShieldAlert, ShieldCheck, 
  Volume2, Loader2, Plus, X, GitMerge, ListFilter,
  ArrowLeftRight, Heart, Sparkles, BookOpen, LayoutGrid,
  Zap, Backpack, Dna, CloudRain, Shield, Users,
  Swords, Activity, Target, Flame, Skull, ZapOff, Eye, Snowflake, Clock
} from 'lucide-react';

const TYPE_COLORS = {
  normal: 'bg-[#4c566a] text-[#eceff4]', fire: 'bg-[#bf616a] text-[#eceff4]',
  water: 'bg-[#5e81ac] text-[#eceff4]', electric: 'bg-[#ebcb8b] text-[#2e3440]',
  grass: 'bg-[#a3be8c] text-[#2e3440]', ice: 'bg-[#8fbcbb] text-[#2e3440]',
  fighting: 'bg-[#bf616a] border border-[#2e3440] text-[#eceff4]', poison: 'bg-[#b48ead] text-[#2e3440]',
  ground: 'bg-[#d08770] text-[#2e3440]', flying: 'bg-[#81a1c1] text-[#2e3440]',
  psychic: 'bg-[#b48ead] text-[#eceff4]', bug: 'bg-[#a3be8c] border border-[#2e3440] text-[#2e3440]',
  rock: 'bg-[#d8dee9] text-[#2e3440]', ghost: 'bg-[#3b4252] border border-[#b48ead] text-[#eceff4]',
  dragon: 'bg-[#5e81ac] border border-[#81a1c1] text-[#eceff4]', dark: 'bg-[#2e3440] border border-[#4c566a] text-[#eceff4]',
  steel: 'bg-[#4c566a] text-[#eceff4]', fairy: 'bg-[#b48ead] border border-[#eceff4] text-[#2e3440]',
};

const TYPE_BG_GRADIENTS = {
  grass: 'from-[#a3be8c] to-[#2e3440]', fire: 'from-[#bf616a] to-[#2e3440]',
  water: 'from-[#5e81ac] to-[#2e3440]', electric: 'from-[#ebcb8b] to-[#2e3440]',
  ground: 'from-[#d08770] to-[#2e3440]', fighting: 'from-[#bf616a] to-[#2e3440]',
  psychic: 'from-[#b48ead] to-[#2e3440]', dark: 'from-[#2e3440] to-[#3b4252]',
  ghost: 'from-[#3b4252] to-[#b48ead]', normal: 'from-[#4c566a] to-[#2e3440]',
  poison: 'from-[#b48ead] to-[#2e3440]', bug: 'from-[#a3be8c] to-[#4c566a]',
  ice: 'from-[#8fbcbb] to-[#2e3440]', rock: 'from-[#d8dee9] to-[#3b4252]',
  dragon: 'from-[#5e81ac] to-[#3b4252]', steel: 'from-[#4c566a] to-[#2e3440]',
  fairy: 'from-[#b48ead] to-[#3b4252]', flying: 'from-[#81a1c1] to-[#2e3440]'
};

// Static Data for the new tabs
const POKEMON_FIELD = [
  { id: 'sun', type: 'weather', name: "Harsh Sunlight", icon: Flame, color: "text-[#ebcb8b]", duration: "5 Turns", effects: ["Fire moves deal +50% damage", "Water moves deal -50% damage", "Solar Beam fires instantly"] },
  { id: 'rain', type: 'weather', name: "Heavy Rain", icon: CloudRain, color: "text-[#5e81ac]", duration: "5 Turns", effects: ["Water moves deal +50% damage", "Fire moves deal -50% damage", "Hurricane and Thunder bypass accuracy checks"] },
  { id: 'elec', type: 'terrain', name: "Electric Terrain", icon: Zap, color: "text-[#ebcb8b]", duration: "5 Turns", effects: ["Grounded Pokémon cannot fall asleep", "Electric moves deal +30% damage"] },
];

const POKEMON_STATUS = [
  { id: 'brn', name: 'Burn', color: 'bg-[#bf616a]', icon: Flame, desc: 'Halves physical damage output. Takes 1/16 Max HP damage at the end of each turn.', cure: 'Use a Burn Heal or Rawst Berry.' },
  { id: 'psn', name: 'Poison', color: 'bg-[#b48ead]', icon: Skull, desc: 'Takes 1/8 Max HP damage at the end of each turn.', cure: 'Use an Antidote or Pecha Berry.' },
  { id: 'par', name: 'Paralysis', color: 'bg-[#ebcb8b]', icon: ZapOff, desc: 'Speed stat is halved. 25% chance to be fully paralyzed and lose turn.', cure: 'Use a Paralyze Heal or Cheri Berry.' },
  { id: 'slp', name: 'Sleep', color: 'bg-[#81a1c1]', icon: Eye, desc: 'Cannot use standard moves. Lasts 1-3 turns.', cure: 'Use an Awakening or Chesto Berry.' },
  { id: 'frz', name: 'Freeze', color: 'bg-[#88c0d0]', icon: Snowflake, desc: 'Completely immobilized. 20% chance to thaw each turn.', cure: 'Use an Ice Heal or Aspear Berry.' },
];

const TypeBadge = ({ type }) => (
  <span className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider shadow-sm ${TYPE_COLORS[type?.toLowerCase()] || TYPE_COLORS.normal}`}>
    {type}
  </span>
);

const StatBar = ({ label, value, max = 255 }) => {
  const percentage = Math.min(100, Math.max(0, (value / max) * 100));
  const barColor = value < 50 ? 'bg-[#bf616a]' : value < 80 ? 'bg-[#d08770]' : value < 110 ? 'bg-[#a3be8c]' : 'bg-[#88c0d0]';
  return (
    <div className="flex items-center gap-3 text-sm my-1.5 group">
      <span className="w-12 text-[#d8dee9] font-medium uppercase text-[10px] sm:text-xs">{label}</span>
      <span className="w-8 text-right font-bold text-[#eceff4] text-xs sm:text-sm">{value}</span>
      <div className="flex-1 h-2 bg-[#2e3440] rounded-full overflow-hidden border border-[#4c566a]">
        <div className={`h-full rounded-full ${barColor} w-0 group-hover:w-full transition-all duration-700 ease-out`} style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
};

const playAudioCry = (e, id) => {
  e?.stopPropagation();
  const audio = new Audio(`https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${id}.ogg`);
  audio.volume = 0.3;
  audio.play().catch(err => console.log('Audio playback failed', err));
};

const buildEvolutionTree = (chainNode, varietiesMap) => {
  if (!chainNode) return [];

  const regionalKeywords = ['alola', 'galar', 'hisui', 'paldea'];
  const excludedKeywords = ['totem', 'starter', 'cosplay', 'rockstar', 'belle', 'pop-star', 'phd', 'libre', 'partner', 'cap', 'world'];
  const transformKeywords = ['mega', 'gmax', 'primal'];

  const isValidForm = (v) => {
     if (v.is_default) return false;
     return !excludedKeywords.some(kw => v.pokemon.name.includes(kw));
  };

  const buildNodes = (cNode) => {
    const baseSpeciesName = cNode.species.name;
    const baseSpeciesId = cNode.species.url.split('/').filter(Boolean).pop();

    let method = null;
    let methodType = null;

    if (cNode.evolution_details && cNode.evolution_details.length > 0) {
      const details = cNode.evolution_details[0];
      if (details.item) { methodType = 'item'; method = details.item.name.replace(/-/g, ' '); } 
      else if (details.min_happiness) { methodType = 'happiness'; method = 'Friendship'; } 
      else if (details.trigger?.name === 'trade') { methodType = 'trade'; method = 'Trade'; } 
      else if (details.min_level) { methodType = 'level'; method = `Lv. ${details.min_level}`; } 
      else { methodType = 'other'; method = 'Evolves'; }
    }

    const myNodes = {
      base: {
        id: baseSpeciesId, name: baseSpeciesName, rawName: baseSpeciesName,
        method, methodType, evolves_to: []
      }
    };

    const myVarieties = varietiesMap[baseSpeciesName] || [];

    // Map regional variants
    myVarieties.filter(isValidForm).forEach(v => {
      const vName = v.pokemon.name;
      const region = regionalKeywords.find(kw => vName.includes(`-${kw}`));
      if (region) {
        myNodes[region] = {
          id: v.pokemon.url.split('/').filter(Boolean).pop(),
          name: vName.replace(/-/g, ' '), rawName: vName,
          method: method, methodType: methodType, evolves_to: []
        };
      }
    });

    // Map Transformations (Megas/Gmax)
    myVarieties.filter(isValidForm).forEach(v => {
      const vName = v.pokemon.name;
      if (transformKeywords.some(kw => vName.includes(`-${kw}`))) {
        const formType = vName.includes('mega') ? 'Mega' : vName.includes('gmax') ? 'Gigantamax' : 'Primal';
        const region = regionalKeywords.find(kw => vName.includes(`-${kw}`));
        const targetNode = (region && myNodes[region]) ? myNodes[region] : myNodes.base;
        targetNode.evolves_to.push({
          id: v.pokemon.url.split('/').filter(Boolean).pop(),
          name: vName.replace(/-/g, ' '), rawName: vName,
          method: formType, methodType: 'form', evolves_to: []
        });
      }
    });

    // Process deep children
    if (cNode.evolves_to && cNode.evolves_to.length > 0) {
      cNode.evolves_to.forEach(childChain => {
        const childNodes = buildNodes(childChain);
        
        if (childNodes.base) myNodes.base.evolves_to.push(childNodes.base);

        Object.keys(childNodes).forEach(region => {
          if (region === 'base') return;
          const childRegNode = childNodes[region];
          if (myNodes[region]) {
            myNodes[region].evolves_to.push(childRegNode); 
          } else {
            myNodes.base.evolves_to.push(childRegNode); 
          }
        });
      });
    }
    return myNodes;
  };

  const allNodes = buildNodes(chainNode);
  return Object.values(allNodes); 
};

const EvolutionTreeDisplay = ({ trees, handleSelect }) => {
  if (!trees || trees.length === 0) return null;

  const renderVerticalNode = (node, depth = 0, isLast = false) => {
    return (
      <div key={node.rawName} className={`flex flex-row relative w-full ${isLast ? '' : 'pb-3'}`}>
        
        {/* Left Gutter: Draws the vertical tracking lines and the overlay badge */}
        {depth > 0 && (
          <div className="relative shrink-0" style={{ width: '48px' }}>
            {/* Top Segment: meets the parent drop-line */}
            <div className="absolute bg-[#4c566a]/60" style={{ left: '29px', top: 0, width: '2px', height: '31px' }}></div>
            {/* Bottom Segment: drops down to the next sibling (hidden if last child) */}
            {!isLast && (
              <div className="absolute bg-[#4c566a]/60" style={{ left: '29px', top: '31px', bottom: 0, width: '2px' }}></div>
            )}
            {/* Horizontal Segment: connects the vertical track to the card */}
            <div className="absolute bg-[#4c566a]/60" style={{ left: '29px', right: 0, top: '30px', height: '2px' }}></div>
            
            {/* Badge Overlay: perfectly centered on the intersection corner */}
            {node.method && node.methodType !== 'form' && (
              <div 
                className="absolute z-20 flex items-center justify-center bg-[#2e3440] border border-[#4c566a] rounded-full shadow-sm cursor-help hover:bg-[#434c5e] transition-colors"
                style={{ left: '30px', top: '31px', transform: 'translate(-50%, -50%)', width: '28px', height: '28px' }}
                title={node.method}
              >
                {node.methodType === 'happiness' && <Heart className="text-[#bf616a]" size={14} fill="#bf616a" />}
                {node.methodType === 'item' && (
                  <img 
                    src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${node.method.replace(/ /g, '-')}.png`} 
                    alt={node.method} 
                    className="w-5 h-5 object-contain scale-110 drop-shadow-sm" 
                    style={{ imageRendering: 'pixelated' }} 
                    onError={(e) => { e.target.onerror = null; e.target.style.display = 'none'; }}
                  />
                )}
                {node.methodType === 'level' && <span className="text-[#eceff4] text-[9px] font-black tracking-tighter px-0.5 whitespace-nowrap">{node.method}</span>}
                {node.methodType === 'trade' && <ArrowLeftRight className="text-[#ebcb8b]" size={14} />}
                {node.methodType === 'other' && <Sparkles className="text-[#a3be8c]" size={14} />}
              </div>
            )}
          </div>
        )}

        {/* Right Column: Contains the Card and its own Children */}
        <div className="flex flex-col flex-1 min-w-0 relative">
          {/* Card Component */}
          <div 
            onClick={() => handleSelect(node.rawName)}
            className={`flex items-center gap-3 bg-[#2e3440] p-1.5 pr-4 rounded-full border transition-all cursor-pointer shadow-sm hover:shadow-md w-[160px] sm:w-[190px] h-[62px] shrink-0 z-10 relative ${node.methodType === 'form' ? 'border-[#b48ead]/40 hover:border-[#b48ead]' : 'border-[#4c566a] hover:border-[#88c0d0] hover:bg-[#434c5e]'}`}
          >
            {/* Circular Sprite Wrapper */}
            <div className="w-12 h-12 rounded-full bg-[#3b4252] flex items-center justify-center border border-[#4c566a] overflow-hidden group-hover:scale-110 transition-transform shrink-0 relative">
              {node.methodType === 'form' && <div className="absolute inset-0 bg-[#b48ead]/10"></div>}
              <img
                src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${node.id}.png`}
                className="w-10 h-10 object-contain drop-shadow-md relative z-10"
                alt={node.name}
                onError={(e) => { e.target.onerror = null; e.target.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }}
                style={{ imageRendering: 'pixelated' }}
              />
            </div>
            
            {/* Text Payload */}
            <div className="flex flex-col flex-1 min-w-0 justify-center">
               <p className="text-sm font-bold text-[#eceff4] capitalize truncate">{node.name}</p>
               {node.methodType === 'form' && <span className="text-[8px] sm:text-[9px] text-[#b48ead] uppercase font-bold tracking-wider mt-0.5">Variant Form</span>}
            </div>
          </div>

          {/* Recursive Children Container */}
          {node.evolves_to?.length > 0 && (
            <div className="flex flex-col relative mt-3">
               {/* Parent Drop Line: bridges the 12px gap directly down from the parent card */}
               <div className="absolute bg-[#4c566a]/60" style={{ left: '29px', top: '-12px', width: '2px', height: '12px' }}></div>
               {node.evolves_to.map((child, idx) => (
                  renderVerticalNode(child, depth + 1, idx === node.evolves_to.length - 1)
               ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mt-6 flex flex-col gap-4 overflow-x-auto scrollbar-hide pb-2">
      {trees.map((tree, idx) => (
         <div key={idx} className="bg-[#3b4252] border border-[#4c566a] p-4 sm:p-5 rounded-3xl shadow-sm w-max min-w-full">
           {renderVerticalNode(tree)}
         </div>
      ))}
    </div>
  );
};

export default function App() {
  const [activeNav, setActiveNav] = useState('dex');
  const [activeTab, setActiveTab] = useState('bio');
  
  const [pokemonList, setPokemonList] = useState([]);
  const [moveList, setMoveList] = useState([]);
  const [itemList, setItemList] = useState([]);
  const [abilityList, setAbilityList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [selectedMon, setSelectedMon] = useState(null);
  const [selectedMove, setSelectedMove] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [selectedAbility, setSelectedAbility] = useState(null);

  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({ types: [], sortBy: 'id' });
  const [compareList, setCompareList] = useState([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [party, setParty] = useState([]);

  const navItems = [
    { id: 'dex', label: 'Pokédex', icon: BookOpen },
    { id: 'team', label: 'Team', icon: Users },
    { id: 'moves', label: 'Moves', icon: Zap },
    { id: 'items', label: 'Items', icon: Backpack },
    { id: 'abilities', label: 'Abilities', icon: Dna },
    { id: 'conditions', label: 'Conditions', icon: ShieldAlert },
    { id: 'field', label: 'Field', icon: CloudRain },
    { id: 'types', label: 'Types', icon: ShieldCheck },
  ];

  useEffect(() => {
    const fetchApiData = async () => {
      setIsLoading(true);
      try {
        const pokeRes = await fetch('https://pokeapi.co/api/v2/pokemon?limit=151');
        const pokeData = await pokeRes.json();
        const pokeDetails = await Promise.all(pokeData.results.map(r => fetch(r.url).then(res => res.json())));
        
        setPokemonList(pokeDetails.map(p => ({
          id: p.id, 
          name: p.name.charAt(0).toUpperCase() + p.name.slice(1), 
          types: p.types.map(t => t.type.name),
          sprite: p.sprites.front_default,
          stats: { hp: p.stats[0].base_stat, atk: p.stats[1].base_stat, def: p.stats[2].base_stat, spatk: p.stats[3].base_stat, spdef: p.stats[4].base_stat, spd: p.stats[5].base_stat },
          bio: { height: `${p.height / 10} m`, weight: `${p.weight / 10} kg`, baseExp: p.base_experience },
          rawAbilities: p.abilities, 
          rawMoves: p.moves 
        })));

        // Shallow fetch for the other tabs so the app remains fast
        const movesRes = await fetch('https://pokeapi.co/api/v2/move?limit=40').then(res => res.json());
        const movesDetails = await Promise.all(movesRes.results.map(r => fetch(r.url).then(res => res.json())));
        setMoveList(movesDetails.map(m => ({
          id: m.id, name: m.name.replace(/-/g, ' '), type: m.type.name, category: m.damage_class.name,
          power: m.power, acc: m.accuracy, pp: m.pp, priority: m.priority, target: m.target.name.replace(/-/g, ' '),
          desc: m.effect_entries.find(e => e.language.name === 'en')?.effect || 'No description available.'
        })));

        const itemsRes = await fetch('https://pokeapi.co/api/v2/item?limit=40').then(res => res.json());
        const itemsDetails = await Promise.all(itemsRes.results.map(r => fetch(r.url).then(res => res.json())));
        setItemList(itemsDetails.map(i => ({
          id: i.id, name: i.name.replace(/-/g, ' '), category: i.category.name.replace(/-/g, ' '), cost: i.cost,
          desc: i.effect_entries.find(e => e.language.name === 'en')?.effect || 'No description available.',
          sprite: i.sprites.default, attributes: i.attributes.map(a => a.name.replace(/-/g, ' '))
        })));

        const abilitiesRes = await fetch('https://pokeapi.co/api/v2/ability?limit=40').then(res => res.json());
        const abilitiesDetails = await Promise.all(abilitiesRes.results.map(r => fetch(r.url).then(res => res.json())));
        setAbilityList(abilitiesDetails.map(a => ({
          id: a.id, name: a.name.replace(/-/g, ' '), users: a.pokemon.length,
          desc: a.effect_entries.find(e => e.language.name === 'en')?.effect || 'No description available.'
        })));

      } catch (error) { console.error("PokeAPI Fetch Failed:", error); }
      setIsLoading(false);
    };
    fetchApiData();
  }, []);

  const handleSelectPokemon = async (mon) => {
    setSelectedMon(mon);
    setActiveTab('bio');
    setIsDetailLoading(true);

    try {
      const speciesUrl = `https://pokeapi.co/api/v2/pokemon-species/${mon.id}`;
      const specRes = await fetch(speciesUrl).catch(() => null);
      let specData = null;
      if (specRes && specRes.ok) specData = await specRes.json();
      
      const catchRate = specData ? specData.capture_rate : 'N/A';
      const genus = specData ? specData.genera.find(g => g.language.name === 'en')?.genus || 'Pokémon' : 'Variant Form';
      const habitat = specData?.habitat?.name || 'Unknown';
      
      let evolutionTrees = [];
      if (specData?.evolution_chain?.url) {
        const evoRes = await fetch(specData.evolution_chain.url);
        const evoData = await evoRes.json();

        const speciesUrls = [];
        const collectUrls = (node) => {
          speciesUrls.push(node.species.url);
          node.evolves_to.forEach(collectUrls);
        };
        collectUrls(evoData.chain);

        const speciesResponses = await Promise.all(
          speciesUrls.map(url => fetch(url).then(res => res.json()).catch(() => null))
        );
        
        const varietiesMap = {};
        speciesResponses.forEach(species => {
          if (species) varietiesMap[species.name] = species.varieties;
        });

        evolutionTrees = buildEvolutionTree(evoData.chain, varietiesMap);
      }

      const weakTo = ['fire', 'ice', 'flying', 'psychic'];
      const resists = ['water', 'electric', 'grass'];

      setSelectedMon(prev => ({
        ...prev,
        bio: { ...prev.bio, catchRate, genus, habitat },
        evolutionTrees,
        matchups: { weakTo, resists, immuneTo: [] },
        abilities: mon.rawAbilities.map(a => ({ name: a.ability.name.replace(/-/g, ' '), hidden: a.is_hidden, desc: 'Ability rules loaded.' })),
        moves: mon.rawMoves.slice(0, 5).map(m => ({ name: m.move.name.replace(/-/g, ' '), type: 'normal', category: 'physical', bp: 40, acc: 100, pp: 35 }))
      }));

    } catch (e) { console.error("Deep Fetch Error", e); } 
    finally { setIsDetailLoading(false); }
  };

  const handleSelectPokemonByName = async (name) => {
    setIsDetailLoading(true);
    try {
      const pRes = await fetch(`https://pokeapi.co/api/v2/pokemon/${name.toLowerCase().replace(/ /g, '-')}`);
      const p = await pRes.json();
      const variantMon = {
        id: p.id, name: p.name.charAt(0).toUpperCase() + p.name.slice(1), types: p.types.map(t => t.type.name),
        sprite: p.sprites.front_default || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${p.id}.png`,
        stats: { hp: p.stats[0].base_stat, atk: p.stats[1].base_stat, def: p.stats[2].base_stat, spatk: p.stats[3].base_stat, spdef: p.stats[4].base_stat, spd: p.stats[5].base_stat },
        bio: { height: `${p.height / 10} m`, weight: `${p.weight / 10} kg`, baseExp: p.base_experience },
        rawAbilities: p.abilities, rawMoves: p.moves
      };
      await handleSelectPokemon(variantMon);
    } catch (e) { console.error("Variant fetch error", e); setIsDetailLoading(false); }
  };

  const filteredPokemon = pokemonList
    .filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()))
    .filter(p => {
       if (filters.types.length > 0 && !p.types.some(t => filters.types.includes(t))) return false;
       return true;
    })
    .sort((a, b) => {
       if (filters.sortBy === 'total') return Object.values(b.stats).reduce((s,v)=>s+v,0) - Object.values(a.stats).reduce((s,v)=>s+v,0);
       return a.id - b.id;
    });

  const toggleCompare = (e, mon) => {
    e.stopPropagation();
    if (compareList.find(m => m.id === mon.id)) setCompareList(prev => prev.filter(m => m.id !== mon.id));
    else if (compareList.length < 4) setCompareList(prev => [...prev, mon]);
  };

  const handleAddToParty = (mon) => {
    if (party.length < 6 && !party.find(p => p.id === mon.id)) setParty(prev => [...prev, mon]);
  };

  const handleRemoveFromParty = (monId) => setParty(prev => prev.filter(p => p.id !== monId));

  const handleNavChange = (id) => {
      setActiveNav(id); 
      setSelectedMon(null); 
      setSelectedMove(null); 
      setSelectedItem(null); 
      setSelectedAbility(null); 
      setSearchQuery('');
  };

  // Reusable Component for Left-Right Split Views (Moves, Items, Abilities)
  const SplitView = ({ leftPanel, rightPanel, isOpen, closeRight, emptyMessage = "Select an entry to view its details." }) => (
    <div className="flex h-full w-full relative overflow-hidden">
      <div className={`flex-1 flex flex-col h-full bg-[#2e3440] overflow-y-auto scrollbar-hide pb-24 md:pb-0 ${isOpen ? 'hidden md:flex' : 'flex'}`}>
        {leftPanel}
      </div>
      <aside className={`absolute md:static inset-0 z-40 bg-[#3b4252] flex flex-col transition-transform duration-300 ease-in-out shadow-2xl md:w-[350px] lg:w-[450px] xl:w-[500px] md:border-l md:border-[#4c566a] ${isOpen ? 'translate-x-0' : 'translate-x-full md:translate-x-0 md:flex'} ${!isOpen && 'md:hidden lg:flex'}`}>
        {isOpen ? (
          <div className="flex flex-col h-full overflow-hidden relative">
            <button onClick={closeRight} className="absolute top-4 left-4 z-50 p-2 bg-[#2e3440]/40 hover:bg-[#2e3440]/60 rounded-full text-[#eceff4] backdrop-blur-sm md:hidden transition-colors border border-[#eceff4]/10"><ArrowLeft size={20} /></button>
            <div className="flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-0">
               {rightPanel}
            </div>
          </div>
        ) : (
          <div className="hidden lg:flex flex-1 flex-col items-center justify-center p-8 text-center bg-[#3b4252]">
            <div className="w-20 h-20 bg-[#2e3440] rounded-full flex items-center justify-center border border-[#4c566a] shadow-inner mb-4"><Search size={32} className="text-[#4c566a]" /></div>
            <p className="font-medium text-sm text-[#d8dee9]">{emptyMessage}</p>
          </div>
        )}
      </aside>
    </div>
  );

  const renderDexView = () => (
    <div className="flex h-full w-full relative">
      <div className={`flex-1 flex flex-col h-full bg-[#2e3440] ${selectedMon ? 'hidden md:flex' : 'flex'}`}>
        <header className="bg-[#3b4252]/95 backdrop-blur-md border-b border-[#4c566a] p-4 sticky top-0 z-20 shadow-md">
          <div className="flex gap-3">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#4c566a]" size={20} />
              <input 
                type="text" placeholder="Search base pokémon..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#3b4252] text-[#eceff4] placeholder-[#81a1c1] pl-10 pr-4 py-3 sm:py-3 rounded-2xl outline-none focus:ring-2 focus:ring-[#88c0d0] transition-all text-sm font-medium border border-[#4c566a]" 
              />
            </div>
          </div>
          
          <div className="flex flex-wrap gap-2 mt-4 items-center">
            <ListFilter className="text-[#81a1c1] shrink-0 mr-1 hidden sm:block" size={18} />
            <select 
              value={filters.sortBy} 
              onChange={(e) => setFilters(prev => ({...prev, sortBy: e.target.value}))}
              className="bg-[#3b4252] text-[#eceff4] border border-[#4c566a] rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-[#88c0d0] min-h-[44px]"
            >
              <option value="id">Sort by Number</option>
              <option value="total">Sort by Total Stats</option>
            </select>
            
            {['fire','water','grass','electric'].map(type => (
              <button 
                key={type} 
                onClick={() => setFilters(prev => ({
                  ...prev,
                  types: prev.types.includes(type) ? prev.types.filter(t => t !== type) : [...prev.types, type]
                }))}
                className={`px-4 py-2 rounded-xl text-xs font-bold capitalize transition-colors min-h-[44px] ${
                  filters.types.includes(type) ? TYPE_COLORS[type] : 'bg-[#3b4252] text-[#d8dee9] border border-[#4c566a] hover:bg-[#88c0d0] hover:text-[#2e3440]'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </header>

        <div className="p-4 overflow-y-auto pb-24 md:pb-4 flex-1">
          <div className={`grid gap-3 sm:gap-4 relative ${selectedMon ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'}`}>
            {filteredPokemon.map((mon) => (
              <button 
                key={mon.id} onClick={() => handleSelectPokemon(mon)}
                className={`group flex flex-col items-center p-4 rounded-3xl bg-[#3b4252] border text-center transition-all hover:bg-[#434c5e] hover:-translate-y-1 relative overflow-hidden min-h-[160px] ${selectedMon?.id === mon.id ? 'border-[#88c0d0] shadow-md ring-1 ring-[#88c0d0]' : 'border-[#4c566a]'}`}
              >
                <div className={`absolute inset-0 opacity-0 group-hover:opacity-10 transition-opacity duration-500 bg-gradient-radial from-white to-transparent pointer-events-none`}></div>
                
                <div onClick={(e) => toggleCompare(e, mon)} className={`absolute top-3 right-3 p-2 rounded-full border transition-colors cursor-pointer z-10 ${compareList.find(m => m.id === mon.id) ? 'bg-[#88c0d0] text-[#2e3440] border-[#88c0d0]' : 'bg-[#2e3440] text-[#81a1c1] border-[#4c566a] hover:bg-[#4c566a] hover:text-[#eceff4]'}`} title="Compare">
                   <ArrowLeftRight size={14} />
                </div>

                <img src={mon.sprite} alt={mon.name} className="w-20 h-20 sm:w-24 sm:h-24 object-contain drop-shadow-md group-hover:scale-110 transition-transform duration-300 mb-2 relative z-10" style={{ imageRendering: 'pixelated' }} />
                
                <p className="text-[10px] font-bold text-[#81a1c1] mb-1">#{mon.id.toString().padStart(3, '0')}</p>
                <h3 className="text-sm sm:text-base font-bold text-[#eceff4] mb-3 truncate w-full">{mon.name}</h3>
                <div className="flex flex-wrap justify-center gap-1.5 mt-auto">{mon.types.map(t => <TypeBadge key={t} type={t} />)}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <aside className={`shrink-0 absolute md:static inset-0 z-40 bg-[#3b4252] flex flex-col transition-transform duration-300 ease-in-out shadow-2xl md:w-[350px] lg:w-[450px] xl:w-[500px] md:border-l md:border-[#4c566a] ${selectedMon ? 'translate-x-0 md:flex' : 'translate-x-full md:hidden'}`}>
        {selectedMon && (
          <div className="flex flex-col h-full relative">
            <div className={`relative pt-16 sm:pt-20 pb-20 px-6 shrink-0 bg-gradient-to-br ${TYPE_BG_GRADIENTS[selectedMon.types[0]] || 'from-[#434c5e] to-[#2e3440]'}`}>
              <button onClick={() => setSelectedMon(null)} className="absolute top-4 left-4 p-2 bg-[#2e3440]/40 hover:bg-[#2e3440]/60 rounded-full text-[#eceff4] backdrop-blur-md md:hidden transition-colors border border-[#eceff4]/10 z-50 shadow-md min-w-[44px] min-h-[44px] flex items-center justify-center"><ArrowLeft size={20} /></button>

              <div className="flex justify-between items-start text-[#eceff4] mt-6 sm:mt-0 relative z-20">
                <div className="max-w-[75%]">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h2 className="text-2xl sm:text-4xl font-black tracking-tight" style={{ textShadow: '0 2px 12px rgba(0,0,0,0.9), 0 0 4px rgba(0,0,0,1)' }}>{selectedMon.name}</h2>
                    <button onClick={(e) => playAudioCry(e, selectedMon.id)} className="p-2 bg-[#2e3440]/70 hover:bg-[#2e3440] rounded-full backdrop-blur-md transition-colors border border-[#eceff4]/30 shadow-[0_4px_10px_rgba(0,0,0,0.6)] min-w-[36px] min-h-[36px] flex items-center justify-center"><Volume2 size={16}/></button>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-[#eceff4] mb-3 capitalize" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.9), 0 0 3px rgba(0,0,0,1)' }}>{selectedMon.bio?.genus || 'Loading...'}</p>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="flex gap-1.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]">{selectedMon.types.map(t => <TypeBadge key={t} type={t} />)}</div>
                    <button
                      onClick={() => handleAddToParty(selectedMon)}
                      disabled={party.length >= 6 || party.find(p => p.id === selectedMon.id)}
                      className={`ml-2 px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider transition-colors shadow-sm border ${party.find(p => p.id === selectedMon.id) ? 'bg-[#a3be8c] text-[#2e3440] border-[#a3be8c]' : party.length >= 6 ? 'bg-[#4c566a] text-[#d8dee9] border-[#4c566a] opacity-50 cursor-not-allowed' : 'bg-[#2e3440]/80 text-[#eceff4] border-[#eceff4]/30 hover:bg-[#88c0d0] hover:text-[#2e3440] hover:border-[#88c0d0]'}`}
                    >
                      {party.find(p => p.id === selectedMon.id) ? '✓ In Party' : '+ Team'}
                    </button>
                  </div>
                </div>
                <span className="text-xl sm:text-2xl font-black text-[#eceff4] text-right" style={{ textShadow: '0 2px 12px rgba(0,0,0,0.9), 0 0 4px rgba(0,0,0,1)' }}>#{selectedMon.id.toString().padStart(3, '0')}</span>
              </div>
              
              <div className="absolute right-4 md:right-8 bottom-0 sm:bottom-2 z-10 drop-shadow-[0_15px_15px_rgba(0,0,0,0.5)] pointer-events-none">
                <img 
                   src={selectedMon.sprite} 
                   alt={selectedMon.name} 
                   className="w-40 h-40 sm:w-56 sm:h-56 object-contain scale-[1.15] sm:scale-[1.25]" 
                   style={{ imageRendering: 'pixelated' }} 
                />
              </div>
            </div>

            <div className="bg-[#3b4252] pt-6 px-2 sm:px-4 rounded-t-[2.5rem] -mt-8 relative z-20 flex justify-between border-b border-[#4c566a] shadow-[0_-8px_15px_-3px_rgba(46,52,64,0.3)] shrink-0">
              {['bio', 'stats', 'abilities', 'moves'].map((tab) => (
                <button key={tab} onClick={() => setActiveTab(tab)} className={`flex-1 pb-4 min-h-[44px] text-[10px] sm:text-[11px] lg:text-sm font-bold uppercase tracking-wide transition-colors relative ${activeTab === tab ? 'text-[#88c0d0]' : 'text-[#d8dee9] hover:text-[#eceff4]'}`}>
                  {tab}
                  {activeTab === tab && <div className="absolute bottom-0 left-0 w-full h-1 bg-[#88c0d0] rounded-t-full shadow-[0_0_8px_rgba(136,192,208,0.5)]" />}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-24 md:pb-6 bg-[#3b4252] scrollbar-hide relative z-10">
              {isDetailLoading ? (
                <div className="flex flex-col items-center justify-center h-full text-[#81a1c1] opacity-70">
                   <Loader2 className="animate-spin mb-4" size={32} />
                   <p className="text-xs font-bold uppercase tracking-wider">Compiling Data...</p>
                </div>
              ) : (
                <>
                  {activeTab === 'bio' && (
                    <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <div className="flex justify-between items-center bg-[#2e3440] p-4 rounded-3xl border border-[#4c566a] shadow-inner mb-6">
                        <div className="flex flex-col items-center">
                          <span className="text-[10px] text-[#81a1c1] uppercase font-bold tracking-wider mb-1">Height</span>
                          <span className="text-sm sm:text-base font-black text-[#eceff4]">{selectedMon.bio.height}</span>
                        </div>
                        <div className="w-px h-8 bg-[#4c566a]"></div>
                        <div className="flex flex-col items-center">
                          <span className="text-[10px] text-[#81a1c1] uppercase font-bold tracking-wider mb-1">Weight</span>
                          <span className="text-sm sm:text-base font-black text-[#eceff4]">{selectedMon.bio.weight}</span>
                        </div>
                        <div className="w-px h-8 bg-[#4c566a]"></div>
                        <div className="flex flex-col items-center">
                          <span className="text-[10px] text-[#81a1c1] uppercase font-bold tracking-wider mb-1">Catch Rate</span>
                          <span className="text-sm sm:text-base font-black text-[#eceff4]">{selectedMon.bio.catchRate}</span>
                        </div>
                      </div>

                      <h4 className="text-[10px] sm:text-xs font-bold text-[#81a1c1] uppercase tracking-wider mb-2 border-b border-[#4c566a] pb-2">Evolution Line</h4>
                      <EvolutionTreeDisplay trees={selectedMon.evolutionTrees} handleSelect={handleSelectPokemonByName} />
                    </div>
                  )}
                  
                  {activeTab === 'stats' && (
                    <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <div className="flex justify-between items-end mb-3">
                         <h4 className="text-[10px] sm:text-xs font-bold text-[#81a1c1] uppercase tracking-wider">Base Stats</h4>
                         <span className="text-[10px] font-bold text-[#88c0d0] bg-[#88c0d0]/10 px-2 py-0.5 rounded border border-[#88c0d0]/30">BST: {Object.values(selectedMon.stats).reduce((a,b)=>a+b,0)}</span>
                      </div>
                      <div className="bg-[#2e3440] p-4 rounded-3xl border border-[#4c566a] shadow-inner mb-6 space-y-1">
                        <StatBar label="HP" value={selectedMon.stats.hp} /><StatBar label="Attack" value={selectedMon.stats.atk} /><StatBar label="Defense" value={selectedMon.stats.def} /><StatBar label="Sp.Atk" value={selectedMon.stats.spatk} /><StatBar label="Sp.Def" value={selectedMon.stats.spdef} /><StatBar label="Speed" value={selectedMon.stats.spd} />
                      </div>
                      <h4 className="text-[10px] sm:text-xs font-bold text-[#81a1c1] uppercase tracking-wider mb-3">Type Matchups</h4>
                      <div className="space-y-3">
                        <div className="bg-[#2e3440] border border-[#4c566a] rounded-3xl p-4">
                          <div className="flex items-center gap-2 mb-3 text-[#bf616a]"><ShieldAlert size={16} /><span className="text-xs font-bold uppercase tracking-wider">Weak To (2x+)</span></div>
                          <div className="flex flex-wrap gap-2">{selectedMon.matchups?.weakTo?.map(t => <TypeBadge key={t} type={t} />)}</div>
                        </div>
                        <div className="bg-[#2e3440] border border-[#4c566a] rounded-3xl p-4">
                          <div className="flex items-center gap-2 mb-3 text-[#a3be8c]"><ShieldCheck size={16} /><span className="text-xs font-bold uppercase tracking-wider">Resists (0.5x)</span></div>
                          <div className="flex flex-wrap gap-2">{selectedMon.matchups?.resists?.map(t => <TypeBadge key={t} type={t} />)}</div>
                        </div>
                      </div>
                    </div>
                  )}
                  
                  {activeTab === 'moves' && (
                    <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 space-y-3">
                      <h4 className="text-[10px] sm:text-xs font-bold text-[#81a1c1] uppercase tracking-wider mb-2">First 5 Learned Moves</h4>
                      {selectedMon.moves?.map((move, idx) => (
                        <div key={idx} className="bg-[#2e3440] border border-[#4c566a] rounded-3xl p-4 shadow-sm">
                          <div className="flex justify-between items-start mb-3">
                            <span className="font-bold text-[#eceff4] text-base">{move.name}</span>
                            <TypeBadge type={move.type} />
                          </div>
                           <div className="grid grid-cols-3 gap-2 bg-[#3b4252] p-3 rounded-2xl border border-[#4c566a]/50">
                              <div className="flex flex-col items-center">
                                <span className="text-[9px] text-[#81a1c1] uppercase font-bold">Power</span>
                                <span className="text-sm font-bold text-[#eceff4]">{move.bp}</span>
                              </div>
                              <div className="flex flex-col items-center border-l border-r border-[#4c566a]">
                                <span className="text-[9px] text-[#81a1c1] uppercase font-bold">Acc</span>
                                <span className="text-sm font-bold text-[#eceff4]">{move.acc}</span>
                              </div>
                              <div className="flex flex-col items-center">
                                <span className="text-[9px] text-[#81a1c1] uppercase font-bold">PP</span>
                                <span className="text-sm font-bold text-[#eceff4]">{move.pp}</span>
                              </div>
                            </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeTab === 'abilities' && (
                    <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 space-y-3">
                       <h4 className="text-[10px] sm:text-xs font-bold text-[#81a1c1] uppercase tracking-wider mb-2">Passive Abilities</h4>
                      {selectedMon.abilities?.map((ability, idx) => (
                        <div key={idx} className="p-4 rounded-3xl border border-[#4c566a] bg-[#2e3440] flex items-start gap-3">
                          <Sparkles className={`shrink-0 mt-1 ${ability.hidden ? 'text-[#b48ead]' : 'text-[#88c0d0]'}`} size={20} />
                          <div>
                            <div className="flex items-center gap-2 mb-2">
                              <span className="font-bold text-[#eceff4] text-base">{ability.name}</span>
                              {ability.hidden && <span className="text-[9px] uppercase font-bold border border-[#b48ead] text-[#b48ead] bg-[#3b4252] px-2 py-0.5 rounded-md">Hidden</span>}
                            </div>
                            <p className="text-xs text-[#d8dee9] leading-relaxed">{ability.desc}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );

  const renderMovesView = () => {
    const left = (
      <>
        <header className="bg-[#3b4252]/95 backdrop-blur-md border-b border-[#4c566a] p-4 sticky top-0 z-20"><h2 className="text-xl font-bold text-[#eceff4] flex items-center gap-3"><Zap size={24} className="text-[#88c0d0]"/> Moves Database</h2></header>
        <div className="p-4 space-y-3">
          {moveList.map(move => (
            <button key={move.id} onClick={() => setSelectedMove(move)} className={`w-full flex items-center justify-between p-4 rounded-2xl bg-[#3b4252] border transition-colors ${selectedMove?.id === move.id ? 'border-[#88c0d0]' : 'border-[#4c566a] hover:bg-[#434c5e]'}`}>
               <div className="flex items-center gap-3">
                  {move.category === 'physical' && <Swords size={20} className="text-[#bf616a]" />}
                  {move.category === 'special' && <Activity size={20} className="text-[#5e81ac]" />}
                  {move.category === 'status' && <Shield size={20} className="text-[#a3be8c]" />}
                  <span className="font-bold text-sm capitalize">{move.name}</span>
               </div>
               <TypeBadge type={move.type} />
            </button>
          ))}
        </div>
      </>
    );

    const right = selectedMove && (
      <div className="p-6 h-full flex flex-col pt-12">
        <div className="bg-[#2e3440] border border-[#4c566a] rounded-3xl p-6 shadow-xl relative overflow-hidden flex-1">
           <div className={`absolute top-0 left-0 w-full h-2 ${TYPE_COLORS[selectedMove.type]?.split(' ')[0] || 'bg-[#4c566a]'}`}></div>
           <div className="flex justify-between items-start mb-6 pt-2">
              <h2 className="text-3xl font-black text-[#eceff4] capitalize">{selectedMove.name}</h2>
              <TypeBadge type={selectedMove.type} />
           </div>
           
           <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-[#3b4252] p-4 rounded-2xl border border-[#4c566a]">
                <p className="text-[10px] uppercase font-bold text-[#81a1c1] mb-1">Power</p>
                <p className="text-2xl font-bold">{selectedMove.power || '—'}</p>
              </div>
              <div className="bg-[#3b4252] p-4 rounded-2xl border border-[#4c566a]">
                <p className="text-[10px] uppercase font-bold text-[#81a1c1] mb-1">Accuracy</p>
                <p className="text-2xl font-bold">{selectedMove.acc ? `${selectedMove.acc}%` : '—'}</p>
              </div>
              <div className="bg-[#3b4252] p-4 rounded-2xl border border-[#4c566a]">
                <p className="text-[10px] uppercase font-bold text-[#81a1c1] mb-1">Max PP</p>
                <p className="text-2xl font-bold">{selectedMove.pp}</p>
              </div>
              <div className="bg-[#3b4252] p-4 rounded-2xl border border-[#4c566a]">
                <p className="text-[10px] uppercase font-bold text-[#81a1c1] mb-1">Priority</p>
                <p className="text-2xl font-bold">{selectedMove.priority > 0 ? `+${selectedMove.priority}` : selectedMove.priority}</p>
              </div>
           </div>

           <div className="mb-6">
              <p className="text-[10px] uppercase font-bold text-[#81a1c1] mb-2 flex items-center gap-1"><Target size={12}/> Target</p>
              <div className="bg-[#3b4252] px-4 py-2 rounded-xl text-sm font-bold border border-[#4c566a] inline-block capitalize">{selectedMove.target}</div>
           </div>

           <div className="bg-[#3b4252] p-4 rounded-2xl border border-[#4c566a]">
             <p className="text-[10px] uppercase font-bold text-[#81a1c1] mb-2">Description</p>
             <p className="text-sm leading-relaxed text-[#eceff4]">{selectedMove.desc}</p>
           </div>
        </div>
      </div>
    );
    return <SplitView leftPanel={left} rightPanel={right} isOpen={!!selectedMove} closeRight={() => setSelectedMove(null)} />;
  };

  const renderItemsView = () => {
    const left = (
      <>
        <header className="bg-[#3b4252]/95 backdrop-blur-md border-b border-[#4c566a] p-4 sticky top-0 z-20"><h2 className="text-xl font-bold text-[#eceff4] flex items-center gap-3"><Backpack size={24} className="text-[#a3be8c]"/> Items</h2></header>
        <div className="p-4 space-y-3">
          {itemList.map(item => (
            <button key={item.id} onClick={() => setSelectedItem(item)} className={`w-full flex items-center justify-between p-4 rounded-2xl bg-[#3b4252] border transition-colors ${selectedItem?.id === item.id ? 'border-[#a3be8c]' : 'border-[#4c566a] hover:bg-[#434c5e]'}`}>
               <div className="flex items-center gap-3">
                  <img src={item.sprite} className="w-8 h-8 object-contain" alt={item.name} />
                  <span className="font-bold text-sm capitalize">{item.name}</span>
               </div>
               <span className="text-xs text-[#a3be8c] font-bold bg-[#a3be8c]/10 px-2 py-1 rounded">₽{item.cost}</span>
            </button>
          ))}
        </div>
      </>
    );

    const right = selectedItem && (
      <div className="p-6 h-full flex flex-col items-center pt-12">
        <div className="w-24 h-24 bg-[#2e3440] rounded-3xl border border-[#a3be8c] shadow-[0_0_25px_rgba(163,190,140,0.2)] flex items-center justify-center mb-6">
           <img src={selectedItem.sprite} className="w-16 h-16 object-contain" alt={selectedItem.name} />
        </div>
        <h2 className="text-3xl font-black text-[#eceff4] mb-2 capitalize text-center">{selectedItem.name}</h2>
        <p className="text-xs font-bold text-[#81a1c1] uppercase tracking-wider mb-8">{selectedItem.category}</p>

        <div className="w-full bg-[#2e3440] border border-[#4c566a] rounded-3xl p-6 shadow-lg mb-6">
           <div className="flex justify-between items-center mb-6 pb-6 border-b border-[#4c566a]">
              <span className="text-[10px] uppercase font-bold text-[#81a1c1]">Cost</span>
              <span className="text-xl font-black text-[#a3be8c]">₽{selectedItem.cost}</span>
           </div>
           
           {selectedItem.attributes && selectedItem.attributes.length > 0 && (
             <>
               <p className="text-[10px] uppercase font-bold text-[#81a1c1] mb-2">Attributes</p>
               <div className="flex flex-wrap gap-2 mb-6">
                  {selectedItem.attributes.map(attr => (
                    <span key={attr} className="px-2 py-1 bg-[#3b4252] text-[#d8dee9] border border-[#4c566a] rounded text-[10px] font-bold uppercase">{attr}</span>
                  ))}
               </div>
             </>
           )}

           <p className="text-[10px] uppercase font-bold text-[#81a1c1] mb-2">Description</p>
           <p className="text-sm leading-relaxed text-[#eceff4]">{selectedItem.desc}</p>
        </div>
      </div>
    );
    return <SplitView leftPanel={left} rightPanel={right} isOpen={!!selectedItem} closeRight={() => setSelectedItem(null)} />;
  };

  const renderAbilitiesView = () => {
    const left = (
      <>
        <header className="bg-[#3b4252]/95 backdrop-blur-md border-b border-[#4c566a] p-4 sticky top-0 z-20"><h2 className="text-xl font-bold text-[#eceff4] flex items-center gap-3"><Dna size={24} className="text-[#b48ead]"/> Abilities</h2></header>
        <div className="p-4 space-y-3">
          {abilityList.map(ab => (
            <button key={ab.id} onClick={() => setSelectedAbility(ab)} className={`w-full flex items-center justify-between p-4 rounded-2xl bg-[#3b4252] border transition-colors ${selectedAbility?.id === ab.id ? 'border-[#b48ead]' : 'border-[#4c566a] hover:bg-[#434c5e]'}`}>
               <span className="font-bold text-sm capitalize">{ab.name}</span>
               <span className="text-xs text-[#81a1c1] bg-[#2e3440] px-2 py-1 rounded-lg border border-[#4c566a]">{ab.users} Users</span>
            </button>
          ))}
        </div>
      </>
    );

    const right = selectedAbility && (
      <div className="p-6 h-full flex flex-col pt-12">
        <h2 className="text-3xl font-black text-[#eceff4] mb-8 flex items-center gap-3 capitalize"><Dna className="text-[#b48ead]" size={32}/> {selectedAbility.name}</h2>
        <div className="bg-[#2e3440] border border-[#4c566a] rounded-3xl p-6 shadow-lg">
           <p className="text-[10px] uppercase font-bold text-[#81a1c1] mb-2">Description</p>
           <p className="text-sm leading-relaxed text-[#eceff4]">{selectedAbility.desc}</p>
        </div>
      </div>
    );
    return <SplitView leftPanel={left} rightPanel={right} isOpen={!!selectedAbility} closeRight={() => setSelectedAbility(null)} />;
  };

  const renderFieldView = () => (
    <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-[#2e3440]">
       <div className="max-w-6xl mx-auto">
         <h1 className="text-2xl font-extrabold mb-8 flex items-center gap-3"><CloudRain className="text-[#5e81ac]" size={28}/> Field Conditions</h1>
         <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
           {POKEMON_FIELD.map(f => (
             <div key={f.id} className="bg-[#3b4252] border border-[#4c566a] rounded-3xl p-6 relative overflow-hidden group">
                <f.icon className={`absolute -bottom-6 -right-6 w-48 h-48 opacity-5 -rotate-12 group-hover:scale-110 group-hover:-rotate-6 transition-all duration-500 ${f.color}`} />
                <div className="relative z-10">
                  <div className="flex justify-between items-start mb-6 border-b border-[#4c566a] pb-4">
                    <div className="flex items-center gap-3">
                      <div className={`p-3 rounded-2xl bg-[#2e3440] shadow-inner ${f.color}`}><f.icon size={24} /></div>
                      <div>
                        <h3 className="text-xl font-bold">{f.name}</h3>
                        <p className="text-[10px] font-bold text-[#81a1c1] uppercase tracking-wider">{f.type}</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold bg-[#2e3440] px-3 py-1.5 rounded-lg border border-[#4c566a] flex items-center gap-1"><Clock size={12}/> {f.duration}</span>
                  </div>
                  <ul className="space-y-3">
                    {f.effects.map((eff, i) => (
                      <li key={i} className="text-sm flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-[#88c0d0] mt-1.5 shrink-0" /> <span className="text-[#d8dee9] leading-relaxed">{eff}</span></li>
                    ))}
                  </ul>
                </div>
             </div>
           ))}
         </div>
       </div>
    </div>
  );

  const renderStatusView = () => (
    <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-[#2e3440]">
       <div className="max-w-6xl mx-auto">
         <h1 className="text-2xl font-extrabold mb-8 flex items-center gap-3"><ShieldAlert className="text-[#bf616a]" size={28}/> Status Conditions</h1>
         <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
           {POKEMON_STATUS.map(s => (
             <div key={s.id} className="bg-[#3b4252] border border-[#4c566a] rounded-3xl overflow-hidden flex flex-col shadow-lg">
                <div className={`h-16 ${s.color} flex items-center justify-between px-6`}>
                   <h3 className="text-xl font-black text-[#2e3440]">{s.name}</h3>
                   <s.icon className="text-[#2e3440]" size={24} />
                </div>
                <div className="p-6 flex-1 flex flex-col">
                  <p className="text-sm text-[#eceff4] mb-6 flex-1 leading-relaxed">{s.desc}</p>
                  <div className="bg-[#2e3440] rounded-xl p-3 border border-[#4c566a]">
                     <p className="text-[10px] font-bold text-[#81a1c1] uppercase mb-1">Cure</p>
                     <p className="text-xs font-bold text-[#d8dee9] flex items-center gap-2">{s.cure}</p>
                  </div>
                </div>
             </div>
           ))}
         </div>
       </div>
    </div>
  );

  const renderTypesView = () => (
    <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-[#2e3440]">
       <div className="max-w-6xl mx-auto">
         <h1 className="text-2xl font-extrabold mb-8 flex items-center gap-3"><ShieldCheck className="text-[#a3be8c]" size={28}/> Type Matchups</h1>
         <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
           {Object.keys(TYPE_COLORS).map(type => (
             <div key={type} className="bg-[#3b4252] border border-[#4c566a] rounded-2xl p-4 flex flex-col items-center justify-center gap-3 hover:bg-[#434c5e] transition-colors cursor-pointer shadow-sm">
                <TypeBadge type={type} />
                <span className="text-[10px] text-[#81a1c1] uppercase font-bold tracking-wider">Details</span>
             </div>
           ))}
         </div>
       </div>
    </div>
  );

  const renderTeamBuilderView = () => (
    <div className="flex-1 flex flex-col h-full bg-[#2e3440] overflow-y-auto p-4 sm:p-8 pb-24 md:pb-8">
      <div className="max-w-6xl mx-auto w-full">
        <div className="mb-6 sm:mb-8">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#eceff4] flex items-center gap-3 mb-2"><Users className="text-[#88c0d0]" size={28} /> Team Builder</h1>
        </div>
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="flex-1">
            <h3 className="text-xs sm:text-sm font-bold text-[#81a1c1] uppercase tracking-wider mb-4 border-b border-[#4c566a] pb-2 flex justify-between items-end">
              <span>Active Party</span><span className="text-[#eceff4]">{party.length} / 6</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[...Array(6)].map((_, i) => {
                const mon = party[i];
                if (!mon) return (<div key={`empty-${i}`} onClick={() => handleNavChange('dex')} className="h-28 border-2 border-dashed border-[#4c566a] rounded-3xl flex flex-col items-center justify-center text-[#4c566a] hover:bg-[#3b4252] hover:text-[#81a1c1] hover:border-[#81a1c1] transition-all cursor-pointer"><Plus size={24} className="mb-2 opacity-50" /><span className="text-xs font-bold uppercase tracking-wider opacity-50">Add Slot</span></div>);
                return (
                  <div key={mon.id} className={`h-28 rounded-3xl border border-[#4c566a] bg-gradient-to-r ${TYPE_BG_GRADIENTS[mon.types[0]]} flex items-center p-3 relative overflow-hidden group shadow-md`}>
                     <button onClick={() => handleRemoveFromParty(mon.id)} className="absolute top-2 right-2 p-2 bg-[#2e3440]/60 hover:bg-[#bf616a] rounded-full text-[#eceff4] backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity z-20 shadow-sm"><X size={14} /></button>
                     <div className="absolute -bottom-4 -left-4 w-24 h-24 bg-white/5 rounded-full blur-xl pointer-events-none"></div>
                     <img src={mon.sprite} className="w-24 h-24 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)] scale-110 ml-2 z-10" style={{ imageRendering: 'pixelated' }} />
                     <div className="flex-1 ml-4 z-10">
                       <h4 className="font-black text-[#eceff4] text-lg mb-1 truncate drop-shadow-md">{mon.name}</h4>
                       <div className="flex gap-1.5 mb-2">{mon.types.map(t => <TypeBadge key={t} type={t} />)}</div>
                     </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-[#2e3440] overflow-hidden font-sans text-[#eceff4] selection:bg-[#88c0d0] selection:text-[#2e3440]">
      {/* Side Navigation */}
      <nav className="hidden md:flex flex-col w-20 lg:w-64 bg-[#3b4252] border-r border-[#4c566a] z-50 shadow-lg shrink-0 overflow-y-auto scrollbar-hide">
        <div className="p-4 flex items-center justify-center lg:justify-start gap-3 border-b border-[#4c566a] sticky top-0 bg-[#3b4252] z-10">
          <div className="w-10 h-10 bg-[#88c0d0] rounded-xl flex items-center justify-center shadow-md shadow-[#88c0d0]/20 shrink-0"><LayoutGrid className="text-[#2e3440]" size={20} /></div>
          <span className="hidden lg:block font-bold text-lg xl:text-xl tracking-tight text-[#eceff4] truncate">ProDex</span>
        </div>
        <div className="flex flex-col gap-2 p-3 mt-4">
          {navItems.map((item) => (
            <button key={item.id} onClick={() => handleNavChange(item.id)} className={`flex items-center gap-4 p-4 rounded-2xl transition-all min-h-[56px] ${activeNav === item.id ? 'bg-[#88c0d0] text-[#2e3440] font-bold shadow-md' : 'text-[#d8dee9] hover:bg-[#434c5e] hover:text-[#eceff4]'}`}>
              <item.icon size={24} className={`shrink-0 ${activeNav === item.id ? 'text-[#2e3440]' : 'text-[#81a1c1]'}`} />
              <span className="hidden lg:block">{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      <main className="flex-1 flex flex-col h-full relative overflow-hidden">
        {isLoading && (
           <div className="absolute inset-0 bg-[#2e3440]/90 backdrop-blur-sm z-50 flex flex-col items-center justify-center gap-6">
             <Loader2 className="text-[#88c0d0] animate-spin" size={64} />
             <div className="text-center"><h2 className="text-xl font-bold text-[#eceff4] mb-2 tracking-wide">Syncing Database</h2><p className="text-[#81a1c1] text-sm">Loading Pokédex data...</p></div>
           </div>
        )}

        {activeNav === 'dex' && renderDexView()}
        {activeNav === 'moves' && renderMovesView()}
        {activeNav === 'items' && renderItemsView()}
        {activeNav === 'abilities' && renderAbilitiesView()}
        {activeNav === 'field' && renderFieldView()}
        {activeNav === 'conditions' && renderStatusView()}
        {activeNav === 'types' && renderTypesView()}
        {activeNav === 'team' && renderTeamBuilderView()}

      </main>

      {/* Mobile Bottom Navigation - Expanded with horizontal scroll for all tabs */}
      <nav className="md:hidden fixed bottom-0 w-full bg-[#3b4252]/95 backdrop-blur-md border-t border-[#4c566a] z-50 pb-safe shadow-[0_-4px_15px_rgba(0,0,0,0.2)]">
        <div className="flex justify-start sm:justify-around p-1 sm:p-2 overflow-x-auto scrollbar-hide">
          {navItems.map((item) => (
            <button key={item.id} onClick={() => handleNavChange(item.id)} className={`flex flex-col items-center justify-center p-2 min-w-[72px] flex-1 sm:flex-none min-h-[56px] rounded-2xl transition-all ${activeNav === item.id ? 'text-[#88c0d0] -translate-y-1' : 'text-[#81a1c1] hover:text-[#eceff4]'}`}>
              <item.icon size={22} className="mb-1" />
              <span className="text-[10px] font-semibold">{item.label}</span>
            </button>
          ))}
        </div>
      </nav>
      
      {/* Compare Modal */}
      {showCompareModal && (
        <div className="fixed inset-0 bg-[#2e3440]/90 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-[#3b4252] rounded-3xl w-full max-w-6xl max-h-[90vh] overflow-auto p-6 border border-[#4c566a] shadow-2xl">
            <div className="flex justify-between mb-6 items-center">
              <h2 className="text-2xl font-bold text-[#eceff4] flex items-center gap-3"><GitMerge className="text-[#88c0d0]" size={28} /> Compare</h2>
              <div className="flex gap-4 items-center">
                <button onClick={() => setCompareList([])} className="text-xs font-bold text-[#bf616a] hover:underline uppercase tracking-wide min-h-[44px] px-2">Clear All</button>
                <button onClick={() => setShowCompareModal(false)} className="p-2 bg-[#4c566a] hover:bg-[#434c5e] rounded-full text-[#eceff4] min-w-[44px] min-h-[44px] flex items-center justify-center"><X size={20} /></button>
              </div>
            </div>
            <div className="flex flex-row overflow-x-auto snap-x gap-4 pb-4 scrollbar-hide">
              {compareList.map(mon => {
                const bst = Object.values(mon.stats).reduce((a,b)=>a+b,0);
                return (
                  <div key={mon.id} className="snap-center shrink-0 w-[280px] bg-[#2e3440] border border-[#4c566a] rounded-3xl overflow-hidden flex flex-col">
                    <div className={`h-32 bg-gradient-to-br ${TYPE_BG_GRADIENTS[mon.types[0]]} relative flex items-center justify-center shrink-0`}>
                       <button onClick={() => setCompareList(prev => prev.filter(m => m.id !== mon.id))} className="absolute top-3 right-3 p-1.5 bg-[#2e3440]/50 hover:bg-[#2e3440] rounded-full text-[#eceff4] min-w-[36px] min-h-[36px] flex items-center justify-center"><X size={16}/></button>
                       <img src={mon.sprite} className="w-24 h-24 object-contain scale-125 drop-shadow-xl" style={{ imageRendering: 'pixelated' }} />
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                       <div className="text-center mb-4 border-b border-[#4c566a] pb-4">
                         <h3 className="text-xl font-black text-[#eceff4] mb-2">{mon.name}</h3>
                         <div className="flex justify-center gap-1.5 mb-2">{mon.types.map(t => <TypeBadge key={t} type={t} />)}</div>
                         <p className="text-xs font-bold text-[#88c0d0] bg-[#88c0d0]/10 inline-block px-2 py-1 rounded border border-[#88c0d0]/30">BST: {bst}</p>
                       </div>
                       <div className="flex-1 space-y-1">
                         <StatBar label="HP" value={mon.stats.hp} />
                         <StatBar label="Atk" value={mon.stats.atk} />
                         <StatBar label="Def" value={mon.stats.def} />
                         <StatBar label="SpA" value={mon.stats.spatk} />
                         <StatBar label="SpD" value={mon.stats.spdef} />
                         <StatBar label="Spd" value={mon.stats.spd} />
                       </div>
                    </div>
                  </div>
              )})}
            </div>
          </div>
        </div>
      )}

      {compareList.length > 0 && !showCompareModal && (
        <button onClick={() => setShowCompareModal(true)} className="fixed bottom-24 md:bottom-8 right-6 bg-[#88c0d0] text-[#2e3440] px-6 py-4 rounded-full font-bold shadow-[0_4px_20px_rgba(136,192,208,0.4)] flex items-center gap-3 z-[60] hover:scale-105 transition-transform min-h-[56px]">
           <GitMerge size={24} /> Compare ({compareList.length})
        </button>
      )}
    </div>
  );
}