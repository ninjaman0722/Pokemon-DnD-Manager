import React, { useState, useEffect } from 'react';
import { Search, Loader2, Plus, Sparkles, ChevronDown, ChevronRight, ArrowLeft } from 'lucide-react';
import { fetchPokemonList, fetchPokemonData, fetchNatures, fetchMoveList, fetchItemList } from '../../../utils/pokeApi';
import type { PokemonInstance } from '../../../schema';
import { useFirebaseSync } from '../../../hooks/useFirebaseSync';
import { getCustomPokemonList } from '../../../firebase/db';
import AutocompleteInput from '../../molecules/AutocompleteInput';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Input } from '../../atoms/Input';
import { NumberInput } from '../../atoms/NumberInput';
import { Button } from '../../atoms/Button';
import { Select } from '../../atoms/Select';
import { Sprite } from '../../atoms/PokemonSprite';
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
        getCustomPokemonList(campaignId)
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

  const filteredList = pokemonList
    .filter(name => {
      const normalizedName = normalizeString(name);
      const normalizedSearch = normalizeString(searchTerm);
      return normalizedName.includes(normalizedSearch);
    })
    .slice(0, 10);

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

  const titleNode = (
    <div className="flex items-center gap-2">
      <Sparkles size={20} className="text-[var(--color-hp-med)]" />
      <Typography variant="body" as="span" className="font-bold">{stagedPokemon ? 'Customize Pokémon' : 'Add Pokémon'}</Typography>
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={titleNode} maxWidth="md">
      <div className="space-y-6">
        {error && (
          <div className="bg-[var(--color-status-brn)]/20 border border-[var(--color-status-brn)]/50 text-[var(--color-status-brn)] p-3 rounded-xl text-sm">
            {error}
          </div>
        )}

        {!stagedPokemon ? (
          // SEARCH STEP
          <>
            <div className="flex gap-4 items-end">
              <div className="flex-grow">
                <Typography variant="label" className="mb-2 block">
                  Search Species
                </Typography>
                <div className="relative">
                  <Search size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 opacity-50" />
                  <Input 
                    type="text" 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="e.g. Pikachu..."
                    className="pl-10 pr-4"
                    disabled={isFetchingList || isAdding}
                  />
                  {isFetchingList && (
                    <Loader2 size={16} className="absolute right-3 top-1/2 transform -translate-y-1/2 text-[var(--color-primary)] animate-spin" />
                  )}
                </div>
              </div>
              
              <div className="w-24 shrink-0">
                <Typography variant="label" className="mb-2 block">
                  Level
                </Typography>
                <NumberInput 
                  min={1}
                  max={100}
                  value={level}
                  onChange={(val) => setLevel(val || 1)}
                  className="text-center font-mono"
                />
              </div>
            </div>

            {/* Autocomplete List */}
            {pokemonList.length > 0 && (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                {filteredList.length === 0 ? (
                  <div className="p-4 text-center opacity-50 text-sm">No Pokémon found.</div>
                ) : (
                  filteredList.map(name => {
                    const normalizedSlug = name.toLowerCase().trim().replace(/\s+/g, '-');
                    const blEntry = blacklist[normalizedSlug];
                    const isBlocked = campaignId && (isWild ? blEntry?.wildBlocked : blEntry?.teamBlocked);
                    const isCustom = customPokemon.some(p => p.name.toLowerCase() === name.toLowerCase());

                    return (
                      <div 
                        key={name}
                        className={`flex justify-between items-center p-3 border-b border-[var(--border-subtle)] hover:bg-[var(--bg-panel)] transition-colors group ${isBlocked ? 'opacity-65 bg-[var(--color-danger)]/5' : ''}`}
                      >
                        <div className="flex items-center">
                          <Typography variant="body" as="span" className="capitalize font-medium">
                            {name.replace(/-/g, ' ')}
                          </Typography>
                          {isCustom && (
                            <Typography component="span" className="text-[9px] bg-[var(--color-primary)]/20 text-[var(--color-primary)] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full ml-2 border border-[var(--color-primary)]/30 animate-pulse">
                              🧪 Homebrew
                            </Typography>
                          )}
                          {isBlocked && (
                            <Typography component="span" className="text-[10px] bg-[var(--color-danger)]/20 text-[var(--color-danger)] font-black tracking-wider uppercase px-2 py-0.5 rounded-full ml-2 border border-[var(--color-danger)]/30">
                              Banned
                            </Typography>
                          )}
                        </div>
                        <Button
                          variant={isBlocked ? "ghost" : "action"}
                          size="sm"
                          onClick={() => !isBlocked && handleSelectSpecies(name)}
                          disabled={isAdding || isBlocked}
                          className={`${isBlocked ? 'opacity-50 cursor-not-allowed' : 'opacity-0 group-hover:opacity-100'} disabled:opacity-50`}
                        >
                          {isAdding ? <Loader2 size={16} className="animate-spin" /> : <ChevronRight size={16} />}
                          Select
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
          <div className="space-y-4">
            <div className="flex items-center gap-4 p-4 bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)]">
              <div className="w-20 h-20 bg-[var(--bg-panel)] rounded-lg flex items-center justify-center shrink-0">
                <Sprite 
                  url={stagedPokemon.sprite_url} 
                  name={stagedPokemon.name} 
                  isShiny={shinyMode === 'Yes'} 
                  gender={(genderMode === 'Random' ? 'Male' : genderMode) as any} 
                  sprites={stagedPokemon.sprites}
                  size="lg" 
                />
              </div>
              <div className="flex-grow">
                <Typography variant="label" className="mb-1 block">Nickname (Optional)</Typography>
                <Input 
                  value={stagedPokemon.nickname || stagedPokemon.name}
                  onChange={e => updateStagedPokemon({ nickname: e.target.value })}
                  className="capitalize font-bold text-lg w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Typography variant="label" className="mb-2 block">Level</Typography>
                <NumberInput 
                  min={1} max={100} 
                  value={stagedPokemon.level}
                  onChange={val => updateStagedPokemon({ level: val || 1 })}
                />
              </div>
              <div>
                <Typography variant="label" className="mb-2 block">Nature</Typography>
                <Select
                  value={natureMode}
                  onChange={e => setNatureMode(e.target.value)}
                >
                  <option value="Random">🎲 Random</option>
                  {naturesList.map(n => (
                    <option key={n} value={n}>{n.charAt(0).toUpperCase() + n.slice(1)}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Typography variant="label" className="mb-2 block">Gender</Typography>
                <Select
                  value={genderMode}
                  onChange={e => setGenderMode(e.target.value)}
                  disabled={meta?.gender_rate === -1 || meta?.gender_rate === 0 || meta?.gender_rate === 8}
                  className={meta?.gender_rate === -1 || meta?.gender_rate === 0 || meta?.gender_rate === 8 ? 'opacity-50 cursor-not-allowed' : ''}
                >
                  {meta?.gender_rate !== -1 && meta?.gender_rate !== 0 && meta?.gender_rate !== 8 && (
                    <option value="Random">🎲 Random</option>
                  )}
                  {meta?.gender_rate !== -1 && meta?.gender_rate !== 8 && <option value="Male">Male</option>}
                  {meta?.gender_rate !== -1 && meta?.gender_rate !== 0 && <option value="Female">Female</option>}
                  {meta?.gender_rate === -1 && <option value="Genderless">Genderless</option>}
                </Select>
              </div>
              <div>
                <Typography variant="label" className="mb-2 block">Shiny</Typography>
                <Select
                  value={shinyMode}
                  onChange={e => setShinyMode(e.target.value)}
                >
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                  <option value="Random">🎲 Random (1%)</option>
                </Select>
              </div>
            </div>

            {/* Gender visual ratio */}
            {meta?.gender_rate !== -1 && (
              <div className="bg-[var(--bg-panel)] p-3 rounded-xl border border-[var(--border-subtle)] mt-2">
                <div className="flex justify-between mb-2">
                  <Typography component="span" className="text-[11px] font-black tracking-wider text-[var(--color-gender-male)] uppercase">♂ {100 - (meta?.gender_rate / 8 * 100)}% Male</Typography>
                  <Typography component="span" className="text-[11px] font-black tracking-wider text-[var(--color-gender-female)] uppercase">♀ {(meta?.gender_rate / 8 * 100)}% Female</Typography>
                </div>
                <div className="w-full h-2 rounded-lg overflow-hidden flex">
                  <div className="bg-[var(--color-gender-male)] h-full" style={{ width: `${100 - (meta?.gender_rate / 8 * 100)}%` }} />
                  <div className="bg-[var(--color-gender-female)] h-full" style={{ width: `${(meta?.gender_rate / 8 * 100)}%` }} />
                </div>
              </div>
            )}

            {/* Advanced Settings */}
            <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden mt-4">
              <Button 
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="w-full p-3 flex items-center justify-between bg-[var(--bg-surface)] hover:bg-[var(--bg-panel)] border-none rounded-none font-normal text-[var(--text-core)]"
              >
                <Typography variant="label" className="text-xs tracking-widest uppercase">Advanced Settings</Typography>
                <ChevronDown size={16} className={`transform transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
              </Button>
              
              {showAdvanced && (
                <div className="p-4 bg-[var(--bg-panel)] space-y-4 border-t border-[var(--border-subtle)]">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Typography variant="label" className="mb-2 block">Ability</Typography>
                      <Select
                        value={abilityMode}
                        onChange={e => setAbilityMode(e.target.value)}
                      >
                        <option value="Random">🎲 Random (No Hidden)</option>
                        {stagedPokemon.available_abilities.map((a: any) => (
                          <option key={a.name} value={a.name}>
                            {a.name.replace(/-/g, ' ')} {a.is_hidden ? '(Hidden)' : ''}
                          </option>
                        ))}
                      </Select>
                    </div>
                    { !hidePokeballSelection && (
                      <div>
                        <Typography variant="label" className="mb-2 block">Pokéball</Typography>
                        <Select
                          value={stagedPokemon.pokeball || 'poke-ball'}
                          onChange={e => updateStagedPokemon({ pokeball: e.target.value })}
                        >
                          <option value="poke-ball">Poké Ball</option>
                          <option value="great-ball">Great Ball</option>
                          <option value="ultra-ball">Ultra Ball</option>
                          <option value="master-ball">Master Ball</option>
                          <option value="premier-ball">Premier Ball</option>
                          <option value="heal-ball">Heal Ball</option>
                          <option value="net-ball">Net Ball</option>
                          <option value="nest-ball">Nest Ball</option>
                          <option value="dive-ball">Dive Ball</option>
                          <option value="dusk-ball">Dusk Ball</option>
                          <option value="timer-ball">Timer Ball</option>
                          <option value="quick-ball">Quick Ball</option>
                          <option value="repeat-ball">Repeat Ball</option>
                          <option value="luxury-ball">Luxury Ball</option>
                          <option value="cherish-ball">Cherish Ball</option>
                        </Select>
                      </div>
                    )}
                    <div>
                      <Typography variant="label" className="mb-2 block">Friendship</Typography>
                      <NumberInput
                        min={0}
                        max={255}
                        value={stagedPokemon.friendship || 70}
                        onChange={val => updateStagedPokemon({ friendship: val || 0 })}
                      />
                    </div>
                    <div>
                      <Typography variant="label" className="mb-2 block">Status Condition</Typography>
                      <Select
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
                      <Typography variant="label" className="mb-2 block">Held Item ID</Typography>
                      <AutocompleteInput
                        value={stagedPokemon.held_item_id || ''}
                        onChange={val => updateStagedPokemon({ held_item_id: val || null })}
                        onSelect={val => {
                          const slugified = val.toLowerCase().trim().replace(/\s+/g, '-');
                          updateStagedPokemon({ held_item_id: slugified });
                        }}
                        placeholder="e.g. leftovers"
                        sourceList={allItemsList}
                        className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] text-sm"
                      />
                    </div>
                  </div>

                  {/* Moveset */}
                  <div className="pt-2 border-t border-[var(--border-subtle)]">
                    <div className="flex justify-between items-end mb-3">
                      <Typography variant="label" className="block">Moveset</Typography>
                      <Select 
                        value={movesetMode} 
                        onChange={(e) => setMovesetMode(e.target.value)}
                        className="w-48 !py-1 !text-xs"
                      >
                        <option value="Random">🎲 Random (Level Up)</option>
                        <option value="Manual">Manual</option>
                      </Select>
                    </div>
                    
                    {movesetMode === 'Manual' ? (
                      <div className="grid grid-cols-2 gap-3">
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
                              className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] text-sm capitalize"
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-4 opacity-50 border-2 border-dashed border-[var(--border-subtle)] rounded-xl text-sm">
                        4 moves will be randomly picked from the Pokémon's level-up learnset when added.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-4 border-t border-[var(--border-subtle)]">
              <Button variant="ghost" onClick={() => setStagedPokemon(null)} className="flex-1">
                <ArrowLeft size={16} className="mr-2" /> Back
              </Button>
              <Button variant="primary" onClick={handleConfirmAdd} className="flex-1">
                <Plus size={16} className="mr-2" /> Add to Party
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default AddPokemonModal;