import { useState, useEffect } from 'react';
import ErrorBoundary from '../components/common/ErrorBoundary';
import { useParams, useNavigate } from 'react-router-dom';
import { ChevronRight, Loader2 } from 'lucide-react';
import { subscribeToDocument, updateSession, updatePokemon, createPokemon, updateTrainer } from '../firebase/db';
import { bagCount, caughtPokemonRecord, placeCaughtPokemon, throwBall } from '../utils/capture';
import { recordAreaCaught } from '../firebase/areaMap';
import type { EncounterArea } from '../utils/encounters';
import { ballLabel } from '../engine/catching';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
import type { PokemonInstance, Trainer } from '../schema';
import { fieldOptions } from '../engine/fieldOptions';
import type { Combatant } from '../components/organisms/PokemonCombatCard';
import { BattleSideColumn } from '../components/organisms/battle/BattleSideColumn';
import { InterceptModal, type InterceptAction } from '../components/organisms/InterceptModal';
import { Typography } from '../components/atoms/Typography';

// Import Custom Hooks & Subcomponents
import { useHomebrewSync } from '../hooks/useHomebrewSync';
import { CatchAssistantModal } from '../components/organisms/battle/CatchAssistantModal';
import { BattleActionLog } from '../components/organisms/battle/BattleActionLog';
import { FieldControls } from '../components/organisms/battle/FieldControls';
import { Button } from '../components/atoms/Button';
import { Card } from '../components/atoms/Card';
import { displayName, pokemonName } from '../utils/slug';
import { SessionLoadError } from '../components/molecules/SessionLoadError';
import { MoveLoadError } from '../components/molecules/MoveLoadError';
import { useMoveDetails } from '../hooks/useMoveDetails';
import { useTurnExecution } from '../hooks/useTurnExecution';
import { useCombatLog } from '../hooks/useCombatLog';
import { useBattleDiscovery } from '../hooks/useBattleDiscovery';
import { useTargeting } from '../hooks/useTargeting';
import { useCustomAbilities } from '../hooks/useCustomAbilities';
import { showAlert, showConfirm, showPrompt } from '../store/zustand/useDialogStore';
import { Sprite } from '../components/atoms/PokemonSprite';
import { fetchMoveData } from '../utils/pokeApi/moves';
import { fetchFormData } from '../utils/pokeApi/forms';
import { transformationOption } from '../engine/transformations';
import { buildTurnOrder } from '../engine/turnOrder';
import { allocatedHits, benchCanReplace, buildCombatants, getTargetOptions, hitCountChoices, movesToLoad, passedState, resolveReplacement, SINGLE_TARGET_TYPES, turnUpdates, battleEndUpdates } from '../engine/battleSetup';
import { resolveReplacementEntries } from '../engine/TurnResolver';
import { HitAllocator } from '../components/molecules/HitAllocator';
import { PrizeMoneyDialog } from '../components/organisms/PrizeMoneyDialog';
import { useBagWriter } from '../hooks/useBagWriter';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import { battlePrizeOf, type BattlePrize } from '../utils/bagMoney';
import { TurnResolutionModal } from '../components/organisms/modals/TurnResolutionModal';
import { LevelUpHost } from '../components/organisms/modals/LevelUpDialog';
import { catchSyncWrite, levellingOf } from '../utils/levelling';
import { xpBattleOf } from '../utils/experience';
import { XpAwardDialog } from '../components/organisms/XpAwardDialog';
import { formChangeTargets, formSwapMoves, statusesInPlay } from '../engine/formTargets';
// removed MUI imports



/** "Stealth Rock, Spikes ×2": a side's hazards with their layers (`true` from setup = 1 layer). */
const hazardList = (hazards?: Record<string, boolean | number>) =>
  Object.entries(hazards || {}).filter(([, v]) => v === true || Number(v) > 0)
    .map(([h, v]) => (Number(v) > 1 ? `${displayName(h)} ×${v}` : displayName(h))).join(', ') || 'None';

/** " · Tailwind (3 turns)": a side's side conditions with turns left. */
const sideList = (conditions?: Record<string, boolean | number>) =>
  Object.entries(conditions || {}).filter(([, v]) => v === true || Number(v) > 0)
    .map(([c, v]) => ` · ${displayName(c)}${typeof v === 'number' ? ` (${v} turn${v === 1 ? '' : 's'})` : ''}`).join('');

export default function DMBattlePage() {
  const navigate = useNavigate();
  const { roomId } = useParams<{ roomId: string }>();
  // The FIGHT action carries the special transformation toggle (Mega Evolve / Ultra Burst / Terastallize)
  const [transformToggles, setTransformToggles] = useState<Record<string, boolean>>({});
  const [session, setSession] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState<any>(null);

  const { customWeathers, customTerrains, customRooms } = useHomebrewSync(roomId);

  const allWeather = fieldOptions('weather', customWeathers);
  const allTerrain = fieldOptions('terrain', customTerrains);
  const allRooms = fieldOptions('room', customRooms);

  const { data: allPokemon, error: pokemonError } = useFirebaseCollection<PokemonInstance>('pokemon_instances');
  const { data: trainers = [], error: trainersError } = useFirebaseCollection<Trainer>('trainers');
  // Prize money after a won trainer battle (TARGET Decisions 11, 19): the campaign's Bag & money settings
  const prizeCampaignId = session?.campaign_id || roomId || '';
  const { data: prizeCampaign } = useFirebaseSync<{ id: string; dm_id?: string }>('campaigns', prizeCampaignId);
  const bagMoney = useBagWriter(prizeCampaign, prizeCampaignId);
  const [prize, setPrize] = useState<BattlePrize | null>(null);
  // Catches raised to the party level this battle: their level-up dialog shows here
  const [caughtIds, setCaughtIds] = useState<string[]>([]);
  // XP mode: the End-battle experience summary, then (after a won trainer battle) the prize
  const [xpEnd, setXpEnd] = useState<{ battle: ReturnType<typeof xpBattleOf>; won: BattlePrize } | null>(null);

  // The session id is the campaign id (older sessions carry no campaign_id).
  const customAbilities = useCustomAbilities(session?.campaign_id || roomId);

  // Saved with the session, so a refresh or a hot reload keeps it
  const { actionLog, setActionLog, addLog } = useCombatLog(roomId, session);
  const [activeIntercept, setActiveIntercept] = useState<InterceptAction | null>(null);
  const [activeCatch, setActiveCatch] = useState<Combatant | null>(null);
  const [selectedBall, setSelectedBall] = useState<string>('poke-ball');
  const [selectedCapturer, setSelectedCapturer] = useState<string>('');

  // VTT Interactive Targeting State
  const { targeting: targetingInfo, start: startTargeting, pick: handleCardClick, setAllocation, setSelected, reset: handleCancelTargeting, ready: targetsReady, fightAction } = useTargeting();

  const handleEnterTargetingMode = async (attackerId: string, moveName: string) => {
    const attacker = activeCombatants.find(c => c.id === attackerId);
    if (!attacker) return;

    let targetType: string;
    try {
      const moveData = attacker.moves_details?.[moveName] || await fetchMoveData(moveName, roomId);
      targetType = moveData.target || 'selected-pokemon';
    } catch (e) {
      // No stand-in move or default target (CLEANUP_PLAN answer 4): the DM sees why the move can't be used
      await showAlert(`Couldn't load the data for ${displayName(moveName)}, so it can't be used yet. ${e instanceof Error ? e.message : ''}`.trim(), 'Move failed to load');
      return;
    }

    const { selfOrField, potentialIds, initialSelected } = getTargetOptions(targetType, attacker, activeCombatants);
    if (selfOrField) {
      await handleQueueAction(attackerId, { type: 'FIGHT', moveName, targetIds: [attackerId] });
      return;
    }

    // A multi-hit move: the DM splits its hits (the most it can roll) over the targets, Magic Missile style
    startTargeting(attacker, moveName, targetType, potentialIds, initialSelected);
  };

  /** "2 HITS" on a card while a multi-hit move's hits are being split */
  const hitLabel = (id: string) => {
    const count = targetingInfo.isActive && targetingInfo.hits > 0 ? targetingInfo.allocation[id] || 0 : 0;
    return count > 0 ? `${count} HIT${count > 1 ? 'S' : ''}` : undefined;
  };

  const handleConfirmTargets = async () => {
    if (targetingInfo.selectedIds.length === 0) return;
    await handleQueueAction(targetingInfo.attackerId, fightAction());
    handleCancelTargeting();
  };

  // Move data for the Pokémon on the field; a move that fails to load is shown, never faked (CLEANUP_PLAN answer 4)
  const activeStored = [...allPokemon, ...(session?.customOpponents || [])].filter(p => (session?.active_pokemon_ids || []).includes(p.id));
  const { details: movesDetailsCache, failed: failedMoves, retry: retryMoves } = useMoveDetails(movesToLoad(activeStored), roomId);

  useEffect(() => {
    if (!roomId) return;
    setSessionError(null);
    const unsubscribe = subscribeToDocument(
      'sessions', 
      roomId, 
      (data) => {
        setSession(data);
        setIsLoading(false);
      },
      (err) => {
        setSessionError(err);
        setIsLoading(false);
      }
    );
    return () => unsubscribe();
  }, [roomId]);

  useEffect(() => {
    if (activeCatch) {
      setSelectedBall('poke-ball');
      setSelectedCapturer('');
    }
  }, [activeCatch]);

  const opponentTeamIds: string[] = session?.opponentTeamIds || [];
  const customOpponents: PokemonInstance[] = session?.customOpponents || [];
  const turnOrder = session?.turn_order || [];

  const combatants: Combatant[] = buildCombatants(session, allPokemon, trainers, customAbilities, movesDetailsCache);

  const activePokemonIds: string[] = session?.active_pokemon_ids || [];
  
  // Filter active and benched combatants
  const activeCombatants = combatants.filter(c => activePokemonIds.includes(c.id));
  const benchedCombatants = combatants.filter(c => !activePokemonIds.includes(c.id));

  const controllableCombatants = activeCombatants.filter(c => c.current_hp > 0);
  const allActionsQueued = controllableCombatants.length > 0 && controllableCombatants.every(c => session?.queued_actions?.[c.id]);
  // A queued move whose data hasn't loaded can't be resolved: the engine would have nothing to run
  const queuedMovesUnloaded = activeCombatants.some(c => {
    const action = session?.queued_actions?.[c.id];
    return action?.type === 'FIGHT' && action.moveName && !c.moves_details?.[action.moveName];
  });

  // Resolving the round: the modal, the DM's roll answers, the dry run and the save
  const { showResolutionModal, setShowResolutionModal, dmOverrides, setDmOverrides, isExecutingTurn, handleExecuteSimulatedTurn, turnPreview } =
    useTurnExecution({ roomId, session, activeCombatants, combatants, allPokemon, customOpponents, trainers, bagWrite: bagMoney.write, queuedMovesUnloaded, setActionLog });
  // The homebrew on the field reaches the players' compendium (utils/discovery.ts)
  useBattleDiscovery(session, activeCombatants, trainers);

  const turnOrderList = (session?.turn_order || [])
    .map((t: any) => combatants.find(c => c.id === t.id))
    .filter((c): c is Combatant => c !== undefined);

  // Form change pre-fetcher hook
  useEffect(() => {
    let active = true;
    const prefetchFormStats = async () => {
      if (combatants.length === 0) return;
      
      // Every form a change_form rule (ability, item, move or status: engine/formTargets.ts) or a special transformation
      // can move each combatant into. PokéAPI's data wins for official forms (stats, types, ability, weight, sprite and
      // swapped-in moves); a homebrew form has its own. Players never resolve turns, so only this page prefetches.
      const statuses = statusesInPlay(combatants);
      const getFormChangeTargets = (combatant: any) => formChangeTargets(combatant, statuses);
      const formMoves = formSwapMoves;

      for (const cbt of combatants) {
        if (!active) break;
        const combatant = cbt as any;
        const missing = getFormChangeTargets(combatant).filter(form => !combatant.form_stats?.[form] ||
          (formMoves(combatant, form).length > 0 && !combatant.form_stats[form].moves));
        if (missing.length === 0) continue;
        const formStatsObj = { ...(combatant.form_stats || {}) };
        for (const targetForm of missing) {
          try {
            formStatsObj[targetForm] = await fetchFormData(targetForm, combatant.level || 5, roomId, formMoves(combatant, targetForm));
          } catch (e) {
            console.error("Failed to prefetch form stats for", targetForm, e);
          }
        }
        if (!active) break;
        if (customOpponents.some(c => c.id === combatant.id)) {
          const newCustoms = customOpponents.map(c => c.id === combatant.id ? { ...c, form_stats: formStatsObj } : c);
          await updateSession(roomId!, { customOpponents: newCustoms });
        } else {
          await updatePokemon(combatant.id, { form_stats: formStatsObj } as any);
        }
      }
    };

    prefetchFormStats();
    return () => {
      active = false;
    };
  }, [combatants, customOpponents, roomId]);

  useEffect(() => {
    if (session && !session.active_pokemon_ids && combatants.length > 0) {
      const count = session.active_slots_count || 1;
      const playerTrainerIds: string[] = session.playerTrainerIds || [];
      const opponentTrainerIds: string[] = session.opponentTrainerIds || [];
      const battleType = session.battle_type || 'TRAINER';

      const playerCombatants = combatants.filter(c => c.side === 'player');
      const opponentCombatants = combatants.filter(c => c.side === 'opponent');

      // Helper function to distribute starting active slots round-robin across selected trainers in party order
      const allocateActive = (sideCombatants: Combatant[], trainerIds: string[], isWild: boolean) => {
        if (isWild) {
          // Wild battles deploy all wild combatants up to the count (or all of them if wild count equals team size)
          return sideCombatants.filter(c => c.current_hp > 0).slice(0, count).map(c => c.id);
        }
        
        const activeIds: string[] = [];
        if (trainerIds.length === 0) {
          // Fallback if trainer IDs are not in the session yet
          return sideCombatants.filter(c => c.current_hp > 0).slice(0, count).map(c => c.id);
        }

        // Create a map of trainerId -> conscious Pokémon instances of that trainer (in party order)
        const trainerParties: Record<string, Combatant[]> = {};
        trainerIds.forEach(tId => {
          trainerParties[tId] = sideCombatants.filter(c => c.owner_id === tId && c.current_hp > 0);
        });

        let added = true;
        while (activeIds.length < count && added) {
          added = false;
          for (const tId of trainerIds) {
            if (activeIds.length >= count) break;
            const party = trainerParties[tId];
            if (party && party.length > 0) {
              const p = party.shift();
              if (p) {
                activeIds.push(p.id);
                added = true;
              }
            }
          }
        }
        return activeIds;
      };

      const initialActive: string[] = [
        ...allocateActive(playerCombatants, playerTrainerIds, false),
        ...allocateActive(opponentCombatants, opponentTrainerIds, battleType === 'WILD')
      ];

      updateSession(roomId!, {
        active_pokemon_ids: initialActive,
        phase: 'ACTION_SELECTION'
      });
    }
  }, [session, combatants.length, roomId]);

  // Seed the turn order once the opening active Pokémon are on the field
  useEffect(() => {
    if (!session || session.turn_order?.length > 0 || !session.active_pokemon_ids) return;
    const initialOrder = buildTurnOrder(combatants.filter(c => session.active_pokemon_ids.includes(c.id)), session);
    if (initialOrder.length === 0) return;
    updateSession(roomId!, {
      turn_order: initialOrder,
      current_turn_index: 0,
      round: session.round || 1
    });
  }, [combatants.length, roomId, session]);

  const anyError = sessionError || pokemonError || trainersError;

  if (anyError) return <SessionLoadError error={anyError} source="VTT session" onLeave={() => navigate('/')} />;

  if (isLoading || !session) {
    return (
      <div className="flex h-[100dvh] items-center justify-center bg-[var(--bg-surface)] text-[var(--text-core)] opacity-50">
        <Loader2 className="animate-spin mr-2" size={24} /> <Typography variant="h3">Loading Battle...</Typography>
      </div>
    );
  }

  const handleGlobalStateChange = async (field: string, value: any) => {
    if (!roomId) return;
    if (field === 'round') {
      await updateSession(roomId, { round: value });
    } else {
      // A DM-picked weather/terrain/room has no turn counter: it stays until changed (the engine's own setters count down)
      const counters: Record<string, null> = field === 'weather' ? { weather_turns: null, weather_source: null, weather_strong: null }
        : field === 'terrain' || field === 'room' ? { [`${field}_turns`]: null } : {};
      await updateSession(roomId, {
        field_effects: {
          ...session.field_effects,
          ...counters,
          [field]: value,
          trickRoom: field === 'room' ? (value === 'Trick Room') : (session.field_effects?.trickRoom || false)
        }
      });
    }
  };

  const updateCombatant = async (id: string, updates: Partial<PokemonInstance>) => {
    const isCustom = customOpponents.some(c => c.id === id);
    if (isCustom) {
      const newCustoms = customOpponents.map(c => c.id === id ? { ...c, ...updates } : c);
      await updateSession(roomId!, { customOpponents: newCustoms });
    } else {
      await updatePokemon(id, updates);
    }
  };

  const triggerInterceptAction = async (attacker: Combatant, defender: Combatant, moveName: string) => {
    try {
      const moveDetails = attacker.moves_details?.[moveName] || await fetchMoveData(moveName, roomId);
      setActiveIntercept({
        attacker,
        defender,
        move: {
          name: moveDetails.name,
          power: moveDetails.power || 0,
          type: moveDetails.type,
          category: moveDetails.category,
          accuracy: moveDetails.accuracy ?? 100
        }
      });
    } catch (error) {
      // No stand-in 80-power move (CLEANUP_PLAN answer 4)
      await showAlert(`Couldn't load the data for ${displayName(moveName)}, so it can't be used yet. ${error instanceof Error ? error.message : ''}`.trim(), 'Move failed to load');
    }
  };

  // calculatedDamage from the InterceptModal already includes the crit multiplier
  const handleResolveActions = async (resolutions: { targetId: string; resolution: 'miss' | 'hit' | 'crit'; calculatedDamage: number; multiplier: number }[]) => {
    if (!activeIntercept || !roomId) return;
    
    for (const res of resolutions) {
      const target = combatants.find(c => c.id === res.targetId);
      if (!target) continue;

      let finalDamage = 0;
      let logText = `${activeIntercept.attacker.name} used ${activeIntercept.move.name} on ${target.name}. `;
      
      if (res.resolution === 'miss') {
        logText += 'It missed!';
      } else {
        finalDamage = res.calculatedDamage;
        if (res.resolution === 'crit') {
          logText += 'A Critical Hit! ';
        }
        if (res.multiplier > 1) logText += "It's super effective! ";
        if (res.multiplier < 1 && res.multiplier > 0) logText += "It's not very effective... ";
        if (res.multiplier === 0) logText += "It had no effect... ";
        
        logText += `${target.name} took ${finalDamage} damage.`;

        await updateCombatant(target.id, { current_hp: Math.max(0, target.current_hp - finalDamage) });
      }

      addLog([logText]);
    }
    setActiveIntercept(null);
  };

  // "Caught it" (OUTSIDE.md 5.1): the wild Pokémon becomes the catcher's own record, in the party or else the PC
  const handleCaptureSuccess = async (pokemon: Combatant, trainerId: string, ball: string = selectedBall) => {
    if (!roomId) return;
    const trainer = trainers.find(t => t.id === trainerId);
    if (!trainer) {
      await showAlert('Pick the trainer who threw the ball.', 'No catcher');
      return;
    }
    if (bagCount(trainer.inventory, ball) < 1) {
      await showAlert(`${trainer.name} has no ${ballLabel(ball)} left.`, 'No ball');
      return;
    }
    const species = displayName(pokemon.name || pokemon.species_id);
    const nickname = await showPrompt(`Give the caught ${species} a nickname? (leave empty to keep ${species})`, species);
    const wild = customOpponents.find(c => c.id === pokemon.id);
    try {
      let newId = pokemon.id;
      let caught: PokemonInstance;
      if (wild) {
        const record = caughtPokemonRecord(wild, pokemon, { trainer, ball, campaignId: session?.campaign_id || roomId, nickname });
        newId = await createPokemon(record);
        caught = { ...record, id: newId } as PokemonInstance;
      } else {
        // A stored wild Pokémon (owner 'wild'): it changes hands
        const record = caughtPokemonRecord(pokemon, undefined, { trainer, ball, campaignId: pokemon.campaign_id || session?.campaign_id || roomId, nickname });
        await updatePokemon(pokemon.id, { ...record, battle_state: null } as Partial<PokemonInstance>);
        caught = { ...(allPokemon.find(p => p.id === pokemon.id) || pokemon), ...record, id: pokemon.id } as PokemonInstance;
      }
      const { updates, where } = placeCaughtPokemon(trainer, newId);
      await updateTrainer(trainer.id, updates);
      // the ball thrown leaves the bag (OUTSIDE.md 5.3), logged like every bag change
      await throwBall(trainer, ball, bagMoney.write);
      // A battle rolled on an Encounters section: the catch counts for that location's player area map (phase 7)
      const area = (session as { encounter_area?: EncounterArea | null } | null)?.encounter_area;
      if (area && caught.species_id) await recordAreaCaught(session?.campaign_id || roomId, area, caught.species_id).catch(err => console.error('Failed to record the catch on the area map', err));
      // Party level mode: the catch joins at the party level (TARGET Decision 20); the level-up dialog follows
      const sync = await catchSyncWrite(caught, trainer, prizeCampaign as Record<string, unknown> | null);
      if (sync) {
        await updatePokemon(newId, sync);
        setCaughtIds(ids => [...ids, newId]);
      }
      const logText = `🎉 ${trainer.name} caught the wild ${species}! It went to ${where === 'party' ? 'the party' : `the PC (${where})`}.`;
      addLog([logText]);
    } catch (err) {
      await showAlert(`The catch couldn't be saved: ${err instanceof Error ? err.message : String(err)}`, 'Catch failed');
      return;
    }

    await updateSession(roomId, {
      opponentTeamIds: opponentTeamIds.filter(id => id !== pokemon.id),
      customOpponents: customOpponents.filter(c => c.id !== pokemon.id),
      active_pokemon_ids: (session?.active_pokemon_ids || []).filter((id: string) => id !== pokemon.id),
      turn_order: turnOrder.filter((t: any) => t.id !== pokemon.id)
    });

    setActiveCatch(null);
  };

  // A throw that missed still uses the ball up (OUTSIDE.md 5.3)
  const handleCaptureMiss = async (pokemon: Combatant, trainerId: string) => {
    const trainer = trainers.find(t => t.id === trainerId);
    if (!trainer || !await throwBall(trainer, selectedBall, bagMoney.write)) return;
    const logText = `${trainer.name} threw a ${ballLabel(selectedBall)}, but the wild ${displayName(pokemon.name || pokemon.species_id)} broke free!`;
    addLog([logText]);
    setActiveCatch(null);
  };

  const handleQueueAction = async (pokemonId: string, action: any) => {
    if (!roomId || !session) return;
    const nextQueued = { ...(session.queued_actions || {}) };
    nextQueued[pokemonId] = action.type === 'FIGHT' && transformToggles[pokemonId] ? { ...action, transform: true } : action;
    setTransformToggles(prev => ({ ...prev, [pokemonId]: false }));
    await updateSession(roomId, { queued_actions: nextQueued });
  };

  const handleCancelAction = async (pokemonId: string) => {
    if (!roomId || !session) return;
    const nextQueued = { ...(session.queued_actions || {}) };
    delete nextQueued[pokemonId];
    await updateSession(roomId, { queued_actions: nextQueued });
  };

  const handleDeploy = async (pokemonId: string) => {
    if (!roomId || !session) return;
    const nextActive = [...(session.active_pokemon_ids || [])];
    if (!nextActive.includes(pokemonId)) {
      nextActive.push(pokemonId);
      await updateSession(roomId, { active_pokemon_ids: nextActive });
    }
  };

  const handleBench = async (pokemonId: string) => {
    if (!roomId || !session) return;
    const nextActive = (session.active_pokemon_ids || []).filter(id => id !== pokemonId);
    await updateSession(roomId, { active_pokemon_ids: nextActive });
  };

  const handleResolveReplacement = async (newPokemonId: string) => {
    if (!roomId || !session) return;
    const currentFaint = session.replacement_queue?.[0] || session.replacement_info;
    const updates = resolveReplacement(session, newPokemonId, combatants);
    if (!updates) return;
    // Baton Pass / Shed Tail: the replacement takes the user's stages, volatiles and substitute
    const custom = customOpponents.find(c => c.id === newPokemonId);
    const passed = passedState(session, custom || allPokemon.find(p => p.id === newPokemonId));
    if (passed && custom) (updates as any).customOpponents = customOpponents.map(c => c.id === newPokemonId ? { ...c, ...passed } : c);
    else if (passed) await updatePokemon(newPokemonId, passed as Partial<PokemonInstance>);
    // The last replacement is in: their switch-ins (hazards, Intimidate, weather, Primal Reversion) happen now, before
    // the next turn's choices (PS sim/battle.ts checkFainted + runSwitch; BATTLE.md G10)
    const entryLogs: string[] = [];
    if (updates.phase === 'ACTION_SELECTION') {
      const everyone = [...combatants, ...customOpponents.filter(c => !combatants.some(x => x.id === c.id))];
      const actives = (updates.active_pokemon_ids as string[]).map(id => everyone.find(c => c.id === id)).filter(Boolean)
        .map((c: any) => (c.id === newPokemonId && passed ? { ...c, ...passed, ...(passed.battle_state || {}) } : c));
      const entry = resolveReplacementEntries(actives, everyone, { ...session, ...updates });
      if (entry) {
        const byId = turnUpdates(entry, [...allPokemon, ...customOpponents]);
        const customIds = new Set(customOpponents.map(c => c.id));
        for (const [id, fields] of Object.entries(byId)) if (!customIds.has(id)) await updatePokemon(id, fields as Partial<PokemonInstance>);
        if (Object.keys(byId).some(id => customIds.has(id))) {
          const base = (updates as any).customOpponents || customOpponents;
          (updates as any).customOpponents = base.map((c: any) => (byId[c.id] ? { ...c, ...byId[c.id] } : c));
        }
        Object.assign(updates, entry.sessionUpdates);
        entryLogs.push(...entry.logs);
      }
    }
    // PS sim/battle-actions.ts switchIn: the 'switch' line, then runSwitch's entry effects (hazards, Intimidate)
    const sentOut = `🚀 ${combatants.find(c => c.id === newPokemonId)?.name || 'Teammate'} was sent out to replace ${currentFaint.name}!`;
    await updateSession(roomId, entryLogs.length ? { ...updates, last_round_log: [...(session.last_round_log || []), sentOut, ...entryLogs] } : updates);
    addLog([sentOut, ...entryLogs]);
  };

  // Ending the battle: NPC teams heal unless their trainer keeps damage (TARGET Decision 15); players keep their state
  const handleEndBattle = async () => {
    if (!roomId) return;
    // Who won is read before the NPC teams heal
    const won = battlePrizeOf(session, allPokemon, trainers);
    // XP mode: who fainted and who battled, read before the NPC teams heal (TARGET Decision 10)
    const levelling = levellingOf(prizeCampaign as Record<string, unknown> | null);
    const xp = levelling.levelling_mode === 'xp' ? xpBattleOf(session, allPokemon, trainers, levelling.exp_share) : null;
    const healed = battleEndUpdates(session, allPokemon, trainers);
    const count = Object.keys(healed).length;
    const ok = await showConfirm(
      count ? `End the battle? ${count} NPC Pokémon will be fully healed. Players' Pokémon keep their HP, status and PP.` : "End the battle? Players' Pokémon keep their HP, status and PP.",
      { title: 'End battle', confirmText: 'End battle' },
    );
    if (!ok) return;
    for (const [id, fields] of Object.entries(healed)) await updatePokemon(id, fields as Partial<PokemonInstance>);
    await updateSession(roomId, { combat_active: false });
    if (xp && xp.recipients.length) { setXpEnd({ battle: xp, won }); return; }
    // The players beat every opposing trainer's Pokémon: pay the prize first
    if (won.won) { setPrize(won); return; }
    navigate(`/dm/manager?campaignId=${session?.campaign_id || roomId}`);
  };

  const activeTimelineList = turnOrderList;

  // The page fills the window under the 65px campaign nav, so only the battlefield and log scroll (the whole page used to scroll too).
  return (
    <div className="flex flex-col h-[calc(100dvh-4.0625rem)] bg-[var(--bg-surface)] text-[var(--text-core)] overflow-hidden">
      
      {/* 1. FIELD DASHBOARD (TOP BAR): it wraps on phones instead of overlapping (selects, then round + resolve). */}
      <div className="bg-[var(--bg-panel)] border-b border-[var(--border-subtle)] flex flex-wrap items-center gap-2 px-3 py-2.5 shrink-0 relative z-20">
        <FieldControls session={session} allWeather={allWeather} allTerrain={allTerrain} allRooms={allRooms} onChange={handleGlobalStateChange} />

        <Button
          variant={allActionsQueued ? 'primary' : 'action'}
          onClick={() => setShowResolutionModal(true)}
          disabled={activeCombatants.length === 0 || Object.keys(session?.queued_actions || {}).length === 0 || queuedMovesUnloaded}
          className="ml-auto"
        >
          Resolve round
          <Typography component="span" className="text-meta tabular-nums" aria-label={`${Object.keys(session?.queued_actions || {}).length} of ${activeCombatants.length} actions queued`}>
            {Object.keys(session?.queued_actions || {}).length}/{activeCombatants.length}
          </Typography>
        </Button>
        <Button variant="ghost" onClick={handleEndBattle}>End battle</Button>
      </div>

      {/* Below lg the combat log sits under the battlefield instead of squeezing it to a sliver. */}
      <div className="flex flex-col lg:flex-row flex-1 overflow-hidden relative">

        {/* 2. THE ACTIVE BATTLEFIELD (CENTER STAGE) */}
        <div className="flex-1 min-h-0 flex flex-col lg:h-full bg-[var(--bg-surface)] p-4 sm:p-5 overflow-y-auto custom-scrollbar">

          <MoveLoadError failed={failedMoves} onRetry={retryMoves} />

          {/* Targeting: pick the move's target(s) on the cards below */}
          {targetingInfo.isActive && (
            <Card variant="panel" padding="md" className="mb-6 border-[var(--color-primary)] max-w-7xl mx-auto w-full relative z-30 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Typography component="h2" className="text-card text-[var(--text-core)]">
                  Targeting Mode: pick target(s) for <strong className="font-semibold text-[var(--color-primary)]">{displayName(targetingInfo.moveName)}</strong>
                </Typography>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="ghost" onClick={handleCancelTargeting}>Cancel</Button>
                  <Button variant="primary" onClick={handleConfirmTargets} disabled={!targetsReady}>
                    Confirm Targets ({targetingInfo.hits > 0 ? `${allocatedHits(targetingInfo.allocation)}/${targetingInfo.hits}` : targetingInfo.selectedIds.length})
                  </Button>
                </div>
              </div>
              {targetingInfo.hits > 0 && (
                <Typography component="p" className="text-body text-[var(--text-subtle)]">
                  {targetingInfo.minHits === targetingInfo.maxHits
                    ? `Hits: ${targetingInfo.hits}`
                    : `Hits rolled at execution: ${hitCountChoices(targetingInfo.minHits, targetingInfo.maxHits).map(c => c.label).join(' · ')}. Split all ${targetingInfo.maxHits}: if fewer land, the last target loses hits first (re-split in the turn preview).`}
                </Typography>
              )}
              {targetingInfo.hits > 0 && targetingInfo.potentialIds.length > 1 && (
                <div className="w-full sm:w-80">
                  <HitAllocator
                    targets={targetingInfo.potentialIds.map(id => { const c = combatants.find(x => x.id === id); return { id, name: c?.name || c?.species_id || id }; })}
                    allocation={targetingInfo.allocation}
                    total={targetingInfo.hits}
                    onChange={setAllocation}
                  />
                </div>
              )}
              {/* Quick selection for multi-target moves */}
              {!SINGLE_TARGET_TYPES.includes(targetingInfo.targetType) && targetingInfo.hits === 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <Typography component="span" className="text-label uppercase text-[var(--text-subtle)] mr-1">Quick select</Typography>
                  {targetingInfo.potentialIds.some(id => {
                    const c = combatants.find(x => x.id === id);
                    const attacker = combatants.find(x => x.id === targetingInfo.attackerId);
                    return c && attacker && c.side !== attacker.side;
                  }) && (
                    <Button variant="action" size="sm" onClick={() => {
                      const attacker = combatants.find(x => x.id === targetingInfo.attackerId);
                      if (!attacker) return;
                      setSelected(combatants
                        .filter(c => c.side !== attacker.side && c.current_hp > 0 && targetingInfo.potentialIds.includes(c.id))
                        .map(c => c.id));
                    }}>All opponents</Button>
                  )}
                  {targetingInfo.potentialIds.some(id => {
                    const c = combatants.find(x => x.id === id);
                    const attacker = combatants.find(x => x.id === targetingInfo.attackerId);
                    return c && attacker && c.side === attacker.side;
                  }) && (
                    <Button variant="action" size="sm" onClick={() => {
                      const attacker = combatants.find(x => x.id === targetingInfo.attackerId);
                      if (!attacker) return;
                      setSelected(combatants
                        .filter(c => c.side === attacker.side && c.current_hp > 0 && targetingInfo.potentialIds.includes(c.id))
                        .map(c => c.id));
                    }}>All allies</Button>
                  )}
                  <Button variant="action" size="sm" onClick={() => setSelected([...targetingInfo.potentialIds])}>Select all</Button>
                  <Button variant="ghost" size="sm" onClick={() => setSelected([])}>Clear</Button>
                </div>
              )}
            </Card>
          )}

          {/* Bench Replacement Wizard (Pauses Battle Selection) */}
          {session.phase === 'REPLACEMENT' && (session.replacement_queue?.length > 0 || session.replacement_info) && (() => {
            const currentFaint = session.replacement_queue?.[0] || session.replacement_info;
            if (!currentFaint) return null;
            // Bench channeling: the fainted Pokémon's own trainer's conscious benched Pokémon
            const fainted = combatants.find(c => c.id === currentFaint.pokemonId);
            const replacements = benchedCombatants.filter(b => b.side === currentFaint.side && b.current_hp > 0 && (!fainted || benchCanReplace(fainted, b)));
            return (
              <Card variant="panel" padding="md" className="mb-6 border-[var(--color-danger)] max-w-7xl mx-auto w-full space-y-3">
                <Typography component="h2" className="text-card text-[var(--text-core)]">Switch-in required</Typography>
                <Typography component="p" className="text-body text-[var(--text-subtle)]">
                  <strong className="font-semibold text-[var(--text-core)]">{pokemonName({ name: currentFaint.name })}</strong> has fainted. Pick a benched teammate to send in:
                </Typography>
                <div className="flex flex-wrap gap-2">
                  {replacements.map(b => (
                    <Button key={b.id} variant="action" onClick={() => handleResolveReplacement(b.id)} className="!justify-start h-auto py-2">
                      <Sprite url={b.sprite_url} name={b.name} sprites={b.sprites} slot="icon" />
                      <div className="flex flex-col items-start text-left">
                        <Typography component="span" className="text-body font-semibold">{pokemonName({ name: b.name })}</Typography>
                        <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">HP {b.current_hp}/{b.max_hp}{b.original_trainer ? ` · ${b.original_trainer}` : ''}</Typography>
                      </div>
                    </Button>
                  ))}
                  {replacements.length === 0 && (
                    <Typography component="p" className="text-body text-[var(--text-subtle)]">No benched teammates have HP left.</Typography>
                  )}
                </div>
              </Card>
            );
          })()}

          {/* Turn order: on phones the chips get their own scrolling line under the label (they were clipped) */}
          {session.phase !== 'REPLACEMENT' && activeTimelineList.length > 0 && (
            <ErrorBoundary>
              <Card variant="panel" padding="sm" className="mb-6 max-w-7xl mx-auto w-full flex flex-col lg:flex-row lg:items-center gap-2">
                <Typography component="h2" className="text-label uppercase text-[var(--text-subtle)] shrink-0 px-1">Turn order</Typography>
                <ol className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 min-w-0 lg:flex-1">
                  {activeTimelineList.map((c: any, i: number) => {
                    const queuedAction = session?.queued_actions?.[c.id];
                    return (
                      <li key={`timeline-${c.id}`} className="flex items-center gap-1.5 shrink-0">
                        {i > 0 && <ChevronRight size={14} className="text-[var(--text-subtle)]" aria-hidden="true" />}
                        <div
                          className={`flex items-center gap-1.5 h-9 pl-1 pr-3 rounded-control border bg-[var(--bg-surface)] ${c.side === 'player' ? 'border-[var(--color-primary)]' : 'border-[var(--color-danger)]'}`}
                          title={`${c.name} - Initiative Speed Score: ${session?.turn_order?.find((t: any) => t.id === c.id)?.initiative || 0}`}
                        >
                          <Sprite url={c.sprite_url} name={c.name} isShiny={c.is_shiny} gender={c.gender} sprites={c.sprites} slot="icon" />
                          <Typography component="span" className="text-meta text-[var(--text-core)] truncate max-w-24">{pokemonName({ name: c.name })}</Typography>
                          <Typography
                            component="span"
                            className={`size-2 rounded-full ${queuedAction ? 'bg-[var(--color-success)]' : 'bg-[var(--border-subtle)]'}`}
                            title={queuedAction ? 'Move Queued' : 'Awaiting action'}
                            aria-label={queuedAction ? 'Move queued' : 'Awaiting action'}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </Card>
            </ErrorBoundary>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 max-w-7xl mx-auto w-full">
            
            {(['player', 'opponent'] as const).map(side => (
              <BattleSideColumn
                key={side}
                side={side}
                fieldText={`Hazards: ${hazardList(session?.field_effects?.[`${side}Hazards`])}${sideList(session?.field_effects?.[`${side}SideConditions`])}`}
                active={activeCombatants.filter(c => c.side === side)}
                bench={benchedCombatants.filter(c => c.side === side)}
                allCombatants={combatants}
                onUpdate={(id, updates) => updateCombatant(id, updates)}
                onDeploy={handleDeploy}
                activeCardProps={c => ({
                  allTargets: activeCombatants,
                  onActionTriggered: (attacker, defender, move) => triggerInterceptAction(attacker, defender, move),
                  onUpdate: (id, updates) => updateCombatant(id, updates),
                  // Only a wild opponent can be caught
                  onCatchTriggered: side === 'opponent' && session?.battle_type === 'WILD' && (!c.owner_id || c.owner_id === 'wild') ? setActiveCatch : undefined,
                  queuedAction: session.queued_actions?.[c.id],
                  transformLabel: transformationOption(c, session)?.label,
                  transformOn: !!transformToggles[c.id],
                  onToggleTransform: () => setTransformToggles(prev => ({ ...prev, [c.id]: !prev[c.id] })),
                  onQueueAction: handleQueueAction,
                  onCancelAction: handleCancelAction,
                  onBench: handleBench,
                  benchedTeammates: benchedCombatants.filter(b => b.side === side),
                  onEnterTargetingMode: handleEnterTargetingMode,
                  isSelectable: targetingInfo.isActive && targetingInfo.potentialIds.includes(c.id),
                  isSelected: targetingInfo.isActive && targetingInfo.selectedIds.includes(c.id),
                  selectedLabel: hitLabel(c.id),
                  onCardClick: () => handleCardClick(c.id),
                  failedMoves: Object.keys(failedMoves),
                  bag: c.owner_id && c.owner_id !== 'wild' && trainers.some(t => t.id === c.owner_id)
                    ? { inventory: trainers.find(t => t.id === c.owner_id)?.inventory, party: combatants.filter(p => p.owner_id === c.owner_id) }
                    : undefined
                })}
              />
            ))}

          </div>
        </div>

        {/* 4. ACTION LOG (RIGHT SIDEBAR) */}
        <BattleActionLog 
          actionLog={actionLog}
          onClearLog={() => setActionLog([])}
        />
      </div>

      {/* 5. THE "PAUSE FOR ROLL" RESOLUTION MODAL */}
      <InterceptModal 
        intercept={activeIntercept} 
        allCombatants={combatants}
        fieldEffects={session?.field_effects}
        onResolve={handleResolveActions} 
      />

      {xpEnd && (
        <XpAwardDialog
          battle={xpEnd.battle}
          pokemon={allPokemon}
          campaignId={prizeCampaignId}
          onUpdate={(id, updates) => updatePokemon(id, updates)}
          onClose={() => {
            const won = xpEnd.won;
            setXpEnd(null);
            if (won.won) setPrize(won);
            else navigate(`/dm/manager?campaignId=${session?.campaign_id || roomId}`);
          }}
        />
      )}

      {/* A catch raised to the party level: its level-up (moves, evolution) */}
      <LevelUpHost pokemon={allPokemon.filter(p => caughtIds.includes(p.id))} trainers={trainers} isDM={true}
        onSave={(id, updates) => updatePokemon(id, updates)} />

      {/* VTT ROUND RESOLUTION MODAL OVERLAY */}
      {prize && (
        <PrizeMoneyDialog
          isOpen={true}
          campaignId={prizeCampaignId}
          prize={prize}
          players={prize.playerTrainerIds.map(id => ({ id, name: trainers.find(t => t.id === id)?.name || 'Trainer' }))}
          settings={bagMoney.settings}
          actor={bagMoney.actor}
          onClose={() => { setPrize(null); navigate(`/dm/manager?campaignId=${prizeCampaignId}`); }}
        />
      )}
      <TurnResolutionModal
        isOpen={showResolutionModal}
        onClose={() => setShowResolutionModal(false)}
        previewActions={turnPreview.actions}
        rolls={turnPreview.rolls}
        dmOverrides={dmOverrides}
        onOverrideChange={(key, val) => setDmOverrides(prev => ({ ...prev, [key]: val }))}
        onExecute={handleExecuteSimulatedTurn}
        isExecuting={isExecutingTurn}
      />

      {/* 6. THE Tabletop CATCHING HELPER MODAL */}
      <CatchAssistantModal
        isOpen={!!activeCatch}
        activeCatch={activeCatch}
        onClose={() => setActiveCatch(null)}
        selectedBall={selectedBall}
        setSelectedBall={setSelectedBall}
        selectedCapturer={selectedCapturer}
        setSelectedCapturer={setSelectedCapturer}
        combatants={combatants}
        handleCaptureSuccess={handleCaptureSuccess}
        handleCaptureMiss={handleCaptureMiss}
        trainers={trainers}
        round={session.round || 1}
      />


    </div>
  );
}