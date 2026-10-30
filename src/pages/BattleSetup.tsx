import React, { useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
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
import { PageHeader } from '../components/molecules/PageHeader';
import { launchResetUpdates, setupFieldEffects } from '../engine/battleSetup';
import { createWildPokemon } from '../utils/wildPokemon';
import { isPlayerTrainer } from '../utils/trainerRole';
import type { WildPick } from '../utils/encounters';

const STEPS = ['Trainers & Field', 'Player Roster', 'Opponent Roster', 'Review'];
// Sentence case for display (SYSTEM.md §4): "Player roster".
const displayStep = (step: string) => step.charAt(0) + step.slice(1).toLowerCase();

const BattleSetup: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  // From the Encounters page's 'Start battle' (DESIGN.md §4): a wild battle with that opponent already added
  const wildPick = (location?.state as { wildOpponent?: WildPick } | null)?.wildOpponent;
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
    opponentHazards: {},
    playerSideConditions: {},
    opponentSideConditions: {}
  });

  const [playerTrainerIds, setPlayerTrainerIds] = useState<string[]>([]);
  const [playerTeamIds, setPlayerTeamIds] = useState<string[]>([]);

  const [opponentTrainerIds, setOpponentTrainerIds] = useState<string[]>([]);
  const [opponentTeamIds, setOpponentTeamIds] = useState<string[]>([]);
  const [customOpponents, setCustomOpponents] = useState<PokemonInstance[]>([]);

  // Asymmetric Team Scaling & Active Slots Configuration
  const activeSlotsCount = Math.max(1, playerTrainerIds.length, opponentTrainerIds.length);

  // Fetch Data
  // Only this campaign's trainers and Pokémon (the room id is the campaign id); unfiltered, the setup
  // offered every campaign's trainers, and a foe from another campaign is invisible to the players.
  const campaignFilter = { field: 'campaign_id', operator: '==', value: roomId || '___none___' };
  const { data: trainers } = useFirebaseCollection<Trainer>('trainers', undefined, campaignFilter);
  const { data: pokemonInstances } = useFirebaseCollection<PokemonInstance>('pokemon_instances', undefined, campaignFilter);

  // The encounter's wild opponent goes through the same builder as 'Add wild opponent' (utils/wildPokemon.ts)
  const prefilled = React.useRef(false);
  React.useEffect(() => {
    if (!wildPick || prefilled.current || !roomId) return;
    prefilled.current = true;
    setBattleType('WILD');
    createWildPokemon(wildPick.speciesId, wildPick.level, roomId, wildPick.shiny)
      .then(p => setCustomOpponents(prev => [...prev, p]))
      .catch(e => console.error('Failed to build the wild opponent', e));
  }, [wildPick, roomId]);
  // ...and the party's trainers start selected
  const partyPicked = React.useRef(false);
  React.useEffect(() => {
    if (!wildPick || partyPicked.current || !trainers.length) return;
    partyPicked.current = true;
    setPlayerTrainerIds(trainers.filter(t => isPlayerTrainer(t as any)).map(t => t.id));
  }, [wildPick, trainers]);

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
      // Undo the previous battle's leftovers (forms, copied abilities, battle_state) on the selected Pokémon
      for (const id of [...playerTeamIds, ...opponentTeamIds]) {
        const pkmn = pokemonInstances.find(p => p.id === id);
        const updates = pkmn && launchResetUpdates(pkmn);
        if (updates) await updatePokemon(id, updates);
      }

      // 1. Initialize the session in Firestore
      await createSession(roomId, user?.uid || 'anonymous');
      
      // 2. Inject the selected combatants into the session state
      await updateSession(roomId, {
        campaign_id: roomId,
        playerTeamIds,
        opponentTeamIds,
        playerTrainerIds,
        opponentTrainerIds,
        customOpponents,
        fieldSettings,
        field_effects: setupFieldEffects(fieldSettings),
        combat_active: true,
        battle_type: battleType,
        total_team_size: Math.max(playerTeamIds.length, opponentTeamIds.length + customOpponents.length),
        active_slots_count: activeSlotsCount,
        // Rolled on an Encounters section: a catch in this battle counts for that location's area map (phase 7)
        encounter_area: wildPick?.area || null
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
      
      <header className="bg-[var(--bg-panel)] border-b border-[var(--border-subtle)] p-4 sm:p-5">
        <PageHeader
          className="max-w-5xl mx-auto !mb-0 !items-center"
          title="Encounter setup"
          description={<>Configure rules and stage combatants for room <code className="font-mono text-meta text-[var(--text-core)] break-all">{roomId}</code></>}
          actions={
          <ol aria-label="Setup steps" className="flex gap-1 sm:gap-3">
            {STEPS.map((step, idx) => {
              const state = idx === currentStep ? 'current' : idx < currentStep ? 'done' : 'todo';
              return (
                <li key={idx} aria-current={state === 'current' ? 'step' : undefined} className="flex items-center gap-2">
                  <Typography component="span" className={`grid place-items-center size-7 rounded-chip text-meta font-semibold tabular-nums ${state === 'current' ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)]' : state === 'done' ? 'bg-[var(--bg-raised)] text-[var(--text-core)] border border-[var(--color-primary)]' : 'bg-[var(--bg-surface)] text-[var(--text-subtle)] border border-[var(--border-subtle)]'}`}>
                    {idx + 1}
                  </Typography>
                  <Typography component="span" className={`max-md:sr-only text-meta whitespace-nowrap ${state === 'current' ? 'font-semibold text-[var(--text-core)]' : 'text-[var(--text-subtle)]'}`}>
                    {displayStep(step)}
                  </Typography>
                </li>
              );
            })}
          </ol>
          }
        />
      </header>

      {/* Main Content Area */}
      <main className="flex-grow p-4 sm:p-6 max-w-5xl mx-auto w-full">
        {renderStep()}
      </main>

      {/* Footer Navigation */}
      <footer className="bg-[var(--bg-panel)] border-t border-[var(--border-subtle)] p-3 sm:p-4 sticky bottom-0 z-40">
        <div className="max-w-5xl mx-auto flex justify-between items-center">
          <Button 
            variant="ghost"
            onClick={() => setCurrentStep(prev => Math.max(0, prev - 1))}
            disabled={currentStep === 0}
          >
            <ArrowLeft size={18} /> Back
          </Button>
          
          {currentStep === STEPS.length - 1 ? (
            <Button 
              variant="primary"
              onClick={handleLaunch}
              className="whitespace-nowrap"
            >
              Launch Battle <Swords size={18} />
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