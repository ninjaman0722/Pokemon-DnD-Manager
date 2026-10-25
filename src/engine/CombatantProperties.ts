import psAbilities from './data/psAbilities.json';
import { moveOwnRules } from './data/MoveMechanics';
import { RoomMechanics, TerrainMechanics, WeatherMechanics, sideConditionRules } from './data/fields';
import { type Rule } from './rules/ruleBasics';
import { StatusMechanics } from './data/statuses';
import { TrainerSkillMechanics } from './data/skills';
import { TypeEffectiveness } from './TypeDictionary';
import { abilityHas, getAbilityTriggers, getItemTriggers, statusTriggers } from './rules/triggers';
import { evaluateAllConditions } from './rules/conditions';
import { isMajorStatus, moveHasFlag, statusId, statusMatches, statusRules } from './rules/ruleHelpers';
import { toPsId } from './psMoves';
import { displayName, isHomebrewId } from '../utils/slug';

const PS_BREAKABLE = new Set<string>(psAbilities.breakable);

function isMagicRoomActive(state: any): boolean {
  if (!state) return false;
  const session = state.session || state;
  const room = (state?.battleEngine?.room || session?.field_effects?.room || session?.room || '').toLowerCase();
  if (room) {
    const rules = RoomMechanics[room] || [];
    for (const rule of rules) {
      if (rule.event?.id === 'passive') {
        const context = { session, battleEngine: state.battleEngine || state, ...state };
        if (evaluateAllConditions(rule.conditions, {} as any, context)) {
          for (const action of rule.actions) {
            if (action.id === 'suppress_held_items') {
              return true;
            }
          }
        }
      }
    }
  }
  return false;
}

/** The holder's item rules, none under Magic Room (getItemTriggers already drops a consumed or ignored item). */
export const heldItemRules = (c: any, state: any): Rule[] => (isMagicRoomActive(state) ? [] : getItemTriggers(c));

/** The rules of the trainer perks a combatant carries. */
export const perkRules = (c: any): Rule[] =>
  (c.active_perks || []).flatMap((perkName: string) => TrainerSkillMechanics[perkName.toLowerCase()] || []);

/** A combatant's own rules from its ability, held item and trainer perks (the events those three all fire). */
export const holderRules = (c: any): Rule[] => [...getAbilityTriggers(c), ...getItemTriggers(c), ...perkRules(c)];

/** The rules of the active weather, terrain and room. */
export function fieldRules(state: any): Rule[] {
  const field = (kind: 'weather' | 'terrain' | 'room') =>
    String(state?.battleEngine?.[kind] || state?.session?.field_effects?.[kind] || state?.[kind] || '').toLowerCase();
  const weather = field('weather'), terrain = field('terrain'), room = field('room');
  return [
    ...(weather ? WeatherMechanics[weather] || [] : []),
    ...(terrain ? TerrainMechanics[terrain] || [] : []),
    ...(room ? RoomMechanics[room] || [] : [])
  ];
}

/**
 * Rule-action ids that provide another id's property: older spellings a saved homebrew rule may still use. This is
 * the only alias list; every property is read from rules (CLEANUP_PLAN 3.1), so homebrew and official data share it.
 */
const RULE_ALIASES: Record<string, string> = {
  suppresses_weather: 'suppress_weather',
  sturdy_survival: 'survive_fatal_hit',
  trap_opponents: 'shadow_tag_trap',
  choice_lock_active: 'choice_lock'
};

/**
 * getPassiveActionParameters plus the holder's statuses and its side's conditions (StatusMechanics /
 * SideConditionMechanics passives): Follow Me, Imprison, Minimize, the Water Pledge rainbow.
 */
export function getHolderPassives(combatant: any, state: any, actionId: string): any[] {
  if (!combatant) return [];
  const baseContext = state ? (state.battleEngine ? state : { battleEngine: state }) : { battleEngine: {} };
  const ctx = { attacker: combatant, target: baseContext.target || baseContext.defender, defender: baseContext.defender || baseContext.target, ...baseContext, isEvaluatingPassive: true };
  const extra = [
    ...(combatant.status_conditions || []).flatMap((s: any) => statusRules(s?.type)),
    ...sideConditionRules(combatant, baseContext.session)
  ].filter((r: any) => r.event?.id === 'passive' && evaluateAllConditions(r.conditions, combatant, ctx))
    .flatMap((r: any) => (r.actions || []).filter((a: any) => a.id === actionId).map((a: any) => ({ parameters: a.parameters, source: 'status' })));
  return [...getPassiveActionParameters(combatant, state, actionId), ...extra];
}

export function getPassiveActionParameters(combatant: any, state: any, actionId: string): any[] {
  if (!combatant) return [];
  const results: any[] = [];
  
  const itemTriggers = heldItemRules(combatant, state);
  const allTriggers = [...getAbilityTriggers(combatant), ...itemTriggers];

  for (const rule of allTriggers) {
    if (rule.event?.id === 'passive') {
      const baseContext = state ? (state.battleEngine ? state : { battleEngine: state }) : { battleEngine: {} };
      const evalContext = {
        attacker: combatant,
        target: baseContext.target || baseContext.defender,
        defender: baseContext.defender || baseContext.target,
        ...baseContext,
        isEvaluatingPassive: true
      };
      if (evaluateAllConditions(rule.conditions, combatant, evalContext)) {
        for (const action of rule.actions || []) {
          if (action.id === actionId) {
            results.push({
              parameters: action.parameters,
              source: combatant.held_item_id && itemTriggers.includes(rule) ? 'item' : 'ability',
              sourceId: combatant.held_item_id && itemTriggers.includes(rule) ? combatant.held_item_id : combatant.ability_id,
              sourceName: combatant.held_item_id && itemTriggers.includes(rule) ? (combatant.held_item?.name || formatAbilityName(combatant.held_item_id)) : (combatant.ability?.name || combatant.custom_ability?.name || formatAbilityName(combatant.ability_id))
            });
          }
        }
      }
    }
  }
  return results;
}

export const lettersOnly = (s: any) => String(s ?? '').toLowerCase().replace(/[^a-z]/g, '');

// The editor's Immunity block stores { immunity_type, ... }; these are the properties each kind provides.
const IMMUNITY_TYPE_PROPERTY: Record<string, string> = {
  'critical hits': 'critical_immunity',
  'indirect/passive damage': 'magic_guard',
  'opponent status moves': 'status_move_immunity',
  'powder moves': 'powder_immunity',
  'ground moves': 'levitate_ground_immune',
  'sandstorm damage': 'sandstorm_immune',
  'hail damage': 'hail_immune',
  'explosions': 'damp_explosion_block',
  'bulletproof': 'bulletproof_immunity',
  'intimidate': 'block_intimidate'
};
const MOVE_ATTRIBUTE_PROPERTY: Record<string, string> = {
  'powder moves': 'powder_immunity',
  'explosions': 'damp_explosion_block',
  'bullet, ball, and bomb moves': 'bulletproof_immunity',
  'bullet/ball/bomb moves': 'bulletproof_immunity',
  'bulletproof': 'bulletproof_immunity',
  'bullet moves': 'bullet_move_immunity',
  'ball moves': 'ball_move_immunity',
  'bomb moves': 'bomb_move_immunity'
};

/**
 * The parameters with which `action` provides the property `actionId`, or null if it doesn't.
 * Besides a same-id action: immunity (by immunity_type), block_status (status_immunity_X),
 * ignore_stat_drops (stat_drop_immunity_X / _all) and intimidate_boost (intimidate_boost_X).
 * Official data and the homebrew editor both write these shapes, so they stay.
 */
export function actionProvides(action: any, actionId: string): Record<string, any> | null {
  const p = action.parameters || {};
  if (action.id === actionId || RULE_ALIASES[action.id] === actionId) return p;
  const without = (...keys: string[]) => { const c = { ...p }; keys.forEach(k => delete c[k]); return c; };
  const status = actionId.startsWith('status_immunity_') ? actionId.slice('status_immunity_'.length) : null;
  const stat = actionId === 'stat_drop_immunity_all' ? 'all' : actionId.startsWith('stat_drop_immunity_') ? actionId.slice('stat_drop_immunity_'.length).toLowerCase() : null;
  // a comma list matches any of its statuses (Safeguard: 'burn, paralysis, ..., confusion, yawn')
  const statusOk = (s: any) => status !== null && String(s || '').split(',').some(x => x.trim().toLowerCase() === 'all' || statusMatches(status, x.trim()));
  const statOk = (s: any) => {
    const v = String(s || '').toLowerCase();
    return stat !== null && (v === 'all' || (stat !== 'all' && v === stat));
  };

  // A homebrew passive named status_immunity_<any spelling> (status_immunity_asleep provides status_immunity_sleep)
  if (status !== null && String(action.id).startsWith('status_immunity_') && statusOk(String(action.id).slice('status_immunity_'.length))) {
    // status_immunity_all is PS onSetStatus (every major status) plus Yawn, not confusion (Purifying Salt, Shields Down)
    return action.id !== 'status_immunity_all' || isMajorStatus(status) || statusId(status) === 'yawn' ? p : null;
  }

  switch (action.id) {
    case 'immunity': {
      const type = String(p.immunity_type || '').toLowerCase();
      if (type === 'status conditions') return statusOk(p.status) ? without('status', 'immunity_type') : null;
      if (type === 'stat changes') return statOk(p.stat) ? without('stat', 'immunity_type') : null;
      if (type === 'move attribute') return MOVE_ATTRIBUTE_PROPERTY[String(p.attribute || '').toLowerCase()] === actionId ? p : null;
      if (type === 'move type') return String(p.element_type || '').toLowerCase() === 'ground' && actionId === 'levitate_ground_immune' ? p : null;
      if (type === 'ability effects') return String(p.ability_name || '').toLowerCase() === 'intimidate' && actionId === 'block_intimidate' ? p : null;
      return IMMUNITY_TYPE_PROPERTY[type] === actionId ? p : null;
    }
    case 'block_status':
      return statusOk(p.status) ? without('status') : null;
    case 'ignore_stat_drops':
      return statOk(p.stat) ? p : null;
    case 'intimidate_boost':
      return actionId.startsWith('intimidate_boost_') && lettersOnly(p.stat) === lettersOnly(actionId.slice('intimidate_boost_'.length)) ? p : null;
    default:
      return null;
  }
}

/**
 * PS data/items.ts abilityshield (protect_ability on the held item): the holder's ability can't be changed
 * (onSetAbility), suppressed by Gastro Acid / Neutralizing Gas (sim/pokemon.ts ignoringAbility) or ignored by Mold
 * Breaker (sim/battle.ts suppressingAbility). ignoreKlutz: Klutz doesn't stop it; Magic Room does.
 */
export function hasAbilityShield(c: any, state?: any): boolean {
  if (!c || c.held_item_consumed || isMagicRoomActive(state)) return false;
  return getItemTriggers(c).some((r: any) => r.event?.id === 'passive' && (r.actions || []).some((a: any) => a.id === 'protect_ability'));
}

/**
 * Whether a combatant's ability is switched off: by a status whose rules say suppress_ability (Gastro Acid), or by
 * another active Pokémon whose ability has suppress_field_abilities (Neutralizing Gas). Unsuppressable abilities
 * (Battle Bond) never are.
 */
export function isAbilitySuppressed(combatant: any, state: any): boolean {
  if (!combatant || abilityHas(combatant, 'unsuppressable') || hasAbilityShield(combatant, state)) return false;
  const others = state?.battleEngine?.combatants || state?.combatants || [];
  return (combatant.status_conditions || []).some((s: any) =>
    statusRules(s.type || s).some(r => r.actions?.some(a => a.id === 'suppress_ability'))
  ) || (!abilityHas(combatant, 'suppress_field_abilities') &&
    others.some((c: any) => c.current_hp > 0 && c.id !== combatant.id && abilityHas(c, 'suppress_field_abilities')));
}

export function checkDynamicProperty(
  combatant: any, 
  state: any, 
  actionId: string, 
  expectedParams?: Record<string, any>, 
  customContext?: Record<string, any>
): boolean {
  for (const params of providedParams(combatant, state, actionId, customContext)) {
    // Compare ignoring case and punctuation ('Sp. Atk' vs 'special-attack')
    if (!expectedParams || Object.entries(expectedParams).every(([k, v]) => lettersOnly(params[k]) === lettersOnly(v))) return true;
  }
  return false;
}

/**
 * The parameters of every passive rule providing `actionId` whose conditions hold, from the same sources and with the
 * same gates as checkDynamicProperty (suppression, Mold Breaker, Magic Room): a property's numbers (thresholds,
 * statuses, multipliers) for homebrew and official data alike.
 */
function getPropertyParams(combatant: any, state: any, actionId: string, customContext?: Record<string, any>): Record<string, any>[] {
  return [...providedParams(combatant, state, actionId, customContext)];
}

/**
 * How many turns a counting-down status (StatusDurations before_move: sleep, confusion) loses each time the holder
 * tries to move: the product of its status_countdown_multiplier properties for that status (PS conditions.ts
 * slp.onBeforeMove: Early Bird `time--` again, i.e. 2).
 */
export function statusCountdownStep(c: any, state: any, status: string): number {
  return getPropertyParams(c, state, 'status_countdown_multiplier')
    .filter(p => statusMatches(status, String(p.status || '')))
    .reduce((n, p) => n * (Number(p.multiplier) || 1), 1);
}

/**
 * The switch-out threshold (% of max HP) of the holder's switch_out_below_hp property (PS emergencyexit / wimpout
 * onEmergencyExit: 50), or null without one. Several: the highest.
 */
export function switchOutThreshold(c: any, state: any): number | null {
  const all = getPropertyParams(c, state, 'switch_out_below_hp').map(p => Number(p.threshold ?? 50)).filter(Number.isFinite);
  return all.length ? Math.max(...all) : null;
}

/**
 * cannot_miss (PS noguard onAnyAccuracy / onAnyInvulnerability): moves from the holder (applies_to 'Own Moves'), at
 * the holder ('Moves Against It') or both ('Both', the default: No Guard) can't miss and reach a semi-invulnerable
 * target. On a move (its passive rules, gated by conditions) it covers that move: Toxic from a Poison type (PS
 * sim/battle-actions.ts hitStepInvulnerabilityEvent / hitStepAccuracy, gen 8+).
 */
export function cannotMiss(attacker: any, target: any, state: any, move?: any): boolean {
  const covers = (params: Record<string, any>[], side: string) =>
    params.some(p => ['both', side].includes(String(p.applies_to || 'Both').toLowerCase()));
  if (attacker && covers(getPropertyParams(attacker, state, 'cannot_miss'), 'own moves')) return true;
  if (target && target.id !== attacker?.id && covers(getPropertyParams(target, state, 'cannot_miss'), 'moves against it')) return true;
  return !!move && moveOwnRules(move)
    .some((r: any) => r.event?.id === 'passive' && (r.actions || []).some((a: any) => a.id === 'cannot_miss') &&
      evaluateAllConditions(r.conditions, attacker, { ...(state?.battleEngine ? state : { battleEngine: state || {} }), attacker, target, move, isEvaluatingPassive: true }));
}

/**
 * berry_effect on a berry's action: scaled by the holder's berry_effect_multiplier (PS ripen: heals x2 onTryHeal,
 * boosts x2 onChangeBoost, resist berries halve twice via berryWeaken; Jaboca / Rowap 1/4, Leppa 20 PP, Starf +4).
 * Amounts and stages (numbers, fractions, formulas) are multiplied; a damage multiplier is raised to that power.
 */
export function berryScaledParams(params: Record<string, any>, holder: any, state: any): Record<string, any> {
  if (!params || !(params.berry_effect === true || String(params.berry_effect).toLowerCase() === 'true')) return params;
  const m = getPropertyParams(holder, state, 'berry_effect_multiplier').reduce((n, p) => n * (Number(p.multiplier) || 1), 1);
  if (m === 1) return params;
  const times = (v: any) => {
    const s = String(v).trim();
    const frac = /^(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(s);
    if (frac) return `${Number(frac[1]) * m}/${frac[2]}`;
    if (/^-?\d+(\.\d+)?$/.test(s)) return typeof v === 'number' ? v * m : String(Number(s) * m);
    return `(${s}) * ${m}`;
  };
  const out = { ...params };
  for (const k of ['amount', 'stages']) if (out[k] !== undefined && out[k] !== '') out[k] = times(out[k]);
  if (out.multiplier !== undefined && Number.isFinite(Number(out.multiplier))) out.multiplier = Math.pow(Number(out.multiplier), m);
  return out;
}

/** Every standing Pokémon on c's side (c included) with a property, and its parameters (PS onAlly* handlers). */
export function sideHolderParams(c: any, state: any, actionId: string): { holder: any; params: Record<string, any> }[] {
  const combatants: any[] = (state?.battleEngine || state)?.combatants || [];
  return combatants.filter(o => o.side === c.side && o.current_hp > 0)
    .flatMap(o => getPropertyParams(o, state, actionId).map(params => ({ holder: o, params })));
}

/**
 * type_guard {type, stat_drops, statuses}: a Pokémon of `type` on the holder's side (the holder too) is shielded from
 * stat drops or statuses (PS flowerveil: Grass).
 */
export function typeGuarded(c: any, state: any, kind: 'stat_drops' | 'statuses'): boolean {
  return sideHolderParams(c, state, 'type_guard').some(({ params }) => String(params[kind] ?? true) !== 'false' &&
    (c.types || []).some((t: string) => String(t).toLowerCase() === String(params.type || 'grass').toLowerCase()));
}

function* providedParams(combatant: any, state: any, actionId: string, customContext?: Record<string, any>): Generator<Record<string, any>> {
  if (!combatant) return;
  // Gastro Acid / Neutralizing Gas, and Mold Breaker for a breakable ability of anyone but the attacker (PS
  // sim/battle.ts suppressingAbility, sim/pokemon.ts ignoringAbility) switch the ability's properties off
  const abilityOff = isAbilitySuppressed(combatant, state) || isAbilityBypassedFor(combatant, state);

  // Properties come only from passive rules (with their conditions), for homebrew and official data alike
  // Ability, held item (not under Magic Room), trainer perks, statuses, the boss status, field and side conditions
  const allTriggers = [
    ...(abilityOff ? [] : getAbilityTriggers(combatant)),
    ...heldItemRules(combatant, state),
    ...perkRules(combatant),
    ...statusTriggers(combatant),
    ...(isRaidBoss(combatant, state) ? StatusMechanics["boss"] || [] : []),
    ...fieldRules(state),
    ...sideConditionRules(combatant, state?.session)
  ];
  for (const rule of allTriggers) {
    if (rule.event?.id !== 'passive') continue;
    const provided = (rule.actions || []).map((a: any) => actionProvides(a, actionId)).filter(Boolean) as Record<string, any>[];
    if (provided.length === 0) continue;

    const baseContext = state ? (state.battleEngine ? state : { battleEngine: state }) : { battleEngine: {} };
    const context = {
      attacker: combatant,
      target: baseContext.target || baseContext.defender,
      defender: baseContext.defender || baseContext.target,
      move: baseContext.move,
      ...baseContext,
      ...customContext,
      isEvaluatingPassive: true
    };
    if (!evaluateAllConditions(rule.conditions, combatant, context)) continue;
    yield* provided;
  }
}

export function doesCombatantSuppressWeather(combatant: any, state?: any, target?: any): boolean {
  if (!combatant || combatant.current_hp <= 0) return false;
  return checkDynamicProperty(combatant, state, 'suppress_weather', undefined, { target });
}

/**
 * Checks if a combatant has Color Change-like type shifts upon damage (e.g., Color Change).
 */
export function hasColorChange(combatant: any, state?: any): boolean {
  if (!combatant) return false;
  return checkDynamicProperty(combatant, state, 'color_change_on_hit');
}

/**
 * PS sim/battle.ts checkMoveMakesContact: the move's contact flag, unless the attacker's ability or item says
 * prevents_contact (Long Reach: longreach onModifyMove deletes flags.contact; Protective Pads).
 */
export function makesContact(move: any, attacker: any, state?: any): boolean {
  // (with the move in context: Punching Glove's prevents_contact is for punch moves only)
  return moveHasFlag(move || {}, 'contact') && !checkDynamicProperty(attacker, state, 'prevents_contact', undefined, { move });
}

export function getContactRecoilPercent(combatant: any, _state?: any): number {
  if (!combatant) return 0;
  const triggers = getAbilityTriggers(combatant);
  if (triggers && triggers.length > 0) {
    for (const rule of triggers) {
      if (rule.event?.id === 'passive') {
        for (const action of rule.actions || []) {
          if (action.id === 'contact_recoil') {
            const val = parseFloat(action.parameters?.percent || action.parameters?.amount);
            if (!isNaN(val)) return val >= 1 ? val / 100 : val;
          }
        }
      }
    }
  }
  return 0;
}

export function doesCombatantTrapOpponents(combatant: any, state?: any, target?: any): boolean {
  if (!combatant || combatant.current_hp <= 0) return false;
  return checkDynamicProperty(combatant, state, 'shadow_tag_trap', undefined, { target }) ||
         checkDynamicProperty(combatant, state, 'trap_opponents', undefined, { target });
}

export function doesCombatantBlockExplosions(combatant: any, state?: any): boolean {
  if (!combatant || combatant.current_hp <= 0) return false;
  return checkDynamicProperty(combatant, state, 'damp_explosion_block');
}

/**
 * Parameters of a passive action that applies to this use of the move: from the move's own passive rules
 * (official MoveMechanics or the homebrew move's triggers) and the user's ability/item passives, when their
 * conditions pass with the move in context. E.g. Grassy Glide's modify_priority, Water Shuriken's move_override.
 */
/**
 * The status that locks `c` into a move (PS pokemon.getLockedMove: onLockMove): Locked Move (Outrage, Rollout) or a
 * status whose rules have a passive locks_move (Uproar); its `move` is the move.
 */
export function lockingStatus(c: any): any {
  // a two-turn move's charge (PS twoturnmove.onLockMove) locks like lockedmove
  return (c?.status_conditions || []).find((s: any) => s?.move && (statusId(s.type) === 'lockedmove' || String(s.type).startsWith('charging_') ||
    statusRules(s.type).some((r: any) => r.event?.id === 'passive' && (r.actions || []).some((a: any) => a.id === 'locks_move'))));
}

export function getMovePassiveParams(user: any, move: any, state: any, actionId: string): any[] {
  if (!move) return [];
  const ctx = { ...(state?.battleEngine ? state : { battleEngine: state || {} }), attacker: user, move, isEvaluatingPassive: true };
  // a suppressed ability gives nothing (PS Neutralizing Gas / Gastro Acid)
  const abilityOff = isAbilitySuppressed(user, ctx);
  const out = getPassiveActionParameters(user, ctx, actionId).filter(p => !(abilityOff && p.source === 'ability')).map(p => p.parameters || {});
  for (const rule of moveOwnRules(move)) {
    if (rule.event?.id !== 'passive' || !evaluateAllConditions(rule.conditions, user, ctx)) continue;
    for (const a of rule.actions || []) if (a.id === actionId) out.push(a.parameters || {});
  }
  return out;
}

export function isCombatantLevitating(combatant: any, state?: any): boolean {
  if (!combatant) return false;
  if (checkDynamicProperty(combatant, state, 'is_grounded')) return false;
  if (checkDynamicProperty(combatant, state, 'levitate_ground_immune')) return true;
  
  const hasGroundImmuneType = combatant.types?.some((t: string) => {
    const rel = TypeEffectiveness[t.toLowerCase()];
    return rel && (rel.immune_to || []).map(x => x.toLowerCase()).includes('ground');
  });
  return hasGroundImmuneType || false;
}

export function formatAbilityName(nameOrId: string | undefined): string {
  if (!nameOrId) return 'Ability';
  if (isHomebrewId(nameOrId)) return displayName(nameOrId);
  return nameOrId
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** A combatant's ability for log text: its ability's name, else its custom ability's, else its id, else `fallback`. */
export const abilityLabel = (c: any, fallback?: string): string =>
  formatAbilityName(c?.ability?.name || c?.custom_ability?.name || c?.ability_id || fallback);

export function doesAttackerBypassAbilities(attacker: any, state?: any): boolean {
  if (!attacker) return false;
  // A move's own ignoreAbility (PS moongeistbeam / sunsteelstrike / photongeyser): set by the executor for its move
  if (attacker.move_ignores_abilities === true) return true;
  return checkDynamicProperty(attacker, state, 'bypass_abilities');
}

/** Whether `holder`'s ability is ignored because the attacker in `state` (someone else) bypasses abilities (Mold Breaker). */
/**
 * PS flags.breakable (data/psAbilities.json, built from data/abilities.ts): the abilities Mold Breaker, Teravolt and
 * Turboblaze ignore. A homebrew ability is breakable unless it says mold_breaker_immune.
 */
export function isBreakableAbility(c: any): boolean {
  if (!c || abilityHas(c, 'mold_breaker_immune')) return false;
  if (c.custom_ability) return true;
  return PS_BREAKABLE.has(toPsId(c.ability_id || ''));
}

/** Whether `state.attacker` ignores the holder's ability right now: it bypasses abilities and this one is breakable. */
export function isAbilityBypassedFor(holder: any, state?: any): boolean {
  const attacker = state?.attacker;
  if (!holder || !attacker || attacker.id === holder.id || hasAbilityShield(holder, state)) return false;
  return isBreakableAbility(holder) && doesAttackerBypassAbilities(attacker, state);
}

/**
 * Checks if a combatant acts as a Raid Boss in the current battle session.
 */
export function isRaidBoss(combatant: any, state?: any): boolean {
  if (!combatant) return false;
  if (combatant.is_boss === true || combatant.isBoss === true) return true;
  const session = state?.session || state?.battleEngine?.session || state;
  if (session && (session.battle_type === 'BOSS' || session.battleType === 'BOSS')) {
    return combatant.side === 'opponent';
  }
  return false;
}

export function resolveCustomAbilityLog(
  combatant: any,
  key: string,
  defaultTemplate: string,
  variables: Record<string, string> = {}
): string {
  const customTemplate = combatant?.custom_ability?.custom_logs?.[key] || 
                         combatant?.ability?.custom_logs?.[key];
  let template = customTemplate || defaultTemplate;
  for (const [vKey, vVal] of Object.entries(variables)) {
    template = template.replace(new RegExp(escapeRegExp(vKey), 'g'), vVal);
  }
  return template;
}

function escapeRegExp(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

let isEvaluatingModifiedMoveType = false;

/** The move's type after the attacker's convert_move_type rules (-ate abilities, Normalize; gated by their conditions,
 *  which see `move`: PS noModifyType exceptions). */
export function getModifiedMoveType(attacker: any, baseType: string, state?: any, move?: any): string {
  if (!attacker || !baseType) return baseType;
  if (isEvaluatingModifiedMoveType) return baseType;

  isEvaluatingModifiedMoveType = true;
  try {
    // The move's own onModifyType (PS data/moves.ts weatherball / terrainpulse / judgment / revelationdance /
    // aurawheel / ivycudgel / ragingbull): its passive convert_move_type rules whose conditions hold. These moves are
    // in PS's noModifyType list, so an -ate ability doesn't change them afterwards.
    if (move) {
      const ctx = { ...(state?.battleEngine ? state : { battleEngine: state || {} }), attacker, move, isEvaluatingPassive: true };
      for (const rule of moveOwnRules(move)) {
        if (rule.event?.id !== 'passive') continue;
        const action = (rule.actions || []).find((a: any) => a.id === 'convert_move_type');
        if (!action || !evaluateAllConditions(rule.conditions, attacker, ctx)) continue;
        const from = String(action.parameters?.from_type || 'any').toLowerCase();
        if (from !== 'any' && from !== baseType.toLowerCase()) continue;
        const to = String(action.parameters?.to_type || baseType).toLowerCase();
        // PS terablast: the Tera type, only once Terastallized
        if (to === 'user_tera_type') {
          if (!attacker.terastallized) continue;
          return String(attacker.terastallized).toLowerCase();
        }
        // PS revelationdance: the user's first type ('???' falls through to the second)
        if (to === 'user_first_type') {
          const types = (attacker.types || []).map((t: string) => String(t).toLowerCase()).filter((t: string) => t && t !== '???');
          return types[0] || baseType;
        }
        return to;
      }
    }

    const typeConversionParams = getPassiveActionParameters(attacker, move ? { ...state, move } : state, 'convert_move_type');
    if (typeConversionParams && typeConversionParams.length > 0) {
      for (const entry of typeConversionParams) {
        const fromType = (entry.parameters?.from_type || 'normal').toLowerCase();
        const toType = (entry.parameters?.to_type || 'normal').toLowerCase();
        if (fromType === 'any' || baseType.toLowerCase() === fromType) {
          return toType;
        }
      }
    }
    return baseType;
  } finally {
    isEvaluatingModifiedMoveType = false;
  }
}

export function getAbilityStatusOverrideKey(
  abilityId: string,
  statusName: string,
  targetId: string,
  attackerId: string
): string {
  return `willTriggerAbilityStatus_${toPsId(abilityId)}_${toPsId(statusName)}_${targetId}_on_${attackerId}`;
}

