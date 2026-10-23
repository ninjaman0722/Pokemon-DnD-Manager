import React, { useState, useEffect } from 'react';
import { Loader2, Info, CheckCircle } from 'lucide-react';
import type { PokemonInstance } from '../../../schema';
import { fetchEvolutionOptions } from '../../../utils/pokeApi/evolution';
import { fetchPokemonData } from '../../../utils/pokeApi/pokemon';
import { Sprite } from '../../atoms/PokemonSprite';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { showAlert } from '../../../store/zustand/useDialogStore';
import { displayName } from '../../../utils/slug';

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
function sameAbilitySlot(pokemon: Partial<PokemonInstance>, evolved: { ability_id?: string; available_abilities?: { name: string }[] }): string {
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
        dex_number: (newData as any).dex_number ?? null,
        base_species_id: (newData as any).base_species_id ?? null,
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

  const petName = displayName(pokemon.nickname || pokemon.name);

  // Requirement text, sentence case (SYSTEM.md §4); slugs through displayName
  const renderConditionText = (c: any) => {
    const v = typeof c.value === 'string' ? displayName(c.value) : c.value;
    switch (c.type) {
      case 'trigger': return `Trigger: ${v}`;
      case 'min_level': return `Level ${v} or higher`;
      case 'item': return `Use ${v}`;
      case 'held_item': return `Holding ${v}`;
      case 'time_of_day': return `Time of day: ${v}`;
      case 'known_move': return `Knows ${v}`;
      case 'known_move_type': return `Knows a ${v}-type move`;
      case 'location': return `Location: ${v}`;
      case 'min_happiness': return `Friendship ${v} or higher`;
      case 'min_beauty': return `Beauty ${v} or higher`;
      case 'min_affection': return `Affection ${v} or higher`;
      case 'needs_overworld_rain': return 'Raining';
      case 'party_species': return `${v} in the party`;
      case 'party_type': return `A ${v}-type in the party`;
      case 'relative_physical_stats':
        return c.value === 1 ? 'Attack > Defense' : c.value === -1 ? 'Attack < Defense' : 'Attack = Defense';
      case 'turn_upside_down': return 'Turn the device upside down';
      case 'trade_species': return `Trade for ${v}`;
      case 'gender': return `Gender: ${v}`;
      default: return 'Unknown condition';
    }
  };

  const evaluateConditionSet = (conds: any[]) => {
    for (const c of conds) {
      if (c.type === 'location') return false;
      if (c.type === 'min_level' && pokemon.level < c.value) return false;
      if (c.type === 'item' && !pokemon.used_items?.includes(c.value.replace(/\s/g, '-'))) return false;
      if (c.type === 'held_item' && pokemon.held_item_id !== c.value.replace(/\s/g, '-')) return false;
      if (c.type === 'min_happiness' && (pokemon.friendship || 0) < c.value) return false;
      if (c.type === 'known_move') {
        const moveKey = c.value.replace(/\s/g, '-');
        if (!pokemon.moveset.includes(moveKey) && !pokemon.learned_moves?.includes(moveKey)) return false;
      }
      if (c.type === 'gender' && pokemon.gender !== c.value) return false;
      if (c.type === 'time_of_day' && timeOfDay !== c.value) return false;
      if (c.type === 'needs_overworld_rain' && weather !== 'rain') return false;
    }
    return true;
  };

  const validOptions = options.map((opt) => {
    const evaluatedConditionSets = opt.conditions
      .filter((condSet: any[]) => !condSet.some((c: any) => c.type === 'location' || c.type === 'min_affection'))
      .map((condSet: any[]) => ({
        condSet: condSet.filter((c: any) => c.type !== 'trigger'),
        met: evaluateConditionSet(condSet)
      }));
    const canEvolve = evaluatedConditionSets.length > 0 && evaluatedConditionSets.some((st: any) => st.met);
    return { ...opt, evaluatedConditionSets, canEvolve };
  }).filter(opt => opt.canEvolve);

  const emptyNote = (title: string, text: string) => (
    <Card variant="dashed" padding="md" className="flex items-start gap-3">
      <Info size={20} className="shrink-0 mt-0.5 text-[var(--text-subtle)]" />
      <div>
        <Typography component="p" className="text-body font-semibold text-[var(--text-core)]">{title}</Typography>
        <Typography component="p" className="text-body text-[var(--text-subtle)]">{text}</Typography>
      </div>
    </Card>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Evolve ${petName}`} maxWidth="2xl" zIndex={60}>
      <div className="flex flex-col gap-4">
        <Typography component="p" className="text-body text-[var(--text-subtle)]">
          Evolutions whose requirements {petName} meets right now.
        </Typography>
        {isLoading ? (
          <div className="flex items-center gap-3 min-h-11 text-[var(--text-subtle)]" role="status">
            <Loader2 size={20} className="animate-spin" />
            <Typography component="span" className="text-body">Loading evolutions…</Typography>
          </div>
        ) : options.length === 0 ? (
          emptyNote('No evolutions found.', 'This Pokémon has reached its final form.')
        ) : validOptions.length === 0 ? (
          emptyNote('No available evolutions.', 'The Pokémon does not meet the criteria for any known evolution paths.')
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {validOptions.map((opt, idx) => {
              const species = displayName(opt.species);
              return (
                <Card key={idx} variant="panel" padding="md" className="flex flex-col gap-3">
                  <Typography component="h3" className="text-card text-[var(--text-core)]">{species}</Typography>

                  <div className="h-44 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <div className="size-full p-4 flex items-center justify-center">
                      <Sprite
                        url={opt.sprite_url ?? pokemon.sprite_url}
                        name={opt.species}
                        isShiny={isShiny}
                        gender={resolveEvolutionGender(opt) as any}
                        isFainted={pokemon.current_hp === 0}
                        sprites={opt.sprites}
                        slot="hero"
                        className="size-full"
                      />
                    </div>
                  </div>

                  {opt.evaluatedConditionSets.map((set: any, setIdx: number) => (
                    <div key={setIdx}>
                      <Typography component="p" className="text-label uppercase text-[var(--text-subtle)] mb-1">
                        {opt.evaluatedConditionSets.length > 1 ? `Path ${setIdx + 1}` : 'Requirements'}
                      </Typography>
                      <ul className="flex flex-col gap-1">
                        {set.condSet.map((c: any, cIdx: number) => (
                          <li key={cIdx} className="flex items-start gap-2">
                            <CheckCircle size={16} className="shrink-0 mt-0.5 text-[var(--color-success)]" aria-hidden />
                            <Typography component="span" className="text-body text-[var(--text-core)]">{renderConditionText(c)}</Typography>
                          </li>
                        ))}
                        {set.condSet.length === 0 && (
                          <li><Typography component="span" className="text-body text-[var(--text-subtle)]">No requirements</Typography></li>
                        )}
                      </ul>
                    </div>
                  ))}

                  <Button
                    fullWidth
                    variant="primary"
                    onClick={() => handleEvolve(opt.species)}
                    disabled={evolvingTo !== null}
                    className="mt-auto"
                  >
                    {evolvingTo === opt.species ? (
                      <><Loader2 size={18} className="animate-spin" /> Evolving…</>
                    ) : (
                      <>Evolve into {species}</>
                    )}
                  </Button>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default EvolutionWizardModal;