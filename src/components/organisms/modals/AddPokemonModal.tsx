import React, { useState, useEffect } from 'react';
import { Search, Loader2, Plus, ChevronDown, ChevronRight, ArrowLeft } from 'lucide-react';
import { fetchPokemonList, fetchPokemonData, fetchNatures } from '../../../utils/pokeApi/pokemon';
import { fetchMoveList } from '../../../utils/pokeApi/moves';
import { fetchItemList } from '../../../utils/pokeApi/items';
import type { PokemonInstance } from '../../../schema';
import { useFirebaseSync } from '../../../hooks/useFirebaseSync';
import { getCustomList } from '../../../firebase/db';
import AutocompleteInput from '../../molecules/AutocompleteInput';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Input } from '../../atoms/Input';
import { NumberInput } from '../../atoms/NumberInput';
import { Button } from '../../atoms/Button';
import { Select } from '../../atoms/Select';
import { PokeballSelect } from '../../molecules/PokeballSelect';
import { Sprite } from '../../atoms/PokemonSprite';
import { Card } from '../../atoms/Card';
import { Tag } from '../../atoms/Tag';
import { displayName } from '../../../utils/slug';
import { rankedMatches } from '../../../utils/search';
import { calculateMaxHp } from '../../../utils/pokemonUtils';

interface AddPokemonModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (pokemon: PokemonInstance) => void;
  availableSlots?: number;
  hidePokeballSelection?: boolean;
  campaignId?: string;
  isWild?: boolean;
}

const AddPokemonModal: React.FC<AddPokemonModalProps> = ({ 
  isOpen, 
  onClose, 
  onAdd, 
  availableSlots = 6, 
  hidePokeballSelection = false,
  campaignId = '',
  isWild = false
}) => {
  const { data: campaign } = useFirebaseSync<any>('campaigns', campaignId);
  const blacklist = campaign?.blacklist || {};
  const [searchTerm, setSearchTerm] = useState('');
  const [level, setLevel] = useState(5);
  const [pokemonList, setPokemonList] = useState<string[]>([]);
  const [isFetchingList, setIsFetchingList] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [stagedPokemon, setStagedPokemon] = useState<PokemonInstance | null>(null);
  const [meta, setMeta] = useState<any>(null);
  const [naturesList, setNaturesList] = useState<string[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Homebrew Custom Lists & Autocomplete States
  const [customPokemon, setCustomPokemon] = useState<any[]>([]);
  const [allItemsList, setAllItemsList] = useState<string[]>([]);
  const [allMovesList, setAllMovesList] = useState<string[]>([]);

  // Randomization Form States
  const [natureMode, setNatureMode] = useState<string>('Random');
  const [abilityMode, setAbilityMode] = useState<string>('Random');
  const [genderMode, setGenderMode] = useState<string>('Random');
  const [shinyMode, setShinyMode] = useState<string>('Random');
  const [movesetMode, setMovesetMode] = useState<string>('Random');
  const [movesetInputs, setMovesetInputs] = useState<string[]>(['', '', '', '']);

  // Fetch official and custom lists
  useEffect(() => {
    if (isOpen) {
      if (pokemonList.length === 0) {
        setIsFetchingList(true);
        fetchPokemonList(1500, campaignId)
          .then(list => {
            setPokemonList(list);
            setIsFetchingList(false);
          })
          .catch(() => {
            setError("Failed to load Pokémon database.");
            setIsFetchingList(false);
          });
        
        fetchNatures().then(list => setNaturesList(list)).catch(() => {});
      }

      if (campaignId) {
        getCustomList(campaignId, 'pokemon')
          .then(list => {
            setCustomPokemon(list || []);
          })
          .catch(err => {
            console.error("Failed to load custom pokemon list:", err);
          });
      }
    }
  }, [isOpen, pokemonList.length, campaignId]);

  // Fetch items and moves list only when advanced section is expanded
  useEffect(() => {
    if (showAdvanced && isOpen && campaignId) {
      if (allItemsList.length === 0) {
        fetchItemList(2000, campaignId)
          .then(list => setAllItemsList(list))
          .catch(err => console.error("Failed to fetch item list", err));
      }
      if (allMovesList.length === 0) {
        fetchMoveList(1000, campaignId)
          .then(list => setAllMovesList(list))
          .catch(err => console.error("Failed to fetch move list", err));
      }
    }
  }, [showAdvanced, isOpen, campaignId, allItemsList.length, allMovesList.length]);

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setStagedPokemon(null);
      setSearchTerm('');
      setLevel(5);
      setError(null);
      setShowAdvanced(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const normalizeString = (str: string) => {
    return str.toLowerCase().replace(/[-\s]+/g, ' ').trim();
  };

  // the list holds species ids; search their labels (a homebrew 'hb-…' id by its name)
  const filteredList = rankedMatches(pokemonList, normalizeString(searchTerm), id => normalizeString(displayName(id))).slice(0, 10);

  const handleSelectSpecies = async (pokemonName: string) => {
    if (availableSlots <= 0) {
      setError("No slots available in party!");
      return;
    }
    
    setIsAdding(true);
    setError(null);
    try {
      const data: any = await fetchPokemonData(pokemonName, level, campaignId);
      setMeta(data._meta);
      
      const genderRate = data._meta.gender_rate;
      if (genderRate === -1) {
        setGenderMode('Genderless');
      } else if (genderRate === 0) {
        setGenderMode('Male');
      } else if (genderRate === 8) {
        setGenderMode('Female');
      } else {
        setGenderMode('Random');
      }

      setNatureMode('Random');
      setAbilityMode('Random');
      setShinyMode('Random');
      setMovesetMode('Random');
      setMovesetInputs(['', '', '', '']);
      
      setStagedPokemon(data as unknown as PokemonInstance);
    } catch (err: any) {
      setError(err.message || "Failed to fetch Pokémon data");
    } finally {
      setIsAdding(false);
    }
  };

  const handleConfirmAdd = () => {
    if (!stagedPokemon) return;

    const finalPokemon = { ...stagedPokemon };

    // Roll Nature
    if (natureMode === 'Random') {
      finalPokemon.nature = naturesList[Math.floor(Math.random() * naturesList.length)] || 'Hardy';
    } else {
      finalPokemon.nature = natureMode;
    }

    // Roll Ability
    if (abilityMode === 'Random') {
      const standardAbilities = finalPokemon.available_abilities.filter((a: any) => !a.is_hidden);
      const chosen = standardAbilities[Math.floor(Math.random() * standardAbilities.length)];
      finalPokemon.ability_id = chosen ? chosen.name : (finalPokemon.available_abilities[0]?.name || '');
    } else {
      finalPokemon.ability_id = abilityMode;
    }

    // Roll Shiny
    if (shinyMode === 'Random') {
      finalPokemon.is_shiny = Math.random() < 0.01;
    } else {
      finalPokemon.is_shiny = shinyMode === 'Yes';
    }

    // Roll Gender
    if (genderMode === 'Random') {
      const femaleChance = meta?.gender_rate !== undefined ? (meta.gender_rate / 8) * 100 : 50;
      const isFemale = (Math.random() * 100) < femaleChance;
      finalPokemon.gender = isFemale ? 'Female' : 'Male';
    } else {
      finalPokemon.gender = genderMode as any;
    }

    // Roll Moveset
    if (movesetMode === 'Random' && meta?.level_up_moves) {
      const validMoves = meta.level_up_moves
        .filter((m: any) => m.level <= finalPokemon.level)
        .map((m: any) => m.name);
      
      const uniqueMoves = [...new Set(validMoves)] as string[];
      // Simple shuffle
      const shuffled = uniqueMoves.sort(() => 0.5 - Math.random());
      finalPokemon.moveset = [
        shuffled[0] || null,
        shuffled[1] || null,
        shuffled[2] || null,
        shuffled[3] || null,
      ];
    } else {
      finalPokemon.moveset = movesetInputs.map(m => m || null);
    }

    onAdd(finalPokemon);
    onClose();
  };

  const updateStagedPokemon = (updates: Partial<PokemonInstance>) => {
    if (!stagedPokemon) return;
    
    const updated = { ...stagedPokemon, ...updates };

    // If level changes, recalculate max HP
    if (updates.level !== undefined) {
      const newMaxHp = calculateMaxHp(updated.base_stats.hp, updated.level);
      const wasFull = stagedPokemon.current_hp === stagedPokemon.max_hp;
      updated.max_hp = newMaxHp;
      updated.current_hp = wasFull ? newMaxHp : Math.min(stagedPokemon.current_hp, newMaxHp);
    }

    setStagedPokemon(updated);
  };

  const titleNode = stagedPokemon ? 'Customize Pokémon' : 'Add Pokémon';
  const fieldLabel = (text: string) => <Typography component="div" className="text-label uppercase text-[var(--text-subtle)] mb-1">{text}</Typography>;
  const genderLocked = meta?.gender_rate === -1 || meta?.gender_rate === 0 || meta?.gender_rate === 8;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={titleNode} maxWidth="md">
      <div className="flex flex-col gap-4">
        {error && (
          <Typography component="p" role="alert" className="text-body text-[var(--color-danger)]">{error}</Typography>
        )}

        {!stagedPokemon ? (
          // SEARCH STEP
          <>
            <div className="flex gap-3 items-end">
              <div className="flex-grow min-w-0">
                {fieldLabel('Species')}
                <div className="relative">
                  <Input
                    startIcon={<Search size={18} />} 
                    type="text" 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="e.g. Pikachu..."
                    disabled={isFetchingList || isAdding}
                  />
                  {isFetchingList && (
                    <Loader2 size={16} className="absolute right-3 top-1/2 transform -translate-y-1/2 text-[var(--color-primary)] animate-spin" />
                  )}
                </div>
              </div>
              
              <div className="w-24 shrink-0">
                {fieldLabel('Level')}
                <NumberInput 
                  min={1}
                  max={100}
                  value={level}
                  onChange={(val) => setLevel(val || 1)}
                  aria-label="Level"
                  className="text-center tabular-nums"
                />
              </div>
            </div>

            {/* Autocomplete List */}
            {pokemonList.length > 0 && (
              <div className="rounded-control border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden max-h-72 overflow-y-auto custom-scrollbar">
                {filteredList.length === 0 ? (
                  <Typography component="p" className="px-3 py-3 text-body text-[var(--text-subtle)]">No Pokémon found.</Typography>
                ) : (
                  filteredList.map(name => {
                    const normalizedSlug = name.toLowerCase().trim().replace(/\s+/g, '-');
                    const blEntry = blacklist[normalizedSlug];
                    const isBlocked = campaignId && (isWild ? blEntry?.wildBlocked : blEntry?.teamBlocked);
                    const isCustom = customPokemon.some(p => p.id === name);

                    return (
                      <div
                        key={name}
                        className="flex justify-between items-center gap-2 min-h-11 px-3 bg-[var(--bg-surface)]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Typography component="span" className={`text-body font-semibold truncate ${isBlocked ? 'text-[var(--text-subtle)]' : 'text-[var(--text-core)]'}`}>
                            {displayName(name)}
                          </Typography>
                          {isCustom && <Tag>Homebrew</Tag>}
                          {isBlocked && <Tag className="text-[var(--color-danger)]">Banned</Tag>}
                        </div>
                        <Button
                          variant="action"
                          size="sm"
                          onClick={() => !isBlocked && handleSelectSpecies(name)}
                          disabled={isAdding || !!isBlocked}
                          aria-label={`Select ${displayName(name)}`}
                        >
                          {isAdding ? <Loader2 size={16} className="animate-spin" /> : null}
                          Select
                          {!isAdding && <ChevronRight size={16} />}
                        </Button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </>
        ) : (
          // CUSTOMIZE STEP
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4">
              <div className="size-28 shrink-0 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <div className="size-full p-2 flex items-center justify-center">
                  <Sprite
                    url={stagedPokemon.sprite_url}
                    name={stagedPokemon.name}
                    isShiny={shinyMode === 'Yes'}
                    gender={(genderMode === 'Random' ? 'Male' : genderMode) as any}
                    sprites={stagedPokemon.sprites}
                    slot="hero"
                    className="size-full"
                  />
                </div>
              </div>
              <div className="flex-grow min-w-0">
                {fieldLabel('Nickname (optional)')}
                <Input
                  aria-label="Nickname"
                  value={stagedPokemon.nickname || stagedPokemon.name}
                  onChange={e => updateStagedPokemon({ nickname: e.target.value })}
                  className="w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                {fieldLabel('Level')}
                <NumberInput
                  min={1} max={100}
                  aria-label="Level"
                  className="tabular-nums"
                  value={stagedPokemon.level}
                  onChange={val => updateStagedPokemon({ level: val || 1 })}
                />
              </div>
              <div>
                {fieldLabel('Nature')}
                <Select
                  aria-label="Nature"
                  value={natureMode}
                  onChange={e => setNatureMode(e.target.value)}
                >
                  <option value="Random">Random</option>
                  {naturesList.map(n => (
                    <option key={n} value={n}>{displayName(n)}</option>
                  ))}
                </Select>
              </div>
              <div>
                {fieldLabel('Gender')}
                <Select
                  aria-label="Gender"
                  value={genderMode}
                  onChange={e => setGenderMode(e.target.value)}
                  disabled={genderLocked}
                  className={genderLocked ? 'opacity-50 cursor-not-allowed' : ''}
                >
                  {!genderLocked && (
                    <option value="Random">Random</option>
                  )}
                  {meta?.gender_rate !== -1 && meta?.gender_rate !== 8 && <option value="Male">Male</option>}
                  {meta?.gender_rate !== -1 && meta?.gender_rate !== 0 && <option value="Female">Female</option>}
                  {meta?.gender_rate === -1 && <option value="Genderless">Genderless</option>}
                </Select>
              </div>
              <div>
                {fieldLabel('Shiny')}
                <Select
                  aria-label="Shiny"
                  value={shinyMode}
                  onChange={e => setShinyMode(e.target.value)}
                >
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                  <option value="Random">Random (1%)</option>
                </Select>
              </div>
            </div>

            {/* Gender visual ratio */}
            {meta?.gender_rate !== -1 && (
              <div>
                <div className="flex justify-between mb-1">
                  <div className="text-meta tabular-nums text-[var(--text-core)]"><Typography component="span" className="text-[var(--color-gender-male)]">♂</Typography> {100 - (meta?.gender_rate / 8 * 100)}% male</div>
                  <div className="text-meta tabular-nums text-[var(--text-core)]"><Typography component="span" className="text-[var(--color-gender-female)]">♀</Typography> {(meta?.gender_rate / 8 * 100)}% female</div>
                </div>
                <div className="w-full h-1.5 rounded-full overflow-hidden flex" aria-hidden>
                  <div className="bg-[var(--color-gender-male)] h-full" style={{ width: `${100 - (meta?.gender_rate / 8 * 100)}%` }} />
                  <div className="bg-[var(--color-gender-female)] h-full" style={{ width: `${(meta?.gender_rate / 8 * 100)}%` }} />
                </div>
              </div>
            )}

            {/* Advanced Settings */}
            <div className="rounded-control border border-[var(--border-subtle)] overflow-hidden">
              <Button
                variant="ghost"
                onClick={() => setShowAdvanced(!showAdvanced)}
                aria-expanded={showAdvanced}
                className="w-full !justify-between rounded-none px-3 !text-[var(--text-core)]"
              >
                Advanced settings
                <ChevronDown size={16} className={`transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
              </Button>

              {showAdvanced && (
                <div className="p-3 flex flex-col gap-4 border-t border-[var(--border-subtle)]">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      {fieldLabel('Ability')}
                      <Select
                        aria-label="Ability"
                        value={abilityMode}
                        onChange={e => setAbilityMode(e.target.value)}
                      >
                        <option value="Random">Random (no hidden)</option>
                        {stagedPokemon.available_abilities.map((a: any) => (
                          <option key={a.name} value={a.name}>
                            {displayName(a.name)}{a.is_hidden ? ' (hidden)' : ''}
                          </option>
                        ))}
                      </Select>
                    </div>
                    { !hidePokeballSelection && (
                      <div>
                        {fieldLabel('Poké Ball')}
                        <PokeballSelect value={stagedPokemon.pokeball || 'poke-ball'} onChange={(pokeball) => updateStagedPokemon({ pokeball })} />
                      </div>
                    )}
                    <div>
                      {fieldLabel('Friendship')}
                      <NumberInput
                        aria-label="Friendship"
                        className="tabular-nums"
                        min={0}
                        max={255}
                        value={stagedPokemon.friendship || 70}
                        onChange={val => updateStagedPokemon({ friendship: val || 0 })}
                      />
                    </div>
                    <div>
                      {fieldLabel('Status')}
                      <Select
                        aria-label="Status"
                        value={stagedPokemon.status_conditions[0]?.type || 'None'}
                        onChange={e => {
                          const val = e.target.value as any;
                          if (val === 'None') {
                            updateStagedPokemon({ status_conditions: [] });
                          } else {
                            updateStagedPokemon({ status_conditions: [{ type: val, turns_active: 0 }] });
                          }
                        }}
                      >
                        <option value="None">None</option>
                        <option value="Burned">Burned</option>
                        <option value="Paralyzed">Paralyzed</option>
                        <option value="Poisoned">Poisoned</option>
                        <option value="Badly Poisoned">Badly Poisoned</option>
                        <option value="Asleep">Asleep</option>
                        <option value="Frozen">Frozen</option>
                        <option value="Confused">Confused</option>
                      </Select>
                    </div>
                    <div className="col-span-2">
                      {fieldLabel('Held item')}
                      <AutocompleteInput
                        value={stagedPokemon.held_item_id || ''}
                        onChange={val => updateStagedPokemon({ held_item_id: val || null })}
                        onSelect={val => {
                          const slugified = val.toLowerCase().trim().replace(/\s+/g, '-');
                          updateStagedPokemon({ held_item_id: slugified });
                        }}
                        placeholder="e.g. leftovers"
                        sourceList={allItemsList}
                        className="w-full"
                      />
                    </div>
                  </div>

                  {/* Moveset */}
                  <div className="pt-3 border-t border-[var(--border-subtle)]">
                    <div className="flex justify-between items-center gap-3 mb-3">
                      <Typography component="span" className="text-label uppercase text-[var(--text-subtle)]">Moveset</Typography>
                      <Select
                        aria-label="Moveset"
                        value={movesetMode}
                        onChange={(e) => setMovesetMode(e.target.value)}
                        className="w-48"
                      >
                        <option value="Random">Random (level up)</option>
                        <option value="Manual">Manual</option>
                      </Select>
                    </div>
                    
                    {movesetMode === 'Manual' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {[0, 1, 2, 3].map((slotIndex) => (
                          <div key={slotIndex}>
                            <AutocompleteInput
                              value={movesetInputs[slotIndex] || ''}
                              onChange={val => {
                                const newMoves = [...movesetInputs];
                                newMoves[slotIndex] = val;
                                setMovesetInputs(newMoves);
                              }}
                              onSelect={val => {
                                const newMoves = [...movesetInputs];
                                newMoves[slotIndex] = val;
                                setMovesetInputs(newMoves);
                              }}
                              placeholder={`Move ${slotIndex + 1}`}
                              sourceList={allMovesList}
                              className="w-full"
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <Card variant="dashed" padding="sm">
                        <Typography component="p" className="text-body text-[var(--text-subtle)]">4 moves will be picked at random from the Pokémon's level-up learnset when it's added.</Typography>
                      </Card>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-4 border-t border-[var(--border-subtle)]">
              <Button variant="action" onClick={() => setStagedPokemon(null)} className="flex-1">
                <ArrowLeft size={16} /> Back
              </Button>
              <Button variant="primary" onClick={handleConfirmAdd} className="flex-1">
                <Plus size={16} /> Add to Party
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default AddPokemonModal;