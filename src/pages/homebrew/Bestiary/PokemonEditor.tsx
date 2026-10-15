import { useState } from 'react';
import { Save, AlertTriangle, ChevronRight, ChevronLeft, Layers, ShieldAlert, Swords, Zap, Fingerprint } from 'lucide-react';
import Step1Identity from './steps/Step1Identity';
import Step2Biology from './steps/Step2Biology';
import Step3Stats from './steps/Step3Stats';
import Step4Learnset from './steps/Step4Learnset';
import Step5Evolution from './steps/Step5Evolution';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Button } from '../../../components/atoms/Button';
import { Badge } from '../../../components/atoms/Badge';
import { TYPE_COLORS } from '../../../utils/constants';
import { saveCustom } from '../../../firebase/db';
import { clearCustomPokemonCache } from '../../../utils/pokeApi/cache';
import { showAlert } from '../../../store/zustand/useDialogStore';

const VERSION_PRIORITY = [
  'scarlet-violet', 'sword-shield', 'ultra-sun-ultra-moon', 'sun-moon', 
  'omega-ruby-alpha-sapphire', 'x-y', 'black-white-2', 'black-white',
  'heartgold-soulsilver', 'platinum', 'diamond-pearl', 'emerald', 
  'firered-leafgreen', 'ruby-sapphire', 'crystal', 'gold-silver', 
  'yellow', 'red-blue'
];

// --- Evolution Tree Traversal Helpers ---
interface SpeciesNode {
  species: { name: string; url: string };
  evolves_to: SpeciesNode[];
  evolution_details: any[];
}

function findSpeciesNode(node: SpeciesNode, speciesName: string): SpeciesNode | null {
  if (node.species.name.toLowerCase() === speciesName.toLowerCase()) {
    return node;
  }
  for (const child of node.evolves_to) {
    const found = findSpeciesNode(child, speciesName);
    if (found) return found;
  }
  return null;
}

function findSpeciesParent(node: SpeciesNode, speciesName: string, parentNode: SpeciesNode | null = null): SpeciesNode | null {
  if (node.species.name.toLowerCase() === speciesName.toLowerCase()) {
    return parentNode;
  }
  for (const child of node.evolves_to) {
    const found = findSpeciesParent(child, speciesName, node);
    if (found) return found;
  }
  return null;
}

function parseEvolutionDetails(details: any): any[] {
  if (!details || details.length === 0) return [];
  const d = details[0];
  const conds: any[] = [];

  const capitalize = (str: string) => str.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

  if (d.min_level !== null && d.min_level !== undefined) {
    conds.push({ type: 'min_level', value: d.min_level });
  }
  if (d.item) {
    conds.push({ type: 'item', value: capitalize(d.item.name) });
  }
  if (d.held_item) {
    conds.push({ type: 'held_item', value: capitalize(d.held_item.name) });
  }
  if (d.time_of_day) {
    conds.push({ type: 'time_of_day', value: d.time_of_day.toLowerCase() });
  }
  if (d.known_move) {
    conds.push({ type: 'known_move', value: capitalize(d.known_move.name) });
  }
  if (d.known_move_type) {
    conds.push({ type: 'known_move_type', value: capitalize(d.known_move_type.name) });
  }
  if (d.location) {
    conds.push({ type: 'location', value: capitalize(d.location.name) });
  }
  if (d.min_happiness !== null && d.min_happiness !== undefined) {
    conds.push({ type: 'min_happiness', value: d.min_happiness });
  }
  if (d.needs_overworld_rain) {
    conds.push({ type: 'needs_overworld_rain', value: true });
  }
  if (d.party_species) {
    conds.push({ type: 'party_species', value: capitalize(d.party_species.name) });
  }
  if (d.party_type) {
    conds.push({ type: 'party_type', value: capitalize(d.party_type.name) });
  }
  if (d.trade_species) {
    conds.push({ type: 'trade_species', value: capitalize(d.trade_species.name) });
  }
  if (d.gender !== null && d.gender !== undefined) {
    conds.push({ type: 'gender', value: d.gender === 1 ? 'Female' : 'Male' });
  }
  if (d.trigger?.name === 'trade' && !d.trade_species) {
    conds.push({ type: 'trade_species', value: 'Any' });
  }

  return conds;
}

export default function PokemonEditor({ campaignId, initialPokemon, onClose }: { campaignId: string; initialPokemon?: any; onClose?: () => void }) {
  const [currentStep, setCurrentStep] = useState(1);
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState('');
  
  const handlePublish = async () => {
    if (!campaignId) {
      showAlert("Error: No campaign context. Please enter the homebrew engine from within a campaign.");
      return;
    }
    try {
      await saveCustom(campaignId, 'pokemon', pokemon);
      clearCustomPokemonCache(campaignId);
      showAlert(initialPokemon 
        ? `Successfully saved changes to ${pokemon.name}!`
        : `Successfully published ${pokemon.name} to the campaign bestiary!`
      );
      if (onClose) onClose();
    } catch (error) {
      console.error(error);
      showAlert("Failed to publish to campaign. See console.");
    }
  };

  const DEFAULT_POKEMON = {
    id: '',
    name: 'New Custom Pokemon',
    types: ['Normal'],
    sprite_url: '',
    shiny_sprite_url: '',
    female_sprite_url: '',
    shiny_female_sprite_url: '',
    height: 1.0,
    weight: 10.0,
    catch_rate: 45,
    tags: [] as string[],
    pre_evolution: '',
    tabletop_mechanics: {
      grid_movement: 30,
      fly_speed: 0,
      swim_speed: 0,
      burrow_speed: 0,
      fly_enabled: false,
      swim_enabled: false,
      burrow_enabled: false,
      size_class: 'Medium'
    },
    base_stats: {
      hp: 50,
      attack: 50,
      defense: 50,
      'special-attack': 50,
      'special-defense': 50,
      speed: 50
    },
    abilities: [] as string[],
    learnset: {
      levelUp: [] as { level: number, name: string }[],
      machine: [] as string[],
      egg: [] as string[],
      tutor: [] as string[]
    },
    evolutions: [] as { target_species: string; conditions: any[] }[],
    forms: [] as any[]
  };

  // The Master State Object with safe merge fallbacks
  const [pokemon, setPokemon] = useState(() => {
    if (initialPokemon) {
      return {
        ...DEFAULT_POKEMON,
        ...initialPokemon,
        tabletop_mechanics: {
          ...DEFAULT_POKEMON.tabletop_mechanics,
          ...(initialPokemon.tabletop_mechanics || {})
        },
        base_stats: {
          ...DEFAULT_POKEMON.base_stats,
          ...(initialPokemon.base_stats || {})
        },
        learnset: {
          ...DEFAULT_POKEMON.learnset,
          ...(initialPokemon.learnset || {})
        }
      };
    }
    return DEFAULT_POKEMON;
  });

  const STEPS = [
    { id: 1, title: 'Core Identity', icon: Fingerprint, desc: 'Name, Sprites & Typing' },
    { id: 2, title: 'Biology & Rules', icon: ShieldAlert, desc: 'Grid Speed & Catch DC' },
    { id: 3, title: 'Base Stats', icon: Zap, desc: 'Scaling & Radar Matrix' },
    { id: 4, title: 'The Spellbook', icon: Swords, desc: 'Abilities & Learnset' },
    { id: 5, title: 'Narrative Matrix', icon: Layers, desc: 'Evolutions & Forms' }
  ];

  const bst = Object.values(pokemon.base_stats).reduce((a: any, b: any) => Number(a) + Number(b), 0) as number;
  
  // Calculate Base DC with new fourth-root catch mechanics formula
  const aBase = (1 / 3) * (pokemon.catch_rate || 45);
  const baseFourthRoot = Math.pow(aBase / 255, 0.25);
  const catchDC = Math.max(2, 21 - Math.round(20 * baseFourthRoot));

  const handleNext = () => setCurrentStep(prev => Math.min(prev + 1, 5));
  const handlePrev = () => setCurrentStep(prev => Math.max(prev - 1, 1));

  const handleCloneOfficial = async (searchQuery: string) => {
    if (!searchQuery.trim()) return;
    setIsCloning(true);
    setCloneError('');

    try {
      const cleanQuery = searchQuery.toLowerCase().trim();
      const response = await fetch(`https://pokeapi.co/api/v2/pokemon/${cleanQuery}`);
      if (!response.ok) throw new Error('Pokémon not found');
      
      const data = await response.json();
      
      const fetchedTypes = data.types.map((t: any) => t.type.name.charAt(0).toUpperCase() + t.type.name.slice(1));
      const gen5Sprite = data.sprites?.versions?.['generation-v']?.['black-white']?.front_default;
      const gen5Shiny = data.sprites?.versions?.['generation-v']?.['black-white']?.front_shiny;
      const formattedName = data.name.charAt(0).toUpperCase() + data.name.slice(1);

      const fetchedStats = {
        hp: data.stats.find((s: any) => s.stat.name === 'hp')?.base_stat || 50,
        attack: data.stats.find((s: any) => s.stat.name === 'attack')?.base_stat || 50,
        defense: data.stats.find((s: any) => s.stat.name === 'defense')?.base_stat || 50,
        'special-attack': data.stats.find((s: any) => s.stat.name === 'special-attack')?.base_stat || 50,
        'special-defense': data.stats.find((s: any) => s.stat.name === 'special-defense')?.base_stat || 50,
        speed: data.stats.find((s: any) => s.stat.name === 'speed')?.base_stat || 50,
      };

      const fetchedAbilities = data.abilities.map((a: any) => 
        a.ability.name.split('-').map((word: string) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
      );

      let bestVersion = 'red-blue';
      for (const v of VERSION_PRIORITY) {
        if (data.moves.some((m: any) => m.version_group_details.some((vg: any) => v === vg.version_group.name))) {
          bestVersion = v;
          break;
        }
      }

      const levelUp: { level: number, name: string }[] = [];
      const machine: string[] = [];
      const egg: string[] = [];

      data.moves.forEach((m: any) => {
        const detail = m.version_group_details.find((vg: any) => vg.version_group.name === bestVersion);
        if (detail) {
          const method = detail.move_learn_method.name;
          const niceName = m.move.name.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
          if (method === 'level-up') {
            levelUp.push({ level: detail.level_learned_at, name: niceName });
          } else if (method === 'machine') {
            machine.push(niceName);
          } else if (method === 'egg') {
            egg.push(niceName);
          }
        }
      });

      levelUp.sort((a, b) => a.level - b.level);

      let catchRate = 45;
      let pre_evolution = '';
      let evolutions: { target_species: string; conditions: any[] }[] = [];

      try {
        const speciesRes = await fetch(data.species.url);
        if (speciesRes.ok) {
          const speciesData = await speciesRes.json();
          catchRate = speciesData.capture_rate || 45;

          // Fetch evolution chain
          if (speciesData.evolution_chain?.url) {
            const evoRes = await fetch(speciesData.evolution_chain.url);
            if (evoRes.ok) {
              const evoData = await evoRes.json();
              if (evoData.chain) {
                // Find parent node
                const parentNode = findSpeciesParent(evoData.chain, data.name);
                if (parentNode) {
                  pre_evolution = parentNode.species.name.charAt(0).toUpperCase() + parentNode.species.name.slice(1);
                }
                
                // Find current node to get next evolutions
                const currentNode = findSpeciesNode(evoData.chain, data.name);
                if (currentNode && currentNode.evolves_to) {
                  evolutions = currentNode.evolves_to.map((child: any) => {
                    const childName = child.species.name.charAt(0).toUpperCase() + child.species.name.slice(1);
                    const conditions = parseEvolutionDetails(child.evolution_details);
                    return {
                      target_species: childName,
                      conditions
                    };
                  });
                }
              }
            }
          }
        }
      } catch (e) {
        console.warn("Failed to fetch species and evolution data", e);
      }

      // Height-based Size Class
      const heightInMeters = data.height / 10;
      let size_class = 'Medium';
      if (heightInMeters < 0.8) {
        size_class = 'Tiny';
      } else if (heightInMeters <= 1.4) {
        size_class = 'Small';
      } else if (heightInMeters <= 2.4) {
        size_class = 'Medium';
      } else if (heightInMeters <= 3.9) {
        size_class = 'Large';
      } else if (heightInMeters <= 7.9) {
        size_class = 'Huge';
      } else {
        size_class = 'Gargantuan';
      }

      // Grid speed scaling
      const baseSpeed = fetchedStats.speed;
      let grid_movement = 30;
      if (baseSpeed >= 100) {
        grid_movement = 40;
      } else if (baseSpeed < 45) {
        grid_movement = 20;
      }

      // Special movement speeds
      const lowerTypes = data.types.map((t: any) => t.type.name.toLowerCase());
      const abilitiesList = data.abilities.map((a: any) => a.ability.name.toLowerCase());

      const hasFly = lowerTypes.includes('flying') || abilitiesList.includes('levitate');
      const hasSwim = lowerTypes.includes('water');
      const hasBurrow = lowerTypes.includes('ground') || lowerTypes.includes('rock');

      const fly_enabled = hasFly;
      const fly_speed = hasFly ? 40 : 0;
      const swim_enabled = hasSwim;
      const swim_speed = hasSwim ? 30 : 0;
      const burrow_enabled = hasBurrow;
      const burrow_speed = hasBurrow ? 20 : 0;

      const defaultFront = data.sprites?.front_default || gen5Sprite || '';
      const defaultShiny = data.sprites?.front_shiny || gen5Shiny || '';
      const femaleSprite = data.sprites?.front_female || defaultFront;
      const shinyFemaleSprite = data.sprites?.front_shiny_female || defaultShiny;

      setPokemon({
        ...pokemon,
        name: formattedName,
        types: fetchedTypes,
        sprite_url: defaultFront,
        shiny_sprite_url: defaultShiny,
        female_sprite_url: femaleSprite,
        shiny_female_sprite_url: shinyFemaleSprite,
        height: heightInMeters,
        weight: data.weight / 10,
        catch_rate: catchRate,
        pre_evolution: pre_evolution,
        tabletop_mechanics: {
          grid_movement,
          fly_speed,
          swim_speed,
          burrow_speed,
          fly_enabled,
          swim_enabled,
          burrow_enabled,
          size_class
        },
        base_stats: fetchedStats,
        abilities: fetchedAbilities,
        learnset: {
          levelUp,
          machine: [...new Set(machine)].sort(),
          egg: [...new Set(egg)].sort(),
          tutor: []
        },
        evolutions
      });
      
    } catch (err) {
      setCloneError('Could not find that Pokémon. Check spelling.');
    } finally {
      setIsCloning(false);
    }
  };

  return (
    <div className="mt-4 relative min-h-[80vh]">
      <div className="max-w-7xl mx-auto pb-12 px-4">
        
        {/* Header */}
        <header className="flex justify-between items-center mb-6 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <Typography variant="h1" className="flex items-center gap-2">
              🧪 Bestiary Forge
            </Typography>
            <Typography variant="body" color="subtle" className="mt-1">A guided pipeline for creating VTT-ready custom species.</Typography>
          </div>
          <div className="flex gap-3">
            {onClose && (
              <Button variant="ghost" onClick={onClose} className="border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]">
                Cancel
              </Button>
            )}
            <Button variant="primary" onClick={handlePublish}>
              <Save size={18} />
              {initialPokemon ? 'Save Changes' : 'Publish to Campaign'}
            </Button>
          </div>
        </header>

        <div className="flex flex-col lg:flex-row gap-8">
          
          {/* LEFT COLUMN: Pipeline Navigation & Live Preview */}
          <div className="w-full lg:w-1/4 flex flex-col gap-6">
            
            {/* The Pipeline */}
            <Card variant="panel" padding="md" elevation={1}>
              <Typography variant="label" className="mb-4 px-2 block">Creation Pipeline</Typography>
              <div className="space-y-1">
                {STEPS.map((step) => {
                  const Icon = step.icon;
                  const isActive = currentStep === step.id;
                  const isPast = currentStep > step.id;
                  
                  return (
                    <button
                      key={step.id}
                      onClick={() => setCurrentStep(step.id)}
                      className={`w-full flex items-start gap-3 p-3 rounded-lg text-left transition-all duration-200 ${
                        isActive 
                          ? 'bg-[var(--color-primary)]/20 border border-[var(--color-primary)]/50 shadow-inner' 
                          : isPast 
                            ? 'hover:bg-[var(--bg-surface)] opacity-70' 
                            : 'hover:bg-[var(--bg-surface)] opacity-40 grayscale'
                      }`}
                    >
                      <div className={`mt-0.5 p-1.5 rounded-md ${isActive ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]' : 'bg-[var(--bg-surface)] text-[var(--text-core)] opacity-50'}`}>
                        <Icon size={16} />
                      </div>
                      <div>
                        <Typography variant="h4" className={`text-sm leading-tight mb-1 ${isActive ? 'text-[var(--color-primary)]' : 'text-[var(--text-core)]'}`}>
                          Step {step.id}: {step.title}
                        </Typography>
                        <Typography variant="caption" color="subtle" className="leading-tight block">{step.desc}</Typography>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>

            {/* Live Data Card Preview */}
            <Card variant="panel" padding="none" className="overflow-hidden sticky top-4" elevation={1}>
              <div className="h-24 bg-[var(--bg-surface)] relative border-b border-[var(--border-subtle)] flex justify-center pt-4">
                <div className="absolute inset-0 pattern-dots opacity-5 text-white"></div>
                {/* Type Colors logic could go here to tint background */}
                <div className="absolute -bottom-10 w-24 h-24 bg-[var(--bg-panel)] rounded-full border-4 border-[var(--border-subtle)] flex items-center justify-center overflow-hidden z-10 shadow-lg">
                  {pokemon.sprite_url ? (
                    <img src={pokemon.sprite_url} alt="Preview" className="w-16 h-16 rendering-pixelated object-contain transform scale-150" onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />
                  ) : (
                    <Typography component="span" className="text-2xl opacity-30">?</Typography>
                  )}
                </div>
              </div>
              
              <div className="pt-12 pb-4 px-4 text-center">
                <Typography variant="h3" className="capitalize">{pokemon.name || 'Unknown Species'}</Typography>
                
                <div className="flex justify-center gap-1 mt-2 mb-4 flex-wrap">
                  {pokemon.types.map(t => (
                    <Badge key={t} variant="type" color={TYPE_COLORS[t.toLowerCase()]}>{t}</Badge>
                  ))}
                  {pokemon.types.length === 0 && <Typography variant="caption" color="subtle" className="italic">No Types</Typography>}
                </div>

                <div className="grid grid-cols-2 gap-2 text-left bg-black/20 shadow-inner p-3 rounded-lg border border-[var(--border-subtle)]">
                  <div>
                    <Typography variant="label" className="block">Total Stats</Typography>
                    <Typography variant="body" className={`font-mono font-bold ${bst > 600 ? 'text-[var(--color-hp-low)]' : 'text-[var(--color-hp-high)]'}`}>{bst}</Typography>
                  </div>
                  <div>
                    <Typography variant="label" className="block">Base DC</Typography>
                    <Typography variant="body" className="font-mono font-bold">{catchDC}</Typography>
                  </div>
                  <div>
                    <Typography variant="label" className="block">Speed</Typography>
                    <Typography variant="body" className="font-mono font-bold text-frost-400">{pokemon.tabletop_mechanics.grid_movement}ft</Typography>
                  </div>
                  <div>
                    <Typography variant="label" className="block">Moves</Typography>
                    <Typography variant="body" className="font-mono font-bold text-[var(--color-hp-med)]">
                      {pokemon.learnset.levelUp.length + pokemon.learnset.machine.length}
                    </Typography>
                  </div>
                </div>
                
                {bst > 600 && (
                  <div className="mt-3 text-[10px] text-[var(--color-hp-low)] bg-[var(--color-hp-low)]/20 border border-[var(--color-hp-low)]/50 rounded p-1.5 flex items-center justify-center gap-1 font-bold tracking-widest uppercase">
                    <AlertTriangle size={12} /> Boss/Legendary
                  </div>
                )}
              </div>
            </Card>

          </div>

          {/* RIGHT COLUMN: The Active Step Canvas */}
          <div className="w-full lg:w-3/4 flex flex-col">
            
            <Card variant="panel" padding="none" className="flex-grow flex flex-col min-h-[60dvh]" elevation={1}>
              
              {/* Step Content Area */}
              <div className="flex-grow p-6 md:p-8">
                {currentStep === 1 && <Step1Identity pokemon={pokemon} setPokemon={setPokemon} onClone={handleCloneOfficial} isCloning={isCloning} cloneError={cloneError} />}
                {currentStep === 2 && <Step2Biology pokemon={pokemon} setPokemon={setPokemon} />}
                {currentStep === 3 && <Step3Stats pokemon={pokemon} setPokemon={setPokemon} />}
                {currentStep === 4 && <Step4Learnset pokemon={pokemon} setPokemon={setPokemon} campaignId={campaignId} />}
                {currentStep === 5 && <Step5Evolution pokemon={pokemon} setPokemon={setPokemon} campaignId={campaignId} />}
              </div>

              {/* Navigation Footer */}
              <div className="bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] p-4 flex justify-between items-center px-8">
                <Button 
                  variant="ghost"
                  onClick={handlePrev}
                  disabled={currentStep === 1}
                  className="flex items-center gap-2"
                >
                  <ChevronLeft size={20} /> Back
                </Button>
                
                <div className="flex gap-2">
                  {[1,2,3,4,5].map(dot => (
                    <div key={dot} className={`w-2 h-2 rounded-full ${currentStep === dot ? 'bg-[var(--color-primary)] shadow-[var(--shadow-card)]' : 'bg-[var(--border-subtle)]'}`} />
                  ))}
                </div>

                <Button 
                  variant="ghost"
                  onClick={handleNext}
                  disabled={currentStep === 5}
                  className="flex items-center gap-2 text-[var(--color-primary)]"
                >
                  Next <ChevronRight size={20} />
                </Button>
              </div>

            </Card>
          </div>

        </div>
      </div>
    </div>
  );
}
