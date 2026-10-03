import React, { useState, useEffect } from 'react';
import ErrorBoundary from '../components/common/ErrorBoundary';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Swords, Backpack, Box, User, LogOut, BookOpen, Gamepad2, AlertCircle } from 'lucide-react';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import { updateTrainer, updatePokemon, updateSession, subscribeToDocument } from '../firebase/db';
import { applyPokemonItemEffect, calculateGiveItemUpdates } from '../utils/pokemonUtils';
import type { Campaign, Trainer, PokemonInstance } from '../schema';
import { InventoryGrid } from '../components/organisms/InventoryGrid';
import { PCBoxGrid } from '../components/organisms/PCBoxGrid';
import { TrainerPartyRoster } from '../components/organisms/TrainerPartyRoster';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { AlertModal } from '../components/atoms/AlertModal';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { TrainerBattlePanel } from '../components/organisms/battle/TrainerBattlePanel';
import { getInitiativeScore } from '../engine/DamageCalculator';

import EditPokemonModal from '../components/organisms/modals/EditPokemonModal';

const TrainerBattlePage: React.FC = () => {
  const navigate = useNavigate();
  const { roomId } = useParams<{ roomId: string }>();
  const [searchParams] = useSearchParams();

  const isLive = !!roomId;

  const [session, setSession] = useState<any>(null);
  const [sessionLoading, setSessionLoading] = useState(isLive);
  const [sessionError, setSessionError] = useState<any>(null);

  const campaignId = isLive ? (session?.campaign_id || '') : (searchParams.get('campaignId') || '');

  const [alertModal, setAlertModal] = useState<{ isOpen: boolean, title?: string, message: string } | null>(null);

  const [activeTab, setActiveTab] = useState<'BATTLE' | 'PARTY' | 'BAG' | 'PC' | 'PROFILE'>(isLive ? 'BATTLE' : 'PARTY');
  const user = useAuthStore((state) => state.user);

  useEffect(() => {
    if (!roomId) {
      setSessionLoading(false);
      return;
    }
    setSessionLoading(true);
    setSessionError(null);
    const unsubscribe = subscribeToDocument(
      'sessions', 
      roomId, 
      (data) => {
        setSession(data);
        setSessionLoading(false);
      },
      (err) => {
        setSessionError(err);
        setSessionLoading(false);
      }
    );
    return () => unsubscribe();
  }, [roomId]);

  const { data: campaign, loading: campLoading, error: campError } = useFirebaseSync<Campaign>('campaigns', campaignId || '');

  const { data: trainers, loading: trainersLoading, error: trainersError } = useFirebaseCollection<Trainer>(
    'trainers', undefined, campaignId ? { field: 'campaign_id', operator: '==', value: campaignId } : { field: 'campaign_id', operator: '==', value: '___loading___' }
  );
  const { data: pokemonInstances, error: pokemonError } = useFirebaseCollection<PokemonInstance>(
    'pokemon_instances', undefined, campaignId ? { field: 'campaign_id', operator: '==', value: campaignId } : { field: 'campaign_id', operator: '==', value: '___loading___' }
  );

  const myTrainer = trainers.find(t => 
    user && (t.user_id === user.uid || t.user_id === user.displayName || t.user_id === user.email)
  );

  const trainerParty = (myTrainer?.active_party || [])
    .map(id => pokemonInstances.find(p => p.id === id))
    .filter((p): p is PokemonInstance => p !== undefined);

  const [editingPokemonId, setEditingPokemonId] = useState<string | null>(null);

  const handleQueueAction = async (pokemonId: string, action: any) => {
    if (!roomId || !session) return;
    const nextQueued = { ...(session.queued_actions || {}) };

    // Find all active Pokémon IDs belonging to the current player
    const myActivePokemonIds = (session?.active_pokemon_ids || []).filter((id: string) => {
      const p = pokemonInstances.find(x => x.id === id);
      return p && p.owner_id === myTrainer?.id;
    });

    if (action.type === 'RUN') {
      // Sync RUN across all of the player's active Pokémon
      myActivePokemonIds.forEach((id: string) => {
        nextQueued[id] = { type: 'RUN' };
      });
    } else {
      // If queuing a non-run action, check if any of our Pokémon currently has a RUN action queued.
      // If so, cancel RUN for all other Pokémon as well to avoid mixed states.
      const hasRunQueued = myActivePokemonIds.some((id: string) => nextQueued[id]?.type === 'RUN');
      if (hasRunQueued) {
        myActivePokemonIds.forEach((id: string) => {
          if (nextQueued[id]?.type === 'RUN') {
            delete nextQueued[id];
          }
        });
      }
      nextQueued[pokemonId] = action;
    }

    await updateSession(roomId, { queued_actions: nextQueued });
  };

  const handleCancelAction = async (pokemonId: string) => {
    if (!roomId || !session) return;
    const nextQueued = { ...(session.queued_actions || {}) };

    const currentAction = nextQueued[pokemonId];
    if (currentAction?.type === 'RUN') {
      // Canceling RUN for one Pokémon cancels it for the rest of the player's team
      const myActivePokemonIds = (session?.active_pokemon_ids || []).filter((id: string) => {
        const p = pokemonInstances.find(x => x.id === id);
        return p && p.owner_id === myTrainer?.id;
      });
      myActivePokemonIds.forEach((id: string) => {
        if (nextQueued[id]?.type === 'RUN') {
          delete nextQueued[id];
        }
      });
    } else {
      delete nextQueued[pokemonId];
    }

    await updateSession(roomId, { queued_actions: nextQueued });
  };

  const handleResolveReplacement = async (newPokemonId: string) => {
    if (!roomId || !session) return;
    
    const queue = [...(session.replacement_queue || [])];
    const currentFaint = queue[0] || session.replacement_info;
    if (!currentFaint) return;
    
    const faintId = currentFaint.pokemonId;
    const nextActive = (session.active_pokemon_ids || []).map((id: string) => 
      id === faintId ? newPokemonId : id
    );
    if (!nextActive.includes(newPokemonId)) {
      nextActive.push(newPokemonId);
    }
    
    const remainingQueue = queue.length > 0 ? queue.slice(1) : [];
    
    if (remainingQueue.length > 0) {
      await updateSession(roomId, {
        active_pokemon_ids: nextActive,
        phase: 'REPLACEMENT',
        replacement_queue: remainingQueue,
        replacement_info: remainingQueue[0]
      });
    } else {
      const isTrickRoom = session.field_effects?.trickRoom === true;
      
      const activeStates = nextActive
        .map(id => pokemonInstances.find(p => p.id === id))
        .filter(Boolean);
        
      const nextTurnOrder = activeStates
        .map((c: any) => {
          const score = getInitiativeScore(c, isTrickRoom, { session });
          return { id: c.id, initiative: score };
        })
        .sort((a: any, b: any) => b.initiative - a.initiative);

      await updateSession(roomId, {
        active_pokemon_ids: nextActive,
        phase: 'ACTION_SELECTION',
        replacement_queue: [],
        replacement_info: null,
        round: (session.round || 1) + 1,
        current_turn_index: 0,
        turn_order: nextTurnOrder
      });
    }
  };

  const handleUpdateInventory = async (newInventory: any) => {
    if (myTrainer) await updateTrainer(myTrainer.id, { inventory: newInventory });
  };

  const handleInventoryUseItem = async (pokemonId: string, itemKey: string, item: any) => {
    if (!myTrainer) return;
    const targetPokemon = trainerParty.find(p => p.id === pokemonId);
    if (!targetPokemon) return;

    const result = applyPokemonItemEffect(targetPokemon, myTrainer.inventory || {}, itemKey, item);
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
      await updateTrainer(myTrainer.id, { inventory: result.inventoryUpdates });
    }
  };

  const handleGiveItem = async (pokemonId: string, itemKey: string) => {
    if (!myTrainer) return;
    const targetPokemon = trainerParty.find(p => p.id === pokemonId);
    if (!targetPokemon) return;

    const updates = calculateGiveItemUpdates(targetPokemon, myTrainer.inventory || {}, itemKey);
    await updatePokemon(pokemonId, updates.pokemonUpdates);
    await updateTrainer(myTrainer.id, { inventory: updates.inventoryUpdates });
  };

  const anyError = sessionError || campError || trainersError || pokemonError;

  if (anyError) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center p-6 text-center bg-[var(--bg-surface)] text-[var(--text-core)]">
        <div className="w-16 h-16 bg-[var(--color-danger)]/20 text-[var(--color-danger)] border border-[var(--color-danger)]/30 rounded-full flex items-center justify-center mb-6 animate-pulse">
          <AlertCircle size={32} />
        </div>
        <Typography variant="h2" className="mb-2 text-[var(--color-danger)] font-extrabold uppercase tracking-wide">
          Connection Failed
        </Typography>
        <Typography variant="body" color="subtle" className="mb-6 max-w-sm">
          Failed to synchronize with the live campaign database. If you use an ad blocker (e.g., uBlock Origin, Brave Shield), it might be blocking Firestore connection channels. Please try disabling it for this page and refresh.
        </Typography>
        <div className="text-xs font-mono bg-[var(--bg-surface)]/60 p-3 rounded-lg border border-[var(--border-subtle)] text-[var(--text-core)] mb-6 max-w-sm break-all">
          {anyError.message || String(anyError)}
        </div>
        <div className="flex gap-4">
          <Button variant="primary" onClick={() => window.location.reload()}>
            Refresh Page
          </Button>
          <Button variant="ghost" onClick={() => navigate('/')}>
            Return to Lobby
          </Button>
        </div>
      </div>
    );
  }

  if (campLoading || trainersLoading || sessionLoading) {
    return <div className="min-h-[100dvh] bg-[var(--bg-surface)] text-[var(--text-core)] flex items-center justify-center"><Typography>Loading...</Typography></div>;
  }

  if (!myTrainer) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center p-6 text-center">
        <Typography variant="h2" className="mb-4">No Trainer Found</Typography>
        <Typography variant="body" color="subtle" className="mb-6">Could not find a character sheet assigned to your username (@{user?.displayName || user?.email?.split('@')[0]}).</Typography>
        <Button variant="primary" onClick={() => navigate('/')}>Return to Lobby</Button>
      </div>
    );
  }

  const editingPokemon = editingPokemonId ? pokemonInstances.find(p => p.id === editingPokemonId) : null;

  const isBattleTabActive = activeTab === 'BATTLE' && isLive;

  return (
    <div className={`min-h-[100dvh] ${isBattleTabActive ? 'h-[100dvh] pb-[72px] overflow-hidden' : 'pb-20'} flex flex-col`}>

      {editingPokemon && (
        <EditPokemonModal
          pokemon={editingPokemon}
          trainer={myTrainer}
          isOpen={true}
          isPlayerView={true}
          onClose={() => setEditingPokemonId(null)}
          onSave={async (id: string, updates: Partial<PokemonInstance>, consumedItems?: Record<string, number>) => {
            await updatePokemon(id, updates);
            if (consumedItems && Object.keys(consumedItems).length > 0) {
              const newInventory = structuredClone(myTrainer.inventory) || {};
              for (const [itemKey, qtyVal] of Object.entries(consumedItems)) {
                const qty = qtyVal as number;
                if (qty > 0) {
                  if (newInventory[itemKey]) {
                    newInventory[itemKey].quantity -= qty;
                    if (newInventory[itemKey].quantity <= 0) delete newInventory[itemKey];
                  }
                } else if (qty < 0) {
                  if (newInventory[itemKey]) newInventory[itemKey].quantity += Math.abs(qty);
                  else {
                    newInventory[itemKey] = { id: itemKey, name: itemKey.replace(/-/g, ' '), quantity: Math.abs(qty), category: 'other', sprite_url: '', effect_text: '' };
                  }
                }
              }
              await updateTrainer(myTrainer.id, { inventory: newInventory });
            }
          }}
        />
      )}

      {/* Top Header */}
      <header className="bg-[var(--bg-panel)]/80 backdrop-blur-xl border-b border-[var(--border-subtle)] py-2.5 px-4 sticky top-0 z-40 flex justify-between items-center shadow-xl shadow-black/40">
        <div>
          <Typography variant="h2" className="text-lg text-transparent bg-clip-text bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-primary)]">
            {campaign?.name || "Campaign"}
          </Typography>
          <Typography variant="caption" className="font-medium mt-0.5 block text-[10px]">
            {isLive ? <strong className="text-[var(--color-hp-high)] font-bold animate-pulse">● LIVE BATTLE</strong> : "Offline Prep"}
          </Typography>
        </div>
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate(`/compendium?campaignId=${campaignId}`)}
            title="Open Compendium"
            className="text-[var(--text-core)] opacity-50 hover:opacity-100 hover:text-[var(--color-primary)] transition-all cursor-pointer p-1"
          >
            <BookOpen size={20} />
          </button>
          <button 
            onClick={() => navigate('/')} 
            className="text-[var(--text-core)] opacity-50 hover:opacity-100 hover:text-[var(--color-hp-low)] transition-all cursor-pointer p-1"
          >
            <LogOut size={20} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-grow p-4 w-full flex flex-col ${isBattleTabActive ? 'max-w-none px-0 pb-0 overflow-hidden' : 'max-w-lg mx-auto pb-0'}`}>

        {activeTab === 'BATTLE' && isLive && (
          <ErrorBoundary>
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 flex-1 flex flex-col overflow-hidden">
              <TrainerBattlePanel
                roomId={roomId}
                myTrainer={myTrainer}
                session={session}
                pokemonInstances={pokemonInstances}
                trainers={trainers}
                onQueueAction={handleQueueAction}
                onCancelAction={handleCancelAction}
                onResolveReplacement={handleResolveReplacement}
                onEditPokemon={setEditingPokemonId}
              />
            </div>
          </ErrorBoundary>
        )}

        {activeTab === 'PARTY' && (
          <ErrorBoundary>
            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-300">
              <Typography variant="h3" className="flex items-center gap-2 mb-2">
                <Swords className="text-[var(--color-primary)]" /> Active Party
              </Typography>
              <TrainerPartyRoster
                trainer={myTrainer}
                trainerParty={trainerParty}
                onSlotClick={() => { }} 
                onHoverPokemon={() => { }}
                onEditPokemon={setEditingPokemonId}
                isPlayerView={true}
              />
            </div>
          </ErrorBoundary>
        )}

        {activeTab === 'BAG' && (
          <ErrorBoundary>
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 h-[calc(100vh-160px)]">
              <InventoryGrid
                trainer={myTrainer}
                partyPokemon={trainerParty}
                onUpdateInventory={handleUpdateInventory}
                onUseItem={handleInventoryUseItem}
                onGiveItem={handleGiveItem}
                isPlayerView={true}
              />
            </div>
          </ErrorBoundary>
        )}

        {activeTab === 'PC' && (
          <ErrorBoundary>
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 h-[calc(100vh-160px)]">
              {campaign?.permissions?.canOrganizeBox !== false ? (
                <PCBoxGrid
                  trainer={myTrainer}
                  allPokemon={pokemonInstances}
                  onTrainerUpdate={async (updates) => {
                    await updateTrainer(myTrainer.id, updates);
                  }}
                />
              ) : (
                <Card variant="ghost" className="flex flex-col items-center justify-center h-full text-center" elevation={1}>
                  <Box size={48} className="opacity-50 mb-4" />
                  <Typography variant="h3" className="mb-2">PC Access Restricted</Typography>
                  <Typography variant="body" color="subtle">The DM has disabled box organization for this session.</Typography>
                </Card>
              )}
            </div>
          </ErrorBoundary>
        )}

        {activeTab === 'PROFILE' && (
          <ErrorBoundary>
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
              <Card variant="panel" padding="lg" className="relative overflow-hidden" elevation={1}>
                <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-primary)]"></div>

                <div className="flex items-center gap-4 mb-6 pt-2">
                  <div className="w-16 h-16 bg-[var(--bg-surface)] shadow-inner rounded-full flex items-center justify-center border-2 border-[var(--border-subtle)]">
                    <User size={32} className="opacity-50" />
                  </div>
                  <div>
                    <Typography variant="h2">{myTrainer.name}</Typography>
                    <Typography variant="label" className="bg-[var(--color-primary)]/20 text-[var(--color-primary)] border border-[var(--color-primary)]/50 px-2 py-0.5 rounded mt-1 inline-block">
                      {myTrainer.role}
                    </Typography>
                  </div>
                </div>

                <Card variant="surface" padding="md" className="flex justify-between items-center mb-6" elevation={1}>
                  <Typography variant="label">Wallet</Typography>
                  <Typography variant="h3" className="font-mono text-[var(--color-hp-med)]">₽ {myTrainer.money.toLocaleString()}</Typography>
                </Card>

                <div>
                  <Typography variant="label" className="mb-3 border-b border-[var(--border-subtle)] pb-2 block">Gym Badges</Typography>
                  <div className="grid grid-cols-4 gap-4">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="aspect-square bg-[var(--bg-surface)] shadow-inner rounded-full border-2 border-dashed border-[var(--border-subtle)] flex items-center justify-center opacity-30">
                        ?
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </div>
          </ErrorBoundary>
        )}

      </main>

      {/* Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 w-full bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] pb-safe z-50">
        <div className="max-w-lg mx-auto flex">
          {[
            ...(isLive ? [{ id: 'BATTLE' as const, icon: Swords, label: 'Battle' }] : []),
            { id: 'PARTY' as const, icon: isLive ? Gamepad2 : Swords, label: 'Party' },
            { id: 'BAG' as const, icon: Backpack, label: 'Bag' },
            { id: 'PC' as const, icon: Box, label: 'PC Box' },
            { id: 'PROFILE' as const, icon: User, label: 'Trainer' },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`relative flex-1 py-3 flex flex-col items-center gap-1 transition-colors ${isActive ? 'text-[var(--color-primary)]' : 'text-[var(--text-core)] opacity-50 hover:opacity-100'}`}
              >
                <Icon size={24} className={isActive ? 'drop-shadow-[var(--shadow-card)]' : ''} />
                <Typography variant="label" className="!opacity-100">{tab.label}</Typography>
                {/* Active Indicator Bar */}
                <div className={`absolute top-0 w-8 h-1 rounded-b-full transition-colors ${isActive ? 'bg-[var(--color-primary)] shadow-[var(--shadow-card)]' : 'bg-transparent'}`} />
              </button>
            );
          })}
        </div>
      </nav>

      {alertModal && (
        <AlertModal
          isOpen={alertModal.isOpen}
          onClose={() => setAlertModal(null)}
          title={alertModal.title}
          message={alertModal.message}
        />
      )}

    </div>
  );
};

export default TrainerBattlePage;