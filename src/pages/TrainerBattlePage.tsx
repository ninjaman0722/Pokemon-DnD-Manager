import React, { useState, useEffect } from 'react';
import ErrorBoundary from '../components/common/ErrorBoundary';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Swords, Backpack, Box, User, LogOut, BookOpen, Gamepad2, Store , Map as MapIcon } from 'lucide-react';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import { useHomebrewSync } from '../hooks/useHomebrewSync';
import { updateTrainer, updatePokemon, updateSession, subscribeToDocument } from '../firebase/db';
import { applyPokemonItemEffect, calculateGiveItemUpdates } from '../utils/pokemonUtils';
import { giveItemBlocked, itemUseGuards } from '../utils/itemUse';
import type { Campaign, Trainer, PokemonInstance } from '../schema';
import { InventoryGrid } from '../components/organisms/InventoryGrid';
import { PCBoxGrid } from '../components/organisms/PCBoxGrid';
import { TrainerPartyRoster } from '../components/organisms/TrainerPartyRoster';
import { AbilityScoresCard } from '../components/organisms/AbilityScoresCard';
import { abilityScoreMethodOf, playersMayEditAbilityScores } from '../utils/abilityScores';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Tag } from '../components/atoms/Tag';
import { SectionHeader } from '../components/molecules/PageHeader';
import { Button } from '../components/atoms/Button';
import { SessionLoadError } from '../components/molecules/SessionLoadError';
import { showAlert } from '../store/zustand/useDialogStore';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { TrainerBattlePanel } from '../components/organisms/battle/TrainerBattlePanel';
import { resolveReplacement } from '../engine/battleSetup';
import { applyInventoryDelta } from '../utils/inventory';
import { useBagWriter, blockedReason } from '../hooks/useBagWriter';
import { MoneyControl } from '../components/organisms/MoneyControl';
import { BagLogPanel } from '../components/organisms/BagLogPanel';
import { ShopView } from '../components/organisms/ShopView';
import { TradePanel } from '../components/organisms/TradePanel';

import EditPokemonModal from '../components/organisms/modals/EditPokemonModal';
import { LevelUpHost } from '../components/organisms/modals/LevelUpDialog';
import { isLevelItem } from '../utils/experience';

const TrainerBattlePage: React.FC = () => {
  const navigate = useNavigate();
  const { roomId } = useParams<{ roomId: string }>();
  const [searchParams] = useSearchParams();

  const isLive = !!roomId;

  const [session, setSession] = useState<any>(null);
  const [sessionLoading, setSessionLoading] = useState(isLive);
  const [sessionError, setSessionError] = useState<any>(null);

  // A battle session's id is its campaign's id (BattleSetup launches /dm/setup/<campaignId>).
  const campaignId = isLive ? (session?.campaign_id || roomId || '') : (searchParams.get('campaignId') || '');
  // The campaign's homebrew rules (read-only): campaign bag items in the Bag, campaign moves / items in previews
  useHomebrewSync(campaignId || undefined);


  const [activeTab, setActiveTab] = useState<'BATTLE' | 'PARTY' | 'BAG' | 'SHOP' | 'PC' | 'PROFILE'>(isLive ? 'BATTLE' : 'PARTY');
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
  // A campaign's battle session id is the campaign id; offline, it tells the player a battle is live.
  const { data: liveSession } = useFirebaseSync<{ combat_active?: boolean }>('sessions', isLive ? '' : campaignId);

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
  // Bag & money follow the campaign's mode; every change is logged (hooks/useBagWriter, TARGET Decisions 11, 19)
  const bag = useBagWriter(campaign, campaignId);
  const useBlocked = bag.routeFor('use') === 'blocked';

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
    const updates = resolveReplacement(session, newPokemonId, pokemonInstances);
    if (updates) await updateSession(roomId, updates);
  };

  const handleUpdateInventory = async (newInventory: any) => {
    if (myTrainer) await bag.write(myTrainer, { inventory: newInventory }, 'edit', 'edit');
  };

  const handleInventoryUseItem = async (pokemonId: string, itemKey: string, item: any, move?: string) => {
    if (!myTrainer) return;
    const targetPokemon = trainerParty.find(p => p.id === pokemonId);
    if (!targetPokemon) return;
    if (useBlocked) { showAlert(blockedReason(bag.settings, 'use') || 'Not allowed.', 'Not allowed'); return; }
    // Levels and experience are the DM's (firestore.rules): the DM uses Rare Candy and Exp. Candy from Trainer Manager
    if (isLevelItem(itemKey)) { showAlert('Levels are up to your DM: ask them to use it on this Pokémon from their Trainer Manager.', 'Ask your DM'); return; }

    const guards = await itemUseGuards(targetPokemon, item, (campaign as any)?.blacklist, campaignId);
    const result = applyPokemonItemEffect(targetPokemon, myTrainer.inventory || {}, itemKey, item, move, guards);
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
      await bag.write(myTrainer, { inventory: result.inventoryUpdates }, 'use', 'use');
    }
  };

  const handleGiveItem = async (pokemonId: string, itemKey: string) => {
    if (!myTrainer) return;
    const targetPokemon = trainerParty.find(p => p.id === pokemonId);
    if (!targetPokemon) return;
    const blocked = giveItemBlocked(itemKey, (campaign as any)?.blacklist);
    if (blocked) { showAlert(blocked, 'Banned'); return; }
    if (useBlocked) { showAlert(blockedReason(bag.settings, 'use') || 'Not allowed.', 'Not allowed'); return; }

    const updates = calculateGiveItemUpdates(targetPokemon, myTrainer.inventory || {}, itemKey);
    await updatePokemon(pokemonId, updates.pokemonUpdates);
    await bag.write(myTrainer, { inventory: updates.inventoryUpdates }, 'use', 'use');
  };

  const anyError = sessionError || campError || trainersError || pokemonError;

  if (anyError) return <SessionLoadError error={anyError} source="live campaign" onLeave={() => navigate('/')} />;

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

  const savePokemon = async (id: string, updates: Partial<PokemonInstance>, consumedItems?: Record<string, number>) => {
    const usesItems = !!consumedItems && Object.keys(consumedItems).length > 0;
    // The bag write would be refused (DM-only bags, approval mode): don't apply half the change
    if (usesItems && useBlocked) { showAlert(blockedReason(bag.settings, 'use') || 'Not allowed.', 'Not allowed'); return; }
    await updatePokemon(id, updates);
    if (usesItems) {
      const newInventory = await applyInventoryDelta(myTrainer.inventory, consumedItems!, campaignId);
      await bag.write(myTrainer, { inventory: newInventory }, 'use', 'use');
    }
  };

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
          onSave={savePokemon}
        />
      )}
      {/* Level gains the DM gave (XP, milestone, party level): the player picks the moves and the evolution */}
      <LevelUpHost pokemon={pokemonInstances.filter(p => (p as any).owner_id === myTrainer.id)} trainers={[myTrainer]} isDM={false} onSave={savePokemon} />

      {/* Top Header */}
      <header className="bg-[var(--bg-panel)] border-b border-[var(--border-subtle)] py-2.5 px-3 sticky top-0 z-40 flex justify-between items-center">
        <div>
          <Typography component="h1" className="text-section text-[var(--text-core)]">
            {campaign?.name || "Campaign"}
          </Typography>
          <Typography component="span" className="text-meta block text-[var(--text-subtle)]">
            {isLive ? <strong className="font-medium text-[var(--text-core)]"><strong className="text-[var(--color-success)]" aria-hidden="true">●</strong> Live battle</strong> : "Offline prep"}
          </Typography>
        </div>
        <div className="flex items-center gap-1">
          {!isLive && liveSession?.combat_active && (
            <Button variant="primary" size="sm" className="mr-1" onClick={() => navigate(`/trainer/${campaignId}`)}>
              <Swords size={16} /> Join Battle
            </Button>
          )}
          {(campaign as unknown as Record<string, unknown> | null)?.player_area_map === true && (
            <button onClick={() => navigate(`/trainer/${campaignId}/areas`)} title="Areas" aria-label="Open Areas"
              className="text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:bg-[var(--bg-raised)] rounded-control transition-colors cursor-pointer w-11 h-11 flex items-center justify-center">
              <MapIcon size={20} />
            </button>
          )}
          <button 
            onClick={() => navigate(`/compendium?campaignId=${campaignId}`)}
            title="Open Compendium"
            aria-label="Open Compendium"
            className="text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:bg-[var(--bg-raised)] rounded-control transition-colors cursor-pointer w-11 h-11 flex items-center justify-center"
          >
            <BookOpen size={20} />
          </button>
          <button aria-label="Leave battle" 
            onClick={() => navigate('/')} 
            className="text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:bg-[var(--bg-raised)] rounded-control transition-colors cursor-pointer w-11 h-11 flex items-center justify-center"
          >
            <LogOut size={20} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-grow p-4 w-full flex flex-col ${isBattleTabActive ? 'max-w-none px-0 pb-0 overflow-y-auto' : 'max-w-lg mx-auto pb-0'}`}>

        {activeTab === 'BATTLE' && isLive && (
          <ErrorBoundary>
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 flex-1 flex flex-col">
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
              <SectionHeader title="Party" count={`${trainerParty.length} of 6`} />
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
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
              <MoneyControl
                money={myTrainer.money}
                onChange={bag.routeFor('edit') === 'blocked' ? null : (money) => bag.write(myTrainer, { money }, 'edit', 'edit')}
                lockedNote={bag.settings.bag_mode === 'dm_only' ? 'Your DM manages money.' : 'Earned and spent through the Shop.'}
                note={bag.routeFor('edit') === 'request' ? 'Your DM approves bag and money changes before they apply.' : undefined}
              />
              <div className="h-[calc(100vh-240px)] min-h-96">
                <InventoryGrid
                  trainer={myTrainer}
                  partyPokemon={trainerParty}
                  onUpdateInventory={handleUpdateInventory}
                  onUseItem={handleInventoryUseItem}
                  onGiveItem={handleGiveItem}
                  isPlayerView={true}
                  canAddItems={bag.routeFor('edit') !== 'blocked'}
                  readOnly={bag.settings.bag_mode === 'dm_only'}
                  canEditQuantity={bag.routeFor('edit') !== 'blocked'}
                />
              </div>
              {bag.routeFor('trade') !== 'blocked' && (
                <TradePanel campaignId={campaignId} me={myTrainer as any} actor={bag.actor} asRequest={bag.routeFor('trade') === 'request'}
                  others={trainers.filter(t => t.id !== myTrainer.id && !!t.user_id).map(t => ({ id: t.id, name: t.name }))} />
              )}
              <BagLogPanel campaignId={campaignId} trainerId={myTrainer.id} trainerNames={Object.fromEntries(trainers.map(t => [t.id, t.name]))} settings={bag.settings} actor={bag.actor} isDM={false} />
            </div>
          </ErrorBoundary>
        )}

        {activeTab === 'SHOP' && bag.settings.bag_mode === 'shop' && (
          <ErrorBoundary>
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
              <ShopView campaignId={campaignId} trainer={myTrainer as any} settings={bag.settings} actor={bag.actor}
                itemEconomics={(campaign as { itemEconomics?: Record<string, { cost?: unknown }> } | null)?.itemEconomics} />
            </div>
          </ErrorBoundary>
        )}

        {activeTab === 'PC' && (
          <ErrorBoundary>
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 h-[calc(100vh-160px)]">
              {/* Players may always see their PC (trainers are readable); firestore.rules lets them write pc_boxes only
                  while the campaign's canOrganizeBox isn't false, so then the boxes are view-only */}
              {campaign?.permissions?.canOrganizeBox === false && (
                <Card variant="well" padding="sm" className="flex items-center gap-3 mb-3">
                  <Box size={20} className="shrink-0 text-[var(--text-subtle)]" aria-hidden />
                  <Typography component="p" className="text-body text-[var(--text-core)]">View only: the DM has turned off box organisation for this campaign.</Typography>
                </Card>
              )}
              <PCBoxGrid
                trainer={myTrainer}
                allPokemon={pokemonInstances}
                onTrainerUpdate={async (updates) => {
                  if (campaign?.permissions?.canOrganizeBox === false) {
                    await showAlert('The DM has turned off box organisation for this campaign, so your PC is view-only.', 'PC is view-only');
                    return;
                  }
                  await updateTrainer(myTrainer.id, updates);
                }}
              />
            </div>
          </ErrorBoundary>
        )}

        {activeTab === 'PROFILE' && (
          <ErrorBoundary>
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
              <Card variant="panel" padding="lg">
                <div className="flex items-center gap-3 mb-6">
                  <Typography component="span" aria-hidden="true" className="flex items-center justify-center size-12 shrink-0 rounded-full bg-[var(--bg-raised)] text-section text-[var(--text-core)]">
                    {myTrainer.name.charAt(0).toUpperCase()}
                  </Typography>
                  <div className="min-w-0">
                    <Typography component="h2" className="text-title max-sm:text-2xl text-[var(--text-core)] break-words">{myTrainer.name}</Typography>
                    <div className="flex flex-wrap gap-1 mt-1">
                      <Tag>{myTrainer.role || 'Trainer'}</Tag>
                      <Tag className="tabular-nums">₽ {myTrainer.money.toLocaleString()}</Tag>
                    </div>
                  </div>
                </div>

                {/* Player edits follow the campaign method; firestore.rules blocks them when the DM turned editing off */}
                <AbilityScoresCard
                  className="mb-6"
                  scores={myTrainer.ability_scores}
                  method={abilityScoreMethodOf(campaign)}
                  editMode={playersMayEditAbilityScores(campaign) ? 'method' : 'none'}
                  lockedNote="Your DM sets these."
                  onSave={async (ability_scores) => {
                    try {
                      await updateTrainer(myTrainer.id, { ability_scores });
                    } catch {
                      showAlert('Your DM has locked ability scores, or these scores break the campaign rules.', 'Not saved');
                    }
                  }}
                />

                <SectionHeader title="Gym badges" count="0 of 8" as="h3" />
                <div className="grid grid-cols-4 gap-3">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} role="img" aria-label={`Badge ${i + 1}: not earned yet`} className="aspect-square rounded-card border border-dashed border-[var(--border-subtle)]" />
                  ))}
                </div>
              </Card>
            </div>
          </ErrorBoundary>
        )}

      </main>

      {/* Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 w-full bg-[var(--bg-panel)] border-t border-[var(--border-subtle)] pb-safe z-50">
        <div className="max-w-lg mx-auto flex">
          {[
            ...(isLive ? [{ id: 'BATTLE' as const, icon: Swords, label: 'Battle' }] : []),
            { id: 'PARTY' as const, icon: isLive ? Gamepad2 : Swords, label: 'Party' },
            { id: 'BAG' as const, icon: Backpack, label: 'Bag' },
            ...(bag.settings.bag_mode === 'shop' ? [{ id: 'SHOP' as const, icon: Store, label: 'Shop' }] : []),
            { id: 'PC' as const, icon: Box, label: 'PC Box' },
            { id: 'PROFILE' as const, icon: User, label: 'Trainer' },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex-1 min-h-14 py-2 flex flex-col items-center justify-center gap-0.5 transition-colors ${isActive ? 'text-[var(--color-primary)]' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
              >
                <Icon size={22} />
                <Typography component="span" className={`text-meta ${isActive ? 'font-semibold' : ''}`}>{tab.label}</Typography>
              </button>
            );
          })}
        </div>
      </nav>


    </div>
  );
};

export default TrainerBattlePage;