import React, { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Users, ArrowLeft } from 'lucide-react';
import { createPokemon, deletePokemon, updatePokemon, updateTrainer } from '../firebase/db';
import type { PokemonInstance } from '../schema';
import AddPokemonModal from '../components/organisms/modals/AddPokemonModal';
import EditPokemonModal from '../components/organisms/modals/EditPokemonModal';
import { PCBoxGrid } from '../components/organisms/PCBoxGrid';
import { InventoryGrid } from '../components/organisms/InventoryGrid';

import { HoverSummarySidebar } from '../components/organisms/HoverSummarySidebar';

import { fetchItemData } from '../utils/pokeApi';
import { applyPokemonItemEffect, calculateGiveItemUpdates } from '../utils/pokemonUtils';

import { TrainerListSidebar } from '../components/organisms/TrainerListSidebar';
import { TrainerProfileHeader } from '../components/organisms/TrainerProfileHeader';
import { TrainerPartyRoster } from '../components/organisms/TrainerPartyRoster';
import { Sprite } from '../components/atoms/PokemonSprite';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { Modal } from '../components/atoms/Modal';
import { ConfirmModal } from '../components/atoms/ConfirmModal';
import { AlertModal } from '../components/atoms/AlertModal';
import { Input } from '../components/atoms/Input';
import { useTrainerManager } from '../hooks/useTrainerManager';
import { useDragStore } from '../store/zustand/useDragStore';

const DragOverlay = ({ pokemonInstances }: { pokemonInstances: PokemonInstance[] }) => {
  const heldPokemon = useDragStore((state) => state.heldPokemon);
  const mousePos = useDragStore((state) => state.mousePos);
  const setMousePos = useDragStore((state) => state.setMousePos);

  React.useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (heldPokemon) {
        setMousePos({ x: e.clientX, y: e.clientY });
      }
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [heldPokemon, setMousePos]);

  if (!heldPokemon) return null;
  const heldPokemonData = pokemonInstances.find(p => p.id === heldPokemon.pokemonId);
  if (!heldPokemonData) return null;

  return (
    <div
      className="fixed pointer-events-none z-[100] transform -translate-x-1/2 -translate-y-1/2 drop-shadow-2xl"
      style={{ '--mouse-x': `${mousePos.x}px`, '--mouse-y': `${mousePos.y}px` } as React.CSSProperties}
    >
      <div className="absolute" style={{ left: 'var(--mouse-x)', top: 'var(--mouse-y)' }}>
        <Sprite
          url={heldPokemonData.sprite_url}
          name={heldPokemonData.name}
          isShiny={heldPokemonData.is_shiny}
          gender={heldPokemonData.gender as any}
          isFainted={heldPokemonData.current_hp === 0}
          sprites={heldPokemonData.sprites}
          size="md"
          className="scale-110"
        />
      </div>
    </div>
  );
};

const TrainerManager: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId') || '';
  const [promptValue, setPromptValue] = useState("");
  const heldPokemon = useDragStore((state) => state.heldPokemon);
  const setHeldPokemon = useDragStore((state) => state.setHeldPokemon);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const handleCenterHealAll = async () => {
    let count = 0;
    for (const p of pokemonInstances) {
      const nextMoves = { ...((p as any).moves_details || {}) };
      for (const moveKey of Object.keys(nextMoves)) {
        if (nextMoves[moveKey]) {
          nextMoves[moveKey].current_pp = nextMoves[moveKey].max_pp || 15;
        }
      }
      const updates = {
        current_hp: p.max_hp || 100,
        status_conditions: [],
        moves_details: nextMoves,
        stat_stages: { hp: 0, attack: 0, defense: 0, "special-attack": 0, "special-defense": 0, speed: 0, accuracy: 0, evasion: 0 }
      };
      await updatePokemon(p.id, updates);
      count++;
    }
    setAlertModal({
      isOpen: true,
      title: "Pokémon Center Heal Complete",
      message: `🏥 Successfully fully healed HP, PP, and status conditions for all ${count} Pokémon in this campaign!`
    });
  };

  const handleLongRestAll = async () => {
    let count = 0;
    for (const p of pokemonInstances) {
      const nextMoves = { ...((p as any).moves_details || {}) };
      for (const moveKey of Object.keys(nextMoves)) {
        if (nextMoves[moveKey]) {
          nextMoves[moveKey].current_pp = nextMoves[moveKey].max_pp || 15;
        }
      }
      const updates = {
        current_hp: p.max_hp || 100,
        status_conditions: [],
        moves_details: nextMoves,
        stat_stages: { hp: 0, attack: 0, defense: 0, "special-attack": 0, "special-defense": 0, speed: 0, accuracy: 0, evasion: 0 }
      };
      await updatePokemon(p.id, updates);
      count++;
    }
    setAlertModal({
      isOpen: true,
      title: "Long Rest Complete",
      message: `🏕️ The party took a Long Rest. All ${count} Pokémon were fully healed and moves PP restored!`
    });
  };

  const handleShortRestAll = async () => {
    let count = 0;
    for (const p of pokemonInstances) {
      const nextMoves = { ...((p as any).moves_details || {}) };
      for (const moveKey of Object.keys(nextMoves)) {
        if (nextMoves[moveKey]) {
          nextMoves[moveKey].current_pp = nextMoves[moveKey].max_pp || 15;
        }
      }
      const healAmt = Math.floor((p.max_hp || 100) * 0.5);
      const updates = {
        current_hp: Math.min(p.max_hp || 100, (p.current_hp || 0) + healAmt),
        moves_details: nextMoves,
        stat_stages: { hp: 0, attack: 0, defense: 0, "special-attack": 0, "special-defense": 0, speed: 0, accuracy: 0, evasion: 0 }
      };
      await updatePokemon(p.id, updates);
      count++;
    }
    setAlertModal({
      isOpen: true,
      title: "Short Rest Complete",
      message: `🔋 The party took a Short Rest. All ${count} Pokémon recovered 50% of their max HP and restored PP for all moves!`
    });
  };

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
    handleDeleteTrainer,
    promptModal,
    setPromptModal,
    confirmModal,
    setConfirmModal,
    alertModal,
    setAlertModal
  } = useTrainerManager(campaignId);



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

  const handleRemovePokemon = async (e: React.MouseEvent, pokemonId: string) => {
    e.stopPropagation();
    if (!selectedTrainer) return;
    setConfirmModal({
      isOpen: true,
      title: "Release Pokémon",
      message: "Release this Pokémon?",
      isDangerous: true,
      onConfirm: async () => {
        await deletePokemon(pokemonId);
        await updateTrainer(selectedTrainer.id, {
          active_party: selectedTrainer.active_party.filter(id => id !== pokemonId)
        });
      }
    });
  };

  const handleSavePokemonEdit = async (id: string, updates: Partial<PokemonInstance>, consumedItems?: Record<string, number>) => {
    await updatePokemon(id, updates);

    if (consumedItems && selectedTrainer && Object.keys(consumedItems).length > 0) {
      const newInventory = structuredClone(selectedTrainer.inventory) || {};
      for (const [itemKey, qty] of Object.entries(consumedItems)) {
        if (qty > 0) {
          if (newInventory[itemKey]) {
            newInventory[itemKey].quantity -= qty;
            if (newInventory[itemKey].quantity <= 0) {
              delete newInventory[itemKey];
            }
          }
        } else if (qty < 0) {
          if (newInventory[itemKey]) {
            newInventory[itemKey].quantity += Math.abs(qty);
          } else {
            try {
              const itemData = await fetchItemData(itemKey);
              newInventory[itemKey] = {
                ...itemData,
                quantity: Math.abs(qty)
              };
            } catch (err) {
              console.error("Failed to restore item", err);
            }
          }
        }
      }
      await updateTrainer(selectedTrainer.id, { inventory: newInventory });
    }
  };

  const handleUpdateInventory = async (newInventory: Record<string, any>) => {
    if (!selectedTrainer) return;
    await updateTrainer(selectedTrainer.id, { inventory: newInventory });
  };

  const handleInventoryUseItem = async (pokemonId: string, itemKey: string, item: any) => {
    if (!selectedTrainer) return;

    const targetPokemon = trainerParty.find(p => p.id === pokemonId);
    if (!targetPokemon) return;

    const result = applyPokemonItemEffect(targetPokemon, selectedTrainer.inventory || {}, itemKey, item);
    if (result.error) {
      setAlertModal({ isOpen: true, title: result.error.title, message: result.error.message });
      return;
    }

    if (result.infoMessage) {
      setAlertModal({ isOpen: true, title: "Learned Move", message: result.infoMessage });
    }

    if (result.pokemonUpdates) {
      await updatePokemon(targetPokemon.id, result.pokemonUpdates);
    }

    if (result.inventoryUpdates) {
      await updateTrainer(selectedTrainer.id, { inventory: result.inventoryUpdates });
    }
  };

  const handleGiveItem = async (pokemonId: string, itemKey: string) => {
    if (!selectedTrainer) return;

    const targetPokemon = trainerParty.find(p => p.id === pokemonId);
    if (!targetPokemon) return;

    const oldItemKey = targetPokemon.held_item_id;
    let fallbackItemData: any = null;
    if (oldItemKey && !(selectedTrainer.inventory || {})[oldItemKey]) {
      try {
        fallbackItemData = await fetchItemData(oldItemKey);
      } catch (e) {
        console.error("Could not fetch old item data", e);
      }
    }

    const updates = calculateGiveItemUpdates(targetPokemon, selectedTrainer.inventory || {}, itemKey, fallbackItemData);
    await updatePokemon(pokemonId, updates.pokemonUpdates);
    await updateTrainer(selectedTrainer.id, { inventory: updates.inventoryUpdates });
  };

  const handleSlotClick = async (destination: { type: 'ROSTER' | 'BOX', index: number, boxId?: string }) => {
    if (!selectedTrainer) return;

    let destPokemonId: string | null = null;
    if (destination.type === 'ROSTER') {
      destPokemonId = selectedTrainer.active_party?.[destination.index] || null;
    } else if (destination.type === 'BOX') {
      const box = selectedTrainer.pc_boxes?.find(b => b.boxID === destination.boxId);
      destPokemonId = box?.pokemon?.[destination.index] || null;
    }

    if (!heldPokemon) {
      if (destPokemonId) {
        const pData = pokemonInstances.find(p => p.id === destPokemonId);
        if (pData) {
          setHeldPokemon({
            pokemonId: destPokemonId,
            origin: destination,
            spriteUrl: pData.sprite_url,
            isShiny: pData.is_shiny,
            gender: pData.gender as any
          });
        }
      }
      return;
    }

    if (
      heldPokemon.origin.type === destination.type &&
      heldPokemon.origin.index === destination.index &&
      heldPokemon.origin.boxId === destination.boxId
    ) {
      setHeldPokemon(null);
      return;
    }

    const newParty = [...(selectedTrainer.active_party || [])];
    while (newParty.length < 6) newParty.push(null as any);

    const newBoxes = structuredClone(selectedTrainer.pc_boxes || []);

    if (heldPokemon.origin.type === 'ROSTER') {
      newParty[heldPokemon.origin.index] = destPokemonId as any;
    } else {
      const originBox = newBoxes.find((b: any) => b.boxID === heldPokemon.origin.boxId);
      if (originBox) originBox.pokemon[heldPokemon.origin.index] = destPokemonId;
    }

    if (destination.type === 'ROSTER') {
      newParty[destination.index] = heldPokemon.pokemonId;
    } else {
      const destBox = newBoxes.find((b: any) => b.boxID === destination.boxId);
      if (destBox) destBox.pokemon[destination.index] = heldPokemon.pokemonId;
    }

    const cleanParty = newParty.filter(id => id !== null);

    if (cleanParty.length > 6) {
      setAlertModal({ isOpen: true, title: "Party Full", message: "Party is full!" });
      setHeldPokemon(null);
      return;
    }

    try {
      await updateTrainer(selectedTrainer.id, {
        active_party: cleanParty,
        pc_boxes: newBoxes
      });
      setHeldPokemon(null);
    } catch (err) {
      console.error("Failed to move pokemon", err);
    }
  };

  const editingPokemon = editingPokemonId ? pokemonInstances.find(p => p.id === editingPokemonId) : null;
  const [hoveredPokemonId, setHoveredPokemonId] = useState<string | null>(null);
  const hoveredPokemon = hoveredPokemonId ? pokemonInstances.find(p => p.id === hoveredPokemonId) : null;
  const [hoveredItem, setHoveredItem] = useState<any | null>(null);

  return (
    <div
      className="p-6 max-w-[100rem] mx-auto min-h-[100dvh]"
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
        />
      )}
      <header className="mb-8 flex justify-between items-end">
        <div>
          <button
            onClick={() => navigate('/')}
            className="text-[var(--text-core)] opacity-50 hover:opacity-100 text-sm font-bold uppercase tracking-widest mb-4 flex items-center gap-1 transition-colors"
          >
            <ArrowLeft size={16} /> Back to Lobby
          </button>
          <Typography variant="h1" className="text-4xl text-transparent bg-clip-text bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-primary)]/80 mb-2 flex items-center gap-3">
            <Users size={36} className="text-[var(--color-primary)]" />
            Trainer Manager
          </Typography>
          <Typography variant="h4" color="subtle">Manage players, NPCs, their active rosters, PC boxes, and inventories.</Typography>
        </div>

        <div className="flex gap-3">
          <Button
            variant="ghost"
            onClick={() => setIsSettingsOpen(true)}
            className="px-4 py-2 flex items-center gap-2 border border-[var(--border-subtle)]"
          >
            ⚙️ DM Tools
          </Button>
          <Button
            variant="primary"
            onClick={() => navigate(`/dm/setup/${campaign?.id || 'demo'}`)}
            className="px-6 py-2 shadow-lg shadow-[var(--shadow-card)]/10 transition-all transform hover:-translate-y-0.5"
          >
            Start Encounter
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        <div className="lg:col-span-3 flex flex-col gap-4">
          <TrainerListSidebar
            categories={displayCategories}
            trainers={trainers}
            loading={catsLoading || trainersLoading}
            selectedTrainerId={selectedTrainerId}
            setSelectedTrainerId={setSelectedTrainerId}
            expandedCategories={expandedCategories}
            toggleCategory={toggleCategory}
            handleDeleteCategory={handleDeleteCategory}
            handleDeleteTrainer={handleDeleteTrainer}
            handleNewTrainer={handleNewTrainer}
            handleNewCategory={handleNewCategory}
            timeOfDay={timeOfDay}
            setTimeOfDay={setTimeOfDay}
            weather={weather}
            setWeather={setWeather}
            weatherOptions={availableWeatherOptions}
            timeOptions={DEFAULT_TIME_OPTIONS}
          />
        </div>

        <div className="lg:col-span-6 flex flex-col gap-6">
          {selectedTrainer ? (
            <Card variant="glass" padding="none" className="flex flex-col h-full" elevation={1}>

              <TrainerProfileHeader
                selectedTrainer={selectedTrainer}
                isEditingProfile={isEditingProfile}
                setIsEditingProfile={setIsEditingProfile}
                editForm={editForm as any}
                setEditForm={setEditForm as any}
                handleSaveProfile={handleSaveProfile}
                rosterView={rosterView}
                setRosterView={setRosterView}
              />

              <div className="p-6 flex-grow bg-[var(--bg-surface)]/40 rounded-b-2xl border-t border-[var(--border-subtle)]/50">
                {rosterView === 'ROSTER' && (
                  <TrainerPartyRoster
                    trainer={selectedTrainer}
                    trainerParty={trainerParty}
                    onSlotClick={handleSlotClick}
                    onHoverPokemon={setHoveredPokemonId}
                    onEditPokemon={setEditingPokemonId}
                    onRemovePokemon={handleRemovePokemon}
                    onAddPokemonClick={() => setIsAddModalOpen(true)}
                  />
                )}

                {rosterView === 'BOX' && (
                  <div className="h-full min-h-[31.25rem]">
                    <PCBoxGrid
                      trainer={selectedTrainer}
                      allPokemon={pokemonInstances}
                      onTrainerUpdate={async (updates) => {
                        await updateTrainer(selectedTrainer.id, updates);
                      }}
                    />
                  </div>
                )}

                {rosterView === 'BAG' && (
                  <div className="h-full min-h-[31.25rem]">
                    <InventoryGrid
                      trainer={selectedTrainer}
                      partyPokemon={trainerParty}
                      onUpdateInventory={handleUpdateInventory}
                      onUseItem={handleInventoryUseItem}
                      onGiveItem={handleGiveItem}
                      onHoverItem={setHoveredItem}
                    />
                  </div>
                )}
              </div>
            </Card>
          ) : (
            <Card variant="ghost" className="flex flex-col items-center justify-center h-full opacity-50 p-10 min-h-[31.25rem]" elevation={1}>
              <Users size={64} className="mb-4 opacity-50" />
              <Typography variant="h2" className="mb-2">No Trainer Selected</Typography>
              <Typography variant="body">Select a trainer from the list on the left to view and manage their details.</Typography>
            </Card>
          )}
        </div>
        <div className="lg:col-span-3 flex flex-col gap-4">
          <HoverSummarySidebar
            hoveredPokemon={hoveredPokemon as any}
            hoveredItem={hoveredItem}
          />
        </div>
      </div>

      <Modal isOpen={!!promptModal} onClose={() => { setPromptModal(null); setPromptValue(''); }} title={promptModal?.title}>
        <div className="space-y-4">
          <Input
            autoFocus
            value={promptValue}
            onChange={(e) => setPromptValue(e.target.value)}
            placeholder={promptModal?.placeholder}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                promptModal?.onSubmit(promptValue);
                setPromptModal(null);
                setPromptValue('');
              }
            }}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => { setPromptModal(null); setPromptValue(''); }}>Cancel</Button>
            <Button variant="primary" onClick={() => {
              promptModal?.onSubmit(promptValue);
              setPromptModal(null);
              setPromptValue('');
            }}>
              Confirm
            </Button>
          </div>
        </div>
      </Modal>

      {confirmModal && (
        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal(null)}
          title={confirmModal.title}
          message={confirmModal.message}
          onConfirm={confirmModal.onConfirm}
          isDangerous={confirmModal.isDangerous}
        />
      )}

      {alertModal && (
        <AlertModal
          isOpen={alertModal.isOpen}
          onClose={() => setAlertModal(null)}
          title={alertModal.title}
          message={alertModal.message}
        />
      )}

      {isSettingsOpen && (
        <Modal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          title="⚙️ DM Campaign Settings & Tools"
        >
          <div className="space-y-6 p-2">
            <div>
              <Typography variant="h3" className="mb-1 text-lg">🏥 Pokémon Center Heal</Typography>
              <Typography variant="body" color="subtle" className="text-sm mb-3 block">
                Fully restore HP, PP, and cure all status conditions for all Pokémon in the campaign.
              </Typography>
              <Button
                variant="action"
                onClick={async () => {
                  setIsSettingsOpen(false);
                  await handleCenterHealAll();
                }}
                className="w-full justify-center bg-teal-500/10 hover:bg-teal-500/20 text-teal-300 border-teal-500/30 font-semibold"
              >
                🏥 Pokémon Center Heal (All Pokémon)
              </Button>
            </div>

            <hr className="border-[var(--border-subtle)]/50" />

            <div>
              <Typography variant="h3" className="mb-1 text-lg">🏕️ Long Rest</Typography>
              <Typography variant="body" color="subtle" className="text-sm mb-3 block">
                The party takes a full Long Rest. Fully heals HP, PP, and removes all status ailments with a custom resting log alert.
              </Typography>
              <Button
                variant="action"
                onClick={async () => {
                  setIsSettingsOpen(false);
                  await handleLongRestAll();
                }}
                className="w-full justify-center bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30 font-semibold"
              >
                🏕️ Trigger Long Rest (All Pokémon)
              </Button>
            </div>

            <hr className="border-[var(--border-subtle)]/50" />

            <div>
              <Typography variant="h3" className="mb-1 text-lg">🔋 Short Rest</Typography>
              <Typography variant="body" color="subtle" className="text-sm mb-3 block">
                The party takes a Short Rest. Fully restores move PP and recovers 50% of max HP for all Pokémon. Permanent status conditions (like Burn/Poison) are preserved.
              </Typography>
              <Button
                variant="action"
                onClick={async () => {
                  setIsSettingsOpen(false);
                  await handleShortRestAll();
                }}
                className="w-full justify-center bg-[var(--color-primary)]/10 hover:bg-[var(--color-primary)]/20 text-[var(--color-primary)] border-[var(--color-primary)]/30 font-semibold"
              >
                🔋 Trigger Short Rest (All Pokémon)
              </Button>
            </div>
          </div>
        </Modal>
      )}

    </div>
  );
};

export default TrainerManager;