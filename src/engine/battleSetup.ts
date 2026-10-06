import { MoveMechanics } from './data/MoveMechanics';
import { buildTurnOrder } from './turnOrder';
import { getMovePassiveParams } from './CombatantProperties';
import type { PokemonInstance, Trainer } from '../schema';

/** A Pokémon as it sits in a battle: instance data plus side, owner name and resolved move/ability data. */
export interface BattleCombatant extends PokemonInstance {
  side: 'player' | 'opponent';
  initiative: number;
  moves_details?: Record<string, any>;
  active_perks?: any[];
  custom_ability?: any;
}

const FALLBACK_MOVE = { power: 80, accuracy: 100, type: 'normal', category: 'physical' };

/**
 * Builds every combatant in the session: player team, opponent team, then custom/wild opponents.
 * movesDetails fills moves_details (unknown moves get a placeholder until fetched).
 */
export function buildCombatants(
  session: any,
  pokemon: PokemonInstance[],
  trainers: Trainer[],
  customAbilities: any[],
  movesDetails: Record<string, any> = {}
): BattleCombatant[] {
  const turnOrder = session?.turn_order || [];

  const toCombatant = (p: PokemonInstance, side: 'player' | 'opponent'): BattleCombatant => {
    const ownerId = p.owner_id || 'wild';
    const owner = ownerId !== 'wild' ? trainers.find(t => t.id === ownerId) : undefined;
    const trainerName = ownerId === 'wild'
      ? (p.original_trainer || 'Wild')
      : (owner?.name || p.original_trainer || 'Unknown Trainer');

    const moves_details: Record<string, any> = {};
    (p.moveset || []).forEach(m => {
      if (m) moves_details[m] = movesDetails[m] || { name: m, ...FALLBACK_MOVE };
    });

    const cleanAbId = (p.ability_id || '').toLowerCase().trim();
    const customAbility = customAbilities.find(
      (a: any) => a.id.toLowerCase() === cleanAbId || a.name.toLowerCase() === cleanAbId
    ) || null;

    return {
      ...p,
      side,
      original_trainer: trainerName,
      initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative || 0,
      moves_details,
      active_perks: owner?.active_perks || [],
      custom_ability: customAbility
    };
  };

  const fromIds = (ids: string[] = [], side: 'player' | 'opponent') =>
    ids.map(id => pokemon.find(p => p.id === id)).filter((p): p is PokemonInstance => !!p).map(p => toCombatant(p, side));

  return [
    ...fromIds(session?.playerTeamIds, 'player'),
    ...fromIds(session?.opponentTeamIds, 'opponent'),
    ...(session?.customOpponents || []).map((p: PokemonInstance) => toCombatant(p, 'opponent'))
  ];
}

/** Move target types that pick exactly one Pokémon. */
export const SINGLE_TARGET_TYPES = ['selected-pokemon', 'specific-move', 'random-opponent', 'user-or-ally', 'ally'];

/** Move target types that hit the user or the field, so no target needs picking. */
const SELF_OR_FIELD_TYPES = ['user', 'users-field', 'opponents-field', 'entire-field'];

/**
 * Who a move can target, from the active (on-field) combatants. Spread moves start with every
 * candidate selected. selfOrField means queue the move on the user straight away.
 */
export function getTargetOptions(targetType: string, attacker: { id: string; side: string }, activeCombatants: any[]) {
  if (SELF_OR_FIELD_TYPES.includes(targetType)) {
    return { selfOrField: true, potentialIds: [] as string[], initialSelected: [] as string[] };
  }

  const alive = activeCombatants.filter(c => c.current_hp > 0);
  const opponents = alive.filter(c => c.side !== attacker.side).map(c => c.id);
  const allies = alive.filter(c => c.side === attacker.side).map(c => c.id);
  const allOthers = alive.filter(c => c.id !== attacker.id).map(c => c.id);

  let potentialIds = opponents;
  let initialSelected: string[] = [];
  switch (targetType) {
    case 'user-or-ally':
      potentialIds = allies;
      break;
    case 'ally':
      potentialIds = allies.filter(id => id !== attacker.id);
      break;
    case 'all-opponents':
      initialSelected = opponents;
      break;
    case 'all-other-pokemon':
      potentialIds = initialSelected = allOthers;
      break;
    case 'user-and-allies':
    case 'all-allies':
      potentialIds = initialSelected = allies;
      break;
  }
  return { selfOrField: false, potentialIds, initialSelected };
}

/** Hit range for multi-strike moves; isMultiHit is false for normal moves. hitCount starts at the max. */
export function getMultiHitRange(moveName: string, attacker: any) {
  const moveLower = moveName.toLowerCase().replace(/ /g, '-');
  const rules = MoveMechanics[moveLower] || [];
  const multiHitAction = rules.find(r => r.actions.some(a => a.id === 'multi_hit_move'))
    ?.actions.find(a => a.id === 'multi_hit_move');

  // A move_override with a fixed hit count (Water Shuriken as Ash-Greninja) wins
  const fixedHits = getMovePassiveParams(attacker, { name: moveName }, null, 'move_override').find(p => p.hits)?.hits;
  if (fixedHits) return { isMultiHit: true, minHits: fixedHits, maxHits: fixedHits, hitCount: fixedHits };
  if (multiHitAction) {
    let minHits = multiHitAction.parameters?.min_hits ?? 2;
    const maxHits = multiHitAction.parameters?.max_hits ?? 5;
    // multi_hit_min (Loaded Dice) raises the floor of 2-5 hit moves
    if (maxHits === 5) {
      for (const p of getMovePassiveParams(attacker, { name: moveName }, null, 'multi_hit_min')) minHits = Math.max(minHits, p.min_hits || 0);
    }
    return { isMultiHit: true, minHits, maxHits, hitCount: maxHits };
  }
  return { isMultiHit: false, minHits: 2, maxHits: 5, hitCount: 5 };
}

/**
 * Session update for sending newPokemonId in for the Pokémon at the front of the replacement queue,
 * or null if nothing is waiting. When the queue empties the next round starts with a fresh turn order.
 * combatants is everyone who might be on the field; custom/wild opponents are read from the session.
 */
export function resolveReplacement(session: any, newPokemonId: string, combatants: any[]) {
  const queue = [...(session.replacement_queue || [])];
  const currentFaint = queue[0] || session.replacement_info;
  if (!currentFaint) return null;

  const nextActive = (session.active_pokemon_ids || []).map((id: string) =>
    id === currentFaint.pokemonId ? newPokemonId : id
  );
  if (!nextActive.includes(newPokemonId)) {
    nextActive.push(newPokemonId);
  }

  const remainingQueue = queue.slice(1);
  if (remainingQueue.length > 0) {
    return {
      active_pokemon_ids: nextActive,
      phase: 'REPLACEMENT',
      replacement_queue: remainingQueue,
      replacement_info: remainingQueue[0]
    };
  }

  const everyone = [...combatants, ...(session.customOpponents || [])];
  const activeStates = nextActive
    .map((id: string) => everyone.find(c => c.id === id))
    .filter(Boolean);

  return {
    active_pokemon_ids: nextActive,
    phase: 'ACTION_SELECTION',
    replacement_queue: [],
    replacement_info: null,
    round: (session.round || 1) + 1,
    current_turn_index: 0,
    turn_order: buildTurnOrder(activeStates, session)
  };
}
