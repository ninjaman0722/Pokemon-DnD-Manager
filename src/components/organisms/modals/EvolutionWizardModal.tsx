import React, { useState, useEffect } from 'react';
import { Loader2, Sparkles, CheckCircle } from 'lucide-react';
import type { PokemonInstance } from '../../../schema';
import { fetchEvolutionOptions } from '../../../utils/pokeApi/evolution';
import { fetchPokemonData } from '../../../utils/pokeApi/pokemon';
import { Sprite } from '../../atoms/PokemonSprite';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { showAlert } from '../../../store/zustand/useDialogStore';

interface EvolutionWizardModalProps {
  pokemon: PokemonInstance;
  timeOfDay: string;
  weather: string;
  isOpen: boolean;
  onClose: () => void;
  onEvolve: (evolvedData: Partial<PokemonInstance>) => void;
  gender: 'Male' | 'Female' | 'Genderless';
  isShiny: boolean;
}

/** The evolved species' ability in the same slot as the current one (slot = index in available_abilities). */
export function sameAbilitySlot(pokemon: Partial<PokemonInstance>, evolved: { ability_id?: string; available_abilities?: { name: string }[] }): string {
  const slot = (pokemon.available_abilities || []).findIndex((a: any) => a?.name === pokemon.ability_id);
  return (slot >= 0 && evolved.available_abilities?.[slot]?.name) || evolved.ability_id || '';
}

const EvolutionWizardModal: React.FC<EvolutionWizardModalProps> = ({ pokemon, timeOfDay, weather, isOpen, onClose, onEvolve, gender, isShiny }) => {
  const [options, setOptions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [evolvingTo, setEvolvingTo] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsLoading(true);
      fetchEvolutionOptions(pokemon.species_id, pokemon.campaign_id).then(opts => {
        setOptions(opts);
        setIsLoading(false);
      });
    }
  }, [isOpen, pokemon.species_id, pokemon.campaign_id]);

  if (!isOpen) return null;

  const handleEvolve = async (newSpeciesName: string) => {
    setEvolvingTo(newSpeciesName);
    try {
      const newData = await fetchPokemonData(newSpeciesName, pokemon.level, pokemon.campaign_id);

      const isCustomNickname = pokemon.nickname && pokemon.nickname.toLowerCase() !== pokemon.name.toLowerCase();

      const evolvedUpdates: Partial<PokemonInstance> = {
        species_id: newData.species_id,
        name: newData.name,
        nickname: isCustomNickname ? pokemon.nickname : newData.name,
        sprite_url: newData.sprite_url,
        sprites: newData.sprites,
        types: newData.types,
        base_stats: newData.base_stats,
        available_abilities: newData.available_abilities,
        // The ability keeps its slot (first / second / hidden), as in the games; a species without that slot gets its default
        ability_id: sameAbilitySlot(pokemon, newData),
        height: newData.height,
        weight: newData.weight,
        // A homebrew species' own special transformations (Mega / signature) follow the species
        transformations: (newData as any).transformations ?? null,

        max_hp: newData.max_hp,
        current_hp: Math.round(newData.max_hp * (pokemon.current_hp / pokemon.max_hp)),
      };

      onEvolve(evolvedUpdates);
      onClose();
    } catch (err) {
      console.error("Failed to evolve", err);
      await showAlert(`Couldn't load the data for ${newSpeciesName.replace(/-/g, ' ')}, so ${pokemon.nickname || pokemon.name} didn't evolve. ${err instanceof Error ? err.message : ''}`.trim(), 'Evolution failed');
    } finally {
      setEvolvingTo(null);
    }
  };

  const resolveEvolutionGender = (opt: any) => {
    if (opt.gender_rate === -1) return 'Genderless';
    if (!opt.has_gender_differences) return 'Male';
    return gender === 'Female' ? 'Female' : 'Male';
  };

  const titleNode = (
    <div>
      <Typography variant="h2" className="flex items-center gap-3">
        <Sparkles className="text-[var(--color-hp-med)]" size={28} />
        Evolution Ready!
      </Typography>
      <Typography variant="body" color="subtle" className="mt-2 font-medium">
        Select a valid evolution path for <strong className="capitalize">{pokemon.nickname || pokemon.name}</strong>.
      </Typography>
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={titleNode} maxWidth="2xl" zIndex={60}>
      <div className="space-y-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 text-[var(--color-primary)]">
            <Loader2 size={48} className="animate-spin mb-4" />
            <Typography variant="label" className="tracking-widest">Analyzing DNA...</Typography>
          </div>
        ) : options.length === 0 ? (
          <div className="text-center py-12">
            <Typography variant="h3" className="mb-2">No evolutions found.</Typography>
            <Typography variant="body" color="subtle">This Pokémon has reached its final form.</Typography>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(() => {
              const validOptions = options.map((opt) => {
                let canEvolve = false;

                const evaluateConditionSet = (conds: any[]) => {
                  for (const c of conds) {
                    if (c.type === 'location') return false; 
                    if (c.type === 'min_level') {
                      if (pokemon.level < c.value) return false;
                    }
                    if (c.type === 'item') {
                      const itemKey = c.value.replace(/\s/g, '-');
                      if (!pokemon.used_items?.includes(itemKey)) return false;
                    }
                    if (c.type === 'held_item') {
                      const itemKey = c.value.replace(/\s/g, '-');
                      if (pokemon.held_item_id !== itemKey) return false;
                    }
                    if (c.type === 'min_happiness') {
                      if ((pokemon.friendship || 0) < c.value) return false;
                    }
                    if (c.type === 'known_move') {
                      const moveKey = c.value.replace(/\s/g, '-');
                      if (!pokemon.moveset.includes(moveKey) && !pokemon.learned_moves?.includes(moveKey)) return false;
                    }
                    if (c.type === 'gender') {
                      if (pokemon.gender !== c.value) return false;
                    }
                    if (c.type === 'time_of_day') {
                      if (timeOfDay !== c.value) return false;
                    }
                    if (c.type === 'needs_overworld_rain') {
                      if (weather !== 'rain') return false;
                    }
                  }
                  return true;
                };

                const evaluatedConditionSets = opt.conditions
                  .filter((condSet: any[]) => !condSet.some((c: any) => c.type === 'location' || c.type === 'min_affection'))
                  .map((condSet: any[]) => ({
                    condSet: condSet.filter((c: any) => c.type !== 'trigger'),
                    met: evaluateConditionSet(condSet)
                  }));

                if (evaluatedConditionSets.length > 0 && evaluatedConditionSets.some((s: any) => s.met)) {
                  canEvolve = true;
                }

                return { ...opt, evaluatedConditionSets, canEvolve };
              }).filter(opt => opt.canEvolve);

              if (validOptions.length === 0) {
                return (
                  <div className="col-span-2 text-center py-12">
                    <Typography variant="h3" className="mb-2">No available evolutions.</Typography>
                    <Typography variant="body" color="subtle">The Pokémon does not meet the criteria for any known evolution paths.</Typography>
                  </div>
                );
              }

              return validOptions.map((opt, idx) => {
                const renderConditionText = (c: any) => {
                  switch (c.type) {
                    case 'trigger': return `Trigger: ${c.value}`;
                    case 'min_level': return `Min Level: ${c.value}`;
                    case 'item': return `Use Item: ${c.value}`;
                    case 'held_item': return `Holding: ${c.value}`;
                    case 'time_of_day': return `Time: ${c.value}`;
                    case 'known_move': return `Knows Move: ${c.value}`;
                    case 'known_move_type': return `Knows Type: ${c.value}`;
                    case 'location': return `Location: ${c.value}`;
                    case 'min_happiness': return `Min Happiness: ${c.value}`;
                    case 'min_beauty': return `Min Beauty: ${c.value}`;
                    case 'min_affection': return `Min Affection: ${c.value}`;
                    case 'needs_overworld_rain': return `Needs Rain`;
                    case 'party_species': return `With Pokémon: ${c.value}`;
                    case 'party_type': return `With Type: ${c.value}`;
                    case 'relative_physical_stats':
                      return c.value === 1 ? 'Attack > Defense' : c.value === -1 ? 'Attack < Defense' : 'Attack = Defense';
                    case 'turn_upside_down': return `Turn device upside down`;
                    case 'trade_species': return `Trade for: ${c.value}`;
                    case 'gender': return `Gender: ${c.value}`;
                    default: return 'Unknown Condition';
                  }
                };

                return (
                  <Card key={idx} variant="panel" padding="md" className="relative overflow-hidden group border-[var(--color-primary)] hover:border-[var(--color-primary)] transition-colors" elevation={1}>
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-ocean-500 to-dusk-500 transform origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300"></div>
                    <Typography variant="h3" className="capitalize mb-4 flex items-center gap-2">
                      {opt.species}
                    </Typography>

                    <div className="flex flex-col items-center mb-4">
                      <Sprite
                        url={opt.sprite_url ?? pokemon.sprite_url}
                        name={opt.species}
                        isShiny={isShiny}
                        gender={resolveEvolutionGender(opt) as any}
                        isFainted={pokemon.current_hp === 0}
                        sprites={opt.sprites}
                        size="xl"
                        className="group-hover:scale-110"
                      />
                    </div>

                    <div className="space-y-4 mb-6 min-h-[auto] md:min-h-[4rem]">
                      {opt.evaluatedConditionSets.map((set: any, setIdx: number) => (
                        <div key={setIdx}>
                          <Typography variant="label" className="mb-1 block">
                            {opt.evaluatedConditionSets.length > 1 ? `Path ${setIdx + 1}` : 'Requirements'}
                          </Typography>
                          {set.condSet.map((c: any, cIdx: number) => (
                            <div key={cIdx} className={`bg-[var(--bg-surface)] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] flex items-start gap-2 mb-1 text-[var(--color-primary)]`}>
                              <CheckCircle size={16} className={`shrink-0 mt-0.5 text-[var(--color-primary)]`} />
                              <Typography component="span" className="text-sm">{renderConditionText(c)}</Typography>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>

                    <Button
                      fullWidth
                      variant="primary"
                      onClick={() => handleEvolve(opt.species)}
                      disabled={evolvingTo !== null}
                      className="py-3 capitalize"
                    >
                      {evolvingTo === opt.species ? (
                        <><Loader2 size={18} className="animate-spin" /> Evolving...</>
                      ) : (
                        <>Evolve into {opt.species}</>
                      )}
                    </Button>
                  </Card>
                );
              });
            })()}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default EvolutionWizardModal;