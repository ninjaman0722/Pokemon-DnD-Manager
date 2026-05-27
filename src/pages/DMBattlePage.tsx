import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { 
  CloudRain, Wind, Sun, Snowflake, 
  Swords, Activity, Loader2
} from 'lucide-react';
import { subscribeToDocument, updateSession, updatePokemon } from '../firebase/db';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
// @ts-ignore
import { BattleEngine } from '../engine/BattleEngine';
import type { PokemonInstance, Trainer } from '../schema';
import { PokemonCombatCard, type Combatant } from '../components/organisms/PokemonCombatCard';
import { InterceptModal, type InterceptAction } from '../components/organisms/InterceptModal';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { Sprite } from '../components/atoms/PokemonSprite';
import { Modal } from '../components/atoms/Modal';
import { fetchMoveData } from '../utils/pokeApi';
import { getTypeMultiplier } from '../engine/TypeDictionary';
import { calculateBaseRawDamage } from '../engine/DamageCalculator';
import { calculateCatchDC } from '../engine/CatchMechanics';
import { calculateInitiative } from '../engine/InitiativeTracker';
import { TurnResolutionModal } from '../components/organisms/modals/TurnResolutionModal';
import { calculateTurnPreview } from '../engine/TurnPreviewCalculator';

export default function DMBattlePage() {
  const { roomId } = useParams<{ roomId: string }>();
  const [session, setSession] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  const { data: allPokemon } = useFirebaseCollection<PokemonInstance>('pokemon_instances');
  const { data: trainers = [] } = useFirebaseCollection<Trainer>('trainers');

  const [engine, setEngine] = useState<any | null>(null);

  const [actionLog, setActionLog] = useState<{time: string, text: string}[]>([]);
  const [activeIntercept, setActiveIntercept] = useState<InterceptAction | null>(null);
  const [activeCatch, setActiveCatch] = useState<Combatant | null>(null);
  const [selectedBall, setSelectedBall] = useState<string>('poke-ball');
  const [selectedCapturer, setSelectedCapturer] = useState<string>('');

  // VTT Interactive Targeting State
  const [targetingInfo, setTargetingInfo] = useState<{
    isActive: boolean;
    attackerId: string;
    moveName: string;
    targetType: string;
    potentialIds: string[];
    selectedIds: string[];
  }>({
    isActive: false,
    attackerId: '',
    moveName: '',
    targetType: 'selected-pokemon',
    potentialIds: [],
    selectedIds: []
  });

  const handleEnterTargetingMode = async (attackerId: string, moveName: string) => {
    try {
      const moveData = await fetchMoveData(moveName, roomId);
      const targetType = moveData.target || 'selected-pokemon';
      const attacker = combatants.find(c => c.id === attackerId);
      if (!attacker) return;

      const potentialOpponents = combatants.filter(c => c.side !== attacker.side && c.current_hp > 0).map(c => c.id);
      const potentialAllies = combatants.filter(c => c.side === attacker.side && c.current_hp > 0).map(c => c.id);
      const allOthers = combatants.filter(c => c.id !== attackerId && c.current_hp > 0).map(c => c.id);

      let potentials: string[] = [];
      let initialSelected: string[] = [];

      switch (targetType) {
        case 'selected-pokemon':
        case 'specific-move':
        case 'random-opponent':
          potentials = potentialOpponents;
          break;
        case 'user-or-ally':
          potentials = potentialAllies;
          break;
        case 'ally':
          potentials = potentialAllies.filter(id => id !== attackerId);
          break;
        case 'all-opponents':
          potentials = potentialOpponents;
          initialSelected = potentialOpponents;
          break;
        case 'all-other-pokemon':
          potentials = allOthers;
          initialSelected = allOthers;
          break;
        case 'user':
        case 'users-field':
        case 'opponents-field':
        case 'entire-field':
          await handleQueueAction(attackerId, {
            type: 'FIGHT',
            moveName: moveName,
            targetIds: [attackerId]
          });
          return;
        default:
          potentials = potentialOpponents;
          break;
      }

      setTargetingInfo({
        isActive: true,
        attackerId,
        moveName,
        targetType,
        potentialIds: potentials,
        selectedIds: initialSelected
      });
    } catch (e) {
      console.error("Failed to enter targeting mode", e);
      const attacker = combatants.find(c => c.id === attackerId);
      if (attacker) {
        const potentialOpponents = combatants.filter(c => c.side !== attacker.side && c.current_hp > 0).map(c => c.id);
        setTargetingInfo({
          isActive: true,
          attackerId,
          moveName,
          targetType: 'selected-pokemon',
          potentialIds: potentialOpponents,
          selectedIds: []
        });
      }
    }
  };

  const handleCardClick = (cardId: string) => {
    if (!targetingInfo.isActive || !targetingInfo.potentialIds.includes(cardId)) return;

    const isSingleTarget = [
      'selected-pokemon',
      'specific-move',
      'random-opponent',
      'user-or-ally',
      'ally'
    ].includes(targetingInfo.targetType);

    setTargetingInfo(prev => {
      if (isSingleTarget) {
        const newSelection = prev.selectedIds.includes(cardId) ? [] : [cardId];
        return { ...prev, selectedIds: newSelection };
      } else {
        const newSelection = prev.selectedIds.includes(cardId)
          ? prev.selectedIds.filter(id => id !== cardId)
          : [...prev.selectedIds, cardId];
        return { ...prev, selectedIds: newSelection };
      }
    });
  };

  const handleConfirmTargets = async () => {
    if (targetingInfo.selectedIds.length === 0) return;
    await handleQueueAction(targetingInfo.attackerId, {
      type: 'FIGHT',
      moveName: targetingInfo.moveName,
      targetIds: targetingInfo.selectedIds
    });
    setTargetingInfo({
      isActive: false,
      attackerId: '',
      moveName: '',
      targetType: 'selected-pokemon',
      potentialIds: [],
      selectedIds: []
    });
  };

  const handleCancelTargeting = () => {
    setTargetingInfo({
      isActive: false,
      attackerId: '',
      moveName: '',
      targetType: 'selected-pokemon',
      potentialIds: [],
      selectedIds: []
    });
  };

  // VTT Simulator Queuing & Execution state variables
  const [showResolutionModal, setShowResolutionModal] = useState(false);
  const [dmOverrides, setDmOverrides] = useState<Record<string, any>>({});
  const [isExecutingTurn, setIsExecutingTurn] = useState(false);

  useEffect(() => {
    if (!roomId) return;
    const unsubscribe = subscribeToDocument('sessions', roomId, (data) => {
      setSession(data);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [roomId]);

  useEffect(() => {
    if (activeCatch) {
      setSelectedBall('poke-ball');
      setSelectedCapturer('');
    }
  }, [activeCatch]);

  const playerTeamIds: string[] = session?.playerTeamIds || [];
  const opponentTeamIds: string[] = session?.opponentTeamIds || [];
  const customOpponents: PokemonInstance[] = session?.customOpponents || [];
  const turnOrder = session?.turn_order || [];

  const combatants: Combatant[] = [];

  const getTrainerName = (ownerId: string, originalTrainer?: string) => {
    if (!ownerId || ownerId === 'wild') return originalTrainer || 'Wild';
    const trainer = trainers.find(t => t.id === ownerId);
    return trainer ? trainer.name : (originalTrainer || 'Unknown Trainer');
  };

  playerTeamIds.forEach(id => {
    const p = allPokemon.find(p => p.id === id);
    if (p) {
      const trainerName = getTrainerName(p.owner_id, p.original_trainer);
      combatants.push({
        ...p,
        side: 'player',
        original_trainer: trainerName,
        initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative || 0
      });
    }
  });

  opponentTeamIds.forEach(id => {
    const p = allPokemon.find(p => p.id === id);
    if (p) {
      const trainerName = getTrainerName(p.owner_id, p.original_trainer);
      combatants.push({
        ...p,
        side: 'opponent',
        original_trainer: trainerName,
        initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative || 0
      });
    }
  });

  customOpponents.forEach(p => {
    const trainerName = getTrainerName(p.owner_id || 'wild', p.original_trainer);
    combatants.push({
      ...p,
      side: 'opponent',
      original_trainer: trainerName,
      initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative || 0
    });
  });

  const activePokemonIds: string[] = session?.active_pokemon_ids || [];
  
  // Filter active and benched combatants
  const activeCombatants = combatants.filter(c => activePokemonIds.includes(c.id));
  const benchedCombatants = combatants.filter(c => !activePokemonIds.includes(c.id));

  const controllableCombatants = activeCombatants.filter(c => c.current_hp > 0);
  const allActionsQueued = controllableCombatants.length > 0 && controllableCombatants.every(c => session?.queued_actions?.[c.id]);

  const turnOrderList = (session?.turn_order || [])
    .map((t: any) => activeCombatants.find(c => c.id === t.id))
    .filter((c): c is Combatant => c !== undefined);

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

  useEffect(() => {
    if (combatants.length > 0 && !engine && session) {
      const playerTeam = combatants.filter(c => c.side === 'player');
      const opponentTeam = combatants.filter(c => c.side === 'opponent');
      
      const newEngine = new BattleEngine();
      newEngine.initializeField(playerTeam, opponentTeam);
      
      if (!session.turn_order || session.turn_order.length === 0) {
        updateSession(roomId!, { 
          turn_order: newEngine.turnOrder,
          current_turn_index: 0,
          round: 1
        });
      }
      
      setEngine(newEngine);
    }
  }, [combatants.length, engine, roomId, session]);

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
      await updateSession(roomId, {
        field_effects: {
          ...session.field_effects,
          [field]: value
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
      const moveDetails = await fetchMoveData(moveName, roomId);
      
      const typeMultiplier = getTypeMultiplier(moveDetails.type, defender.types || []);
      
      const rawDamage = calculateBaseRawDamage(
        attacker,
        defender,
        {
          category: moveDetails.category,
          type: moveDetails.type,
          power: moveDetails.power
        },
        typeMultiplier
      );

      setActiveIntercept({
        attacker,
        defender,
        move: {
          name: moveDetails.name,
          power: moveDetails.power || 0,
          type: moveDetails.type,
          category: moveDetails.category,
          accuracy: moveDetails.accuracy ?? 100
        },
        calculatedDamage: rawDamage,
        multiplier: typeMultiplier
      });
    } catch (error) {
      console.error("Failed to intercept combat action:", error);
      setActiveIntercept({
        attacker,
        defender,
        move: { name: moveName, power: 80, type: 'normal', category: 'physical', accuracy: 100 },
        calculatedDamage: 30, 
        multiplier: 1.0
      });
    }
  };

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
          finalDamage = Math.floor(finalDamage * 1.5);
          logText += 'A Critical Hit! ';
        }
        if (res.multiplier > 1) logText += "It's super effective! ";
        if (res.multiplier < 1 && res.multiplier > 0) logText += "It's not very effective... ";
        if (res.multiplier === 0) logText += "It had no effect... ";
        
        logText += `${target.name} took ${finalDamage} damage.`;

        await updateCombatant(target.id, { current_hp: Math.max(0, target.current_hp - finalDamage) });
      }

      setActionLog(prev => [{ time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}), text: logText }, ...prev]);
    }
    setActiveIntercept(null);
  };

  const handleCaptureSuccess = async (pokemon: Combatant, trainerId: string) => {
    if (!roomId) return;
    
    const trainerName = combatants.find(c => c.owner_id === trainerId)?.original_trainer || 'a Player';
    const logText = `🎉 SUCCESS! ${trainerName} captured the wild ${pokemon.name || pokemon.species_id}!`;
    setActionLog(prev => [{ time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}), text: logText }, ...prev]);
    
    await updateCombatant(pokemon.id, { 
      owner_id: trainerId,
      current_hp: pokemon.max_hp
    });

    const nextOpponents = opponentTeamIds.filter(id => id !== pokemon.id);
    const nextCustoms = customOpponents.filter(c => c.id !== pokemon.id);
    const nextTurnOrder = turnOrder.filter((t: any) => t.id !== pokemon.id);

    await updateSession(roomId, {
      opponentTeamIds: nextOpponents,
      customOpponents: nextCustoms,
      turn_order: nextTurnOrder
    });

    setActiveCatch(null);
  };

  const handleQueueAction = async (pokemonId: string, action: any) => {
    if (!roomId || !session) return;
    const nextQueued = { ...(session.queued_actions || {}) };
    nextQueued[pokemonId] = action;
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
    const faintId = session.replacement_info?.pokemonId;
    
    const nextActive = (session.active_pokemon_ids || []).map((id: string) => 
      id === faintId ? newPokemonId : id
    );
    if (!nextActive.includes(newPokemonId)) {
      nextActive.push(newPokemonId);
    }
    
    await updateSession(roomId, {
      active_pokemon_ids: nextActive,
      phase: 'ACTION_SELECTION',
      replacement_info: null,
      round: (session.round || 1) + 1,
      current_turn_index: 0
    });
    
    setActionLog(prev => [{
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text: `🚀 ${combatants.find(c => c.id === newPokemonId)?.name || 'Teammate'} was sent out to replace ${session.replacement_info?.name}!`
    }, ...prev]);
  };

  const handleExecuteSimulatedTurn = async () => {
    setIsExecutingTurn(true);
    
    const isTrickRoom = session?.field_effects?.trickRoom === true;
    const { previewActions } = calculateTurnPreview(
      activeCombatants,
      session.queued_actions || {},
      isTrickRoom,
      dmOverrides
    );

    const nextLogs: string[] = [];
    const hpUpdates: Record<string, number> = {};
    const statusUpdates: Record<string, any[]> = {};
    let isFaintOccurred = false;
    let faintInfo: any = null;

    const activeStates = JSON.parse(JSON.stringify(activeCombatants));
    const findActive = (id: string) => activeStates.find((c: any) => c.id === id);

    for (const preview of previewActions) {
      const actor = findActive(preview.pokemonId);
      if (!actor || actor.current_hp === 0) continue;

      let actorLogName = actor.name || actor.species_id;

      // 1. Resolve Pre-Move Volatile Checks from overrides
      const wakeUpKey = `willWakeUp_${actor.id}`;
      const thawKey = `willThaw_${actor.id}`;
      const snapKey = `willSnapOutOfConfusion_${actor.id}`;
      const hurtKey = `willHurtSelfInConfusion_${actor.id}`;
      const paraKey = `isFullyParalyzed_${actor.id}`;
      const loveKey = `isImmobilizedByLove_${actor.id}`;

      let isImmobilized = false;

      // A. Sleep
      if (actor.status_conditions?.some((s: any) => ['asleep', 'sleep'].includes(s.type.toLowerCase()))) {
        if (dmOverrides[wakeUpKey] === true) {
          actor.status_conditions = actor.status_conditions.filter((s: any) => !['asleep', 'sleep'].includes(s.type.toLowerCase()));
          nextLogs.push(`☀️ ${actorLogName} woke up!`);
          statusUpdates[actor.id] = actor.status_conditions;
        } else {
          isImmobilized = true;
          nextLogs.push(`💤 ${actorLogName} is fast asleep.`);
        }
      }
      // B. Freeze
      else if (actor.status_conditions?.some((s: any) => ['frozen', 'freeze'].includes(s.type.toLowerCase()))) {
        if (dmOverrides[thawKey] === true) {
          actor.status_conditions = actor.status_conditions.filter((s: any) => !['frozen', 'freeze'].includes(s.type.toLowerCase()));
          nextLogs.push(`🔥 ${actorLogName} thawed out!`);
          statusUpdates[actor.id] = actor.status_conditions;
        } else {
          isImmobilized = true;
          nextLogs.push(`❄️ ${actorLogName} is frozen solid.`);
        }
      }
      // C. Love/Infatuation
      else if (actor.status_conditions?.some((s: any) => ['infatuated', 'infatuation'].includes(s.type.toLowerCase()))) {
        if (dmOverrides[loveKey] === true) {
          isImmobilized = true;
          nextLogs.push(`💖 ${actorLogName} is immobilized by love!`);
        }
      }
      // D. Paralysis
      else if (actor.status_conditions?.some((s: any) => ['paralyzed', 'paralysis'].includes(s.type.toLowerCase()))) {
        if (dmOverrides[paraKey] === true) {
          isImmobilized = true;
          nextLogs.push(`⚡ ${actorLogName} is fully paralyzed!`);
        }
      }
      // E. Confusion
      else if (actor.status_conditions?.some((s: any) => ['confused', 'confusion'].includes(s.type.toLowerCase()))) {
        if (dmOverrides[snapKey] === true) {
          actor.status_conditions = actor.status_conditions.filter((s: any) => !['confused', 'confusion'].includes(s.type.toLowerCase()));
          nextLogs.push(`💫 ${actorLogName} snapped out of confusion!`);
          statusUpdates[actor.id] = actor.status_conditions;
        } else if (dmOverrides[hurtKey] === true) {
          isImmobilized = true;
          const selfDmg = Math.max(1, Math.floor(actor.max_hp * 0.1));
          actor.current_hp = Math.max(0, actor.current_hp - selfDmg);
          nextLogs.push(`💫 ${actorLogName} hurt itself in confusion! (-${selfDmg} HP)`);
          hpUpdates[actor.id] = actor.current_hp;
          if (actor.current_hp === 0) {
            nextLogs.push(`💀 ${actorLogName} fainted!`);
            isFaintOccurred = true;
            faintInfo = { pokemonId: actor.id, name: actorLogName, side: actor.side, ownerId: actor.owner_id || '' };
          }
        }
      }

      if (isImmobilized) continue;

      if (preview.type === 'SWITCH' && preview.actionDetails.newPokemonId) {
        const newPokemon = combatants.find(c => c.id === preview.actionDetails.newPokemonId);
        const newName = newPokemon?.name || 'teammate';
        nextLogs.push(`🏃 ${actorLogName} switched out for ${newName}!`);
        
        const nextActive = (session.active_pokemon_ids || []).filter((id: string) => id !== actor.id);
        if (!nextActive.includes(preview.actionDetails.newPokemonId)) {
          nextActive.push(preview.actionDetails.newPokemonId);
        }
        await updateSession(roomId!, { active_pokemon_ids: nextActive });
        continue;
      }

      if (preview.type === 'FIGHT' && preview.actionDetails.moveName) {
        const moveName = preview.actionDetails.moveName;
        nextLogs.push(`⚔️ ${actorLogName} used ${moveName.replace(/-/g, ' ')}!`);

        for (const res of preview.targetResolutions) {
          const target = findActive(res.targetId);
          if (!target || target.current_hp === 0) continue;

          let targetLogName = target.name || target.species_id;

          const hitKey = `willHit_${actor.id}_with_${moveName.replace(/ /g, '_')}_on_${target.id}`;
          const isHit = dmOverrides[hitKey] ?? true;

          if (!isHit) {
            nextLogs.push(`❌ The attack missed ${targetLogName}!`);
            continue;
          }

          const dmg = res.expectedDamage;
          target.current_hp = Math.max(0, target.current_hp - dmg);
          hpUpdates[target.id] = target.current_hp;

          let damageLog = `💥 ${targetLogName} took ${dmg} damage.`;
          if (res.resolutionText && res.resolutionText.includes('Critical')) {
            damageLog = `✨ Critical Hit! ${damageLog}`;
          }
          if (res.multiplier > 1) {
            damageLog += ` It's super effective!`;
          } else if (res.multiplier < 1 && res.multiplier > 0) {
            damageLog += ` It's not very effective...`;
          } else if (res.multiplier === 0) {
            damageLog += ` It has no effect...`;
          }
          nextLogs.push(damageLog);

          if (target.current_hp === 0) {
            nextLogs.push(`💀 ${targetLogName} fainted!`);
            isFaintOccurred = true;
            faintInfo = {
              pokemonId: target.id,
              name: targetLogName,
              side: target.side,
              ownerId: target.owner_id || ''
            };
          } else {
            // Apply secondary Move Ailments
            const effectKey = `willApplyEffect_${moveName.replace(/ /g, '_')}_on_${target.id}`;
            if (dmOverrides[effectKey] === true) {
              const move = (actor.moves_details?.[moveName] || {}) as any;
              const ailment = move.meta?.ailment?.name || move.ailment?.name;
              
              let statusType: string | null = null;
              if (ailment === 'paralysis') statusType = 'Paralyzed';
              else if (ailment === 'burn') statusType = 'Burned';
              else if (ailment === 'poison') statusType = 'Poisoned';
              else if (ailment === 'sleep') statusType = 'Asleep';
              else if (ailment === 'freeze') statusType = 'Frozen';
              else if (ailment === 'confusion') statusType = 'Confused';

              if (statusType) {
                target.status_conditions = target.status_conditions || [];
                if (!target.status_conditions.some((s: any) => s.type.toLowerCase() === statusType!.toLowerCase())) {
                  target.status_conditions.push({ type: statusType, turns_active: 0 });
                  statusUpdates[target.id] = target.status_conditions;
                  nextLogs.push(`💫 ${targetLogName} was afflicted with ${statusType}!`);
                }
              }
            }

            // Apply target contact abilities on attacker
            const targetAbility = target.ability_id?.toLowerCase();
            const move = (actor.moves_details?.[moveName] || { category: 'physical' }) as any;
            
            if (move.category === 'physical') {
              const staticKey = `willTriggerStatic_${target.id}_on_${actor.id}`;
              const fbKey = `willTriggerFlameBody_${target.id}_on_${actor.id}`;
              const ppKey = `willTriggerPoisonPoint_${target.id}_on_${actor.id}`;
              const ccKey = `willTriggerCuteCharm_${target.id}_on_${actor.id}`;
              const esKey = `willTriggerEffectSpore_${target.id}_on_${actor.id}`;

              let contactAfflicted: string | null = null;

              if (targetAbility === 'static' && dmOverrides[staticKey] === true) {
                contactAfflicted = 'Paralyzed';
              } else if ((targetAbility === 'flame-body' || targetAbility === 'flamebody') && dmOverrides[fbKey] === true) {
                contactAfflicted = 'Burned';
              } else if ((targetAbility === 'poison-point' || targetAbility === 'poisonpoint') && dmOverrides[ppKey] === true) {
                contactAfflicted = 'Poisoned';
              } else if ((targetAbility === 'cute-charm' || targetAbility === 'cutecharm') && dmOverrides[ccKey] === true) {
                contactAfflicted = 'Confused';
              } else if ((targetAbility === 'effect-spore' || targetAbility === 'effectspore') && dmOverrides[esKey] === true) {
                contactAfflicted = 'Poisoned';
              }

              if (contactAfflicted) {
                actor.status_conditions = actor.status_conditions || [];
                if (!actor.status_conditions.some((s: any) => s.type.toLowerCase() === contactAfflicted!.toLowerCase())) {
                  actor.status_conditions.push({ type: contactAfflicted, turns_active: 0 });
                  statusUpdates[actor.id] = actor.status_conditions;
                  nextLogs.push(`💥 ${targetLogName}'s ${targetAbility.replace(/-/g, ' ')} afflicted ${actorLogName} with ${contactAfflicted}!`);
                }
              }
            }
          }
        }
      }
    }

    // E. ROUND-END ENVIRONMENTAL & STATUS TICKS (FULLY AUTOMATED)
    for (const c of activeStates) {
      if (c.current_hp === 0) continue;

      let logName = c.name || c.species_id;
      let hpChanged = false;
      let statusChanged = false;

      // 1. Weather sandstorm damage
      if (session.field_effects?.weather === 'Sandstorm') {
        const isImmune = c.types?.some((t: string) => ['rock', 'ground', 'steel'].includes(t.toLowerCase())) ||
                         ['sand-veil', 'sand-rush', 'sand-force', 'magic-guard'].includes(c.ability_id?.toLowerCase());
        if (!isImmune) {
          const dmg = Math.max(1, Math.floor(c.max_hp / 16));
          c.current_hp = Math.max(0, c.current_hp - dmg);
          nextLogs.push(`🌪️ ${logName} is buffeted by the sandstorm! (-${dmg} HP)`);
          hpChanged = true;
        }
      }

      // 2. Terrain Grassy healing
      if (session.field_effects?.terrain === 'Grassy' && c.current_hp > 0) {
        const isFloating = ['levitate'].includes(c.ability_id?.toLowerCase()) || c.types?.some((t: string) => t.toLowerCase() === 'flying');
        if (!isFloating && c.current_hp < c.max_hp) {
          const heal = Math.max(1, Math.floor(c.max_hp / 16));
          c.current_hp = Math.min(c.max_hp, c.current_hp + heal);
          nextLogs.push(`🌿 Grassy Terrain healed ${logName}! (+${heal} HP)`);
          hpChanged = true;
        }
      }

      // 3. Held Item leftovers recovery
      if (c.held_item_id?.toLowerCase() === 'leftovers' && c.current_hp > 0 && c.current_hp < c.max_hp) {
        const heal = Math.max(1, Math.floor(c.max_hp / 16));
        c.current_hp = Math.min(c.max_hp, c.current_hp + heal);
        nextLogs.push(`🎒 ${logName}'s Leftovers restored HP! (+${heal} HP)`);
        hpChanged = true;
      }

      // 4. Ability Speed Boost
      if (['speed-boost', 'speedboost'].includes(c.ability_id?.toLowerCase()) && c.current_hp > 0) {
        const stages = { ...(c.stat_stages || {}) };
        const currentSpeed = stages.speed || 0;
        if (currentSpeed < 6) {
          stages.speed = currentSpeed + 1;
          await updateCombatant(c.id, { stat_stages: stages });
          nextLogs.push(`📈 ${logName}'s Speed Boost increased its Speed stage!`);
        }
      }

      // 5. Ability Moody
      if (c.ability_id?.toLowerCase() === 'moody' && c.current_hp > 0) {
        const stages = { ...(c.stat_stages || {}) };
        const stats = ['attack', 'defense', 'special-attack', 'special-defense', 'speed'];
        
        const boostStat = stats[Math.floor(Math.random() * stats.length)];
        stages[boostStat] = Math.min(6, (stages[boostStat] || 0) + 2);
        
        const lowerStats = stats.filter(s => s !== boostStat);
        const lowerStat = lowerStats[Math.floor(Math.random() * lowerStats.length)];
        stages[lowerStat] = Math.max(-6, (stages[lowerStat] || 0) - 1);
        
        await updateCombatant(c.id, { stat_stages: stages });
        nextLogs.push(`🔮 Moody triggered on ${logName}: rose +2 ${boostStat.replace('-', ' ')}, lowered -1 ${lowerStat.replace('-', ' ')}!`);
      }

      // 6. Status conditions ticks (Burn, Poison, Bad Poison)
      const conditions = c.status_conditions || [];
      for (const cond of conditions) {
        const type = cond.type.toLowerCase();
        if (['burned', 'burn'].includes(type) && c.current_hp > 0) {
          const dmg = Math.max(1, Math.floor(c.max_hp * 0.0625));
          c.current_hp = Math.max(0, c.current_hp - dmg);
          nextLogs.push(`🔥 ${logName} takes damage from its burn! (-${dmg} HP)`);
          hpChanged = true;
        } else if (['poisoned', 'poison'].includes(type) && c.current_hp > 0) {
          const dmg = Math.max(1, Math.floor(c.max_hp * 0.125));
          c.current_hp = Math.max(0, c.current_hp - dmg);
          nextLogs.push(`🤢 ${logName} is hurt by poison! (-${dmg} HP)`);
          hpChanged = true;
        } else if (['badly poisoned', 'bad_poison'].includes(type) && c.current_hp > 0) {
          const T = (cond.turns_active || 0) + 1;
          const dmg = Math.max(1, Math.floor((c.max_hp * T) / 16));
          c.current_hp = Math.max(0, c.current_hp - dmg);
          cond.turns_active = T;
          nextLogs.push(`💀 ${logName} takes heavy damage from poison! (-${dmg} HP)`);
          hpChanged = true;
          statusChanged = true;
        }
      }

      // Update HP and status ticks
      if (hpChanged) {
        hpUpdates[c.id] = c.current_hp;
      }
      if (statusChanged) {
        statusUpdates[c.id] = c.status_conditions;
      }

      // Process Round-End Faints
      if (c.current_hp === 0) {
        nextLogs.push(`💀 ${logName} fainted!`);
        isFaintOccurred = true;
        faintInfo = {
          pokemonId: c.id,
          name: logName,
          side: c.side,
          ownerId: c.owner_id || ''
        };
      }
    }

    for (const [id, hp] of Object.entries(hpUpdates)) {
      await updateCombatant(id, { current_hp: hp });
    }
    for (const [id, conds] of Object.entries(statusUpdates)) {
      await updateCombatant(id, { status_conditions: conds });
    }

    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const formattedLogs = nextLogs.map(text => ({ time: timestamp, text }));
    setActionLog(prev => [...formattedLogs, ...prev]);

    const roundUpdates: any = {
      queued_actions: {},
    };

    if (isFaintOccurred && faintInfo) {
      roundUpdates.phase = 'REPLACEMENT';
      roundUpdates.replacement_info = faintInfo;
    } else {
      roundUpdates.phase = 'ACTION_SELECTION';
      roundUpdates.round = (session.round || 1) + 1;
      
      const nextTurnOrder = activeCombatants.map(c => {
        const score = calculateInitiative(c, null, 0, isTrickRoom);
        return { id: c.id, initiative: score };
      }).sort((a, b) => b.initiative - a.initiative);

      roundUpdates.turn_order = nextTurnOrder;
      roundUpdates.current_turn_index = 0;
    }

    await updateSession(roomId!, roundUpdates);

    setDmOverrides({});
    setShowResolutionModal(false);
    setIsExecutingTurn(false);
  };

  // Get preview data for resolution modal
  const previewData = calculateTurnPreview(
    activeCombatants,
    session.queued_actions || {},
    session.field_effects?.trickRoom === true,
    dmOverrides
  );

  return (
    <div className="flex flex-col h-[100dvh] bg-[var(--bg-surface)] text-[var(--text-core)] font-sans overflow-hidden">
      
      {/* 1. GLOBAL FIELD DASHBOARD (TOP BAR) */}
      <div className="h-16 bg-[var(--bg-panel)] border-b border-[var(--border-subtle)] flex justify-between items-center px-4 shrink-0 shadow-md relative z-20">
        
        {/* Left: Weather & Terrain */}
        <div className="flex items-center gap-4">
          <div className="flex items-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-1 shadow-inner">
            <button 
              onClick={() => handleGlobalStateChange('weather', 'Clear')}
              className={`p-2 rounded-md transition-colors ${session.field_effects?.weather === 'Clear' ? 'bg-[var(--color-brand)] text-white shadow-md' : 'opacity-50 hover:opacity-100'}`}
              title="Clear Weather"
            ><Sun size={16} /></button>
            <button 
              onClick={() => handleGlobalStateChange('weather', 'Rain')}
              className={`p-2 rounded-md transition-colors ${session.field_effects?.weather === 'Rain' ? 'bg-[var(--color-brand)] text-white shadow-md' : 'opacity-50 hover:opacity-100'}`}
              title="Rain"
            ><CloudRain size={16} /></button>
            <button 
              onClick={() => handleGlobalStateChange('weather', 'Sandstorm')}
              className={`p-2 rounded-md transition-colors ${session.field_effects?.weather === 'Sandstorm' ? 'bg-orange-600 text-white shadow-md' : 'opacity-50 hover:opacity-100'}`}
              title="Sandstorm"
            ><Wind size={16} /></button>
            <button 
              onClick={() => handleGlobalStateChange('weather', 'Hail')}
              className={`p-2 rounded-md transition-colors ${session.field_effects?.weather === 'Hail' ? 'bg-cyan-600 text-white shadow-md' : 'opacity-50 hover:opacity-100'}`}
              title="Hail"
            ><Snowflake size={16} /></button>
          </div>

          <div className="h-8 w-px bg-[var(--border-subtle)] mx-2"></div>

          <select 
            value={session.field_effects?.terrain || 'None'}
            onChange={(e) => handleGlobalStateChange('terrain', e.target.value)}
            className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-core)] text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-[var(--color-brand)] font-bold shadow-inner cursor-pointer mr-2"
          >
            <option value="None">No Terrain</option>
            <option value="Electric">Electric Terrain</option>
            <option value="Grassy">Grassy Terrain</option>
            <option value="Misty">Misty Terrain</option>
            <option value="Psychic">Psychic Terrain</option>
          </select>

          <button
            onClick={() => handleGlobalStateChange('trickRoom', !session.field_effects?.trickRoom)}
            className={`py-2 px-3 rounded-lg transition-colors font-bold text-xs uppercase tracking-wider border cursor-pointer ${session.field_effects?.trickRoom ? 'bg-purple-900/50 text-purple-300 border-purple-500 shadow-md' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] opacity-50 hover:opacity-100'}`}
            title="Trick Room Toggle"
          >
            🔮 Trick Room
          </button>
        </div>

        {/* Center: Round Tracker */}
        <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2 flex items-center gap-4">
          <button onClick={() => handleGlobalStateChange('round', Math.max(1, (session.round || 1) - 1))} className="opacity-50 hover:opacity-100 text-xl font-black cursor-pointer">-</button>
          <div className="flex flex-col items-center select-none" title="Round Tracker">
            <Typography variant="label" className="leading-none mb-1">Round</Typography>
            <Typography variant="h1" className="leading-none">{session.round || 1}</Typography>
          </div>
          <button onClick={() => handleGlobalStateChange('round', (session.round || 1) + 1)} className="opacity-50 hover:opacity-100 text-xl font-black cursor-pointer">+</button>
        </div>

        {/* Right: Resolve Round Actions */}
        <div className="flex items-center gap-4">
          <Button 
            variant="primary"
            onClick={() => setShowResolutionModal(true)}
            disabled={activeCombatants.length === 0 || Object.keys(session?.queued_actions || {}).length === 0}
            className={`px-5 py-2.5 text-xs font-bold bg-gradient-to-r from-red-600 via-orange-500 to-red-600 border-none hover:from-red-500 hover:to-orange-500 text-white shadow-md relative overflow-hidden group uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-all duration-300 ${
              allActionsQueued 
                ? 'animate-pulse ring-2 ring-red-500 shadow-[0_0_20px_rgba(239,68,68,0.5)] border-red-400 scale-[1.02]' 
                : 'opacity-85 hover:opacity-100'
            }`}
          >
            <span>Resolve Round Actions ⚔️</span>
            <span className="text-[10px] bg-slate-950/40 px-1.5 py-0.5 rounded font-mono font-normal">
              {Object.keys(session?.queued_actions || {}).length}/{activeCombatants.length}
            </span>
          </Button>
        </div>

      </div>

      <div className="flex flex-1 overflow-hidden relative">
        
        {/* 2. THE ACTIVE BATTLEFIELD (CENTER STAGE) */}
        <div className="flex-1 flex flex-col h-full bg-[var(--bg-surface)] p-6 overflow-y-auto custom-scrollbar">
          
          {/* VTT Interactive Targeting Banner */}
          {targetingInfo.isActive && (
            <div className="mb-6 p-4 bg-gradient-to-r from-amber-600/90 via-yellow-500/90 to-amber-600/90 border-2 border-amber-400 backdrop-blur-md rounded-2xl shadow-[0_0_30px_rgba(245,158,11,0.4)] flex justify-between items-center px-6 max-w-7xl mx-auto w-full animate-in fade-in slide-in-from-top-4 duration-300 relative z-30">
              <div className="flex items-center gap-3">
                <span className="flex h-3 w-3 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                </span>
                <Typography variant="h3" className="text-slate-950 font-extrabold tracking-wide uppercase text-sm md:text-base flex items-center gap-2">
                  🎯 Targeting Mode: Select Target(s) for <span className="underline decoration-2 decoration-red-600 capitalize font-black">{targetingInfo.moveName.replace(/-/g, ' ')}</span>
                </Typography>
              </div>
              <div className="flex gap-3">
                <Button 
                  variant="action" 
                  onClick={handleCancelTargeting} 
                  className="!py-2 !px-4 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white border-slate-700 cursor-pointer"
                >
                  Cancel
                </Button>
                <Button 
                  variant="primary" 
                  onClick={handleConfirmTargets}
                  disabled={targetingInfo.selectedIds.length === 0}
                  className="!py-2 !px-5 text-xs font-extrabold bg-red-700 hover:bg-red-600 text-white shadow-md disabled:opacity-50 cursor-pointer uppercase tracking-widest border border-red-500 animate-pulse"
                >
                  Confirm Targets ({targetingInfo.selectedIds.length})
                </Button>
              </div>
            </div>
          )}

          {/* Bench Replacement Wizard (Pauses Battle Selection) */}
          {session.phase === 'REPLACEMENT' && session.replacement_info && (
            <div className="mb-6 p-6 bg-slate-900/90 border-2 border-red-500/50 backdrop-blur-md rounded-2xl shadow-2xl text-center max-w-7xl mx-auto w-full space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
              <Typography variant="h3" className="text-red-400 font-extrabold flex items-center justify-center gap-2">
                💀 Bench Switch-in Required!
              </Typography>
              <Typography variant="body" className="text-sm">
                Trainer Pokémon <span className="text-red-400 font-black capitalize">{session.replacement_info.name}</span> has fainted. Select a benched teammate to deploy to the field:
              </Typography>
              <div className="flex flex-wrap justify-center gap-4 pt-2">
                {benchedCombatants
                  .filter(b => {
                    if (b.side !== session.replacement_info.side || b.current_hp <= 0) return false;
                    
                    // Bench Channeling: Lock bench replacement options to the owner trainer
                    const faintId = session.replacement_info?.pokemonId;
                    const faintedPokemon = combatants.find(c => c.id === faintId);
                    if (!faintedPokemon) return true;

                    const cOwner = faintedPokemon.owner_id || '';
                    const bOwner = b.owner_id || '';
                    const cTrainer = (faintedPokemon.original_trainer || '').toLowerCase().trim();
                    const bTrainer = (b.original_trainer || '').toLowerCase().trim();
                    
                    if (cOwner && cOwner !== 'wild') {
                      if (bOwner === cOwner) return true;
                    }
                    if (cTrainer && cTrainer !== 'wild' && cTrainer !== 'unknown') {
                      if (bTrainer === cTrainer) return true;
                    }
                    if ((cOwner && cOwner !== 'wild') || (cTrainer && cTrainer !== 'wild' && cTrainer !== 'unknown')) {
                      return false;
                    }
                    return true;
                  })
                  .map(b => (
                    <Button
                      key={b.id}
                      variant="action"
                      onClick={() => handleResolveReplacement(b.id)}
                      className="p-4 bg-slate-800 hover:bg-slate-700 rounded-xl flex flex-col items-center gap-2 border border-slate-700 min-w-[140px] cursor-pointer"
                    >
                      <Sprite url={b.sprite_url} name={b.name} sprites={b.sprites} size="sm" />
                      <span className="capitalize text-xs font-bold">{b.name}</span>
                      {b.original_trainer && (
                        <span className="text-[9px] text-blue-400 font-black uppercase bg-blue-950/40 px-1.5 py-0.5 rounded border border-blue-500/20 tracking-wider">
                          Owner: {b.original_trainer}
                        </span>
                      )}
                      <span className="text-[10px] opacity-60 font-mono">HP: {b.current_hp}/{b.max_hp}</span>
                    </Button>
                  ))}
                {benchedCombatants.filter(b => {
                  if (b.side !== session.replacement_info.side || b.current_hp <= 0) return false;
                  
                  const faintId = session.replacement_info?.pokemonId;
                  const faintedPokemon = combatants.find(c => c.id === faintId);
                  if (!faintedPokemon) return true;

                  const cOwner = faintedPokemon.owner_id || '';
                  const bOwner = b.owner_id || '';
                  const cTrainer = (faintedPokemon.original_trainer || '').toLowerCase().trim();
                  const bTrainer = (b.original_trainer || '').toLowerCase().trim();
                  
                  if (cOwner && cOwner !== 'wild') {
                    if (bOwner === cOwner) return true;
                  }
                  if (cTrainer && cTrainer !== 'wild' && cTrainer !== 'unknown') {
                    if (bTrainer === cTrainer) return true;
                  }
                  if ((cOwner && cOwner !== 'wild') || (cTrainer && cTrainer !== 'wild' && cTrainer !== 'unknown')) {
                    return false;
                  }
                  return true;
                }).length === 0 && (
                  <Typography variant="body" color="subtle" className="italic text-slate-500">
                    No benched teammates left with HP!
                  </Typography>
                )}
              </div>
            </div>
          )}

          {/* Horizontal Turn Order Timeline */}
          {session.phase !== 'REPLACEMENT' && turnOrderList.length > 0 && (
            <div className="mb-6 p-3 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-2xl shadow-inner flex items-center justify-between gap-4 max-w-7xl mx-auto w-full animate-in fade-in slide-in-from-top-4 duration-300">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-widest pl-2">
                <Activity size={14} className="opacity-50" />
                <span>Turn Order Timeline</span>
              </div>
              <div className="flex items-center gap-2 flex-1 justify-center overflow-x-auto py-1 custom-scrollbar scrollbar-none">
                {turnOrderList.map((c: any, i: number) => {
                  const queuedAction = session?.queued_actions?.[c.id];
                  
                  return (
                    <div key={`timeline-${c.id}`} className="flex items-center gap-2 shrink-0">
                      {i > 0 && (
                        <span className="text-slate-600 font-bold mx-1">➔</span>
                      )}
                      <div 
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-full border-2 transition-all duration-300 relative ${
                          c.side === 'player'
                            ? 'border-blue-900/30 bg-blue-950/10 text-blue-200 hover:border-blue-800/50'
                            : 'border-red-900/30 bg-red-950/10 text-red-200 hover:border-red-800/50'
                        }`}
                        title={`${c.name} - Initiative Speed Score: ${session?.turn_order?.find((t: any) => t.id === c.id)?.initiative || 0}`}
                      >
                        {/* Avatar */}
                        <div className="w-6 h-6 bg-[var(--bg-surface)] rounded-full border border-[var(--border-subtle)] flex items-center justify-center overflow-hidden shrink-0">
                          <Sprite url={c.sprite_url} name={c.name} isShiny={c.is_shiny} gender={c.gender} sprites={c.sprites} size="sm" />
                        </div>
                        {/* Info */}
                        <span className="capitalize text-xs font-black truncate max-w-[80px]">
                          {c.name}
                        </span>
                        {/* Queued State Badge */}
                        {queuedAction ? (
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" title="Move Queued" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-amber-500" title="Awaiting action" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="text-[10px] opacity-50 font-mono tracking-wider uppercase pr-2 shrink-0">
                Round {session.round || 1}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 h-full max-w-7xl mx-auto w-full">
            
            {/* Player Side */}
            <div className="flex flex-col">
              <div className="flex justify-between items-end mb-4 border-b border-[var(--color-brand)]/50 pb-2">
                <Typography variant="h2" className="text-[var(--color-brand)] tracking-wider uppercase">Player Party</Typography>
                <Typography variant="label" className="bg-[var(--bg-panel)] px-2 py-1 rounded shadow-inner">Hazards: None</Typography>
              </div>
              
              <div className="space-y-4">
                {activeCombatants.filter(c => c.side === 'player').map(c => (
                  <PokemonCombatCard 
                    key={c.id} 
                    combatant={c} 
                    allTargets={activeCombatants}
                    onActionTriggered={(attacker, defender, move) => triggerInterceptAction(attacker, defender, move)}
                    onUpdate={(id, updates) => updateCombatant(id, updates)} 
                    isBenched={false}
                    queuedAction={session.queued_actions?.[c.id]}
                    onQueueAction={handleQueueAction}
                    onCancelAction={handleCancelAction}
                    onBench={handleBench}
                    benchedTeammates={benchedCombatants.filter(b => b.side === 'player')}
                    onEnterTargetingMode={handleEnterTargetingMode}
                    isSelectable={targetingInfo.isActive && targetingInfo.potentialIds.includes(c.id)}
                    isSelected={targetingInfo.isActive && targetingInfo.selectedIds.includes(c.id)}
                    onCardClick={() => handleCardClick(c.id)}
                  />
                ))}
              </div>

              {/* Render player bench */}
              {benchedCombatants.filter(c => c.side === 'player').length > 0 && (
                <div className="mt-6 border-t border-[var(--border-subtle)] pt-4 space-y-2">
                  <Typography variant="label" className="text-slate-500 uppercase tracking-widest text-[9px] font-black block mb-2">Teammates on Bench</Typography>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {benchedCombatants.filter(c => c.side === 'player').map(c => (
                      <PokemonCombatCard
                        key={c.id}
                        combatant={c}
                        allTargets={combatants}
                        onUpdate={(id, updates) => updateCombatant(id, updates)}
                        onActionTriggered={() => {}}
                        isBenched={true}
                        onDeploy={handleDeploy}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Opponent Side */}
            <div className="flex flex-col">
              <div className="flex justify-between items-end mb-4 border-b border-[var(--color-hp-low)]/50 pb-2">
                <Typography variant="h2" className="text-[var(--color-hp-low)] tracking-wider uppercase">Enemies</Typography>
                <Typography variant="label" className="bg-[var(--bg-panel)] px-2 py-1 rounded shadow-inner">Hazards: Stealth Rock</Typography>
              </div>
              
              <div className="space-y-4">
                {activeCombatants.filter(c => c.side === 'opponent').map(c => (
                  <PokemonCombatCard 
                    key={c.id} 
                    combatant={c} 
                    allTargets={activeCombatants}
                    onActionTriggered={(attacker, defender, move) => triggerInterceptAction(attacker, defender, move)}
                    onUpdate={(id, updates) => updateCombatant(id, updates)} 
                    onCatchTriggered={
                      session?.battle_type === 'WILD' && (!c.owner_id || c.owner_id === 'wild') 
                        ? setActiveCatch 
                        : undefined
                    }
                    isBenched={false}
                    queuedAction={session.queued_actions?.[c.id]}
                    onQueueAction={handleQueueAction}
                    onCancelAction={handleCancelAction}
                    onBench={handleBench}
                    benchedTeammates={benchedCombatants.filter(b => b.side === 'opponent')}
                    onEnterTargetingMode={handleEnterTargetingMode}
                    isSelectable={targetingInfo.isActive && targetingInfo.potentialIds.includes(c.id)}
                    isSelected={targetingInfo.isActive && targetingInfo.selectedIds.includes(c.id)}
                    onCardClick={() => handleCardClick(c.id)}
                  />
                ))}
              </div>

              {/* Render opponent bench */}
              {benchedCombatants.filter(c => c.side === 'opponent').length > 0 && (
                <div className="mt-6 border-t border-[var(--border-subtle)] pt-4 space-y-2">
                  <Typography variant="label" className="text-slate-500 uppercase tracking-widest text-[9px] font-black block mb-2">Teammates on Bench</Typography>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {benchedCombatants.filter(c => c.side === 'opponent').map(c => (
                      <PokemonCombatCard
                        key={c.id}
                        combatant={c}
                        allTargets={combatants}
                        onUpdate={(id, updates) => updateCombatant(id, updates)}
                        onActionTriggered={() => {}}
                        isBenched={true}
                        onDeploy={handleDeploy}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>

      </div>

      {/* 4. ACTION LOG (BOTTOM DRAWER) */}
      <div className="h-48 bg-[var(--bg-surface)] shadow-[inset_0_20px_20px_-20px_rgba(0,0,0,0.8)] border-t-2 border-[var(--border-subtle)] flex flex-col shrink-0">
        <div className="bg-[var(--bg-panel)] p-2 border-b border-[var(--border-subtle)] flex justify-between items-center px-4">
          <Typography variant="label" className="flex items-center gap-2">
            <Swords size={14} /> Combat Log
          </Typography>
          <button 
            onClick={() => setActionLog([])}
            className="text-[10px] text-[var(--color-brand)] hover:opacity-80 uppercase font-bold tracking-widest transition-opacity cursor-pointer"
          >
            Clear Log
          </button>
        </div>
        <div className="flex-1 p-4 overflow-y-auto custom-scrollbar font-mono text-sm space-y-2">
          {actionLog.map((log, i) => (
            <div key={i} className="flex gap-4">
              <span className="opacity-50 shrink-0">[{log.time}]</span>
              <span className={`${log.text.includes('missed') ? 'opacity-50' : log.text.includes('damage') ? 'text-[var(--color-hp-low)] font-bold' : ''}`}>
                {log.text}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 5. THE "PAUSE FOR ROLL" RESOLUTION MODAL */}
      <InterceptModal 
        intercept={activeIntercept} 
        allCombatants={combatants}
        onResolve={handleResolveActions} 
      />

      {/* VTT ROUND RESOLUTION MODAL OVERLAY */}
      <TurnResolutionModal
        isOpen={showResolutionModal}
        onClose={() => setShowResolutionModal(false)}
        previewActions={previewData.previewActions}
        chanceEvents={previewData.chanceEvents}
        dmOverrides={dmOverrides}
        onOverrideChange={(key, val) => setDmOverrides(prev => ({ ...prev, [key]: val }))}
        onExecute={handleExecuteSimulatedTurn}
        isExecuting={isExecutingTurn}
      />

      {/* 6. THE Tabletop CATCHING HELPER MODAL */}
      {activeCatch && (
        <Modal
          isOpen={!!activeCatch}
          onClose={() => setActiveCatch(null)}
          maxWidth="lg"
          title={
            <Typography variant="h3" as="h2">
              🔴 Tabletop Catching Assistant: <span className="text-red-400 font-bold">{activeCatch.name}</span>
            </Typography>
          }
        >
          <div className="space-y-6">
            <div className="flex gap-6 items-center bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)]">
              <Sprite url={activeCatch.sprite_url} name={activeCatch.name} isShiny={activeCatch.is_shiny} gender={activeCatch.gender as any} sprites={activeCatch.sprites} size="lg" />
              <div className="flex-grow flex-1 space-y-1">
                <Typography variant="h4" className="capitalize font-bold text-xl">{activeCatch.name} (Lv. {activeCatch.level})</Typography>
                <div className="flex gap-4 text-xs font-mono opacity-80">
                  <span>HP: {activeCatch.current_hp}/{activeCatch.max_hp} ({Math.round((activeCatch.current_hp/activeCatch.max_hp)*100)}%)</span>
                  <span>Status: {activeCatch.status_conditions?.[0]?.type || 'None'}</span>
                </div>
              </div>
            </div>

            {/* Calculations Panel */}
            <div className="grid grid-cols-2 gap-4 bg-[var(--bg-panel)] rounded-xl border border-[var(--border-subtle)] p-4 relative text-center">
              <div className="text-right border-r border-[var(--border-subtle)] pr-4 space-y-1 text-sm">
                <Typography variant="caption" color="subtle">Base Catch DC</Typography>
                <Typography variant="caption" color="subtle">HP Modifier</Typography>
                <Typography variant="caption" color="subtle">Status Modifier</Typography>
                <Typography variant="caption" color="subtle">Ball Modifier</Typography>
              </div>
              <div className="text-left pl-0 space-y-1 font-mono text-sm">
                <Typography variant="body" className="font-bold">{activeCatch.tabletop_mechanics?.catch_dc_base ?? 15}</Typography>
                <Typography variant="body" className={`font-bold ${((activeCatch.current_hp/activeCatch.max_hp)*100) <= 25 ? 'text-green-400' : 'text-[var(--text-core)]'}`}>
                  {((activeCatch.current_hp/activeCatch.max_hp)*100) <= 5 ? '-8 (Critical HP)' : ((activeCatch.current_hp/activeCatch.max_hp)*100) <= 25 ? '-5 (Low HP)' : ((activeCatch.current_hp/activeCatch.max_hp)*100) <= 50 ? '-2 (Half HP)' : '+0'}
                </Typography>
                <Typography variant="body" className={`font-bold ${activeCatch.status_conditions?.length ? 'text-green-400' : 'text-[var(--text-core)]'}`}>
                  {activeCatch.status_conditions?.length 
                    ? ['asleep', 'frozen'].includes(activeCatch.status_conditions[0].type.toLowerCase()) ? '-5 (Sleep/Freeze)' : '-2 (Status)'
                    : '+0'}
                </Typography>
                <Typography variant="body" className="font-bold text-green-400">
                  {selectedBall === 'great-ball' ? '-2 (Great Ball)' : selectedBall === 'ultra-ball' ? '-4 (Ultra Ball)' : selectedBall === 'master-ball' ? 'Auto-Catch' : '+0'}
                </Typography>
              </div>
            </div>

            {/* Selector inputs */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Typography variant="label" className="mb-1 block font-bold text-xs">Select Pokeball</Typography>
                <select
                  value={selectedBall}
                  onChange={(e) => setSelectedBall(e.target.value)}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-core)] text-sm rounded-lg p-2.5 font-bold cursor-pointer focus:outline-none focus:border-[var(--color-brand)] shadow-inner"
                >
                  <option value="poke-ball">🔴 Poké Ball (1.0x)</option>
                  <option value="great-ball">🔵 Great Ball (-2 DC)</option>
                  <option value="ultra-ball">🟡 Ultra Ball (-4 DC)</option>
                  <option value="master-ball">🟣 Master Ball (Auto-Catch)</option>
                </select>
              </div>
              <div>
                <Typography variant="label" className="mb-1 block font-bold text-xs">Select Capturer</Typography>
                <select
                  value={selectedCapturer}
                  onChange={(e) => setSelectedCapturer(e.target.value)}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-core)] text-sm rounded-lg p-2.5 font-bold cursor-pointer focus:outline-none focus:border-[var(--color-brand)] shadow-inner"
                >
                  <option value="">Select Trainer...</option>
                  {Array.from(new Set(combatants.filter(c => c.side === 'player').map(c => c.owner_id))).map(ownerId => {
                    const cb = combatants.find(c => c.owner_id === ownerId);
                    return (
                      <option key={ownerId} value={ownerId}>
                        🧑 {cb?.original_trainer || 'Trainer'} ({cb?.name || 'Party'})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Target DC Display */}
            <div className="border-t border-[var(--border-subtle)] pt-6 text-center">
              {selectedBall === 'master-ball' ? (
                <Typography variant="h2" className="text-purple-400 font-extrabold uppercase animate-pulse">Guaranteed Auto-Catch! 🌟</Typography>
              ) : (
                <Typography variant="h2" className="text-cyan-400 font-black">
                  🎲 ROLL TARGET: Roll a {Math.max(1, calculateCatchDC(activeCatch, (30 - (activeCatch.tabletop_mechanics?.catch_dc_base ?? 15)) * 10) + (selectedBall === 'great-ball' ? -2 : selectedBall === 'ultra-ball' ? -4 : 0))}+ to catch!
                </Typography>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-4 pt-4 border-t border-[var(--border-subtle)]">
              <Button variant="action" onClick={() => setActiveCatch(null)} className="flex-1 py-4 text-lg">
                Cancel
              </Button>
              <Button 
                variant="primary" 
                disabled={!selectedCapturer}
                onClick={() => handleCaptureSuccess(activeCatch, selectedCapturer)} 
                className="flex-1 py-4 text-lg font-bold bg-gradient-to-r from-red-600 via-orange-500 to-red-600 border-none relative overflow-hidden group shadow-lg shadow-red-900/20 disabled:opacity-50"
              >
                <span className="relative z-10 flex items-center justify-center gap-2 text-white">
                  Capture Success
                </span>
              </Button>
            </div>
          </div>
        </Modal>
      )}


    </div>
  );
}