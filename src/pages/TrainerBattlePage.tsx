import React, { useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Swords, Backpack, Box, User, LogOut, BookOpen } from 'lucide-react';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import { updateTrainer, updatePokemon } from '../firebase/db';
import { applyPokemonItemEffect, calculateGiveItemUpdates } from '../utils/pokemonUtils';
import type { Campaign, Trainer, PokemonInstance } from '../schema';
import { InventoryGrid } from '../components/organisms/InventoryGrid';
import { PCBoxGrid } from '../components/organisms/PCBoxGrid';
import { TrainerPartyRoster } from '../components/organisms/TrainerPartyRoster';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { AlertModal } from '../components/atoms/AlertModal';
import { useAuthStore } from '../store/useAuthStore';

import EditPokemonModal from '../components/organisms/modals/EditPokemonModal';

const TrainerBattlePage: React.FC = () => {
  const navigate = useNavigate();
  const { roomId } = useParams<{ roomId: string }>();
  const [searchParams] = useSearchParams();

  const campaignId = roomId || searchParams.get('campaignId');
  const isLive = !!roomId;

  const [alertModal, setAlertModal] = useState<{ isOpen: boolean, title?: string, message: string } | null>(null);

  const [activeTab, setActiveTab] = useState<'PARTY' | 'BAG' | 'PC' | 'PROFILE'>('PARTY');
  const user = useAuthStore((state) => state.user);

  const { data: campaign, loading: campLoading } = useFirebaseSync<Campaign>('campaigns', campaignId || '');

  const { data: trainers, loading: trainersLoading } = useFirebaseCollection<Trainer>(
    'trainers', undefined, campaignId ? { field: 'campaign_id', operator: '==', value: campaignId } : undefined
  );
  const { data: pokemonInstances } = useFirebaseCollection<PokemonInstance>(
    'pokemon_instances', undefined, campaignId ? { field: 'campaign_id', operator: '==', value: campaignId } : undefined
  );

  const myTrainer = trainers.find(t => 
    user && (t.user_id === user.uid || t.user_id === user.displayName || t.user_id === user.email)
  );

  const trainerParty = (myTrainer?.active_party || [])
    .map(id => pokemonInstances.find(p => p.id === id))
    .filter((p): p is PokemonInstance => p !== undefined);

  const [editingPokemonId, setEditingPokemonId] = useState<string | null>(null);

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

  if (campLoading || trainersLoading) {
    return <div className="min-h-[100dvh] bg-[var(--bg-surface)] text-[var(--text-core)] flex items-center justify-center">Loading...</div>;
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

  return (
    <div className="min-h-[100dvh] flex flex-col pb-20">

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
      <header className="bg-[var(--bg-panel)]/80 backdrop-blur-xl border-b border-[var(--border-subtle)] p-4 sticky top-0 z-40 flex justify-between items-center shadow-xl shadow-black/40">
        <div>
          <Typography variant="h1" className="text-xl text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-400">
            {campaign?.name || "Campaign"}
          </Typography>
          <Typography variant="caption" className="font-medium mt-1 block">
            {isLive ? <span className="text-[var(--color-hp-high)] font-bold animate-pulse">● LIVE BATTLE</span> : "Offline Prep"}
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
      <main className="flex-grow p-4 max-w-lg mx-auto w-full">

        {activeTab === 'PARTY' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <Typography variant="h3" className="flex items-center gap-2 mb-2">
              <Swords className="text-[var(--color-brand)]" /> Active Party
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
        )}

        {activeTab === 'BAG' && (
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
        )}

        {activeTab === 'PC' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 h-[calc(100vh-160px)]">
            {campaign?.permissions?.canOrganizeBox ? (
              <PCBoxGrid
                trainer={myTrainer}
                allPokemon={pokemonInstances}
                onTrainerUpdate={async (updates) => {
                  await updateTrainer(myTrainer.id, updates);
                }}
              />
            ) : (
              <Card variant="ghost" className="flex flex-col items-center justify-center h-full text-center">
                <Box size={48} className="opacity-50 mb-4" />
                <Typography variant="h3" className="mb-2">PC Access Restricted</Typography>
                <Typography variant="body" color="subtle">The DM has disabled box organization for this session.</Typography>
              </Card>
            )}
          </div>
        )}

        {activeTab === 'PROFILE' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
            <Card variant="panel" padding="lg" className="relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-[var(--color-brand)] to-indigo-500"></div>

              <div className="flex items-center gap-4 mb-6 pt-2">
                <div className="w-16 h-16 bg-[var(--bg-surface)] shadow-inner rounded-full flex items-center justify-center border-2 border-[var(--border-subtle)]">
                  <User size={32} className="opacity-50" />
                </div>
                <div>
                  <Typography variant="h2">{myTrainer.name}</Typography>
                  <Typography variant="label" className="bg-[var(--color-brand)]/20 text-[var(--color-brand)] border border-[var(--color-brand)]/50 px-2 py-0.5 rounded mt-1 inline-block">
                    {myTrainer.role}
                  </Typography>
                </div>
              </div>

              <Card variant="surface" padding="md" className="flex justify-between items-center mb-6">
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
        )}

      </main>

      {/* Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 w-full bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] pb-safe z-50">
        <div className="max-w-lg mx-auto flex">
          {[
            { id: 'PARTY', icon: Swords, label: 'Party' },
            { id: 'BAG', icon: Backpack, label: 'Bag' },
            { id: 'PC', icon: Box, label: 'PC Box' },
            { id: 'PROFILE', icon: User, label: 'Trainer' },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`relative flex-1 py-3 flex flex-col items-center gap-1 transition-colors ${isActive ? 'text-[var(--color-brand)]' : 'text-[var(--text-core)] opacity-50 hover:opacity-100'}`}
              >
                <Icon size={24} className={isActive ? 'drop-shadow-[0_0_8px_var(--color-brand)]' : ''} />
                <Typography variant="label" className="!opacity-100">{tab.label}</Typography>
                {/* Active Indicator Bar */}
                <div className={`absolute top-0 w-8 h-1 rounded-b-full transition-colors ${isActive ? 'bg-[var(--color-brand)] shadow-[0_0_10px_var(--color-brand)]' : 'bg-transparent'}`} />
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