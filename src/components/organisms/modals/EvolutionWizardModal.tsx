import React, { useState, useEffect } from 'react';
import { Loader2, Info, CheckCircle, HelpCircle } from 'lucide-react';
import type { PokemonInstance } from '../../../schema';
import { fetchEvolutionOptions } from '../../../utils/pokeApi/evolution';
import { fetchPokemonData, fetchPokemonLearnset } from '../../../utils/pokeApi/pokemon';
import { Sprite } from '../../atoms/PokemonSprite';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { showAlert } from '../../../store/zustand/useDialogStore';
import { displayName } from '../../../utils/slug';
import { Checkbox } from '../../atoms/Checkbox';
import { evaluatePath, sameAbilitySlot, isShedOption, shedRoom, shedRecord, SHED_BALL, evolutionCosts } from '../../../utils/evolutionRules';
import { hpAfterMaxChange, movesOnEvolving, offerMoves } from '../../../utils/levelUp';

interface EvolutionWizardModalProps {
  pokemon: PokemonInstance;
  timeOfDay: string;
  weather: string;
  isOpen: boolean;
  onClose: () => void;
  onEvolve: (evolvedData: Partial<PokemonInstance>, extras?: EvolveExtras) => void;
  gender: 'Male' | 'Female' | 'Genderless';
  isShiny: boolean;
  /** Only the DM ticks requirements the table checks (a trade, a location...); players see "Ask your DM". */
  isDM?: boolean;
  /** A campaign team ban on a species: evolving into it counts as picking it (OUTSIDE.md 3.7). */
  isBanned?: (speciesId: string) => boolean;
  /** The owner: its bag (a shed evolution's Poké Ball) and party (a free slot for Shedinja). */
  trainer?: { id: string; name: string; campaign_id?: string; active_party?: (string | null)[]; inventory?: Record<string, any> } | null;
  /** Whether a new Pokémon can be created here (only the DM writes new pokemon_instances: firestore.rules). */
  canAddPokemon?: boolean;
}

/** What an evolution uses up and creates besides the evolved Pokémon. */
export interface EvolveExtras {
  /** Bag items used up (item id -> count), as EditPokemonModal's consumedItems. */
  consumedItems?: Record<string, number>;
  /** New Pokémon records to create in the trainer's party (Shedinja). */
  newPokemon?: Record<string, any>[];
}

const EvolutionWizardModal: React.FC<EvolutionWizardModalProps> = ({ pokemon, timeOfDay, weather, isOpen, onClose, onEvolve, gender, isShiny, isDM = true, isBanned = () => false, trainer = null, canAddPokemon = false }) => {
  const [options, setOptions] = useState<any[]>([]);
  // The DM's ticks on requirements the table checks, per option and path ('<species>:<path>:<row>')
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [evolvingTo, setEvolvingTo] = useState<string | null>(null);
  // Moves each evolution learns on evolving (its Evolution moves and the ones at the current level), by species
  const [evoMoves, setEvoMoves] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (isOpen) {
      setIsLoading(true);
      setConfirmed({});
      fetchEvolutionOptions(pokemon.species_id, pokemon.campaign_id).then(opts => {
        setOptions(opts);
        setIsLoading(false);
      });
    }
  }, [isOpen, pokemon.species_id, pokemon.campaign_id]);

  const movesFor = async (speciesId: string) => {
    const learnset = await fetchPokemonLearnset(speciesId, pokemon.campaign_id).catch(() => null);
    return movesOnEvolving(learnset?.levelUp || [], pokemon.level);
  };
  useEffect(() => {
    if (!isOpen || !options.length) return;
    let live = true;
    Promise.all(options.filter(o => !isShedOption(o)).map(async o => [o.species, await movesFor(o.species_id || o.species)] as const))
      .then(entries => { if (live) setEvoMoves(Object.fromEntries(entries)); });
    return () => { live = false; };
  }, [isOpen, options, pokemon.level, pokemon.campaign_id]);

  if (!isOpen) return null;

  const handleEvolve = async (newSpeciesName: string, pathConditions: any[] = [], newSpeciesId = newSpeciesName) => {
    setEvolvingTo(newSpeciesName);
    try {
      const newData = await fetchPokemonData(newSpeciesName, pokemon.level, pokemon.campaign_id);
      // The moves it learns on evolving go through the same offer as a level-up (utils/levelUp.ts offerMoves)
      const learned = offerMoves(pokemon, evoMoves[newSpeciesName] ?? await movesFor(newSpeciesId));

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
        // Current HP rises by the max HP gained, as on a level-up (utils/levelUp.ts hpAfterMaxChange)
        current_hp: hpAfterMaxChange(pokemon.current_hp, pokemon.max_hp, newData.max_hp),
        moveset: (learned.updates.moveset ?? pokemon.moveset ?? []).filter(Boolean),
        learned_moves: learned.updates.learned_moves ?? pokemon.learned_moves ?? [],
      };

      // The path's evolution item (from the bag) and needed held item are used up only now that it evolves (OUTSIDE.md 4.5)
      const costs = evolutionCosts(pathConditions, ctx);
      Object.assign(evolvedUpdates, costs.updates);
      const extras: EvolveExtras = Object.keys(costs.consumedItems).length ? { consumedItems: { ...costs.consumedItems } } : {};
      // A shed evolution (Nincada -> Ninjask also makes a Shedinja) needs a free party slot and a regular Poké Ball
      const shed = options.find(isShedOption);
      if (shed && canAddPokemon && shedRoom(trainer).ok && trainer) {
        const shedData = await fetchPokemonData(shed.species_id || shed.species, pokemon.level, pokemon.campaign_id);
        extras.newPokemon = [shedRecord(pokemon, shedData, trainer)];
        extras.consumedItems = { ...extras.consumedItems, [SHED_BALL]: (extras.consumedItems?.[SHED_BALL] || 0) + 1 };
      }

      onEvolve(evolvedUpdates, extras);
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

  // Requirements, one shared check (utils/evolutionRules.ts, also EditPokemonModal's Evolve button): met, unmet, or
  // one the DM confirms (OUTSIDE.md 4.1). A path is offered when nothing is unmet; it can evolve once the DM ticks the rest.
  const ctx = { pokemon, timeOfDay, weather, bag: Object.entries(trainer?.inventory || {}).filter(([, v]) => Number(v?.quantity) > 0).map(([k, v]) => v?.id || k) };
  const validOptions = options.map((opt) => {
    const evaluatedConditionSets = (opt.conditions || []).map((conditions: any[], pathIdx: number) => {
      const path = evaluatePath({ conditions }, ctx);
      const key = (rowIdx: number) => `${opt.species}:${pathIdx}:${rowIdx}`;
      const ready = path.possible && path.rows.every((r, i) => r.state !== 'dm' || confirmed[key(i)]);
      return { ...path, key, ready };
    }).filter((set: any) => set.possible);
    const banned = isBanned(opt.species_id || opt.species);
    return { ...opt, banned, evaluatedConditionSets, canEvolve: evaluatedConditionSets.length > 0, ready: !banned && evaluatedConditionSets.some((st: any) => st.ready) };
  }).filter(opt => opt.canEvolve && !isShedOption(opt));
  // Shedinja is never picked: it appears beside the other evolution (OUTSIDE.md 4.4)
  const shedOption = options.find(isShedOption);
  const room = shedRoom(trainer);
  const shedNote = !shedOption ? null
    : !canAddPokemon ? `A ${displayName(shedOption.species)} appears only when the DM evolves it here.`
      : room.ok ? `A ${displayName(shedOption.species)} also appears in a Poké Ball (uses 1 Poké Ball from the bag).`
        : `No ${displayName(shedOption.species)}: ${room.why} (it needs a free party slot and a Poké Ball).`;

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
                        {set.rows.map((c: any, cIdx: number) => (
                          <li key={cIdx} className="flex items-start gap-2">
                            {c.state === 'dm' ? (
                              isDM ? (
                                <label className="flex items-center gap-1 min-h-11 cursor-pointer -my-3">
                                  <Checkbox checked={!!confirmed[set.key(cIdx)]} inputProps={{ 'aria-label': `DM confirms: ${c.text}` }}
                                    onChange={(e) => setConfirmed(prev => ({ ...prev, [set.key(cIdx)]: e.target.checked }))} />
                                  <Typography component="span" className="text-body text-[var(--text-core)]">{c.text}</Typography>
                                </label>
                              ) : (
                                <>
                                  <HelpCircle size={16} className="shrink-0 mt-0.5 text-[var(--text-subtle)]" aria-hidden />
                                  <Typography component="span" className="text-body text-[var(--text-core)]">{c.text} (ask your DM)</Typography>
                                </>
                              )
                            ) : (
                              <>
                                <CheckCircle size={16} className="shrink-0 mt-0.5 text-[var(--color-success)]" aria-hidden />
                                <Typography component="span" className="text-body text-[var(--text-core)]">{c.text}</Typography>
                              </>
                            )}
                          </li>
                        ))}
                        {set.rows.length === 0 && (
                          <li><Typography component="span" className="text-body text-[var(--text-subtle)]">No requirements</Typography></li>
                        )}
                      </ul>
                    </div>
                  ))}

                  {(() => {
                    const learns = offerMoves(pokemon, evoMoves[opt.species] || []).newMoves;
                    if (!learns.length) return null;
                    const full = (pokemon.moveset || []).filter(Boolean).length >= 4;
                    return (
                      <Typography component="p" className="text-body text-[var(--text-core)]">
                        Learns on evolving: {learns.map(m => displayName(m)).join(', ')}{full ? ' (four moves known: swap them in on the Moves tab)' : ''}
                      </Typography>
                    );
                  })()}

                  {shedNote && (
                    <Typography component="p" className="text-body text-[var(--text-subtle)]">{shedNote}</Typography>
                  )}

                  <Button
                    fullWidth
                    variant="primary"
                    onClick={() => handleEvolve(opt.species, opt.evaluatedConditionSets.find((st: any) => st.ready)?.rows || [], opt.species_id || opt.species)}
                    disabled={evolvingTo !== null || !opt.ready}
                    className="mt-auto"
                  >
                    {evolvingTo === opt.species ? (
                      <><Loader2 size={18} className="animate-spin" /> Evolving…</>
                    ) : (
                      opt.banned ? <>{species} is banned in this campaign</> : <>Evolve into {species}</>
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