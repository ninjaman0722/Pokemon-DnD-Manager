import { useState, useContext } from 'react';
import { Save, AlertTriangle, ChevronRight, ChevronLeft } from 'lucide-react';
import Step1Identity from './steps/Step1Identity';
import Step2Biology from './steps/Step2Biology';
import Step3Stats from './steps/Step3Stats';
import Step4Learnset from './steps/Step4Learnset';
import Step5Evolution from './steps/Step5Evolution';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Button } from '../../../components/atoms/Button';
import { isHomebrewId } from '../../../utils/slug';
import { HomebrewVisibilitySelect } from '../../../components/organisms/HomebrewVisibilitySelect';
import { HomebrewVisibilityContext } from '../../../hooks/homebrewVisibilityContext';
import { saveCustom } from '../../../firebase/db';
import { clearCustomPokemonCache } from '../../../utils/pokeApi/cache';
import { showAlert } from '../../../store/zustand/useDialogStore';
import { TypeBadge } from '../../../components/atoms/TypeBadge';
import { Tag } from '../../../components/atoms/Tag';
import { Sprite } from '../../../components/atoms/PokemonSprite';
import { officialBaseOf, officialSpeciesId } from '../../../engine/officialSpecies';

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
  const visibility = useContext(HomebrewVisibilityContext);
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState('');
  
  const handlePublish = async () => {
    if (!campaignId) {
      showAlert("Error: No campaign context. Please enter the homebrew engine from within a campaign.");
      return;
    }
    try {
      // `forms` was a dead field (no editor, no reader: GAPS B5); older docs drop it on their next save
      const doc: Record<string, any> = { ...pokemon };
      delete doc.forms;
      await saveCustom(campaignId, 'pokemon', doc);
      clearCustomPokemonCache(campaignId);
      showAlert(initialPokemon 
        ? `Successfully saved changes to ${pokemon.name}!`
        : `Successfully published ${pokemon.name} to the campaign Pokédex!`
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
    evolutions: [] as { target_species: string; conditions: any[] }[]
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
    { id: 1, title: 'Identity', desc: 'Name, sprites and typing' },
    { id: 2, title: 'Biology', desc: 'Grid speed and catch DC' },
    { id: 3, title: 'Base stats', desc: 'Stats and scaling' },
    { id: 4, title: 'Learnset', desc: 'Abilities and moves' },
    { id: 5, title: 'Evolution', desc: 'Evolutions and forms' }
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
                  // species ids (IDS_PLAN): 'lycanroc' -> its default variety 'lycanroc-midday'
                  pre_evolution = officialSpeciesId(parentNode.species.name) ?? parentNode.species.name;
                }
                
                // Find current node to get next evolutions
                const currentNode = findSpeciesNode(evoData.chain, data.name);
                if (currentNode && currentNode.evolves_to) {
                  evolutions = currentNode.evolves_to.map((child: any) => {
                    const childName = officialSpeciesId(child.species.name) ?? child.species.name;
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
        // cloning an official form ('raichu-alola') makes a form of the same base
        base_species_id: officialBaseOf(data.name) || '',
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
    <div className="mt-4 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div className="min-w-0">
          <Typography component="h2" className="text-section text-[var(--text-core)]">Pokémon editor</Typography>
          <Typography component="p" className="text-body text-[var(--text-subtle)]">{initialPokemon ? 'Edit this species' : 'A new species'}, step by step.</Typography>
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
          {onClose && (
            <Button variant="action" onClick={onClose}>
              Cancel
            </Button>
          )}
          <Button variant="primary" onClick={handlePublish}>
            <Save size={16} />
            {initialPokemon ? 'Save Changes' : 'Publish to Campaign'}
          </Button>
        </div>
      </div>

      {visibility && isHomebrewId(initialPokemon?.id) && (
        <div className="mb-6">
          <HomebrewVisibilitySelect campaignId={campaignId} id={initialPokemon.id} value={visibility[initialPokemon.id]} name={initialPokemon.name} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="flex flex-col gap-4">
          <Card variant="panel" padding="md">
            <Typography component="h3" className="text-label uppercase text-[var(--text-subtle)] mb-2 px-1">Steps</Typography>
            <nav aria-label="Editor steps" className="flex lg:flex-col gap-1 overflow-x-auto scrollbar-none">
              {STEPS.map((step) => {
                const isActive = currentStep === step.id;
                return (
                  <button
                    key={step.id}
                    type="button"
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => setCurrentStep(step.id)}
                    className={`shrink-0 lg:w-full flex items-center gap-3 min-h-11 px-3 py-2 rounded-control border text-left cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[var(--bg-raised)] border-[var(--color-primary)]'
                        : 'border-transparent hover:bg-[var(--bg-raised)]'
                    }`}
                  >
                    <Typography component="span" className={`grid place-items-center size-6 shrink-0 rounded-chip text-meta font-semibold tabular-nums ${isActive ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]' : 'bg-[var(--bg-surface)] text-[var(--text-subtle)] border border-[var(--border-subtle)]'}`}>
                      {step.id}
                    </Typography>
                    <div className="min-w-0">
                      <Typography component="span" className="block text-body font-semibold text-[var(--text-core)] whitespace-nowrap">{step.title}</Typography>
                      <Typography component="span" className="max-lg:hidden block text-meta text-[var(--text-subtle)]">{step.desc}</Typography>
                    </div>
                  </button>
                );
              })}
            </nav>
          </Card>

          <Card variant="panel" padding="md" className="max-lg:hidden lg:sticky lg:top-4">
            <div className="h-36 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center p-3">
              {pokemon.sprite_url ? (
                <Sprite slot="hero" url={pokemon.sprite_url} name={pokemon.name || 'Preview'} className="size-full" />
              ) : (
                <Typography component="span" className="text-meta text-[var(--text-subtle)]">No sprite yet</Typography>
              )}
            </div>
            <Typography component="h3" className="text-card text-[var(--text-core)] capitalize mt-3">{pokemon.name || 'Unknown Species'}</Typography>
            <div className="flex gap-1 mt-1 mb-3 flex-wrap">
              {pokemon.types.map(t => (
                <TypeBadge key={t} type={t} />
              ))}
              {pokemon.types.length === 0 && <Typography component="span" className="text-meta text-[var(--text-subtle)]">No types</Typography>}
              {bst > 600 && <Tag><AlertTriangle size={12} /> Boss / legendary</Tag>}
            </div>

            <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
              {[
                ['Total stats', bst],
                ['Base DC', catchDC],
                ['Speed', `${pokemon.tabletop_mechanics.grid_movement} ft`],
                ['Moves', pokemon.learnset.levelUp.length + pokemon.learnset.machine.length],
              ].map(([label, value]) => (
                <div key={label as string}>
                  <Typography component="dt" className="text-label uppercase text-[var(--text-subtle)]">{label}</Typography>
                  <Typography component="dd" className="text-body font-semibold tabular-nums text-[var(--text-core)]">{value}</Typography>
                </div>
              ))}
            </dl>
          </Card>
        </div>

        <div className="lg:col-span-3 flex flex-col">
          <Card variant="panel" padding="none" className="flex-grow flex flex-col min-h-[60dvh]">
            <div className="flex-grow p-4 sm:p-6">
              {currentStep === 1 && <Step1Identity pokemon={pokemon} setPokemon={setPokemon} onClone={handleCloneOfficial} isCloning={isCloning} cloneError={cloneError} campaignId={campaignId} />}
              {currentStep === 2 && <Step2Biology pokemon={pokemon} setPokemon={setPokemon} campaignId={campaignId} />}
              {currentStep === 3 && <Step3Stats pokemon={pokemon} setPokemon={setPokemon} />}
              {currentStep === 4 && <Step4Learnset pokemon={pokemon} setPokemon={setPokemon} campaignId={campaignId} />}
              {currentStep === 5 && <Step5Evolution pokemon={pokemon} setPokemon={setPokemon} campaignId={campaignId} />}
            </div>

            <div className="border-t border-[var(--border-subtle)] p-3 sm:px-6 flex justify-between items-center gap-2">
              <Button
                variant="ghost"
                onClick={handlePrev}
                disabled={currentStep === 1}
              >
                <ChevronLeft size={18} /> Back
              </Button>

              <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">Step {currentStep} of 5</Typography>

              <Button
                variant="action"
                onClick={handleNext}
                disabled={currentStep === 5}
              >
                Next <ChevronRight size={18} />
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
