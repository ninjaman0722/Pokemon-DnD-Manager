// One turn's queue before it runs (PS sim/battle-queue.ts resolveAction): each queued action's priority, fractional
// priority and Speed, sorted, and the targets each move starts with. Everything that happens after that (immobilisation,
// damage, Berries, re-sorting by Speed) is the resolver's (TurnResolver); the DM's preview is a dry run of it.
import { getEffectiveSpeed, getInitiativeScore, getFractionalPriority } from '../turnOrder';
import { rollFor, rollName } from '../rolls';
import { withShowdownData } from '../psMoves';
import { moveHasFlag, engineContextOf } from '../rules/ruleHelpers';
import { getMovePassiveParams, getModifiedMoveType, lockingStatus } from '../CombatantProperties';
import { getModifiedMovePriority } from '../priorityCrit';
import { typeMultiplierIgnoringImmunity } from '../damageModifiers';
import { getMultiHitRange, getTargetOptions, hitAllocationKey, mustStruggle, parentalBondModifier, partyStrikers, rollHitTargets, spreadTargetsKey, spreadTargetType, type HitAllocation } from '../battleSetup';

export interface QueuedAction {
  pokemonId: string;
  type: 'FIGHT' | 'SWITCH' | 'ITEM' | 'RUN';
  moveName?: string;
  targetIds?: string[];
  /** Hits per target of a multi-hit move (Magic Missile rule); absent = all on targetIds[0] */
  hitAllocation?: HitAllocation;
  newPokemonId?: string;
  transform?: boolean;
  /** ITEM: the Bag item, the party member it is used on, and the move it restores PP to (Ether: bagItemPicksMove) */
  itemKey?: string;
  targetId?: string;
  itemMove?: string;
  /** A locked Pokémon (lockedAction): what was queued before the locked move replaced it */
  chosen?: string;
}

/** One target (one hit, for a multi-hit move) of a planned move; the resolver redirects it and writes its `outcome`. */
export interface PlannedTarget {
  targetId: string;
  targetName: string;
  multiplier: number;
  /** What happened, written by the resolver (shown by the turn preview) */
  outcome?: { targetName: string; damage: number; isCrit: boolean; isStab: boolean; text?: string;
    /** the HP the target (or its Substitute) actually lost, as the log says (PS pokemon.damage clamps to current HP) */
    hpLost?: number;
    /** the hit knocked the target out */
    ko?: boolean };
  [k: string]: any;
}

export interface PlannedAction {
  pokemonId: string;
  pokemonName: string;
  type: QueuedAction['type'];
  priority: number;
  /** PS fractional priority (Quick Claw +0.1, Lagging Tail -0.1), kept when the resolver reads the priority again */
  fractionalPriority: number;
  /** Quick Claw / Quick Draw / Custap Berry moved it first in its bracket (PS fractional priority) */
  movesFirstBy?: string;
  consumesItem?: boolean;
  /** Speed when the turn starts; the resolver sets the Speed it acts at */
  speed: number;
  initiative: number;
  /** PS action.order when moved: 3 = prioritized (Round, After You, Pledges), 201 = Quash */
  order?: number;
  actionDetails: QueuedAction;
  targetResolutions: PlannedTarget[];
  /** A multi-hit move: its hit count, the split over targets, who it could hit, and the dmOverrides key to re-split */
  multiHit?: { hits: number; allocation: HitAllocation; candidates: { id: string; name: string }[]; key: string };
  /** A spread move: every legal target, the ones it will hit (DM-editable: unticked = out of range), and the dmOverrides key */
  spread?: { candidates: { id: string; name: string }[]; selected: string[]; key: string };
  [k: string]: any;
}

/** The targets a move starts with: a modify_target retarget, the multi-hit split (Beat Up's strikers), Parental Bond. */
function plannedTargets(actor: any, action: QueuedAction, combatants: any[], party: any[], dmOverrides: Record<string, any>, session: any) {
  const moveName = action.moveName || '';
  const move = withShowdownData({ name: moveName, ...(actor.moves_details?.[moveName] || {}) }) as any;
  const state = { session, battleEngine: { combatants: party } };
  // PS terastarstorm.onModifyMove: a passive modify_target whose conditions hold aims it at those targets instead
  const retarget = getMovePassiveParams(actor, move, state, 'modify_target')[0];
  let aimed: string[] = retarget ? getTargetOptions(String(retarget.target || 'all-opponents'), actor, party).initialSelected : action.targetIds || [];
  const find = (id: string) => party.find((c: any) => c.id === id);
  // A spread move hits the targets the DM left ticked (free-roaming battles: range comes from the table map); its
  // candidates are every legal target, and the queued list (all of them unless unticked when queued) is the default
  const spreadType = retarget ? null : spreadTargetType(move);
  let spread: PlannedAction['spread'];
  if (spreadType && !getMultiHitRange(moveName, actor).isMultiHit) {
    const candidates: string[] = getTargetOptions(spreadType, actor, combatants).potentialIds;
    const key = spreadTargetsKey(actor.id, moveName);
    const chosen = dmOverrides[key];
    const ticked: string[] = Array.isArray(chosen) ? chosen : aimed.length > 0 ? aimed : candidates;
    aimed = candidates.filter(id => ticked.includes(id));
    spread = { candidates: candidates.map(id => ({ id, name: find(id)?.name || find(id)?.species_id || id })), selected: [...aimed], key };
  }
  let targetIds = rollHitTargets({ ...actor, party_strikers: partyStrikers(actor, combatants, party) }, moveName, aimed, action.hitAllocation, dmOverrides);
  // Parental Bond: a single-target hit becomes two, the second at 0.25 (PS parentalbond.onPrepareHit)
  if (targetIds.length === 1 && parentalBondModifier(actor, moveName, move, state)) targetIds = [targetIds[0], targetIds[0]];
  let multiHit: PlannedAction['multiHit'];
  if ((getMultiHitRange(moveName, actor).isMultiHit || moveHasFlag(move, 'multihit')) && targetIds.length > 0) {
    const allocation: HitAllocation = {};
    for (const t of targetIds) allocation[t] = (allocation[t] || 0) + 1;
    const candidates = getTargetOptions(move.target || 'selected-pokemon', actor, party).potentialIds
      .map((c: string) => ({ id: c, name: find(c)?.name || find(c)?.species_id || c }));
    multiHit = { hits: targetIds.length, allocation, candidates, key: hitAllocationKey(actor.id, moveName) };
  }
  const moveType = getModifiedMoveType(actor, move.type, state, move);
  const targetResolutions: PlannedTarget[] = targetIds.flatMap((id: string) => {
    const target = find(id);
    return target ? [{ targetId: id, targetName: target.name || target.species_id,
      multiplier: typeMultiplierIgnoringImmunity(actor, moveType, target.types || [], { ...state, move }, {}, target) }] : [];
  });
  return { targetResolutions, multiHit, spread };
}

/**
 * Two actions tied on order, priority and Speed (PS sim/battle.ts speedSort: ties are shuffled with the PRNG): the
 * table rolls who goes first, once per pair (`speedTie_<id>_<id>`, ids sorted), and the re-sort after each action
 * reads the same answer. Unanswered, the one listed first on the field goes first. <0: `a` first.
 */
export function speedTie(a: { pokemonId: string; pokemonName?: string }, b: { pokemonId: string; pokemonName?: string },
  fieldOrder: string[], answers: Record<string, any>): number {
  if (a.pokemonId === b.pokemonId) return 0;
  const [x, y] = [a, b].sort((p, q) => (p.pokemonId < q.pokemonId ? -1 : 1));
  const pos = (id: string) => { const i = fieldOrder.indexOf(id); return i < 0 ? Infinity : i; };
  const listedFirst = pos(a.pokemonId) <= pos(b.pokemonId) ? a.pokemonId : b.pokemonId;
  const first = rollFor(`speedTie_${x.pokemonId}_${y.pokemonId}`, `Speed tie (50% each): who goes first, ${rollName({ name: x.pokemonName }, x.pokemonId)} or ${rollName({ name: y.pokemonName }, y.pokemonId)}?`, {
    choices: [x, y].map(p => ({ value: p.pokemonId, label: rollName({ name: p.pokemonName }, p.pokemonId) })), assume: listedFirst
  }, answers);
  return first === a.pokemonId ? -1 : 1;
}

/**
 * A Pokémon locked into a move (charge turn, Outrage, Uproar: lockingStatus) has only that move to choose, at its
 * locked target while it stands, and can't switch (PS sim/pokemon.ts getMoveRequestData: a hard lock sets trapped and
 * getMoves(lockedMove) offers the one move). Its queued action, if any, is replaced.
 */
function lockedAction(c: any, combatants: any[]): QueuedAction | undefined {
  const lock = lockingStatus(c);
  if (!lock || !c.moves_details?.[lock.move] || c.current_hp <= 0) return undefined;
  const target = combatants.find(x => x.id === lock.target_id && x.current_hp > 0) ||
    combatants.find(x => x.side !== c.side && x.current_hp > 0);
  return { pokemonId: c.id, type: 'FIGHT', moveName: lock.move, targetIds: target ? [target.id] : [] };
}

/**
 * The turn's queue (PS resolveAction + sort): priority bracket (switches, items and running first), then initiative
 * (Speed, reversed under Trick Room), with each move's starting targets. `party` is everyone a move could reach.
 */
export function planTurnActions(
  combatants: any[],
  queuedActions: Record<string, QueuedAction>,
  isTrickRoom: boolean,
  dmOverrides: Record<string, any>,
  session: any,
  party: any[] = combatants
): PlannedAction[] {
  const ctx = engineContextOf(session, combatants);
  const planned = combatants.filter(c => queuedActions[c.id] || lockedAction(c, combatants)).map((c): PlannedAction => {
    const raw: any = queuedActions[c.id];
    const queued: QueuedAction | undefined = raw ? (raw.actionDetails ? { ...raw, ...raw.actionDetails } : raw) : undefined;
    const locked = lockedAction(c, combatants);
    let action: QueuedAction = locked ? { ...locked, chosen: queued?.type === 'FIGHT' ? queued.moveName : queued?.type } : queued!;
    // PS sim/side.ts chooseMove: with every move disabled (no PP...) the move is Struggle, at a foe (randomNormal)
    if (!locked && action.type === 'FIGHT' && mustStruggle(c)) {
      const foe = combatants.find(x => x.side !== c.side && x.current_hp > 0 && (action.targetIds || []).includes(x.id)) ||
        combatants.find(x => x.side !== c.side && x.current_hp > 0);
      action = { ...action, moveName: 'Struggle', targetIds: foe ? [foe.id] : [], hitAllocation: undefined };
    }
    let priority = 10;
    let fractional: ReturnType<typeof getFractionalPriority> = { value: 0 };
    if (action.type === 'FIGHT') {
      const move = withShowdownData({ name: action.moveName || 'Tackle', ...(c.moves_details?.[action.moveName || 'Tackle'] || {}) });
      fractional = getFractionalPriority(c, move, ctx, dmOverrides);
      priority = getModifiedMovePriority(c, move, ctx) + fractional.value;
    }
    return {
      pokemonId: c.id, pokemonName: c.name || c.species_id, type: action.type, priority, fractionalPriority: fractional.value,
      movesFirstBy: fractional.by, consumesItem: fractional.consumesItem, speed: getEffectiveSpeed(c, ctx),
      initiative: getInitiativeScore(c, isTrickRoom, ctx), actionDetails: action,
      ...(action.type === 'FIGHT' && action.moveName ? plannedTargets(c, action, combatants, party, dmOverrides, session) : { targetResolutions: [] })
    };
  });
  const fieldOrder = session?.active_pokemon_ids || combatants.map(c => c.id);
  return planned.sort((a, b) => b.priority - a.priority || b.initiative - a.initiative || speedTie(a, b, fieldOrder, dmOverrides));
}
