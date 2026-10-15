import React, { useState, useEffect, useRef } from 'react';
import { Save } from 'lucide-react';
import type { PokemonInstance, Trainer } from '../../../../schema';
import { fetchMoveData } from '../../../../utils/pokeApi/moves';
import { fetchAbilityData, fetchSpeciesData, fetchPokemonLearnset } from '../../../../utils/pokeApi/pokemon';
import { fetchEvolutionOptions } from '../../../../utils/pokeApi/evolution';
import { fetchItemList } from '../../../../utils/pokeApi/items';
import EvolutionWizardModal from '../EvolutionWizardModal';
import { PokemonInfoTab } from '../../PokemonInfoTab';
import { PokemonStatsTab } from '../../PokemonStatsTab';
import { PokemonMovesTab } from '../../PokemonMovesTab';
import { Button } from '../../../atoms/Button';
import { Modal } from '../../../atoms/Modal';
import { EditPokemonProfile } from './EditPokemonProfile';
import { usePokemonStats } from '../../../../hooks/usePokemonStats';

interface EditPokemonModalProps {
  pokemon: PokemonInstance;
  trainer?: Trainer;
  timeOfDay?: string;
  weather?: string;
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string, updates: Partial<PokemonInstance>, consumedItems?: Record<string, number>) => void;
  isPlayerView?: boolean;
}

const EditPokemonModal: React.FC<EditPokemonModalProps> = ({ 
  pokemon, 
  trainer, 
  timeOfDay = 'day', 
  weather = 'clear', 
  isOpen, 
  onClose, 
  onSave, 
  isPlayerView = false 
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
  const [nature, setNature] = useState(pokemon.nature || 'Hardy');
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

  const [evolutionOptions, setEvolutionOptions] = useState<any[]>([]);
  const [canEvolve, setCanEvolve] = useState(false);
  const [isEvolutionWizardOpen, setIsEvolutionWizardOpen] = useState(false);

  const { currentStats, maxHp } = usePokemonStats({
    baseStats: pokemon.base_stats,
    level,
    nature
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

    let anyValid = false;
    for (const opt of evolutionOptions) {
      const evaluatedConditionSets = opt.conditions
        .filter((condSet: any[]) => !condSet.some((c: any) => c.type === 'location' || c.type === 'min_affection'))
        .map((condSet: any[]) => {
          const validSet = condSet.filter((c: any) => c.type !== 'trigger');
          // evaluate
          for (const c of validSet) {
            if (c.type === 'min_level' && level < c.value) return false;
            if (c.type === 'item' && !pokemon.used_items?.includes(c.value.replace(/\s/g, '-'))) return false;
            if (c.type === 'held_item' && heldItem !== c.value.replace(/\s/g, '-')) return false;
            if (c.type === 'min_happiness' && (friendship || 0) < c.value) return false;
            if (c.type === 'known_move' && !moveset.includes(c.value.replace(/\s/g, '-')) && !learnedMoves?.includes(c.value.replace(/\s/g, '-'))) return false;
            if (c.type === 'gender' && gender !== c.value) return false;
            if (c.type === 'time_of_day' && timeOfDay !== c.value) return false;
            if (c.type === 'needs_overworld_rain' && weather !== 'rain') return false;
          }
          return true;
        });

      if (evaluatedConditionSets.some((met: boolean) => met)) {
        anyValid = true;
        break;
      }
    }
    setCanEvolve(anyValid);
  }, [evolutionOptions, level, heldItem, friendship, moveset, learnedMoves, gender, timeOfDay, weather, pokemon.used_items]);

  // Inventories
  const inventoryItems = Object.values(trainer?.inventory || {});
  const statusCures = inventoryItems.filter(i => ['status-cures'].includes(i.category) || i.name.toLowerCase().includes('heal'));
  const hpHealers = inventoryItems.filter(i => ['healing', 'revives'].includes(i.category) && !i.name.toLowerCase().includes('heal'));
  const tmMoves = inventoryItems.filter(i => ['tm', 'tr', 'hm'].includes(i.category));
  const mintItems = inventoryItems.filter(i => i.name.toLowerCase().includes('mint'));
  const availableMovesFromTMs = tmMoves.map(i => {
    const parts = i.id.split('-');
    return parts.slice(1).join('-');
  });
  const allItems = inventoryItems.map(i => i.id);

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
      fetchAbilityData(abilityId).then(data => setAbilityDesc(data.effect_text)).catch(() => setAbilityDesc(''));
    } else {
      setAbilityDesc('');
    }
  }, [abilityId]);

  useEffect(() => {
    const fetchMoves = async () => {
      const details = await Promise.all(
        moveset.map(async (m) => {
          if (!m) return null;
          try {
            return await fetchMoveData(m);
          } catch {
            return null;
          }
        })
      );
      setMoveDetails(details);
    };
    fetchMoves();
  }, [moveset]);

  useEffect(() => {
    setIsFetchingLearnset(true);
    fetchPokemonLearnset(pokemon.name).then((data: any) => {
      setLearnset(data);
      setIsFetchingLearnset(false);
    });
  }, [pokemon.name]);

  const prevLevelRef = useRef(pokemon.level);
  useEffect(() => {
    if (level !== prevLevelRef.current) {
      const oldMax = Math.floor(((2 * pokemon.base_stats.hp + 31) * prevLevelRef.current) / 100) + prevLevelRef.current + 10;
      const newMax = maxHp;

      if (currentHp === oldMax) {
        setCurrentHp(newMax);
      } else {
        const pct = currentHp / oldMax;
        setCurrentHp(Math.round(newMax * pct));
      }
      prevLevelRef.current = level;
    }
  }, [level, currentHp, pokemon.base_stats.hp, maxHp]);

  if (!isOpen) return null;

  const handleSave = () => {
    const finalConsumedItems = { ...consumedItems };
    const oldItem = pokemon.held_item_id?.toLowerCase().replace(/\s/g, '-');
    const newItem = heldItem?.toLowerCase().replace(/\s/g, '-');

    if (oldItem !== newItem) {
      if (oldItem) finalConsumedItems[oldItem] = (finalConsumedItems[oldItem] || 0) - 1;
      if (newItem) finalConsumedItems[newItem] = (finalConsumedItems[newItem] || 0) + 1;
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
      status_conditions: status !== 'None' ? [{ type: status as any, turns_active: 0 }] : [],
      moveset: moveset.filter(m => m.trim() !== ''),
      learned_moves: Array.from(new Set([...learnedMoves, ...moveset.filter(m => m.trim() !== '')])),
      current_hp: Math.min(currentHp, maxHp),
      max_hp: maxHp,
      pokeball,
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

  const handleEvolve = (evolvedData: Partial<PokemonInstance>) => {
    const isCustomNickname = nickname && nickname.toLowerCase() !== pokemon.name.toLowerCase();

    onSave(pokemon.id, {
      ...evolvedData,
      nickname: isCustomNickname ? nickname : evolvedData.name,
      level,
      gender: gender as any,
      is_shiny: isShiny,
      held_item_id: heldItem || null,
      nature,
      status_conditions: status !== 'None' ? [{ type: status as any, turns_active: 0 }] : [],
      moveset: moveset.filter(m => m.trim() !== ''),
      learned_moves: Array.from(new Set([...learnedMoves, ...moveset.filter(m => m.trim() !== '')])),
    }, consumedItems);
    onClose();
  };

  return (
    <>
      <EvolutionWizardModal
        pokemon={pokemon}
        timeOfDay={timeOfDay}
        weather={weather}
        isOpen={isEvolutionWizardOpen}
        onClose={() => setIsEvolutionWizardOpen(false)}
        onEvolve={handleEvolve}
        gender={gender as 'Male' | 'Female' | 'Genderless'}
        isShiny={isShiny}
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
          <div className="w-full md:w-2/3 flex flex-col bg-[var(--bg-surface)]">
            <div className="flex border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] sticky top-0 z-10 shadow-md">
              {['INFO', 'STATS', 'MOVES'].map(tab => (
                <Button
                  key={tab}
                  variant="ghost"
                  onClick={() => setActiveTab(tab as any)}
                  className={`flex-1 py-4 font-bold tracking-widest transition-all duration-200 border-b-2 rounded-none border-t-0 border-x-0 hover:!bg-[var(--bg-surface)]/50 ${activeTab === tab ? '!border-[var(--color-primary)] !text-[var(--text-core)] !bg-[var(--bg-surface)] shadow-inner font-black' : '!border-transparent !bg-transparent !text-[var(--text-subtle)] hover:!text-[var(--text-core)]'}`}
                >
                  {tab}
                </Button>
              ))}
            </div>

            <div className="flex-grow p-4 md:p-6 md:overflow-y-auto custom-scrollbar bg-transparent">
              {activeTab === 'INFO' && (
                <PokemonInfoTab
                  pokemon={pokemon}
                  isPlayerView={isPlayerView}
                  nature={nature}
                  setNature={setNature}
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
                  nature={nature}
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
                />
              )}
            </div>

            <div className="p-4 bg-[var(--bg-panel)] border-t border-[var(--border-subtle)] flex justify-between items-center shrink-0">
              <Button variant="ghost" onClick={onClose} className="px-6 py-3">
                Cancel
              </Button>
              <Button variant="primary" onClick={handleSave} className="px-8 py-3">
                <Save size={20} />
                Save Summary
              </Button>
            </div>
          </div>

        </div>
      </Modal>
    </>
  );
};

export default EditPokemonModal;