import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Swords } from 'lucide-react';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
import { createSession, updateSession, updatePokemon } from '../firebase/db';
import type { Trainer, PokemonInstance } from '../schema';
import { useAuthStore } from '../store/zustand/useAuthStore';

import Step1Settings from '../components/organisms/BattleSetup/Step1Settings';
import Step2PlayerTeam from '../components/organisms/BattleSetup/Step2PlayerTeam';
import Step3OpponentTeam from '../components/organisms/BattleSetup/Step3OpponentTeam';
import Step4Review from '../components/organisms/BattleSetup/Step4Review';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { revertForm } from '../engine/formChange';

const STEPS = ['Trainers & Field', 'Player Roster', 'Opponent Roster', 'Review'];

const BattleSetup: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState(0);
  const user = useAuthStore((state) => state.user);

  // Global State for the Wizard
  const [battleType, setBattleType] = useState('TRAINER');
  const [raidMultiplier, setRaidMultiplier] = useState(20);
  const [fieldSettings, setFieldSettings] = useState({
    weather: 'Clear',
    terrain: 'None',
    room: 'None',
    trickRoom: false,
    playerHazards: {},
    opponentHazards: {}
  });

  const [playerTrainerIds, setPlayerTrainerIds] = useState<string[]>([]);
  const [playerTeamIds, setPlayerTeamIds] = useState<string[]>([]);

  const [opponentTrainerIds, setOpponentTrainerIds] = useState<string[]>([]);
  const [opponentTeamIds, setOpponentTeamIds] = useState<string[]>([]);
  const [customOpponents, setCustomOpponents] = useState<PokemonInstance[]>([]);

  // Asymmetric Team Scaling & Active Slots Configuration
  const activeSlotsCount = Math.max(1, playerTrainerIds.length, opponentTrainerIds.length);

  // Fetch Data
  const { data: trainers } = useFirebaseCollection<Trainer>('trainers');
  const { data: pokemonInstances } = useFirebaseCollection<PokemonInstance>('pokemon_instances');

  // Helper function to distribute starting active slots round-robin across selected trainers in party order
  const autoSelectRosters = () => {
    const selectedPlayerTrainers = trainers.filter(t => playerTrainerIds.includes(t.id));
    const selectedOpponentTrainers = trainers.filter(t => opponentTrainerIds.includes(t.id));

    const defaultPlayerPokemonIds: string[] = [];
    const defaultOpponentPokemonIds: string[] = [];

    if (battleType === 'TRAINER') {
      const opponentTotalAvailable = selectedOpponentTrainers.reduce(
        (acc, t) => acc + (t.active_party || []).filter((id): id is string => id !== null).length, 
        0
      );

      if (selectedPlayerTrainers.length > 0 && selectedOpponentTrainers.length > 0) {
        // Balancing: Default total roster size to the opponent's total active party size (or standard 6)
        const targetTotal = opponentTotalAvailable > 0 ? opponentTotalAvailable : 6;

        // Player pre-selection: divide targetTotal as evenly as possible among player trainers
        const pLimit = Math.ceil(targetTotal / selectedPlayerTrainers.length);
        selectedPlayerTrainers.forEach(t => {
          const pList = (t.active_party || [])
            .filter((id): id is string => id !== null)
            .slice(0, pLimit);
          defaultPlayerPokemonIds.push(...pList);
        });

        // Opponent pre-selection: divide targetTotal as evenly as possible among opponent trainers
        const oLimit = Math.ceil(targetTotal / selectedOpponentTrainers.length);
        selectedOpponentTrainers.forEach(t => {
          const oList = (t.active_party || [])
            .filter((id): id is string => id !== null)
            .slice(0, oLimit);
          defaultOpponentPokemonIds.push(...oList);
        });
      }
    } else {
      // WILD or BOSS: Pre-select player trainers' full parties (up to 6 each)
      selectedPlayerTrainers.forEach(t => {
        const pList = (t.active_party || []).filter((id): id is string => id !== null);
        defaultPlayerPokemonIds.push(...pList);
      });
    }

    setPlayerTeamIds(defaultPlayerPokemonIds);
    setOpponentTeamIds(defaultOpponentPokemonIds);
  };

  const handleNext = () => {
    if (currentStep === 0) {
      autoSelectRosters();
    }
    setCurrentStep(prev => Math.min(STEPS.length - 1, prev + 1));
  };

  const handleLaunch = async () => {
    if (!roomId) return;
    try {
      // Revert transient state overrides for selected Pokémon from any previous battles
      for (const id of [...playerTeamIds, ...opponentTeamIds]) {
        const pkmn = pokemonInstances.find(p => p.id === id) as any;
        if (pkmn && (pkmn.original_stats || pkmn.original_ability_id || pkmn.original_types || pkmn.original_sprite || pkmn.form_base || pkmn.once_rules_fired)) {
          const updates: any = {};
          if (pkmn.original_stats) {
            updates.base_stats = pkmn.original_stats;
            updates.original_stats = null;
          }
          if (pkmn.original_ability_id) {
            updates.ability_id = pkmn.original_ability_id;
            updates.original_ability_id = null;
          }
          if (pkmn.original_types) {
            updates.types = pkmn.original_types;
            updates.original_types = null;
          }
          if (pkmn.original_sprite) {
            updates.sprite_url = pkmn.original_sprite;
            updates.original_sprite = null;
          }
          if (pkmn.form_base) {
            const reverted = { ...pkmn, ...updates };
            revertForm(reverted);
            Object.assign(updates, { species_id: reverted.species_id, base_stats: reverted.base_stats, types: reverted.types, sprite_url: reverted.sprite_url ?? null, form_base: null });
            if (reverted.stats) updates.stats = reverted.stats;
          }
          if (pkmn.once_rules_fired) {
            updates.once_rules_fired = null;
          }
          await updatePokemon(id, updates);
        }
      }

      // 1. Initialize the session in Firestore
      await createSession(roomId, user?.uid || 'anonymous');
      
      // 2. Inject the selected combatants into the session state
      await updateSession(roomId, {
        playerTeamIds,
        opponentTeamIds,
        playerTrainerIds,
        opponentTrainerIds,
        customOpponents,
        fieldSettings,
        combat_active: true,
        battle_type: battleType,
        total_team_size: Math.max(playerTeamIds.length, opponentTeamIds.length + customOpponents.length),
        active_slots_count: activeSlotsCount
      });
      
      navigate(`/dm/battle/${roomId}`);
    } catch (e) {
      console.error("Failed to launch session", e);
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 0:
        return (
          <Step1Settings
            battleType={battleType}
            setBattleType={setBattleType}
            fieldSettings={fieldSettings}
            setFieldSettings={setFieldSettings}
            raidMultiplier={raidMultiplier}
            setRaidMultiplier={setRaidMultiplier}
            playerTrainerIds={playerTrainerIds}
            setPlayerTrainerIds={setPlayerTrainerIds}
            opponentTrainerIds={opponentTrainerIds}
            setOpponentTrainerIds={setOpponentTrainerIds}
            trainers={trainers}
            campaignId={roomId || ''}
          />
        );
      case 1:
        return (
          <Step2PlayerTeam
            trainers={trainers}
            pokemonInstances={pokemonInstances}
            playerTrainerIds={playerTrainerIds}
            playerTeamIds={playerTeamIds}
            setPlayerTeamIds={setPlayerTeamIds}
          />
        );
      case 2:
        return (
          <Step3OpponentTeam
            battleType={battleType}
            trainers={trainers}
            pokemonInstances={pokemonInstances}
            opponentTrainerIds={opponentTrainerIds}
            opponentTeamIds={opponentTeamIds}
            setOpponentTeamIds={setOpponentTeamIds}
            customOpponents={customOpponents}
            setCustomOpponents={setCustomOpponents}
            raidMultiplier={raidMultiplier}
            campaignId={roomId}
          />
        );
      case 3:
        return <Step4Review battleType={battleType} playerTeamIds={playerTeamIds} opponentTeamIds={opponentTeamIds} pokemonInstances={pokemonInstances} customOpponents={customOpponents} raidMultiplier={raidMultiplier} />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col">
      
      {/* Header */}
      <header className="bg-[var(--bg-panel)]/80 backdrop-blur-xl border-b border-[var(--border-subtle)] p-6 sticky top-0 z-40 shadow-xl shadow-black/40">
        <div className="max-w-5xl mx-auto flex justify-between items-center">
          <div>
            <Typography variant="h1" className="text-2xl text-transparent bg-clip-text bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-primary)]/80 mb-1 flex items-center gap-2">
              <Swords className="text-[var(--color-primary)]" /> Encounter Setup
            </Typography>
            <Typography variant="h4" color="subtle" className="text-sm">Configure rules and stage combatants for Room: <strong className="text-[var(--text-core)] font-mono tracking-widest">{roomId}</strong></Typography>
          </div>
          
          {/* Stepper Dots */}
          <div className="flex gap-2">
            {STEPS.map((step, idx) => (
              <div 
                key={idx} 
                className={`flex flex-col items-center gap-2 ${idx <= currentStep ? 'opacity-100' : 'opacity-40'}`}
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all duration-300 ${idx === currentStep ? 'bg-[var(--color-primary)] text-white shadow-[var(--shadow-card)]' : idx < currentStep ? 'bg-[var(--color-primary)]/85 text-white' : 'bg-[var(--bg-surface)] text-[var(--text-core)] border border-[var(--border-subtle)]'}`}>
                  {idx + 1}
                </div>
                <Typography variant="label" className="hidden md:block w-20 text-center text-[10px]">
                  {step}
                </Typography>
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-grow p-6 max-w-5xl mx-auto w-full">
        {renderStep()}
      </main>

      {/* Footer Navigation */}
      <footer className="bg-[var(--bg-panel)] border-t border-[var(--border-subtle)] p-4 sticky bottom-0 z-40 shadow-[var(--shadow-card)]">
        <div className="max-w-5xl mx-auto flex justify-between items-center">
          <Button 
            variant="ghost"
            onClick={() => setCurrentStep(prev => Math.max(0, prev - 1))}
            disabled={currentStep === 0}
            className="px-6 py-3"
          >
            <ArrowLeft size={18} /> Back
          </Button>
          
          {currentStep === STEPS.length - 1 ? (
            <Button 
              variant="danger"
              onClick={handleLaunch}
              className="!bg-gradient-to-r !from-red-600 !to-rose-600 hover:!from-red-500 hover:!to-rose-500 !text-white px-8 py-3 !shadow-[var(--shadow-card)] !border-none uppercase tracking-widest text-lg"
            >
              Launch Battle <Swords size={20} />
            </Button>
          ) : (
            <Button 
              variant="primary"
              onClick={handleNext}
              disabled={
                (currentStep === 0 && playerTrainerIds.length === 0) ||
                (currentStep === 0 && battleType === 'TRAINER' && opponentTrainerIds.length === 0) ||
                (currentStep === 1 && playerTeamIds.length === 0) ||
                (currentStep === 2 && battleType === 'TRAINER' && opponentTeamIds.length === 0) ||
                (currentStep === 2 && (battleType === 'WILD' || battleType === 'BOSS') && customOpponents.length === 0)
              }
              className="px-8 py-3"
            >
              Next Step <ArrowRight size={18} />
            </Button>
          )}
        </div>
      </footer>

    </div>
  );
};

export default BattleSetup;