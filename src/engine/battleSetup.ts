import { MoveMechanics, moveOwnRules } from './data/MoveMechanics';
import { buildTurnOrder } from './turnOrder';
import { getMovePassiveParams, getPassiveActionParameters } from './CombatantProperties';
import { isMajorStatus, isVolatileStatus, moveHasFlag, normalizeStatKey, normalizeStatStages, statusId, statusRules, storedStatusName, unmimic } from './rules/ruleHelpers';
import { idList } from './rules/ruleBasics';
import { evaluateAllConditions } from './rules/conditions';
import { evaluateFormula } from './rules/formula';
import { getPsMove, isBerryItem, toPsId, withShowdownData } from './psMoves';
import { checkDynamicProperty, lockingStatus } from './CombatantProperties';
import { revertForm } from './formChange';
import { hasKeyStone } from './transformations';
import type { PokemonInstance, Trainer } from '../schema';
import { formatChance, rollFor, rollName, rollLabel, type RollChoice } from './rolls';
import { friendshipAfter } from '../utils/friendship';
import { ppWithUps } from '../utils/ppUps';
import { restUpdates } from '../utils/rest';
import { isPlayerTrainer } from '../utils/trainerRole';

/** A Pokémon as it sits in a battle: instance data plus side, owner name and resolved move/ability data. */
export interface BattleCombatant extends PokemonInstance {
  side: 'player' | 'opponent';
  initiative: number;
  moves_details?: Record<string, any>;
  active_perks?: any[];
  custom_ability?: any;
  has_key_stone?: boolean;
}

/** Keys a combatant gets from buildCombatants rather than from the stored Pokémon. */
const BUILT_KEYS = new Set(['side', 'initiative', 'moves_details', 'active_perks', 'custom_ability', 'original_trainer', 'battle_state', 'has_key_stone']);

/**
 * The engine-set battle state of a combatant (Disguise used up, a damage shield's flag, Truant's turn, turns on
 * the field, a consumed item, once-per-battle rules...): every field that differs from the stored Pokémon, except
 * the `savedKeys` the page writes on the instance itself. DMBattlePage saves it as `battle_state` after each turn,
 * buildCombatants copies it back onto the combatant, and BattleSetup clears it at battle launch, so it never
 * outlives the battle or changes the Pokémon.
 */
function battleStateOf(combatant: Record<string, any>, stored: Record<string, any> | undefined, savedKeys: string[]): Record<string, any> {
  const state: Record<string, any> = {};
  for (const [key, value] of Object.entries(combatant)) {
    if (value === undefined || BUILT_KEYS.has(key) || savedKeys.includes(key)) continue;
    if (stored && JSON.stringify(stored[key]) === JSON.stringify(value)) continue;
    state[key] = value;
  }
  return JSON.parse(JSON.stringify(state)); // Firestore rejects undefined, even nested
}

/**
 * What to write after a turn, one update per Pokémon: HP / statuses / stages, the fields saved on the instance
 * itself (ability, form, originals...), and everything else the engine set as `battle_state`.
 * `stored` is the Pokémon as saved (instances plus custom opponents).
 */
export function turnUpdates(result: { hpUpdates: Record<string, number>; statusUpdates: Record<string, any[]>; statStageUpdates: Record<string, Record<string, number>>; updatedCombatants?: any[] }, stored: any[]) {
  const updatesById: Record<string, Record<string, any>> = {};
  const add = (id: string, fields: Record<string, any>) => { updatesById[id] = { ...(updatesById[id] || {}), ...fields }; };
  for (const [id, hp] of Object.entries(result.hpUpdates)) {
    add(id, { current_hp: hp });
    // Fainting lowers friendship by 1 (utils/friendship.ts; Bulbapedia "Friendship" Gen IX: foe under 30 levels higher)
    const before = stored.find(p => p.id === id);
    if (before && Number(before.current_hp) > 0 && !(Number(hp) > 0) && before.owner_id && before.owner_id !== 'wild') {
      add(id, { friendship: friendshipAfter(before.friendship, 'faint') });
    }
  }
  for (const [id, conds] of Object.entries(result.statusUpdates)) add(id, { status_conditions: conds });
  for (const [id, stages] of Object.entries(result.statStageUpdates)) add(id, { stat_stages: stages });
  for (const c of result.updatedCombatants || []) {
    const saved = {
      moves_details: c.moves_details || {},
      ability_id: c.ability_id || '',
      types: c.types || [],
      base_stats: c.base_stats || {},
      sprite_url: c.sprite_url || '',
      original_ability_id: c.original_ability_id !== undefined ? c.original_ability_id : null,
      original_moves_details: c.original_moves_details !== undefined ? c.original_moves_details : null,
      original_stats: c.original_stats !== undefined ? c.original_stats : null,
      original_types: c.original_types !== undefined ? c.original_types : null,
      original_sprite: c.original_sprite !== undefined ? c.original_sprite : null,
      species_id: c.species_id,
      form_base: c.form_base ?? null,
      once_rules_fired: c.once_rules_fired ?? null,
      illusion_active: c.illusion_active !== undefined ? c.illusion_active : null,
      just_switched_in: c.just_switched_in !== undefined ? c.just_switched_in : null
    };
    const storedMon = stored.find(p => p.id === c.id);
    // A Berry the holder ate stays eaten after the battle; other used-up items come back (Bulbapedia "Held item":
    // "Prior to Generation IX, single-use held items ... were consumed permanently. In Generation IX, this only applies
    // to Berries"). Knocked off or stolen Berries are not eaten, so they come back too (OUTSIDE.md 7.1).
    const ateOwnBerry = !!storedMon?.held_item_id && isBerryItem(storedMon.held_item_id) && c.ate_berry && !c.held_item_id
      && c.last_item === storedMon.held_item_id;
    if (ateOwnBerry) (saved as Record<string, any>).held_item_id = null;
    const battle_state = battleStateOf(c, storedMon, ['current_hp', 'status_conditions', 'stat_stages', ...Object.keys(saved)]);
    add(c.id, { ...saved, battle_state });
  }
  return updatesById;
}

/**
 * True when the battle replaced the Pokémon's moves (Transform: the target's moves at 5 PP; Mimic: a copied move in
 * Mimic's slot), so its saved `moves_details`, not its `moveset`, are the moves it can use until it switches out.
 */
const battleMovesOf = (p: Record<string, any>): Record<string, any> | null =>
  (p.original_moves_details || p.mimicked || p.battle_state?.mimicked) && p.moves_details ? p.moves_details : null;

/** The moves a combatant can pick: its moveset, or the moves Transform / Mimic gave it (see battleMovesOf). */
export function usableMoves(c: Record<string, any>): string[] {
  const battleMoves = battleMovesOf(c);
  return battleMoves ? Object.keys(battleMoves) : (c.moveset || []).filter(Boolean);
}

/**
 * PS data/moves.ts struggle: typeless (onModifyMove move.type = '???'), 50 BP, never misses, no PP; recoil
 * round(baseMaxhp / 4) (sim/battle-actions.ts struggleRecoil, MoveMechanics 'struggle'). `struggle_injected`: the
 * resolver adds it to the user's moves for the turn and takes it off again.
 */
export const STRUGGLE_MOVE = Object.freeze({
  name: 'Struggle', type: '???', category: 'physical', power: 50, accuracy: null, priority: 0, target: 'random-opponent',
  flags: ['contact', 'protect'], struggle_injected: true
});

/** PS sim/side.ts chooseMove / pokemon.getMoves: every move disabled (no PP, Disable, Taunt, Choice lock...) -> Struggle. */
export function mustStruggle(c: Record<string, any>): boolean {
  const listed = usableMoves(c);
  const moves = listed.length ? listed : Object.keys(c.moves_details || {}).filter(m => !c.moves_details[m]?.struggle_injected);
  return moves.length > 0 && moves.every(m => disabledMoveReason(c, m) !== null);
}

/**
 * The move names whose data the pages load (useMoveDetails) for these Pokémon (stored instances or combatants): their
 * movesets. Moves the battle gave a Pokémon (Transform, Mimic) come with their saved data, so they need no loading.
 */
export function movesToLoad(pokemon: Record<string, any>[]): string[] {
  return [...new Set(pokemon.flatMap(p => (battleMovesOf(p) ? [] : (p.moveset || []).filter(Boolean))))];
}

/** The usable moves of a combatant that have no data (not loaded yet, or failed to load: useMoveDetails). */
export const unloadedMoves = (c: Record<string, any>): string[] => usableMoves(c).filter(m => !c.moves_details?.[m]);

/**
 * Builds every combatant in the session: player team, opponent team, then custom/wild opponents.
 * movesDetails fills moves_details; a move that hasn't loaded (or failed to load) is left out, never faked, and the
 * page shows the failure (useMoveDetails). Moves the battle gave the Pokémon (Transform, Mimic) keep their saved data.
 * A Pokémon's saved `battle_state` (see battleStateOf) is laid over its stored fields.
 */
/**
 * The DM's Manage panel: a stat stage moved by hand, saved under the engine's key ('attack', 'special-attack'...) like
 * the engine's own changes (PS boosts, -6..+6), with any label spelling of the same stat folded in.
 */
export function manualStageChange(stages: Record<string, unknown> | undefined, stat: string, delta: number): Record<string, number> {
  const next = normalizeStatStages(stages);
  const key = normalizeStatKey(stat);
  next[key] = Math.max(-6, Math.min(6, (next[key] || 0) + delta));
  return next;
}

/**
 * The DM's Manage panel: a status ticked or unticked by hand. It matches what the engine stored in any spelling
 * (statusId), is stored under the engine's name, and a new major status replaces the old one (PS: one pokemon.status).
 */
export function manualStatusToggle(conditions: any[] | undefined, status: string): any[] {
  const current = conditions || [];
  const id = statusId(status);
  if (current.some(c => statusId(c?.type) === id)) return current.filter(c => statusId(c?.type) !== id);
  const kept = isMajorStatus(status) ? current.filter(c => !isMajorStatus(c?.type)) : current;
  return [...kept, { type: storedStatusName(status), turns_active: 0, ...(isVolatileStatus(status) ? { is_volatile: true } : {}) }];
}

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

    const battleMoves = battleMovesOf(p);
    const moves_details: Record<string, any> = battleMoves ? { ...battleMoves } : {};
    // PP lasts until restored (Bulbapedia "Power point": "PP can be fully restored by healing one's Pokémon at a
    // Pokémon Center"): the saved PP (turnUpdates writes moves_details) is laid over the loaded move data, on a copy,
    // so two Pokémon that know the same move never share one PP count (OUTSIDE.md 3.4)
    if (!battleMoves) (p.moveset || []).forEach(m => {
      if (!m || !movesDetails[m]) return;
      const savedPp = Number((p as any).moves_details?.[m]?.pp);
      // PP Ups used on the move raise its max PP (utils/ppUps.ts; OUTSIDE.md 3.5)
      const ups = Number((p as any).pp_ups?.[m]) || 0;
      const base = Number(movesDetails[m].max_pp ?? movesDetails[m].pp);
      const max = ups && base > 0 ? ppWithUps(base, ups) : base;
      const loaded = ups && base > 0 ? { ...movesDetails[m], max_pp: max, pp: max } : { ...movesDetails[m] };
      moves_details[m] = Number.isFinite(savedPp) && (p as any).moves_details[m].pp !== null
        ? { ...loaded, pp: Number.isFinite(max) && max > 0 ? Math.max(0, Math.min(savedPp, max)) : savedPp }
        : loaded;
    });

    const customAbility = (p.ability_id && customAbilities.find((a: any) => a.id === p.ability_id)) || null;

    const { battle_state, ...stored } = p;
    const built = { ...stored, ...(battle_state || {}) };
    return {
      ...built,
      // a stage saved under a label ('Attack', from the Manage panel before it used engine keys) reaches the engine
      stat_stages: normalizeStatStages(built.stat_stages),
      side,
      original_trainer: trainerName,
      initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative || 0,
      moves_details,
      active_perks: owner?.active_perks || [],
      // Mega Evolution needs the trainer to hold a Key Stone (a trainer inventory item the DM grants)
      has_key_stone: hasKeyStone((owner as any)?.inventory),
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

/**
 * At battle launch: the update that undoes a Pokémon's leftovers from its last battle (copied ability, Imposter
 * stats/types/sprite, a form change, once-per-battle rules and the engine's battle_state), or null if clean.
 */
/**
 * The session's starting field from Battle Setup's step 1 (DOCS/homebrew/UI_AUDIT.md #2): weather, terrain, room
 * and each side's hazards (`true` = one layer) and side conditions. Only the DM page's `field_effects` is read in battle; the picks used
 * to be saved as `fieldSettings`, which nothing reads, so every battle started clear.
 */
export function setupFieldEffects(settings: {
  weather?: string; terrain?: string; room?: string; playerHazards?: Record<string, boolean>; opponentHazards?: Record<string, boolean>;
  playerSideConditions?: Record<string, boolean>; opponentSideConditions?: Record<string, boolean>;
}) {
  const room = settings.room || 'None';
  return {
    weather: settings.weather || 'Clear',
    terrain: settings.terrain || 'None',
    room,
    trickRoom: room === 'Trick Room',
    playerHazards: { ...(settings.playerHazards || {}) },
    opponentHazards: { ...(settings.opponentHazards || {}) },
    // side conditions picked at setup (UI_AUDIT #18): `true` = no countdown, the DM ends them
    playerSideConditions: { ...(settings.playerSideConditions || {}) },
    opponentSideConditions: { ...(settings.opponentSideConditions || {}) },
  };
}

export function launchResetUpdates(pkmn: Record<string, any>): Record<string, any> | null {
  // Volatile conditions (flinch, confusion, Leech Seed, Taunt...) end with the battle, and a major status starts its
  // counters afresh (sleep's length is rolled at its first move, the toxic stage is 0: PS a fresh battle)
  const statuses: any[] = Array.isArray(pkmn.status_conditions) ? pkmn.status_conditions : [];
  const leftoverStatus = statuses.some(s => s?.is_volatile || s?.turns_left !== undefined || s?.turns_active);
  if (!(pkmn.original_stats || pkmn.original_ability_id || pkmn.original_types || pkmn.original_sprite || pkmn.form_base || pkmn.once_rules_fired || pkmn.battle_state || leftoverStatus)) return null;
  const updates: Record<string, any> = {};
  if (leftoverStatus) {
    updates.status_conditions = statuses.filter(s => !s?.is_volatile).map(({ turns_left: _left, ...s }) => ({ ...s, turns_active: 0 }));
  }
  if (pkmn.original_stats) Object.assign(updates, { base_stats: pkmn.original_stats, original_stats: null });
  if (pkmn.original_ability_id) Object.assign(updates, { ability_id: pkmn.original_ability_id, original_ability_id: null });
  if (pkmn.original_types) Object.assign(updates, { types: pkmn.original_types, original_types: null });
  if (pkmn.original_sprite) Object.assign(updates, { sprite_url: pkmn.original_sprite, original_sprite: null });
  if (pkmn.form_base) {
    const reverted: any = { ...pkmn, ...updates };
    revertForm(reverted);
    Object.assign(updates, { species_id: reverted.species_id, base_stats: reverted.base_stats, types: reverted.types, sprite_url: reverted.sprite_url ?? null, form_base: null });
    if (reverted.stats) updates.stats = reverted.stats;
    if (pkmn.form_base.ability_id !== undefined) updates.ability_id = reverted.ability_id;
    if (pkmn.form_base.weight != null) updates.weight = reverted.weight;
    if (pkmn.form_base.moves_details) updates.moves_details = reverted.moves_details;
    if (pkmn.form_base.moveset) updates.moveset = reverted.moveset;
  }
  if (pkmn.once_rules_fired) updates.once_rules_fired = null;
  // Mimic's copied move goes back to Mimic (PS: a volatile moveSlot)
  const mimicked = pkmn.battle_state?.mimicked;
  if (mimicked) updates.moves_details = unmimic(updates.moves_details || pkmn.moves_details, mimicked);
  if (pkmn.battle_state) updates.battle_state = null;
  return updates;
}

/**
 * At battle end: NPC teams come back fully healed (HP, status, PP; fainted ones revived) and clean of the battle's
 * leftovers, unless their trainer keeps damage after battle (TARGET Decision 15). Players' Pokémon keep their state
 * (PP carries over, eaten Berries stay eaten), and wild opponents live only in the session. Returns updates by id.
 */
export function battleEndUpdates(session: any, pokemon: PokemonInstance[], trainers: Trainer[]): Record<string, Record<string, any>> {
  const ids = new Set<string>([...(session?.playerTeamIds || []), ...(session?.opponentTeamIds || [])]);
  const updates: Record<string, Record<string, any>> = {};
  for (const p of pokemon) {
    if (!ids.has(p.id)) continue;
    const owner = trainers.find(t => t.id === p.owner_id);
    if (!owner || isPlayerTrainer(owner) || (owner as any).keep_damage_after_battle) continue;
    const reset = launchResetUpdates(p) || {};
    updates[p.id] = { ...reset, ...restUpdates({ ...p, ...reset } as PokemonInstance, 'full') };
  }
  return updates;
}

/**
 * Bench channeling: who may come in for a Pokémon on the field. A benched Pokémon of the same trainer (same owner id,
 * or the same trainer name) may; a wild or ownerless one may be replaced by anyone on its side.
 */
export function benchCanReplace(onField: { owner_id?: string; original_trainer?: string }, benched: { owner_id?: string; original_trainer?: string }): boolean {
  const owner = onField.owner_id || '';
  const trainer = (onField.original_trainer || '').toLowerCase().trim();
  const ownedById = !!owner && owner !== 'wild';
  const ownedByName = !!trainer && trainer !== 'wild' && trainer !== 'unknown';
  if (ownedById && (benched.owner_id || '') === owner) return true;
  if (ownedByName && (benched.original_trainer || '').toLowerCase().trim() === trainer) return true;
  return !ownedById && !ownedByName;
}

/** Move target types that pick exactly one Pokémon. */
export const SINGLE_TARGET_TYPES = ['selected-pokemon', 'specific-move', 'random-opponent', 'user-or-ally', 'ally'];

/**
 * Spread move target types (PokéAPI; PS allAdjacentFoes / allAdjacent). Battles are free-roaming (SHOWDOWN_REFERENCE
 * "Free-roaming targeting", TARGET.md Decision 12): the DM unticks the Pokémon out of range on the table map, so the
 * hit list is DM-editable (`spreadTargetsKey`), defaulting to every legal target.
 */
export const SPREAD_TARGET_TYPES = ['all-opponents', 'all-other-pokemon'];
const PS_SPREAD_TARGETS: Record<string, string> = { allAdjacentFoes: 'all-opponents', allAdjacent: 'all-other-pokemon' };

/** The move's spread target type (its own PokéAPI `target`, else PS's), or null for any other move. */
export function spreadTargetType(move: any): string | null {
  const t = move?.target ? String(move.target) : PS_SPREAD_TARGETS[String(move?.ps?.target ?? '')] ?? '';
  return SPREAD_TARGET_TYPES.includes(t) ? t : (PS_SPREAD_TARGETS[t] ?? null);
}

/** The dmOverrides key holding the DM's hit list (target ids) for a spread move this turn. */
export const spreadTargetsKey = (actorId: string, moveName: string) => `spreadTargets_${actorId}_${moveName.replace(/ /g, '_')}`;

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
    // PS target 'normal' / 'any' (PokéAPI selected-pokemon): any other Pokémon, the user's ally included (Heal Pulse,
    // Pollen Puff, Instruct, Decorate, Skill Swap on the partner); foes are listed first
    case 'selected-pokemon':
      potentialIds = [...opponents, ...allies.filter(id => id !== attacker.id)];
      break;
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

/**
 * Hit range for multi-strike moves; isMultiHit is false for normal moves. hitCount starts at the max. Official moves
 * use PS `multihit` (a [min, max] range or a fixed count), homebrew ones their multi_hit_move rule.
 * PS sim/battle-actions.ts hitStepMoveHitLoop + data/abilities.ts skilllink.onModifyMove: multi_hit_max (Skill Link)
 * turns a range into its max; then multi_hit_min (Loaded Dice: `targetHits < 4 -> 5 - random(2)` for 2-5 hits,
 * `10 - random(7)` for 10 hits) sets the floor of a 2-5 range or a 10-hit move.
 */
export function getMultiHitRange(moveName: string, attacker: any) {
  const move = attacker?.moves_details?.[moveName] || { name: moveName };
  // Official rules by name; a homebrew move carries its own (triggers)
  const rules = moveOwnRules(move.custom ? move : { ...move, name: moveName });
  const multiHitAction = rules.find((r: any) => r.actions?.some((a: any) => a.id === 'multi_hit_move'))
    ?.actions.find((a: any) => a.id === 'multi_hit_move');

  // A move_override with a fixed hit count (Water Shuriken as Ash-Greninja) wins
  // (a formula: Beat Up's [user.party_strikers])
  const hitsParam = getMovePassiveParams(attacker, { ...move, name: moveName }, null, 'move_override').find(p => p.hits)?.hits;
  const fixedHits = typeof hitsParam === 'number' || hitsParam === undefined ? hitsParam : Math.max(1, evaluateFormula(String(hitsParam), attacker, attacker));
  if (fixedHits) return { isMultiHit: true, minHits: fixedHits, maxHits: fixedHits, hitCount: fixedHits };
  const psHits = getPsMove(move)?.multihit;
  const range = psHits !== undefined ? (Array.isArray(psHits) ? psHits : [psHits, psHits])
    : multiHitAction ? [multiHitAction.parameters?.min_hits ?? 2, multiHitAction.parameters?.max_hits ?? 5] : null;
  if (!range) return { isMultiHit: false, minHits: 2, maxHits: 5, hitCount: 5 };
  const nums = range.map(Number);
  let minHits = nums[0];
  const maxHits = nums[1];
  const passive = (id: string) => getMovePassiveParams(attacker, { name: moveName }, null, id);
  if (minHits < maxHits && passive('multi_hit_max').length > 0) minHits = maxHits;
  if ((minHits === 2 && maxHits === 5) || (minHits === 10 && maxHits === 10)) {
    for (const p of passive('multi_hit_min')) if (p.min_hits) minHits = Math.min(maxHits, Number(p.min_hits));
  }
  return { isMultiHit: true, minHits, maxHits, hitCount: maxHits };
}

/**
 * The base Attack of each Pokémon that strikes in Beat Up, in party order (PS beatup.onModifyMove: the user and every
 * ally that hasn't fainted and has no major status; basePowerCallback uses the species' base Attack). `party` is every
 * Pokémon in the battle; the live copies in `active` win.
 */
export function partyStrikers(actor: any, active: any[], party: any[] = []): number[] {
  const pool = [...party, ...active].map(o => active.find(a => a.id === o.id) || o).filter((o, i, all) => all.findIndex(x => x.id === o.id) === i);
  return pool.filter(o => o.side === actor.side && (o.id === actor.id || (o.current_hp > 0 && !(o.status_conditions || []).some((s: any) => isMajorStatus(s.type)))))
    .map(o => Number(o.base_stats?.attack) || 0);
}

/**
 * The table's hit-count pick for a move whose hits vary (PS sim/battle-actions.ts hitStepMoveHitLoop): 2-5 hits are
 * 35/35/15/15 (`this.battle.sample([2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 5, 5, 5])`); Loaded Dice's 4-5
 * (`5 - this.battle.random(2)`), its 4-10 for a 10-hit move (`10 - this.battle.random(7)`) and homebrew ranges are even.
 */
export function hitCountChoices(minHits: number, maxHits: number): RollChoice[] {
  const ps25: Record<number, number> = { 2: 35, 3: 35, 4: 15, 5: 15 };
  const choices: RollChoice[] = [];
  for (let n = minHits; n <= maxHits; n++) {
    const chance = minHits === 2 && maxHits === 5 ? ps25[n] : 100 / (maxHits - minHits + 1);
    choices.push({ value: String(n), label: `${n} hits (${formatChance(chance)})` });
  }
  return choices;
}

/**
 * Parental Bond's damage modifier for the second hit of this move, or 0 when it doesn't hit twice. PS data/abilities.ts
 * parentalbond.onPrepareHit: not Status, multihit, noparentalbond, charge or futuremove moves (nor spread hits: the
 * caller checks it has one target). Homebrew: multi_hit_parental_bond's second_hit_multiplier (default 0.25).
 */
export function parentalBondModifier(actor: any, moveName: string, move: any, state: any): number {
  const bond = getPassiveActionParameters(actor, state, 'multi_hit_parental_bond')[0];
  if (!bond || String(move?.category || 'physical').toLowerCase() === 'status' || getMultiHitRange(moveName, actor).isMultiHit) return 0;
  const named = { ...move, name: move?.name || moveName };
  if (['multihit', 'noparentalbond', 'charge', 'futuremove'].some(f => moveHasFlag(named, f))) return 0;
  const m = parseFloat(bond.parameters?.second_hit_multiplier);
  return isNaN(m) ? 0.25 : m;
}

/** Hits per target id of a multi-hit move (Kendon's Magic Missile rule, DOCS/SHOWDOWN_REFERENCE.md). */
export type HitAllocation = Record<string, number>;

/** dmOverrides key for the DM's re-split of a multi-hit move once its hit count is rolled. */
export const hitAllocationKey = (actorId: string, moveName: string) => `hitAllocation_${actorId}_${moveName.replace(/ /g, '_')}`;

export const allocatedHits = (allocation: HitAllocation | undefined) =>
  Object.values(allocation || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);

/**
 * An allocation that sums to `hits`. Targets keep the order of targetIds. Without an allocation every hit goes to the
 * first target (the base game); an old per-hit target list ([a, a, b]) counts as one. More hits allocated than rolled
 * come off the last target first; fewer go to the first target.
 */
export function fitHitAllocation(targetIds: string[], allocation: HitAllocation | undefined, hits: number): HitAllocation {
  const order = [...new Set([...targetIds, ...Object.keys(allocation || {})])];
  const fitted: HitAllocation = {};
  for (const id of order) {
    const n = allocation ? Math.max(0, Math.floor(Number(allocation[id]) || 0)) : targetIds.filter(t => t === id).length;
    if (n > 0) fitted[id] = n;
  }
  let extra = allocatedHits(fitted) - hits;
  for (const id of [...order].reverse()) {
    if (extra <= 0) break;
    const take = Math.min(extra, fitted[id] || 0);
    fitted[id] -= take;
    extra -= take;
    if (!fitted[id]) delete fitted[id];
  }
  if (extra < 0 && order.length) fitted[order[0]] = (fitted[order[0]] || 0) - extra;
  return fitted;
}

/**
 * The hits of a FIGHT action, one target id per hit (in target order: a, a, b). A multi-hit move gets its count the
 * PS way (fixed, Skill Link, Loaded Dice, or the table's roll: rollFor key hitCount_<actor>_<Move>), then the
 * attacker's allocation splits it over the targets, Magic Missile style (deliberate difference). The DM's re-split in
 * the turn modal (hitAllocationKey) wins when it sums to the count. Anything else keeps its target list.
 */
export function rollHitTargets(actor: any, moveName: string, targetIds: string[], allocation?: HitAllocation, answers?: Record<string, any>): string[] {
  const range = getMultiHitRange(moveName, actor);
  if (!range.isMultiHit || targetIds.length === 0) return targetIds;
  const hits = range.minHits >= range.maxHits ? range.maxHits : Number(rollFor(`hitCount_${actor.id}_${moveName.replace(/ /g, '_')}`,
    `Roll for the number of hits of ${rollName(actor)}'s ${rollLabel(moveName)}`,
    { choices: hitCountChoices(range.minHits, range.maxHits) }, answers));
  const resplit = answers?.[hitAllocationKey(actor.id, moveName)];
  const fitted = resplit && allocatedHits(resplit) === hits ? resplit : fitHitAllocation(targetIds, allocation, hits);
  return Object.entries(fitted as HitAllocation).flatMap(([id, n]) => Array(Number(n)).fill(id));
}

/**
 * Session update for sending newPokemonId in for the Pokémon at the front of the replacement queue,
 * or null if nothing is waiting. When the queue empties the next round starts with a fresh turn order.
 * combatants is everyone who might be on the field; custom/wild opponents are read from the session.
 */
/**
 * What the replacement for a Baton Pass / Shed Tail user receives (the queue entry's `passed`, set by resolveTurn):
 * the field updates for `incoming` (the stored Pokémon: its stat stages, its major status plus the passed volatiles, and the substitute in
 * its battle_state), or null for any other replacement. PS sim/pokemon.ts copyVolatileFrom.
 */
export function passedState(session: any, incoming: any): Record<string, any> | null {
  const passed = (session.replacement_queue?.[0] || session.replacement_info)?.passed;
  if (!passed || !incoming) return null;
  const battle_state = { ...(incoming.battle_state || {}) };
  if (passed.substitute_hp > 0) battle_state.substitute_hp = passed.substitute_hp;
  return {
    stat_stages: passed.stat_stages || {},
    status_conditions: [...(incoming.status_conditions || []).filter((s: any) => !s.is_volatile), ...(passed.volatiles || [])],
    battle_state
  };
}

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

/**
 * Why `c` can't pick `moveName` this turn, or null (PS onDisableMove: the move pickers grey it out). Choice lock; Disable;
 * a status whose on_before_move skip has `disable_move: true` and whose conditions hold for this move (Taunt: status
 * moves, Throat Chop: sound moves, Heal Block: heal moves); Assault Vest (disable_status_moves).
 */
export function disabledMoveReason(c: any, moveName: string, detail?: any): string | null {
  if (!c || !moveName) return null;
  const same = (m: unknown) => !!m && toPsId(m) === toPsId(moveName);
  if (c.first_move_used && !same(c.first_move_used) && checkDynamicProperty(c, null, 'choice_lock')) return 'Locked';
  // A charge turn / Outrage / Uproar: only the locked move can be chosen (PS getMoves(lockedMove); the resolver forces it)
  const lock = lockingStatus(c);
  if (lock && !same(lock.move)) return 'Locked';
  // PS pokemon.getMoves: a move with 0 PP is disabled
  const slot = detail || c.moves_details?.[moveName];
  if (slot && slot.pp !== undefined && Number(slot.pp) <= 0) return 'No PP';
  const move = withShowdownData({ name: moveName, ...(detail || c.moves_details?.[moveName] || {}) } as any);
  for (const s of c.status_conditions || []) {
    if (statusId(s.type) === 'disable' && same(s.move || s.disabled_move)) return 'Disabled';
    for (const rule of statusRules(s.type)) {
      const p: any = rule.event?.parameters || {};
      if (rule.event?.id !== 'on_before_move' || !(p.disable_move === true || p.disable_move === 'true')) continue;
      if (!rule.actions?.some((a: any) => a.id === 'skip_turn')) continue;
      if (evaluateAllConditions(rule.conditions as any, c, { attacker: c, move, actionDetails: { move } } as any)) return String(s.type);
    }
  }
  const vest = getPassiveActionParameters(c, null, 'disable_status_moves')[0];
  if (vest && String(move.category || '').toLowerCase() === 'status' &&
      !idList(vest.parameters?.except).some((m: string) => same(m.trim()))) return vest.sourceName || 'Assault Vest';
  // The move's own fail check marked disable_move (PS onDisableMove: Stuff Cheeks without a Berry)
  const own = (move as any).custom ? (move as any).triggers || [] : MoveMechanics[moveName.toLowerCase().replace(/ /g, '-')] || [];
  for (const rule of own as any[]) {
    const p: any = rule.event?.parameters || {};
    if (rule.event?.id !== 'passive' || !(p.disable_move === true || p.disable_move === 'true')) continue;
    if (!rule.actions?.some((a: any) => a.id === 'move_fails')) continue;
    if (evaluateAllConditions(rule.conditions as any, c, { attacker: c, move, actionDetails: { move } } as any)) return 'Unusable';
  }
  return null;
}
