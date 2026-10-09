import { useState, useEffect } from 'react';
import ErrorBoundary from '../components/common/ErrorBoundary';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  Activity, Loader2, AlertCircle
} from 'lucide-react';
import { subscribeToDocument, updateSession, updatePokemon, getCustomList } from '../firebase/db';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
import type { PokemonInstance, Trainer } from '../schema';
import { fieldOptions } from '../engine/fieldOptions';
import { PokemonCombatCard, type Combatant } from '../components/organisms/PokemonCombatCard';
import { InterceptModal, type InterceptAction } from '../components/organisms/InterceptModal';
import { Typography } from '../components/atoms/Typography';

// Import Custom Hooks & Subcomponents
import { useHomebrewSync } from '../hooks/useHomebrewSync';
import { CatchAssistantModal } from '../components/organisms/battle/CatchAssistantModal';
import { BattleActionLog } from '../components/organisms/battle/BattleActionLog';
import { Button } from '../components/atoms/Button';
import { Sprite } from '../components/atoms/PokemonSprite';
import { Select } from '../components/atoms/Select';
import { fetchMoveData, fetchPokemonData } from '../utils/pokeApi';
import { transformationOption, transformationsOf } from '../engine/transformations';
import { getPsForm } from '../engine/pokedex';
import { buildTurnOrder, isSpeedReversed } from '../engine/turnOrder';
import { buildCombatants, getMultiHitRange, getTargetOptions, hitCountChoices, passedState, resolveReplacement, SINGLE_TARGET_TYPES, turnUpdates } from '../engine/battleSetup';
import { HitAllocator } from '../components/molecules/HitAllocator';

/** Hits per target from a per-hit target list ([a, a, b] -> {a: 2, b: 1}). */
const hitCounts = (ids: string[]) => ids.reduce<Record<string, number>>((acc, id) => ({ ...acc, [id]: (acc[id] || 0) + 1 }), {});
import { TurnResolutionModal } from '../components/organisms/modals/TurnResolutionModal';
import { calculateTurnPreview } from '../engine/TurnPreviewCalculator';
import { resolveTurn, dryRunTurn, resolveQueuedTransformations } from '../engine/TurnResolver';
import { unansweredRolls } from '../engine/rolls';
import { getAbilityTriggers } from '../engine/rules/triggers';
// removed MUI imports



/** "Stealth Rock, Spikes ×2": a side's hazards with their layers (`true` from setup = 1 layer). */
const hazardList = (hazards?: Record<string, boolean | number>) =>
  Object.entries(hazards || {}).filter(([, v]) => v === true || Number(v) > 0)
    .map(([h, v]) => (Number(v) > 1 ? `${h} ×${v}` : h)).join(', ') || 'None';

/** " · Tailwind (3 turns)": a side's side conditions with turns left. */
const sideList = (conditions?: Record<string, boolean | number>) =>
  Object.entries(conditions || {}).filter(([, v]) => v === true || Number(v) > 0)
    .map(([c, v]) => ` · ${c}${typeof v === 'number' ? ` (${v} turn${v === 1 ? '' : 's'})` : ''}`).join('');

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

  const [customAbilities, setCustomAbilities] = useState<any[]>([]);

  useEffect(() => {
    const campaignId = session?.campaign_id;
    if (!campaignId) return;
    let active = true;
    getCustomList(campaignId, 'abilities').then(list => {
      if (active) setCustomAbilities(list);
    }).catch(err => console.error("Failed to load custom abilities in DMBattlePage", err));
    return () => {
      active = false;
    };
  }, [session?.campaign_id]);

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
    isMultiHit: boolean;
    minHits: number;
    maxHits: number;
    hitCount: number;
  }>({
    isActive: false,
    attackerId: '',
    moveName: '',
    targetType: 'selected-pokemon',
    potentialIds: [],
    selectedIds: [],
    isMultiHit: false,
    minHits: 2,
    maxHits: 5,
    hitCount: 5
  });

  const handleEnterTargetingMode = async (attackerId: string, moveName: string) => {
    const attacker = activeCombatants.find(c => c.id === attackerId);
    if (!attacker) return;

    let targetType = 'selected-pokemon';
    try {
      const moveData = await fetchMoveData(moveName, roomId);
      targetType = moveData.target || 'selected-pokemon';
    } catch (e) {
      console.error("Failed to load move target type, defaulting to one opponent", e);
    }

    const { selfOrField, potentialIds, initialSelected } = getTargetOptions(targetType, attacker, activeCombatants);
    if (selfOrField) {
      await handleQueueAction(attackerId, { type: 'FIGHT', moveName, targetIds: [attackerId] });
      return;
    }

    setTargetingInfo({
      isActive: true,
      attackerId,
      moveName,
      targetType,
      potentialIds,
      selectedIds: initialSelected,
      // A multi-hit move: the DM splits its hits (the most it can roll) over the targets, Magic Missile style
      ...getMultiHitRange(moveName, attacker)
    });
  };

  const handleCardClick = (cardId: string) => {
    if (!targetingInfo.isActive || !targetingInfo.potentialIds.includes(cardId)) return;

    if (targetingInfo.isMultiHit) {
      // Clicking a target puts every hit on it (the base game); the counters split them
      setTargetingInfo(prev => ({ ...prev, selectedIds: Array(prev.hitCount).fill(cardId) }));
      return;
    }

    const isSingleTarget = SINGLE_TARGET_TYPES.includes(targetingInfo.targetType);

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
      ...(targetingInfo.isMultiHit
        ? { targetIds: [...new Set(targetingInfo.selectedIds)], hitAllocation: hitCounts(targetingInfo.selectedIds) }
        : { targetIds: targetingInfo.selectedIds })
    });
    setTargetingInfo({
      isActive: false,
      attackerId: '',
      moveName: '',
      targetType: 'selected-pokemon',
      potentialIds: [],
      selectedIds: [],
      isMultiHit: false,
      minHits: 2,
      maxHits: 5,
      hitCount: 5
    });
  };

  const handleCancelTargeting = () => {
    setTargetingInfo({
      isActive: false,
      attackerId: '',
      moveName: '',
      targetType: 'selected-pokemon',
      potentialIds: [],
      selectedIds: [],
      isMultiHit: false,
      minHits: 2,
      maxHits: 5,
      hitCount: 5
    });
  };

  // VTT Simulator Queuing & Execution state variables
  const [showResolutionModal, setShowResolutionModal] = useState(false);
  const [dmOverrides, setDmOverrides] = useState<Record<string, any>>({});
  const [isExecutingTurn, setIsExecutingTurn] = useState(false);

  const [movesDetailsCache, setMovesDetailsCache] = useState<Record<string, any>>({});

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

  const turnOrderList = (session?.turn_order || [])
    .map((t: any) => combatants.find(c => c.id === t.id))
    .filter((c): c is Combatant => c !== undefined);

  // Active moveset prefetch cache effect
  const activeMovesHash = activeCombatants.map(c => `${c.id}:${(c.moveset || []).join(',')}`).join(';');
  useEffect(() => {
    if (!roomId || activeCombatants.length === 0) return;
    let active = true;

    const prefetchActiveMoves = async () => {
      const neededMoves = new Set<string>();
      activeCombatants.forEach(c => {
        (c.moveset || []).forEach(m => {
          if (m && !movesDetailsCache[m]) {
            neededMoves.add(m);
          }
        });
      });

      if (neededMoves.size === 0) return;

      const newDetails: Record<string, any> = {};
      for (const m of neededMoves) {
        try {
          const data = await fetchMoveData(m, roomId);
          newDetails[m] = data;
        } catch (e) {
          console.warn("Failed to prefetch details for move", m, e);
          newDetails[m] = {
            name: m,
            power: 80,
            accuracy: 100,
            type: 'normal',
            category: 'physical'
          };
        }
      }

      if (active && Object.keys(newDetails).length > 0) {
        setMovesDetailsCache(prev => ({ ...prev, ...newDetails }));
      }
    };

    prefetchActiveMoves();
    return () => {
      active = false;
    };
  }, [activeMovesHash, roomId]);

  // Form change pre-fetcher hook
  useEffect(() => {
    let active = true;
    const prefetchFormStats = async () => {
      if (combatants.length === 0) return;
      
      // Every form a change_form rule can move this combatant into: an explicit species, or base species + suffix
      const getFormChangeTargets = (combatant: any): string[] => {
        const base = combatant.form_base?.species_id || combatant.species_id || '';
        const forms = getAbilityTriggers(combatant)
          .flatMap((trigger: any) => trigger.actions || [])
          .filter((a: any) => a.id === 'change_form')
          .map((a: any) => String(a.parameters?.species_id || (a.parameters?.form_suffix ? `${base}${a.parameters.form_suffix}` : '')).toLowerCase().trim())
          .filter((form: string) => form && form !== base.toLowerCase().trim());
        // Special transformation targets: a homebrew form's data, an official form's sprite (Ogerpon's Tera forms have no PokéAPI entry)
        const transformTargets = transformationsOf(combatant).map(t => getPsForm(t.into)?.name.toLowerCase() || t.into).filter(f => !f.endsWith('-tera'));
        return [...new Set([...forms, ...transformTargets])];
      };

      for (const cbt of combatants) {
        if (!active) break;
        const combatant = cbt as any;
        const missing = getFormChangeTargets(combatant).filter(form => !combatant.form_stats?.[form]);
        if (missing.length === 0) continue;
        const formStatsObj = { ...(combatant.form_stats || {}) };
        for (const targetForm of missing) {
          try {
            const data = await fetchPokemonData(targetForm, combatant.level || 5, roomId);
            if (data) {
              formStatsObj[targetForm] = { base_stats: data.base_stats, types: data.types || [], sprite_url: data.sprite_url || '', weight: data.weight, ability_id: data.ability_id };
            }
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
          Failed to synchronize with the VTT session database. If you use an ad blocker (e.g., uBlock Origin, Brave Shield), it might be blocking Firestore connection channels. Please try disabling it for this page and refresh.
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
      const moveDetails = await fetchMoveData(moveName, roomId);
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
      console.error("Failed to intercept combat action:", error);
      setActiveIntercept({
        attacker,
        defender,
        move: { name: moveName, power: 80, type: 'normal', category: 'physical', accuracy: 100 }
      });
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
    await updateSession(roomId, updates);

    setActionLog(prev => [{
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text: `🚀 ${combatants.find(c => c.id === newPokemonId)?.name || 'Teammate'} was sent out to replace ${currentFaint.name}!`
    }, ...prev]);
  };

  const handleExecuteSimulatedTurn = async () => {
    setIsExecutingTurn(true);
    try {
      const resolutionResult = resolveTurn(
        activeCombatants,
        combatants,
        session,
        dmOverrides
      );
      // The program never rolls: a turn with an unanswered roll is not saved
      if (unansweredRolls(resolutionResult.rolls, dmOverrides).length > 0) return;

      // One write per Pokémon: HP / statuses / stages, the fields saved on the instance, and the rest of the
      // engine's per-Pokémon state as battle_state (copied back by buildCombatants, cleared at battle launch)
      const updatesById = turnUpdates(resolutionResult, [...allPokemon, ...customOpponents]);
      const customIds = new Set(customOpponents.map(c => c.id));
      for (const [id, updates] of Object.entries(updatesById)) {
        if (!customIds.has(id)) await updatePokemon(id, updates as Partial<PokemonInstance>);
      }
      if (Object.keys(updatesById).some(id => customIds.has(id))) {
        await updateSession(roomId!, { customOpponents: customOpponents.map(c => updatesById[c.id] ? { ...c, ...updatesById[c.id] } : c) });
      }

      const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const formattedLogs = resolutionResult.logs.map(text => ({ time: timestamp, text }));
      setActionLog(prev => [...formattedLogs, ...prev]);

      await updateSession(roomId!, resolutionResult.sessionUpdates);

      setDmOverrides({});
      setShowResolutionModal(false);
    } catch (e) {
      console.error("Failed to execute turn:", e);
    } finally {
      setIsExecutingTurn(false);
    }
  };

  // Get preview data for resolution modal
  // Toggled Mega Evolutions / transformations happen before moves, so the order uses the new forms' Speed
  const previewCombatants = JSON.parse(JSON.stringify(activeCombatants));
  resolveQueuedTransformations(previewCombatants, JSON.parse(JSON.stringify(session)));
  const previewData = calculateTurnPreview(
    previewCombatants,
    session.queued_actions || {},
    isSpeedReversed(session, previewCombatants),
    dmOverrides,
    session,
    combatants
  );
  // The rolls the turn needs come from the resolver itself (a dry run on copies), re-run as the DM answers
  const turnRolls = showResolutionModal ? dryRunTurn(activeCombatants, combatants, session, dmOverrides) : [];

  const activeTimelineList = turnOrderList;

  return (
    <div className="flex flex-col h-[100dvh] bg-[var(--bg-surface)] text-[var(--text-core)] font-sans overflow-hidden">
      
      {/* 1. GLOBAL FIELD DASHBOARD (TOP BAR) */}
      <div className="h-16 bg-[var(--bg-panel)] border-b border-[var(--border-subtle)] flex justify-between items-center px-4 shrink-0 shadow-md relative z-20">
        
        {/* Left: Weather & Terrain & Combat Mode */}
        <div className="flex items-center gap-4">
          <Select
            value={session.field_effects?.weather || 'Clear'}
            onChange={(e) => handleGlobalStateChange('weather', e.target.value)}
            fullWidth={false}
            className="min-w-[7.5rem] font-bold text-sm h-10"
          >
            {allWeather.map(w => (
              <option key={w} value={w} className="bg-[var(--bg-panel)] font-sans">{w}</option>
            ))}
          </Select>

          <Select
            value={session.field_effects?.terrain || 'None'}
            onChange={(e) => handleGlobalStateChange('terrain', e.target.value)}
            fullWidth={false}
            className="min-w-[7.5rem] font-bold text-sm h-10"
          >
            {allTerrain.map(t => (
              <option key={t} value={t} className="bg-[var(--bg-panel)] font-sans">{t === 'None' ? 'No Terrain' : `${t} Terrain`}</option>
            ))}
          </Select>

          <Select
            value={session.field_effects?.room || (session.field_effects?.trickRoom ? 'Trick Room' : 'None')}
            onChange={(e) => handleGlobalStateChange('room', e.target.value)}
            fullWidth={false}
            className="min-w-[7.5rem] font-bold text-sm h-10"
          >
            {allRooms.map(r => (
              <option key={r} value={r} className="bg-[var(--bg-panel)] font-sans">{r === 'None' ? 'No Room' : r}</option>
            ))}
          </Select>
        </div>

        {/* Center: Round Tracker */}
        <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2 flex items-center gap-4">
          <button 
            onClick={() => handleGlobalStateChange('round', Math.max(1, (session.round || 1) - 1))} 
            className="w-11 h-11 flex items-center justify-center bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] border border-[var(--border-subtle)] text-[var(--text-core)] rounded-full transition-colors font-black text-xl cursor-pointer"
            aria-label="Decrease Round"
          >-</button>
          <div className="flex flex-col items-center select-none" title="Round Tracker">
            <Typography variant="label" className="leading-none mb-1">Round</Typography>
            <Typography variant="h1" className="leading-none">{session.round || 1}</Typography>
          </div>
          <button 
            onClick={() => handleGlobalStateChange('round', (session.round || 1) + 1)} 
            className="w-11 h-11 flex items-center justify-center bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] border border-[var(--border-subtle)] text-[var(--text-core)] rounded-full transition-colors font-black text-xl cursor-pointer"
            aria-label="Increase Round"
          >+</button>
        </div>

        {/* Right: Actions Resolvers */}
        <div className="flex items-center gap-4 animate-in fade-in duration-300">
          <Button 
            variant="primary"
            onClick={() => setShowResolutionModal(true)}
            disabled={activeCombatants.length === 0 || Object.keys(session?.queued_actions || {}).length === 0}
            className={`px-5 py-2.5 text-xs font-bold bg-gradient-to-r from-red-600 via-orange-500 to-red-600 border-none hover:from-red-500 hover:to-orange-500 text-white shadow-md relative overflow-hidden group uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-all duration-300 ${
              allActionsQueued 
                ? 'animate-pulse ring-2 ring-[var(--color-danger)] shadow-[var(--shadow-card)] border-[var(--color-danger)] scale-[1.02]' 
                : 'opacity-85 hover:opacity-100'
            }`}
          >
            <Typography component="span" >Resolve Round Actions ⚔️</Typography>
            <Typography component="span" className="text-[10px] bg-[var(--bg-surface)]/40 px-1.5 py-0.5 rounded font-mono font-normal">
              {Object.keys(session?.queued_actions || {}).length}/{activeCombatants.length}
            </Typography>
          </Button>
        </div>

      </div>

      <div className="flex flex-1 overflow-hidden relative">
        
        {/* 2. THE ACTIVE BATTLEFIELD (CENTER STAGE) */}
        <div className="flex-1 flex flex-col h-full bg-[var(--bg-surface)] p-6 overflow-y-auto custom-scrollbar">
          
          {/* VTT Interactive Targeting Banner */}
          {targetingInfo.isActive && (
            <div className="mb-6 p-4 bg-gradient-to-r from-amber-600/90 via-yellow-500/90 to-amber-600/90 border-2 border-amber-400 backdrop-blur-md rounded-2xl shadow-[var(--shadow-card)] flex justify-between items-center px-6 max-w-7xl mx-auto w-full animate-in fade-in slide-in-from-top-4 duration-300 relative z-30 flex-wrap gap-4">
              <div className="flex items-center gap-3 flex-wrap">
                <Typography component="span" className="flex h-3 w-3 relative">
                  <strong className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--color-danger)] opacity-75"></strong>
                  <strong className="relative inline-flex rounded-full h-3 w-3 bg-[var(--color-danger)]"></strong>
                </Typography>
                <Typography variant="h3" className="text-[var(--text-core)] font-extrabold tracking-wide uppercase text-sm md:text-base flex items-center gap-2">
                  🎯 Targeting Mode: Select Target(s) for <strong className="underline decoration-2 decoration-red-600 capitalize font-black">{targetingInfo.moveName.replace(/-/g, ' ')}</strong>
                </Typography>
                {targetingInfo.isMultiHit && (
                  <div className="flex items-center gap-2 bg-[var(--bg-surface)]/40 px-3 py-1.5 rounded-xl border border-white/10 shrink-0">
                    <Typography component="span" className="text-[11px] font-bold text-[var(--text-core)] uppercase tracking-wider">{targetingInfo.minHits === targetingInfo.maxHits
                      ? `Hits: ${targetingInfo.hitCount}`
                      : `Hits rolled at execution: ${hitCountChoices(targetingInfo.minHits, targetingInfo.maxHits).map(c => c.label).join(' · ')}. Split all ${targetingInfo.maxHits}: if fewer land, the last target loses hits first (re-split in the turn preview).`}</Typography>
                  </div>
                )}
                {targetingInfo.isMultiHit && targetingInfo.potentialIds.length > 1 && (
                  <div className="bg-[var(--bg-surface)]/80 px-3 py-2 rounded-xl w-full sm:w-80">
                    <HitAllocator
                      targets={targetingInfo.potentialIds.map(id => { const c = combatants.find(x => x.id === id); return { id, name: c?.name || c?.species_id || id }; })}
                      allocation={hitCounts(targetingInfo.selectedIds)}
                      total={targetingInfo.hitCount}
                      onChange={next => setTargetingInfo(prev => ({ ...prev, selectedIds: prev.potentialIds.flatMap(id => Array(next[id] || 0).fill(id)) }))}
                    />
                  </div>
                )}
              </div>
              <div className="flex gap-3 items-center flex-wrap">
                {/* Quick Selection Helpers for Multi-Target Moves */}
                {!SINGLE_TARGET_TYPES.includes(targetingInfo.targetType) && !targetingInfo.isMultiHit && (
                  <div className="flex gap-1.5 bg-[var(--bg-surface)]/45 px-2.5 py-1 rounded-xl border border-white/5 shrink-0 items-center">
                    <Typography component="span" className="text-[10px] font-extrabold text-[var(--text-core)] uppercase tracking-wider mr-1">Quick Select:</Typography>
                    {targetingInfo.potentialIds.some(id => {
                      const c = combatants.find(x => x.id === id);
                      const attacker = combatants.find(x => x.id === targetingInfo.attackerId);
                      return c && attacker && c.side !== attacker.side;
                    }) && (
                      <button 
                        onClick={() => {
                          const attacker = combatants.find(x => x.id === targetingInfo.attackerId);
                          if (!attacker) return;
                          const opponentIds = combatants
                            .filter(c => c.side !== attacker.side && c.current_hp > 0 && targetingInfo.potentialIds.includes(c.id))
                            .map(c => c.id);
                          setTargetingInfo(prev => ({ ...prev, selectedIds: opponentIds }));
                        }}
                        className="!py-1 !px-2.5 text-[9px] font-black uppercase tracking-wider bg-[var(--bg-surface)] text-white hover:bg-[var(--bg-surface)] border border-[var(--border-subtle)] cursor-pointer rounded transition-all shadow-sm"
                      >
                        All Opponents
                      </button>
                    )}
                    {targetingInfo.potentialIds.some(id => {
                      const c = combatants.find(x => x.id === id);
                      const attacker = combatants.find(x => x.id === targetingInfo.attackerId);
                      return c && attacker && c.side === attacker.side;
                    }) && (
                      <button 
                        onClick={() => {
                          const attacker = combatants.find(x => x.id === targetingInfo.attackerId);
                          if (!attacker) return;
                          const allyIds = combatants
                            .filter(c => c.side === attacker.side && c.current_hp > 0 && targetingInfo.potentialIds.includes(c.id))
                            .map(c => c.id);
                          setTargetingInfo(prev => ({ ...prev, selectedIds: allyIds }));
                        }}
                        className="!py-1 !px-2.5 text-[9px] font-black uppercase tracking-wider bg-[var(--bg-surface)] text-white hover:bg-[var(--bg-surface)] border border-[var(--border-subtle)] cursor-pointer rounded transition-all shadow-sm"
                      >
                        All Allies
                      </button>
                    )}
                    <button 
                      onClick={() => {
                        setTargetingInfo(prev => ({ ...prev, selectedIds: [...prev.potentialIds] }));
                      }}
                      className="!py-1 !px-2.5 text-[9px] font-black uppercase tracking-wider bg-[var(--bg-surface)] text-white hover:bg-[var(--bg-surface)] border border-[var(--border-subtle)] cursor-pointer rounded transition-all shadow-sm"
                    >
                      Select All
                    </button>
                    <button 
                      onClick={() => {
                        setTargetingInfo(prev => ({ ...prev, selectedIds: [] }));
                      }}
                      className="!py-1 !px-2.5 text-[9px] font-black uppercase tracking-wider bg-[var(--color-danger)]/80 hover:bg-[var(--color-danger)] text-[var(--color-danger)] border border-[var(--color-danger)]/40 cursor-pointer rounded transition-all shadow-sm"
                    >
                      Clear
                    </button>
                  </div>
                )}
                <Button 
                  variant="action" 
                  onClick={handleCancelTargeting} 
                  className="!py-2 !px-4 text-xs font-bold bg-[var(--bg-surface)] hover:bg-[var(--bg-surface)] text-white border-[var(--border-subtle)] cursor-pointer"
                >
                  Cancel
                </Button>
                <Button 
                  variant="primary" 
                  onClick={handleConfirmTargets}
                  disabled={
                    targetingInfo.isMultiHit 
                      ? targetingInfo.selectedIds.length !== targetingInfo.hitCount
                      : targetingInfo.selectedIds.length === 0
                  }
                  className="!py-2 !px-5 text-xs font-extrabold bg-[var(--color-danger)] hover:bg-[var(--color-danger)] text-white shadow-md disabled:opacity-50 cursor-pointer uppercase tracking-widest border border-[var(--color-danger)] animate-pulse"
                >
                  Confirm Targets ({targetingInfo.isMultiHit ? `${targetingInfo.selectedIds.length}/${targetingInfo.hitCount}` : targetingInfo.selectedIds.length})
                </Button>
              </div>
            </div>
          )}

          {/* Bench Replacement Wizard (Pauses Battle Selection) */}
          {session.phase === 'REPLACEMENT' && (session.replacement_queue?.length > 0 || session.replacement_info) && (() => {
            const currentFaint = session.replacement_queue?.[0] || session.replacement_info;
            if (!currentFaint) return null;
            return (
              <div className="mb-6 p-6 bg-[var(--bg-surface)]/90 border-2 border-[var(--color-danger)]/50 backdrop-blur-md rounded-2xl shadow-2xl text-center max-w-7xl mx-auto w-full space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
                <Typography variant="h3" className="text-[var(--color-danger)] font-extrabold flex items-center justify-center gap-2">
                  💀 Bench Switch-in Required!
                </Typography>
                <Typography variant="body" className="text-sm">
                  Trainer Pokémon <strong className="text-[var(--color-danger)] font-black capitalize">{currentFaint.name}</strong> has fainted. Select a benched teammate to deploy to the field:
                </Typography>
                <div className="flex flex-wrap justify-center gap-4 pt-2">
                  {benchedCombatants
                    .filter(b => {
                      if (b.side !== currentFaint.side || b.current_hp <= 0) return false;
                      
                      // Bench Channeling: Lock bench replacement options to the owner trainer
                      const faintId = currentFaint.pokemonId;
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
                        className="p-4 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface)] rounded-xl flex flex-col items-center gap-2 border border-[var(--border-subtle)] min-w-[8.75rem] cursor-pointer"
                      >
                        <Sprite url={b.sprite_url} name={b.name} sprites={b.sprites} size="sm" />
                        <Typography component="span" className="capitalize text-xs font-bold">{b.name}</Typography>
                        {b.original_trainer && (
                          <Typography component="span" className="text-[9px] text-[var(--color-primary)] font-black uppercase bg-[var(--color-primary)]/40 px-1.5 py-0.5 rounded border border-[var(--color-primary)]/20 tracking-wider">
                            Owner: {b.original_trainer}
                          </Typography>
                        )}
                        <Typography component="span" className="text-[10px] opacity-60 font-mono">HP: {b.current_hp}/{b.max_hp}</Typography>
                      </Button>
                    ))}
                  {benchedCombatants.filter(b => {
                    if (b.side !== currentFaint.side || b.current_hp <= 0) return false;
                    
                    const faintId = currentFaint.pokemonId;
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
                    <Typography variant="body" color="subtle" className="italic text-[var(--text-core)]">
                      No benched teammates left with HP!
                    </Typography>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Horizontal Turn Order Timeline & Playback Controller */}
          {session.phase !== 'REPLACEMENT' && activeTimelineList.length > 0 && (
            <ErrorBoundary>
              <div className="mb-6 max-w-7xl mx-auto w-full flex flex-col gap-3 animate-in fade-in slide-in-from-top-4 duration-300">
              
              {/* Timeline Container */}
              <div className="p-3 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-2xl shadow-inner flex items-center justify-between gap-4 w-full">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-core)] uppercase tracking-widest pl-2">
                  <Activity size={14} className="opacity-50" />
                  <Typography component="span" >Turn Order Timeline</Typography>
                </div>
                <div className="flex items-center gap-2 flex-1 justify-center overflow-x-auto py-1 custom-scrollbar scrollbar-none">
                  {activeTimelineList.map((c: any, i: number) => {
                    const queuedAction = session?.queued_actions?.[c.id];
                    
                    return (
                      <div key={`timeline-${c.id}`} className="flex items-center gap-2 shrink-0">
                        {i > 0 && (
                          <Typography component="span" className="text-[var(--text-core)] font-bold mx-1">➔</Typography>
                        )}
                        <div 
                          className={`flex items-center gap-2 px-3 py-1.5 rounded-full border-2 transition-all duration-300 relative ${
                            c.side === 'player'
                              ? 'border-[var(--color-primary)]/30 bg-[var(--color-primary)]/10 text-[var(--color-primary)] hover:border-[var(--color-primary)]/50'
                              : 'border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 text-[var(--color-danger)] hover:border-[var(--color-danger)]/50'
                          }`}
                          title={`${c.name} - Initiative Speed Score: ${session?.turn_order?.find((t: any) => t.id === c.id)?.initiative || 0}`}
                        >
                          {/* Avatar */}
                          <div className="w-6 h-6 bg-[var(--bg-surface)] rounded-full border border-[var(--border-subtle)] flex items-center justify-center overflow-hidden shrink-0">
                            <Sprite url={c.sprite_url} name={c.name} isShiny={c.is_shiny} gender={c.gender} sprites={c.sprites} size="sm" />
                          </div>
                          {/* Info */}
                          <Typography component="span" className="capitalize text-xs font-black truncate max-w-[5rem]">
                            {c.name}
                          </Typography>
                          {/* Queued State Badge */}
                          {queuedAction ? (
                            <Typography component="span" className="w-2 h-2 rounded-full bg-[var(--color-success)] animate-pulse" title="Move Queued" />
                          ) : (
                            <Typography component="span" className="w-2 h-2 rounded-full bg-amber-500" title="Awaiting action" />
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


            </div>
            </ErrorBoundary>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 h-full max-w-7xl mx-auto w-full">
            
            {/* Player Side */}
            <ErrorBoundary>
              <div className="flex flex-col">
              <div className="flex justify-between items-end mb-4 border-b border-[var(--color-primary)]/50 pb-2">
                <Typography variant="h2" className="text-[var(--color-primary)] tracking-wider uppercase">Player Party</Typography>
                <Typography variant="label" className="bg-[var(--bg-panel)] px-2 py-1 rounded shadow-inner">
                  Hazards: {hazardList(session?.field_effects?.playerHazards)}{sideList(session?.field_effects?.playerSideConditions)}
                </Typography>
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
                    transformLabel={transformationOption(c, session)?.label}
                    transformOn={!!transformToggles[c.id]}
                    onToggleTransform={() => setTransformToggles(prev => ({ ...prev, [c.id]: !prev[c.id] }))}
                    onQueueAction={handleQueueAction}
                    onCancelAction={handleCancelAction}
                    onBench={handleBench}
                    benchedTeammates={benchedCombatants.filter(b => b.side === 'player')}
                    onEnterTargetingMode={handleEnterTargetingMode}
                    isSelectable={targetingInfo.isActive && targetingInfo.potentialIds.includes(c.id)}
                    isSelected={targetingInfo.isActive && targetingInfo.selectedIds.includes(c.id)}
                    selectedLabel={
                      targetingInfo.isActive && targetingInfo.isMultiHit
                        ? (() => {
                            const count = targetingInfo.selectedIds.filter(id => id === c.id).length;
                            return count > 0 ? `${count} HIT${count > 1 ? 'S' : ''}` : undefined;
                          })()
                        : undefined
                    }
                    onCardClick={() => handleCardClick(c.id)}
                  />
                ))}
              </div>

              {/* Render player bench */}
              {benchedCombatants.filter(c => c.side === 'player').length > 0 && (
                <div className="mt-6 border-t border-[var(--border-subtle)] pt-4 space-y-2">
                  <Typography variant="label" className="text-[var(--text-core)] uppercase tracking-widest text-[9px] font-black block mb-2">Teammates on Bench</Typography>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {benchedCombatants.filter(c => c.side === 'player').map(c => (
                      <PokemonCombatCard
                        key={c.id}
                        combatant={c}
                        allTargets={combatants}
                        onUpdate={(id, updates) => updateCombatant(id, updates)}
                        onActionTriggered={async () => {}}
                        isBenched={true}
                        onDeploy={handleDeploy}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
            </ErrorBoundary>

            {/* Opponent Side */}
            <ErrorBoundary>
              <div className="flex flex-col">
              <div className="flex justify-between items-end mb-4 border-b border-[var(--color-hp-low)]/50 pb-2">
                <Typography variant="h2" className="text-[var(--color-hp-low)] tracking-wider uppercase">Enemies</Typography>
                <Typography variant="label" className="bg-[var(--bg-panel)] px-2 py-1 rounded shadow-inner">
                  Hazards: {hazardList(session?.field_effects?.opponentHazards)}{sideList(session?.field_effects?.opponentSideConditions)}
                </Typography>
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
                    transformLabel={transformationOption(c, session)?.label}
                    transformOn={!!transformToggles[c.id]}
                    onToggleTransform={() => setTransformToggles(prev => ({ ...prev, [c.id]: !prev[c.id] }))}
                    onQueueAction={handleQueueAction}
                    onCancelAction={handleCancelAction}
                    onBench={handleBench}
                    benchedTeammates={benchedCombatants.filter(b => b.side === 'opponent')}
                    onEnterTargetingMode={handleEnterTargetingMode}
                    isSelectable={targetingInfo.isActive && targetingInfo.potentialIds.includes(c.id)}
                    isSelected={targetingInfo.isActive && targetingInfo.selectedIds.includes(c.id)}
                    selectedLabel={
                      targetingInfo.isActive && targetingInfo.isMultiHit
                        ? (() => {
                            const count = targetingInfo.selectedIds.filter(id => id === c.id).length;
                            return count > 0 ? `${count} HIT${count > 1 ? 'S' : ''}` : undefined;
                          })()
                        : undefined
                    }
                    onCardClick={() => handleCardClick(c.id)}
                  />
                ))}
              </div>

              {/* Render opponent bench */}
              {benchedCombatants.filter(c => c.side === 'opponent').length > 0 && (
                <div className="mt-6 border-t border-[var(--border-subtle)] pt-4 space-y-2">
                  <Typography variant="label" className="text-[var(--text-core)] uppercase tracking-widest text-[9px] font-black block mb-2">Teammates on Bench</Typography>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {benchedCombatants.filter(c => c.side === 'opponent').map(c => (
                      <PokemonCombatCard
                        key={c.id}
                        combatant={c}
                        allTargets={combatants}
                        onUpdate={(id, updates) => updateCombatant(id, updates)}
                        onActionTriggered={async () => {}}
                        isBenched={true}
                        onDeploy={handleDeploy}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
            </ErrorBoundary>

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

      {/* VTT ROUND RESOLUTION MODAL OVERLAY */}
      <TurnResolutionModal
        isOpen={showResolutionModal}
        onClose={() => setShowResolutionModal(false)}
        previewActions={previewData.previewActions}
        rolls={turnRolls}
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
      />


    </div>
  );
}