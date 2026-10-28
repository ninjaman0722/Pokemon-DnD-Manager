import React, { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Users, SlidersHorizontal, Swords, Store, TrendingUp } from 'lucide-react';
import { createPokemon, deletePokemon, updateCampaign, updatePokemon, updateTrainer } from '../firebase/db';
import type { Campaign, PokemonInstance } from '../schema';
import AddPokemonModal from '../components/organisms/modals/AddPokemonModal';
import EditPokemonModal from '../components/organisms/modals/EditPokemonModal';
import { LevelUpHost } from '../components/organisms/modals/LevelUpDialog';
import { PCBoxGrid } from '../components/organisms/PCBoxGrid';
import { InventoryGrid } from '../components/organisms/InventoryGrid';

import { PokemonDetailPanel } from '../components/organisms/PokemonDetailPanel';

import { fetchItemData } from '../utils/pokeApi/items';
import { applyInventoryDelta } from '../utils/inventory';
import { applyPokemonItemEffect, calculateGiveItemUpdates } from '../utils/pokemonUtils';
import { giveItemBlocked, itemUseGuards } from '../utils/itemUse';

import { TrainerListSidebar } from '../components/organisms/TrainerListSidebar';
import { TrainerProfileHeader } from '../components/organisms/TrainerProfileHeader';
import { TrainerPartyRoster } from '../components/organisms/TrainerPartyRoster';
import { AbilityScoresCard } from '../components/organisms/AbilityScoresCard';
import { abilityScoreMethodOf } from '../utils/abilityScores';
import { Sprite } from '../components/atoms/PokemonSprite';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { PageHeader } from '../components/molecules/PageHeader';
import { Button } from '../components/atoms/Button';
import { Modal } from '../components/atoms/Modal';
import { Select } from '../components/atoms/Select';
import { movePokemonSlot } from '../utils/movePokemonSlot';
import { pokemonName } from '../utils/slug';
import type { PCBox } from '../schema';
import { showAlert, showConfirm } from '../store/zustand/useDialogStore';
import { RestPanel } from '../components/organisms/RestPanel';
import { LevelsPanel } from '../components/organisms/LevelsPanel';
import { usePokemonSlotMove } from '../hooks/usePokemonSlotMove';
import { useTrainerManager } from '../hooks/useTrainerManager';
import { useHomebrewSync } from '../hooks/useHomebrewSync';
import { useDragStore } from '../store/zustand/useDragStore';
import { useBagWriter } from '../hooks/useBagWriter';
import { MoneyControl } from '../components/organisms/MoneyControl';
import { BagLogPanel } from '../components/organisms/BagLogPanel';
import { PendingBagRequests } from '../components/organisms/PendingBagRequests';
import { ShopManager } from '../components/organisms/ShopManager';

/**
 * Tap-to-move: the picked-up sprite follows the pointer, centred on it. During a native drag the browser draws
 * the sprite itself (setSlotDragImage), so this hides. It used to sit at its static layout position with the
 * sprite's corner at the cursor offset from there, so it floated cells away from the pointer.
 */
const DragOverlay = ({ pokemonInstances }: { pokemonInstances: PokemonInstance[] }) => {
  const heldPokemon = useDragStore((state) => state.heldPokemon);
  const mousePos = useDragStore((state) => state.mousePos);
  const setMousePos = useDragStore((state) => state.setMousePos);
  const [nativeDrag, setNativeDrag] = useState(false);

  React.useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (heldPokemon && (e.clientX || e.clientY)) {
        setMousePos({ x: e.clientX, y: e.clientY });
      }
    };
    const start = () => setNativeDrag(true);
    const end = () => setNativeDrag(false);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('dragstart', start);
    window.addEventListener('dragend', end);
    window.addEventListener('drop', end);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('dragstart', start);
      window.removeEventListener('dragend', end);
      window.removeEventListener('drop', end);
    };
  }, [heldPokemon, setMousePos]);

  if (!heldPokemon || nativeDrag) return null;
  const heldPokemonData = pokemonInstances.find(p => p.id === heldPokemon.pokemonId);
  if (!heldPokemonData) return null;

  return (
    <div
      data-testid="drag-overlay"
      className="fixed top-0 left-0 pointer-events-none z-[100] max-lg:hidden"
      style={{ transform: `translate(${mousePos.x}px, ${mousePos.y}px) translate(-50%, -50%)` }}
    >
      <Sprite
        url={heldPokemonData.sprite_url}
        name={heldPokemonData.name}
        isShiny={heldPokemonData.is_shiny}
        gender={heldPokemonData.gender as any}
        isFainted={heldPokemonData.current_hp === 0}
        sprites={heldPokemonData.sprites}
        slot="tile"
      />
    </div>
  );
};

const TrainerManager: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId') || '';
  const heldPokemon = useDragStore((state) => state.heldPokemon);
  const setHeldPokemon = useDragStore((state) => state.setHeldPokemon);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isLevelsOpen, setIsLevelsOpen] = useState(false);
  const [isShopOpen, setIsShopOpen] = useState(false);

  const {
    campaign,
    pokemonInstances,
    trainers,
    displayCategories,
    catsLoading,
    trainersLoading,

    selectedTrainerId,
    setSelectedTrainerId,
    selectedTrainer,
    trainerParty,

    rosterView,
    setRosterView,
    expandedCategories,
    toggleCategory,

    isEditingProfile,
    setIsEditingProfile,
    editForm,
    setEditForm,
    handleSaveProfile,

    isAddModalOpen,
    setIsAddModalOpen,
    editingPokemonId,
    setEditingPokemonId,

    timeOfDay,
    setTimeOfDay,
    weather,
    setWeather,
    availableWeatherOptions,
    DEFAULT_TIME_OPTIONS,

    handleNewCategory,
    handleDeleteCategory,
    handleNewTrainer,
    handleDeleteTrainer
  } = useTrainerManager(campaignId);
  // The campaign's homebrew in the engine registries: its balls in the Poké Ball pickers (UI_AUDIT #6)
  useHomebrewSync(campaignId || undefined);
  // Every money/bag change is logged (campaigns/{id}/bag_log; TARGET Decisions 11, 19)
  const bag = useBagWriter(campaign, campaignId);
  const trainerNames = React.useMemo(() => Object.fromEntries(trainers.map(t => [t.id, t.name])), [trainers]);



  React.useEffect(() => {
    setIsEditingProfile(false);
    if (selectedTrainer) {
      setEditForm({ name: selectedTrainer.name, role: selectedTrainer.role, money: selectedTrainer.money || 0, user_id: selectedTrainer.user_id || '' });
    }
  }, [selectedTrainerId, selectedTrainer]);

  const handleAddPokemon = async (pokemon: PokemonInstance) => {
    if (!selectedTrainer || !campaignId) return;
    const newPokemon = {
      ...pokemon,
      owner_id: selectedTrainer.id,
      campaign_id: campaignId,
      original_trainer: selectedTrainer.name
    };
    const pokemonId = await createPokemon(newPokemon);
    if (pokemonId) {
      await updateTrainer(selectedTrainer.id, {
        active_party: [...(selectedTrainer.active_party || []), pokemonId]
      });
    }
  };

  const handleRemovePokemon = async (pokemonId: string) => {
    if (!selectedTrainer) return;
    if (!await showConfirm("Release this Pokémon?", { title: "Release Pokémon", isDangerous: true })) return;
    await deletePokemon(pokemonId);
    await updateTrainer(selectedTrainer.id, {
      active_party: selectedTrainer.active_party.filter(id => id !== pokemonId)
    });
  };

  // A Pokémon an evolution creates (Shedinja): the record is complete (owner, OT, ball), it joins its owner's party.
  // The level-up dialog evolves any trainer's Pokémon, so the owner is the record's, not the trainer selected here.
  const handleAddEvolvedPokemon = async (record: Record<string, any>) => {
    const owner = trainers.find(t => t.id === record.owner_id) || selectedTrainer;
    if (!owner) return;
    const pokemonId = await createPokemon(record as Omit<PokemonInstance, 'id'>);
    if (pokemonId) await updateTrainer(owner.id, { active_party: [...(owner.active_party || []).filter(Boolean), pokemonId] });
  };

  const handleSavePokemonEdit = async (id: string, updates: Partial<PokemonInstance>, consumedItems?: Record<string, number>) => {
    await updatePokemon(id, updates);

    if (consumedItems && selectedTrainer && Object.keys(consumedItems).length > 0) {
      const newInventory = await applyInventoryDelta(selectedTrainer.inventory, consumedItems, campaignId);
      await bag.write(selectedTrainer, { inventory: newInventory }, 'use', 'use');
    }
  };

  // The level-up dialog's writes: the Pokémon, and the owner's bag items an evolution used (any trainer's Pokémon)
  const handleLevelUpSave = async (id: string, updates: Partial<PokemonInstance>, consumedItems?: Record<string, number>) => {
    await updatePokemon(id, updates);
    const owner = trainers.find(t => t.id === (pokemonInstances.find(p => p.id === id) as any)?.owner_id);
    if (consumedItems && owner && Object.keys(consumedItems).length > 0) {
      await bag.write(owner, { inventory: await applyInventoryDelta(owner.inventory, consumedItems, campaignId) }, 'use', 'use');
    }
  };

  const handleUpdateInventory = async (newInventory: Record<string, any>) => {
    if (!selectedTrainer) return;
    await bag.write(selectedTrainer, { inventory: newInventory });
  };

  const handleInventoryUseItem = async (pokemonId: string, itemKey: string, item: any, move?: string) => {
    if (!selectedTrainer) return;

    const targetPokemon = trainerParty.find(p => p.id === pokemonId);
    if (!targetPokemon) return;

    const guards = await itemUseGuards(targetPokemon, item, (campaign as any)?.blacklist, campaignId);
    const result = applyPokemonItemEffect(targetPokemon, selectedTrainer.inventory || {}, itemKey, item, move, guards);
    if (result.error) {
      showAlert(result.error.message, result.error.title);
      return;
    }

    if (result.infoMessage) {
      showAlert(result.infoMessage, 'Item used');
    }

    if (result.pokemonUpdates) {
      await updatePokemon(targetPokemon.id, result.pokemonUpdates);
    }

    if (result.inventoryUpdates) {
      await bag.write(selectedTrainer, { inventory: result.inventoryUpdates }, 'use', 'use');
    }
  };

  const handleGiveItem = async (pokemonId: string, itemKey: string) => {
    if (!selectedTrainer) return;

    const targetPokemon = trainerParty.find(p => p.id === pokemonId);
    if (!targetPokemon) return;
    const blocked = giveItemBlocked(itemKey, (campaign as any)?.blacklist);
    if (blocked) { showAlert(blocked, 'Banned'); return; }

    const oldItemKey = targetPokemon.held_item_id;
    let fallbackItemData: any = null;
    if (oldItemKey && !(selectedTrainer.inventory || {})[oldItemKey]) {
      try {
        fallbackItemData = await fetchItemData(oldItemKey, campaignId);
      } catch (e) {
        console.error("Could not fetch old item data", e);
      }
    }

    const updates = calculateGiveItemUpdates(targetPokemon, selectedTrainer.inventory || {}, itemKey, fallbackItemData);
    await updatePokemon(pokemonId, updates.pokemonUpdates);
    await bag.write(selectedTrainer, { inventory: updates.inventoryUpdates }, 'use', 'use');
  };

  const handleSlotClick = usePokemonSlotMove(selectedTrainer, pokemonInstances, (updates) => updateTrainer(selectedTrainer!.id, updates));

  const editingPokemon = editingPokemonId ? pokemonInstances.find(p => p.id === editingPokemonId) : null;
  const [hoveredItem, setHoveredItem] = useState<any | null>(null);

  // The summary shows the selected party Pokémon, defaulting to the first one (no hover needed: works on touch).
  const [selectedPokemonId, setSelectedPokemonId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const orderedParty = (selectedTrainer?.active_party || [])
    .map(id => trainerParty.find(p => p.id === id))
    .filter((p): p is PokemonInstance => !!p);
  const selectedPokemon = orderedParty.find(p => p.id === selectedPokemonId) || orderedParty[0] || null;
  const heldData = heldPokemon ? pokemonInstances.find(p => p.id === heldPokemon.pokemonId) : null;

  // Pick the first trainer when the page opens, so the panels are never empty.
  React.useEffect(() => {
    if (!selectedTrainerId && trainers.length > 0) setSelectedTrainerId(trainers[0].id);
  }, [selectedTrainerId, trainers, setSelectedTrainerId]);

  const selectPokemon = (id: string) => {
    setSelectedPokemonId(id);
    setSheetOpen(true);
  };

  const partyIndexOf = (id: string) => (selectedTrainer?.active_party || []).indexOf(id);

  const handleMoveToPc = async (pokemonId: string) => {
    if (!selectedTrainer) return;
    const from = partyIndexOf(pokemonId);
    if (from < 0) return;
    const boxes: PCBox[] = selectedTrainer.pc_boxes?.length ? selectedTrainer.pc_boxes : [{ boxID: 'default', boxName: 'Box 1', pokemon: Array(30).fill(null) }];
    for (const box of boxes) {
      const index = Array.from({ length: 30 }).findIndex((_, i) => !box.pokemon[i]);
      if (index < 0) continue;
      const updates = movePokemonSlot({ ...selectedTrainer, pc_boxes: boxes }, { type: 'ROSTER', index: from }, { type: 'BOX', boxId: box.boxID, index });
      if (updates) {
        await updateTrainer(selectedTrainer.id, updates);
        setSheetOpen(false);
      }
      return;
    }
    showAlert('Every PC box is full.', 'PC Full');
  };

  const handleReorder = (pokemonId: string) => {
    const from = partyIndexOf(pokemonId);
    if (from < 0) return;
    setSheetOpen(false);
    handleSlotClick({ type: 'ROSTER', index: from });
  };

  return (
    <div
      className="p-4 sm:p-6 max-w-[120rem] mx-auto min-h-[100dvh]"
      onClick={() => {
        if (heldPokemon) setHeldPokemon(null);
      }}
    >
      <DragOverlay pokemonInstances={pokemonInstances} />

      <AddPokemonModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleAddPokemon}
        availableSlots={6 - trainerParty.length}
        campaignId={campaignId}
        isWild={false}
      />
      {editingPokemon && (
        <EditPokemonModal
          pokemon={editingPokemon}
          trainer={selectedTrainer}
          timeOfDay={timeOfDay}
          weather={weather}
          isOpen={true}
          onClose={() => setEditingPokemonId(null)}
          onSave={handleSavePokemonEdit}
          onAddPokemon={handleAddEvolvedPokemon}
        />
      )}
      <LevelUpHost pokemon={pokemonInstances} trainers={trainers} isDM={true} timeOfDay={timeOfDay} weather={weather}
        onSave={handleLevelUpSave} onAddPokemon={handleAddEvolvedPokemon} />
      <PageHeader
        title="Trainer Manager"
        description={campaign?.name || 'Players, NPCs, their parties, PC boxes and bags.'}
        actions={<div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 max-sm:w-full">
          <Select
            aria-label="Time of day"
            value={timeOfDay}
            onChange={(e) => setTimeOfDay(e.target.value)}
            fullWidth={false}
            className="sm:min-w-36"
            startAdornment={<Typography component="span" className="pl-3 text-label uppercase text-[var(--text-subtle)]">Time</Typography>}
          >
            {DEFAULT_TIME_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </Select>
          <Select
            aria-label="Weather"
            value={weather}
            onChange={(e) => setWeather(e.target.value)}
            fullWidth={false}
            className="sm:min-w-44"
            startAdornment={<Typography component="span" className="pl-3 text-label uppercase text-[var(--text-subtle)]">Weather</Typography>}
          >
            {availableWeatherOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </Select>
          <Typography component="span" className="max-sm:hidden w-px h-8 bg-[var(--border-subtle)] mx-1" aria-hidden="true" />
          <Button variant="action" onClick={() => setIsShopOpen(true)}>
            <Store size={16} className="max-sm:hidden" /> Shops
          </Button>
          <Button variant="action" onClick={() => setIsSettingsOpen(true)}>
            <SlidersHorizontal size={16} className="max-sm:hidden" /> Rest
          </Button>
          <Button variant="action" onClick={() => setIsLevelsOpen(true)}>
            <TrendingUp size={16} className="max-sm:hidden" /> Levels
          </Button>
          <Button variant="primary" onClick={() => navigate(`/dm/setup/${campaign?.id || 'demo'}`)}>
            <Swords size={16} className="max-sm:hidden" /> Start Encounter
          </Button>
        </div>}
      />

      <PendingBagRequests campaignId={campaignId} trainerNames={trainerNames} onReview={(id) => { setSelectedTrainerId(id); setRosterView('BAG'); }} />

      <div className="grid grid-cols-1 lg:grid-cols-[16rem_minmax(0,1fr)_22rem] gap-4 lg:gap-6 items-start">
        <TrainerListSidebar
          categories={displayCategories}
          trainers={trainers}
          pokemon={pokemonInstances}
          loading={catsLoading || trainersLoading}
          selectedTrainerId={selectedTrainerId}
          setSelectedTrainerId={setSelectedTrainerId}
          expandedCategories={expandedCategories}
          toggleCategory={toggleCategory}
          handleDeleteCategory={handleDeleteCategory}
          handleDeleteTrainer={handleDeleteTrainer}
          handleNewTrainer={handleNewTrainer}
          handleNewCategory={handleNewCategory}
        />

        <div className="min-w-0">
          {selectedTrainer ? (
            <Card variant="panel" padding="none" className="flex flex-col">
              <TrainerProfileHeader
                selectedTrainer={selectedTrainer}
                isEditingProfile={isEditingProfile}
                setIsEditingProfile={setIsEditingProfile}
                editForm={editForm as any}
                setEditForm={setEditForm as any}
                handleSaveProfile={handleSaveProfile}
                rosterView={rosterView}
                setRosterView={setRosterView}
                playerIds={campaign?.player_ids || []}
                onKeepDamageChange={(keep) => updateTrainer(selectedTrainer.id, { keep_damage_after_battle: keep })}
              />

              <div className="p-4 sm:p-5">
                {heldData && (
                  <div role="status" className="mb-3 flex items-center justify-between gap-2 rounded-control border border-[var(--color-primary)] bg-[var(--bg-raised)] px-3 min-h-11 text-meta text-[var(--text-core)]">
                    <Typography component="span">Moving {pokemonName(heldData)}: tap a slot to place it.</Typography>
                    <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setHeldPokemon(null); }}>Cancel</Button>
                  </div>
                )}

                {rosterView === 'ROSTER' && (
                  <AbilityScoresCard
                    key={selectedTrainer.id}
                    className="mb-5"
                    scores={selectedTrainer.ability_scores}
                    method={abilityScoreMethodOf(campaign)}
                    editMode="free"
                    onSave={(ability_scores) => updateTrainer(selectedTrainer.id, { ability_scores })}
                  />
                )}

                {rosterView === 'ROSTER' && (
                  <TrainerPartyRoster
                    trainer={selectedTrainer}
                    trainerParty={trainerParty}
                    onSlotClick={handleSlotClick}
                    onSelectPokemon={selectPokemon}
                    selectedPokemonId={selectedPokemon?.id}
                    onEditPokemon={setEditingPokemonId}
                    onMoveToPc={handleMoveToPc}
                    onAddPokemonClick={() => setIsAddModalOpen(true)}
                  />
                )}

                {rosterView === 'BOX' && (
                  <PCBoxGrid
                    trainer={selectedTrainer}
                    allPokemon={pokemonInstances}
                    onTrainerUpdate={async (updates) => {
                      await updateTrainer(selectedTrainer.id, updates);
                    }}
                  />
                )}

                {rosterView === 'BAG' && (
                  <MoneyControl money={selectedTrainer.money} onChange={(money) => bag.write(selectedTrainer, { money })} />
                )}

                {rosterView === 'BAG' && (
                  <InventoryGrid
                    trainer={selectedTrainer}
                    partyPokemon={trainerParty}
                    onUpdateInventory={handleUpdateInventory}
                    onUseItem={handleInventoryUseItem}
                    onGiveItem={handleGiveItem}
                    onHoverItem={setHoveredItem}
                  />
                )}

                {rosterView === 'BAG' && (
                  <BagLogPanel campaignId={campaignId} trainerId={selectedTrainer.id} trainerNames={trainerNames} settings={bag.settings} actor={bag.actor} isDM={true} />
                )}
              </div>
            </Card>
          ) : (
            <Card variant="dashed" className="flex flex-col items-start gap-2 p-panel">
              <Users size={24} className="text-[var(--text-subtle)]" aria-hidden="true" />
              <Typography component="p" className="text-body text-[var(--text-core)]">No trainer selected. Pick one from the roster, or add a trainer.</Typography>
            </Card>
          )}
        </div>

        {/* Detail panel: a column on desktop, a bottom sheet on phones (opened by tapping a Pokémon). */}
        {sheetOpen && <div className="lg:hidden fixed inset-0 z-[60] bg-black/60" aria-hidden="true" onClick={() => setSheetOpen(false)} />}
        <aside
          className={`lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto custom-scrollbar max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-[70] max-lg:max-h-[85dvh] max-lg:overflow-y-auto max-lg:shadow-overlay ${sheetOpen ? '' : 'max-lg:hidden'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <PokemonDetailPanel
            pokemon={rosterView === 'BAG' && hoveredItem ? null : selectedPokemon}
            item={rosterView === 'BAG' ? hoveredItem : null}
            onEdit={setEditingPokemonId}
            onMoveToPc={handleMoveToPc}
            onReorder={handleReorder}
            onRelease={async (id) => { await handleRemovePokemon(id); setSheetOpen(false); }}
            onClose={sheetOpen ? () => setSheetOpen(false) : undefined}
            emptyText={selectedTrainer ? 'This party is empty. Add a Pokémon to see its summary here.' : 'Pick a trainer to see their party.'}
          />
        </aside>
      </div>

      {isShopOpen && (
        <Modal isOpen={isShopOpen} onClose={() => setIsShopOpen(false)} title="Shops" maxWidth="md">
          <ShopManager campaignId={campaignId} settings={bag.settings} itemEconomics={(campaign as { itemEconomics?: Record<string, { cost?: unknown }> } | null)?.itemEconomics} />
        </Modal>
      )}

      {isLevelsOpen && (
        <Modal isOpen={isLevelsOpen} onClose={() => setIsLevelsOpen(false)} title="Levels">
          <div className="p-2">
            <LevelsPanel
              campaign={campaign as Record<string, any> | null}
              trainers={trainers}
              pokemon={pokemonInstances}
              onUpdate={(id, updates) => updatePokemon(id, updates)}
              onStart={() => setIsLevelsOpen(false)}
              onCampaignUpdate={(updates) => updateCampaign(campaignId, updates as Partial<Campaign>)}
            />
          </div>
        </Modal>
      )}

      {isSettingsOpen && (
        <Modal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          title="Rest"
        >
          <div className="p-2">
            <RestPanel
              trainers={trainers}
              pokemon={pokemonInstances}
              onUpdate={(id, updates) => updatePokemon(id, updates)}
              onStart={() => setIsSettingsOpen(false)}
            />
          </div>
        </Modal>
      )}

    </div>
  );
};

export default TrainerManager;