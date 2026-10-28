import { useState, type Dispatch, type SetStateAction } from 'react';
import { updateSession, updatePokemon } from '../firebase/db';
import type { BagWrite } from './useBagWriter';
import type { PokemonInstance, Trainer } from '../schema';
import type { BagItemUse } from '../engine/bagItems';
import type { Combatant } from '../components/organisms/PokemonCombatCard';
import { turnUpdates } from '../engine/battleSetup';
import { resolveTurn, previewTurn } from '../engine/TurnResolver';
import { unansweredRolls } from '../engine/rolls';

interface TurnExecutionInput {
  roomId?: string;
  session: any;
  activeCombatants: Combatant[];
  combatants: Combatant[];
  /** The stored Pokémon (instances) and the session's custom opponents a result is written back to */
  allPokemon: PokemonInstance[];
  customOpponents: PokemonInstance[];
  /** The campaign's trainers: a Bag item used this turn comes off its trainer's inventory */
  trainers?: Trainer[];
  /** The page's logged bag writer (useBagWriter): Bag items used come off through it, with a bag_log entry */
  bagWrite?: BagWrite;
  /** A queued move whose data hasn't loaded: the engine would have nothing to run */
  queuedMovesUnloaded: boolean;
  setActionLog: Dispatch<SetStateAction<{ time: string; text: string }[]>>;
}

/**
 * The DM's turn resolution: the modal's open state, the roll answers the DM enters (dmOverrides), the rolls the turn
 * needs (a dry run on copies, re-run as the DM answers), and executing the turn. The program never rolls: a turn with
 * an unanswered roll is not saved.
 */
/** Takes each Bag item used this turn off its trainer's inventory, through the logged bag writer (a 'use' entry). */
export async function spendBagItems(used: BagItemUse[] = [], trainers: Trainer[] = [], write?: BagWrite) {
  if (!used.length) return;
  if (!write) throw new Error('spendBagItems needs the bag writer (useBagWriter) to take items off');
  const byTrainer = new Map<string, BagItemUse[]>();
  for (const u of used) byTrainer.set(u.trainerId, [...(byTrainer.get(u.trainerId) || []), u]);
  for (const [trainerId, uses] of byTrainer) {
    const trainer = trainers.find(t => t.id === trainerId);
    if (!trainer) continue;
    const inventory = { ...(trainer.inventory || {}) };
    for (const { itemKey } of uses) {
      const key = Object.keys(inventory).find(k => k === itemKey || inventory[k]?.id === itemKey);
      if (key) inventory[key] = { ...inventory[key], quantity: Math.max(0, (Number(inventory[key].quantity) || 0) - 1) };
    }
    await write(trainer, { inventory }, 'use', 'use');
  }
}

export function useTurnExecution({ roomId, session, activeCombatants, combatants, allPokemon, customOpponents, trainers, bagWrite, queuedMovesUnloaded, setActionLog }: TurnExecutionInput) {
  const [showResolutionModal, setShowResolutionModal] = useState(false);
  const [dmOverrides, setDmOverrides] = useState<Record<string, any>>({});
  const [isExecutingTurn, setIsExecutingTurn] = useState(false);

  const handleExecuteSimulatedTurn = async () => {
    if (queuedMovesUnloaded) return;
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

      await spendBagItems(resolutionResult.bagItemsUsed, trainers, bagWrite);

      const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const formattedLogs = resolutionResult.logs.map(text => ({ time: timestamp, text }));
      setActionLog(prev => [...formattedLogs, ...prev]);

      // last_round_log: the players' battle screen shows what happened (the DM's log is local state).
      await updateSession(roomId!, { ...resolutionResult.sessionUpdates, last_round_log: resolutionResult.logs });

      setDmOverrides({});
      setShowResolutionModal(false);
    } catch (e) {
      console.error("Failed to execute turn:", e);
    } finally {
      setIsExecutingTurn(false);
    }
  };

  // The preview and the rolls the turn needs come from the resolver itself (dry runs on copies), re-run as the DM answers
  const turnPreview = showResolutionModal && session ? previewTurn(activeCombatants, combatants, session, dmOverrides) : { actions: [], rolls: [] };

  return {
    showResolutionModal, setShowResolutionModal, dmOverrides, setDmOverrides, isExecutingTurn, handleExecuteSimulatedTurn, turnPreview
  };
}
