import { useState } from 'react';
import { allocatedHits, getMultiHitRange, SINGLE_TARGET_TYPES } from '../engine/battleSetup';

/** A move waiting for its targets on a battle page. */
export interface TargetingState {
  isActive: boolean;
  attackerId: string;
  moveName: string;
  targetType: string;
  potentialIds: string[];
  /** Picked targets, each once (a multi-hit move: the targets with at least one hit) */
  selectedIds: string[];
  /** A multi-hit move: the hits to split (its most) and its rolled range, Magic Missile style; hits 0 otherwise */
  hits: number;
  minHits: number;
  maxHits: number;
  allocation: Record<string, number>;
}

const NO_TARGETING: TargetingState = {
  isActive: false, attackerId: '', moveName: '', targetType: 'selected-pokemon', potentialIds: [], selectedIds: [],
  hits: 0, minHits: 0, maxHits: 0, allocation: {}
};

/**
 * The targeting state machine shared by the DM page and the trainer panel: start a move, pick or split targets,
 * then queue it as a FIGHT action.
 */
export function useTargeting() {
  const [targeting, setTargeting] = useState<TargetingState>(NO_TARGETING);

  /** Starts picking targets for a move (getTargetOptions gives the candidates and the spread pre-selection). */
  const start = (attacker: any, moveName: string, targetType: string, potentialIds: string[], initialSelected: string[]) => {
    const range = getMultiHitRange(moveName, attacker);
    setTargeting({
      isActive: true, attackerId: attacker.id, moveName, targetType, potentialIds, selectedIds: initialSelected,
      hits: range.isMultiHit ? range.hitCount : 0, minHits: range.minHits, maxHits: range.maxHits, allocation: {}
    });
  };

  /** A tap on a card: a multi-hit move puts every hit on it (the base game; the counters split them), a single-target
   *  move picks it (or un-picks it), a spread move toggles it. */
  const pick = (cardId: string) => {
    if (!targeting.isActive || !targeting.potentialIds.includes(cardId)) return;
    const isSingleTarget = SINGLE_TARGET_TYPES.includes(targeting.targetType);
    setTargeting(prev => {
      if (prev.hits > 0) return { ...prev, selectedIds: [cardId], allocation: { [cardId]: prev.hits } };
      const picked = prev.selectedIds.includes(cardId);
      if (isSingleTarget) return { ...prev, selectedIds: picked ? [] : [cardId] };
      return { ...prev, selectedIds: picked ? prev.selectedIds.filter(id => id !== cardId) : [...prev.selectedIds, cardId] };
    });
  };

  /** The hit counters (HitAllocator) changed the split. */
  const setAllocation = (next: Record<string, number>) =>
    setTargeting(prev => ({ ...prev, allocation: next, selectedIds: prev.potentialIds.filter(id => next[id] > 0) }));

  /** Quick-select buttons (all opponents, all allies, everyone, none). */
  const setSelected = (ids: string[]) => setTargeting(prev => ({ ...prev, selectedIds: ids }));

  const reset = () => setTargeting(NO_TARGETING);

  /** Every hit of a multi-hit move is placed, or a normal move has a target. */
  const ready = targeting.selectedIds.length > 0 && (targeting.hits === 0 || allocatedHits(targeting.allocation) === targeting.hits);

  /** The FIGHT action to queue for the picked targets. */
  const fightAction = () => ({
    type: 'FIGHT',
    moveName: targeting.moveName,
    targetIds: targeting.selectedIds,
    ...(targeting.hits > 0 ? { hitAllocation: targeting.allocation } : {})
  });

  return { targeting, start, pick, setAllocation, setSelected, reset, ready, fightAction };
}
