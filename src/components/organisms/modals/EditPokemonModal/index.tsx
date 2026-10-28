import { isBagItem } from '../../../../engine/bagItems';
import { evaluatePath } from '../../../../utils/evolutionRules';
import { banOf } from '../../../../utils/policy';
import { useFirebaseSync } from '../../../../hooks/useFirebaseSync';
import React, { useState, useEffect, useRef } from 'react';
import { Save } from 'lucide-react';
import type { PokemonInstance, Trainer } from '../../../../schema';
import { fetchMoveData } from '../../../../utils/pokeApi/moves';
import { fetchAbilityData, fetchSpeciesData, fetchPokemonLearnset } from '../../../../utils/pokeApi/pokemon';
import { fetchEvolutionOptions } from '../../../../utils/pokeApi/evolution';
import { fetchItemList } from '../../../../utils/pokeApi/items';
import EvolutionWizardModal, { type EvolveExtras } from '../EvolutionWizardModal';

const mergeCounts = (a: Record<string, number>, b: Record<string, number> = {}) => {
  const out = { ...a };
  for (const [k, n] of Object.entries(b)) out[k] = (out[k] || 0) + n;
  return out;
};
import { PokemonInfoTab } from '../../PokemonInfoTab';
import { PokemonStatsTab } from '../../PokemonStatsTab';
import { PokemonMovesTab } from '../../PokemonMovesTab';
import { Button } from '../../../atoms/Button';
import { Modal } from '../../../atoms/Modal';
import { EditPokemonProfile } from './EditPokemonProfile';
import { usePokemonStats } from '../../../../hooks/usePokemonStats';
import { Tabs } from '../../../molecules/Tabs';
import { displayName } from '../../../../utils/slug';
import { hpAfterMaxChange, levelEditWrite } from '../../../../utils/levelUp';
import { calcHp } from '../../../../utils/pokemonUtils';

interface EditPokemonModalProps {
  pokemon: PokemonInstance;
  trainer?: Trainer;
  timeOfDay?: string;
  weather?: string;
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string, updates: Partial<PokemonInstance>, consumedItems?: Record<string, number>) => void;
  isPlayerView?: boolean;
  /** Creates a new Pokémon in this trainer's party (the DM's Trainer Manager): Shedinja from a Nincada evolving. */
  onAddPokemon?: (record: Record<string, any>) => Promise<void> | void;
}

const EditPokemonModal: React.FC<EditPokemonModalProps> = ({ 
  pokemon, 
  trainer, 
  timeOfDay = 'day', 
  weather = 'clear', 
  isOpen, 
  onClose, 
  onSave, 
  isPlayerView = false,
  onAddPokemon
}) => {
  const [activeTab, setActiveTab] = useState<'INFO' | 'STATS' | 'MOVES'>('INFO');

  // Editable States
  const [nickname, setNickname] = useState(pokemon.nickname || pokemon.name);
  const [level, setLevel] = useState(pokemon.level);
  const [currentHp, setCurrentHp] = useState(pokemon.current_hp);
  const [friendship, setFriendship] = useState(pokemon.friendship ?? 70);
  const [gender, setGender] = useState<string>(pokemon.gender || 'Genderless');
  const [isShiny, setIsShiny] = useState(pokemon.is_shiny || false);
  const [heldItem, setHeldItem] = useState(pokemon.held_item_id || '');
  const [abilityId, setAbilityId] = useState(pokemon.ability_id || '');
  // PokéAPI natures are stored lowercase; the editor works in the table's spelling ('Bold') so its select and lookups match
  const [nature, setNature] = useState(displayName(pokemon.nature || 'Hardy'));
  // A mint's nature: stats follow it, the nature stays (Bulbapedia "Mint"; OUTSIDE.md 1.4)
  const [statNature, setStatNature] = useState(pokemon.stat_nature ? displayName(pokemon.stat_nature) : '');
  const effectiveNature = statNature || nature;
  const [pokeball, setPokeball] = useState(pokemon.pokeball || 'poke-ball');

  const primaryStatus = (pokemon.status_conditions?.length > 0 ? pokemon.status_conditions[0].type : 'None');
  const [status, setStatus] = useState<string>(primaryStatus);

  const [allItemsList, setAllItemsList] = useState<string[]>([]);
  useEffect(() => {
    if (isOpen) {
      fetchItemList(2000, pokemon.campaign_id)
        .then(list => setAllItemsList(list))
        .catch(err => console.error("Failed to fetch item list", err));
    }
  }, [isOpen, pokemon.campaign_id]);

  const [moveset, setMoveset] = useState<string[]>([
    pokemon.moveset[0] || '',
    pokemon.moveset[1] || '',
    pokemon.moveset[2] || '',
    pokemon.moveset[3] || '',
  ]);

  const [learnedMoves, setLearnedMoves] = useState<string[]>(pokemon.learned_moves || []);
  const [selectingMoveSlot, setSelectingMoveSlot] = useState<number | null>(null);
  const [learnerTab, setLearnerTab] = useState<'LEVEL' | 'TMS' | 'EGG' | 'REMEMBER'>('LEVEL');

  const [learnset, setLearnset] = useState<{
    levelUp: { level: number; name: string }[];
    machine: string[];
    egg: string[];
    tutor: string[];
  }>({ levelUp: [], machine: [], egg: [], tutor: [] });
  const [isFetchingLearnset, setIsFetchingLearnset] = useState(false);

  // Derived / Read-only States
  const [abilityDesc, setAbilityDesc] = useState('');
  const [moveDetails, setMoveDetails] = useState<any[]>([null, null, null, null]);
  const [showBaseStats, setShowBaseStats] = useState(false);
  const [consumedItems, setConsumedItems] = useState<Record<string, number>>({});

  const [genderOptions, setGenderOptions] = useState<string[]>(['Male', 'Female', 'Genderless']);

  // The campaign's bans: banned moves can't be learned, banned items not equipped, banned species not evolved into
  const { data: campaign } = useFirebaseSync<any>('campaigns', pokemon.campaign_id || '');
  const blacklist = campaign?.blacklist || {};
  const [evolutionOptions, setEvolutionOptions] = useState<any[]>([]);
  const [canEvolve, setCanEvolve] = useState(false);
  const [isEvolutionWizardOpen, setIsEvolutionWizardOpen] = useState(false);
  // Item ids in the bag: an evolution item there makes its evolution available, and is used up when it evolves
  const bagIds = Object.entries(trainer?.inventory || {}).filter(([, v]) => Number((v as any)?.quantity) > 0).map(([k, v]) => (v as any)?.id || k);

  const { currentStats, maxHp } = usePokemonStats({
    baseStats: pokemon.base_stats,
    level,
    nature: effectiveNature
  });

  useEffect(() => {
    fetchEvolutionOptions(pokemon.species_id, pokemon.campaign_id).then(opts => {
      setEvolutionOptions(opts);
    });
  }, [pokemon.species_id, pokemon.campaign_id]);

  useEffect(() => {
    if (evolutionOptions.length === 0) {
      setCanEvolve(false);
      return;
    }

    // The same requirement check as the Evolve wizard (utils/evolutionRules.ts): an option whose path has no unmet
    // requirement (ones the DM confirms, such as a trade, still count as possible)
    const ctx = { pokemon: { ...pokemon, level, held_item_id: heldItem, friendship, moveset, learned_moves: learnedMoves, gender }, timeOfDay, weather, bag: bagIds };
    const anyValid = evolutionOptions.some(opt => (opt.conditions || []).some((conditions: any[]) => evaluatePath({ conditions }, ctx).possible));
    setCanEvolve(anyValid);
  }, [evolutionOptions, level, heldItem, friendship, moveset, learnedMoves, gender, timeOfDay, weather, pokemon.used_items, bagIds.join(',')]);

  // Inventories
  const inventoryItems = Object.values(trainer?.inventory || {});
  // Items with bag rules (on_bag_use, the same as in battle); the profile offers each where it would do something
  const bagUsable = inventoryItems.filter(i => isBagItem(i.id) && i.quantity > 0);
  const statusCures = bagUsable;
  const hpHealers = bagUsable;
  const tmMoves = inventoryItems.filter(i => ['tm', 'tr', 'hm'].includes(i.category));
  const mintItems = inventoryItems.filter(i => i.category === 'nature-mints' || /-mint$/.test(String(i.id)));
  const availableMovesFromTMs = tmMoves.map(i => {
    const parts = i.id.split('-');
    return parts.slice(1).join('-');
  });
  const allItems = inventoryItems.map(i => i.id).filter(id => !banOf(blacklist, 'items', id).teamBlocked);

  useEffect(() => {
    fetchSpeciesData(pokemon.species_id).then(data => {
      if (!data) return;
      if (data.gender_rate === -1) {
        setGenderOptions(['Genderless']);
        if (gender !== 'Genderless') setGender('Genderless');
      } else if (data.gender_rate === 0) {
        setGenderOptions(['Male']);
        if (gender !== 'Male') setGender('Male');
      } else if (data.gender_rate === 8) {
        setGenderOptions(['Female']);
        if (gender !== 'Female') setGender('Female');
      } else {
        setGenderOptions(['Male', 'Female']);
        if (gender === 'Genderless') setGender('Male');
      }
    });
  }, [pokemon.species_id]);

  useEffect(() => {
    if (abilityId) {
      fetchAbilityData(abilityId, pokemon.campaign_id).then(data => setAbilityDesc(data.effect_text)).catch(() => setAbilityDesc(''));
    } else {
      setAbilityDesc('');
    }
  }, [abilityId, pokemon.campaign_id]);

  useEffect(() => {
    const fetchMoves = async () => {
      const details = await Promise.all(
        moveset.map(async (m) => {
          if (!m) return null;
          try {
            return await fetchMoveData(m, pokemon.campaign_id);
          } catch {
            return null;
          }
        })
      );
      setMoveDetails(details);
    };
    fetchMoves();
  }, [moveset, pokemon.campaign_id]);

  useEffect(() => {
    setIsFetchingLearnset(true);
    fetchPokemonLearnset(pokemon.species_id || pokemon.name, pokemon.campaign_id).then((data: any) => {
      setLearnset(data);
      setIsFetchingLearnset(false);
    });
  }, [pokemon.species_id, pokemon.name, pokemon.campaign_id]);

  const prevLevelRef = useRef(pokemon.level);
  useEffect(() => {
    if (level !== prevLevelRef.current) {
      // Current HP moves by the same amount as max HP (utils/levelUp.ts hpAfterMaxChange, shared with Rare Candy and evolution)
      setCurrentHp(hpAfterMaxChange(currentHp, calcHp(pokemon.base_stats.hp, prevLevelRef.current), maxHp));
      prevLevelRef.current = level;
    }
  }, [level, currentHp, pokemon.base_stats.hp, maxHp]);

  if (!isOpen) return null;

  // Items used up or handed back by this edit, plus the held item swap (the old one goes back to the bag)
  const editConsumedItems = () => {
    const finalConsumedItems = { ...consumedItems };
    const oldItem = pokemon.held_item_id;
    const newItem = heldItem;
    if (oldItem !== newItem) {
      if (oldItem) finalConsumedItems[oldItem] = (finalConsumedItems[oldItem] || 0) - 1;
      if (newItem) finalConsumedItems[newItem] = (finalConsumedItems[newItem] || 0) + 1;
    }
    return finalConsumedItems;
  };

  const handleSave = async () => {
    const finalConsumedItems = editConsumedItems();
    // A level change is a level-up (levelUpWrite: the moves wait for the level-up dialog) or, lowering, a recalculation
    // (utils/levelUp.ts levelEditWrite). This editor's own HP stays: it already moved by the max HP change.
    let levelled: Partial<PokemonInstance> = {};
    if (level !== pokemon.level) {
      const moves = level > pokemon.level && !learnset.levelUp.length
        ? ((await fetchPokemonLearnset(pokemon.species_id || pokemon.name, pokemon.campaign_id).catch(() => null)) as any)?.levelUp || []
        : learnset.levelUp;
      const { current_hp: _hp, max_hp: _max, ...rest } = levelEditWrite({ ...pokemon, friendship }, level, moves) || {};
      levelled = rest;
    }

    onSave(pokemon.id, {
      nickname,
      level,
      friendship,
      gender: gender as any,
      is_shiny: isShiny,
      held_item_id: heldItem || null,
      ability_id: abilityId,
      nature,
      ...(statNature || pokemon.stat_nature ? { stat_nature: statNature ? statNature.toLowerCase() : null } : {}),
      status_conditions: status !== 'None' ? [{ type: status as any, turns_active: 0 }] : [],
      moveset: moveset.filter(m => m.trim() !== ''),
      learned_moves: Array.from(new Set([...learnedMoves, ...moveset.filter(m => m.trim() !== '')])),
      current_hp: Math.min(currentHp, maxHp),
      max_hp: maxHp,
      pokeball,
      ...levelled,
    }, finalConsumedItems);
    onClose();
  };

  const handleLearnMove = (moveName: string, consumedItemKey?: string) => {
    if (selectingMoveSlot === null) return;
    const newMoves = [...moveset];
    newMoves[selectingMoveSlot] = moveName;
    setMoveset(newMoves);
    setSelectingMoveSlot(null);
    if (!learnedMoves.includes(moveName)) {
      setLearnedMoves([...learnedMoves, moveName]);
    }
    if (consumedItemKey) {
      setConsumedItems(prev => ({ ...prev, [consumedItemKey]: (prev[consumedItemKey] || 0) + 1 }));
    }
  };

  const handleEvolve = async (evolvedData: Partial<PokemonInstance>, extras: EvolveExtras = {}) => {
    const isCustomNickname = nickname && nickname.toLowerCase() !== pokemon.name.toLowerCase();

    onSave(pokemon.id, {
      ...evolvedData,
      nickname: isCustomNickname ? nickname : evolvedData.name,
      level,
      gender: gender as any,
      is_shiny: isShiny,
      // An evolution that needed a held item uses it up (evolvedData.held_item_id null)
      held_item_id: 'held_item_id' in evolvedData ? evolvedData.held_item_id ?? null : heldItem || null,
      nature,
      ...(statNature || pokemon.stat_nature ? { stat_nature: statNature ? statNature.toLowerCase() : null } : {}),
      status_conditions: status !== 'None' ? [{ type: status as any, turns_active: 0 }] : [],
      // The moves learned on evolving (the wizard's offer) on top of this edit's moves
      moveset: (evolvedData.moveset ?? moveset).filter((m): m is string => !!m && m.trim() !== ''),
      learned_moves: Array.from(new Set([...(evolvedData.learned_moves ?? learnedMoves), ...moveset.filter(m => m.trim() !== '')])),
    }, mergeCounts(editConsumedItems(), extras.consumedItems));
    for (const record of extras.newPokemon || []) await onAddPokemon?.(record);
    onClose();
  };

  return (
    <>
      <EvolutionWizardModal
        pokemon={{ ...pokemon, level, current_hp: currentHp, max_hp: maxHp, friendship, held_item_id: heldItem || null, moveset, learned_moves: learnedMoves }}
        timeOfDay={timeOfDay}
        weather={weather}
        isOpen={isEvolutionWizardOpen}
        onClose={() => setIsEvolutionWizardOpen(false)}
        isDM={!isPlayerView}
        isBanned={(id: string) => banOf(blacklist, 'pokemon', id).teamBlocked}
        onEvolve={handleEvolve}
        gender={gender as 'Male' | 'Female' | 'Genderless'}
        isShiny={isShiny}
        trainer={trainer}
        canAddPokemon={!isPlayerView && !!onAddPokemon}
      />
      <Modal isOpen={isOpen} onClose={onClose} hideCloseButton={true} maxWidth="5xl">
        <div className="flex flex-col md:flex-row overflow-hidden w-full h-full md:h-[80vh] bg-[var(--bg-panel)]">
          
          <EditPokemonProfile
            pokemon={pokemon}
            isPlayerView={isPlayerView}
            canEvolve={canEvolve}
            setIsEvolutionWizardOpen={setIsEvolutionWizardOpen}
            onClose={onClose}
            nickname={nickname}
            setNickname={setNickname}
            level={level}
            setLevel={setLevel}
            friendship={friendship}
            setFriendship={setFriendship}
            gender={gender as 'Male' | 'Female' | 'Genderless'}
            setGender={setGender as (g: 'Male' | 'Female' | 'Genderless') => void}
            genderOptions={genderOptions}
            isShiny={isShiny}
            setIsShiny={setIsShiny}
            pokeball={pokeball}
            setPokeball={setPokeball}
            status={status}
            setStatus={setStatus}
            heldItem={heldItem}
            setHeldItem={setHeldItem}
            currentHp={currentHp}
            setCurrentHp={setCurrentHp}
            currentStats={currentStats}
            hpHealers={hpHealers}
            statusCures={statusCures}
            allItems={allItems}
            allItemsList={allItemsList}
            consumedItems={consumedItems}
            setConsumedItems={setConsumedItems}
          />

          {/* RIGHT PANEL: TABS */}
          <div className="w-full md:w-2/3 flex flex-col bg-[var(--bg-panel)] min-w-0">
            <Tabs
              aria-label="Summary sections"
              className="px-2 sm:px-4 bg-[var(--bg-panel)] sticky top-0 z-10 [&>button]:flex-1 sm:[&>button]:flex-none"
              value={activeTab}
              onChange={setActiveTab}
              items={[
                { value: 'INFO', label: 'Info' },
                { value: 'STATS', label: 'Stats' },
                { value: 'MOVES', label: 'Moves' },
              ]}
            />

            <div className="flex-grow p-4 sm:p-5 md:overflow-y-auto custom-scrollbar">
              {activeTab === 'INFO' && (
                <PokemonInfoTab
                  pokemon={pokemon}
                  isPlayerView={isPlayerView}
                  nature={nature}
                  setNature={setNature}
                  statNature={statNature}
                  setStatNature={setStatNature}
                  mintItems={mintItems}
                  abilityId={abilityId}
                  setAbilityId={setAbilityId}
                  abilityDesc={abilityDesc}
                  setConsumedItems={setConsumedItems}
                />
              )}

              {activeTab === 'STATS' && (
                <PokemonStatsTab
                  level={level}
                  nature={effectiveNature}
                  baseStats={pokemon.base_stats}
                  showBaseStats={showBaseStats}
                  setShowBaseStats={setShowBaseStats}
                />
              )}

              {activeTab === 'MOVES' && (
                <PokemonMovesTab
                  moveset={moveset}
                  setMoveset={setMoveset}
                  moveDetails={moveDetails}
                  selectingMoveSlot={selectingMoveSlot}
                  setSelectingMoveSlot={setSelectingMoveSlot}
                  learnerTab={learnerTab}
                  setLearnerTab={setLearnerTab}
                  isFetchingLearnset={isFetchingLearnset}
                  learnset={learnset}
                  level={level}
                  handleLearnMove={handleLearnMove}
                  availableMovesFromTMs={availableMovesFromTMs}
                  tmMoves={tmMoves as any}
                  isPlayerView={isPlayerView}
                  learnedMoves={learnedMoves}
                  isBanned={(id) => banOf(blacklist, 'moves', id).teamBlocked}
                />
              )}
            </div>

            <div className="p-3 sm:p-4 bg-[var(--bg-panel)] border-t border-[var(--border-subtle)] flex justify-end gap-2 shrink-0">
              <Button variant="action" onClick={onClose}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleSave}>
                <Save size={18} />
                Save
              </Button>
            </div>
          </div>

        </div>
      </Modal>
    </>
  );
};

export default EditPokemonModal;