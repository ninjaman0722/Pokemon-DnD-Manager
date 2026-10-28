// Rule actions: weather, terrain, rooms, hazards and side conditions (evaluateRuleBlock dispatches here by action id).

import { type ActionHandler, engineState, eventTargetOf, fillLog, idList, nameOf, norm, slug } from '../ruleBasics';
import { abilityLabel, getPassiveActionParameters } from '../../CombatantProperties';
import { evaluateCondition, hazardLayers } from '../conditions';
import { evaluateFormula } from '../formula';
import { rollFor, rollName, rollLabel } from '../../rolls';
import { weatherMatches } from '../ruleHelpers';

const FIELD_LOGS: Record<string, (name: string, value: string) => string> = {
  weather: (name, value) => `🌧️ ${name} summoned ${value}!`,
  terrain: (name, value) => `🌿 ${name} created ${value} Terrain!`,
  room: (name, value) => `🌀 ${name} twisted the dimensions: ${value}!`
};

/**
 * Sets the weather, terrain or room on `field` (session.field_effects) for `setter`, the way PS sim/field.ts setWeather /
 * setTerrain / addPseudoWeather do, and returns the log, or null if it fails:
 * - the same weather or terrain already up fails (setWeather: `if (this.weather === status.id) return false`);
 * - a strong weather (`strong`: Primordial Sea, Desolate Land, Delta Stream) only gives way to another strong one
 *   (PS desolateland onAnySetWeather), has no duration and lasts while a Pokémon with it is on the field (onEnd);
 * - a room that is already up ends instead (PS trickroom onFieldRestart: removePseudoWeather).
 * Turns: the action's `duration` (PS conditions: 5), or the setter's extend_field_duration item (Damp Rock, Heat Rock,
 * Smooth Rock, Icy Rock, Terrain Extender: 8, PS durationCallback `source.hasItem(...)`); 0 = until it's replaced.
 * The counters (weather_turns, terrain_turns, room_turns) tick down at the end of the turn (TurnResolver).
 */
function setFieldEffect(kind: 'weather' | 'terrain' | 'room', value: string, setter: any, params: Record<string, any>, field: Record<string, any>, state?: any): string | null {
  const name = nameOf(setter);
  const none = (v: unknown) => ['', 'none', 'clear'].includes(norm(v));
  const current = field[kind];
  if (kind === 'room' && !none(current) && norm(current) === norm(value)) {
    field.room = 'None';
    field.room_turns = null;
    field.trickRoom = false;
    return `🌀 ${name} returned the twisted dimensions to normal!`;
  }
  // PS field.clearWeather (Teraform Zero): ends any weather, strong ones too
  if (kind === 'weather' && none(value) && (params.clear === true || norm(params.clear) === 'true')) {
    if (none(current)) return null;
    Object.assign(field, { weather: 'Clear', weather_strong: null, weather_source: null, weather_turns: null });
    return `🌤️ ${name} cleared the ${current}!`;
  }
  if (kind === 'weather') {
    const strong = params.strong === true || norm(params.strong) === 'true';
    if (field.weather_strong && !none(current) && !strong) return null;
    if (!none(current) && weatherMatches(current, value) && !!field.weather_strong === strong) return null;
    field.weather_strong = strong || null;
    field.weather_source = strong ? setter?.id ?? null : null;
  } else if (!none(current) && norm(current).replace(/ terrain$/, '') === norm(value).replace(/ terrain$/, '')) {
    return null;
  }
  field[kind] = value;
  if (kind === 'room') field.trickRoom = norm(value) === 'trick room';
  let turns = params.duration !== undefined && params.duration !== '' ? Number(params.duration) : 5;
  for (const ext of getPassiveActionParameters(setter, state, 'extend_field_duration')) {
    const p = ext.parameters || {};
    // no pick or 'all' = every one of that field kind (Terrain Extender)
    const names = idList(p.name).map(norm);
    const fits = norm(p.field || 'weather') === kind && (names.length === 0 ||
      names.some(n => n === 'all' || (kind === 'weather' ? weatherMatches(value, n) : n.replace(/ terrain$/, '') === norm(value).replace(/ terrain$/, ''))));
    if (fits) turns = Number(p.turns) || 8;
  }
  field[`${kind}_turns`] = none(value) || field.weather_strong && kind === 'weather' || !(turns > 0) ? null : turns;
  return none(value) ? null : FIELD_LOGS[kind](name, value);
}

/**
 * Adds a layer of a hazard to a side, up to `maxLayers` (PS spikes / toxicspikes onSideRestart: layers >= 3 / 2 fail;
 * Stealth Rock / Sticky Web 1). Returns the log line, or null when there is no room.
 */
export function addHazardLayer(session: any, side: string, hazard: string, maxLayers: number): string | null {
  session.field_effects = session.field_effects || {};
  const hazards = session.field_effects[`${side}Hazards`] = session.field_effects[`${side}Hazards`] || {};
  const layers = hazardLayers(session, side, hazard);
  if (layers >= (maxLayers || 1)) return null;
  const key = Object.keys(hazards).find(k => norm(k) === norm(hazard)) || hazard;
  hazards[key] = layers + 1;
  return `💥 ${hazard} ${layers > 0 ? `(layer ${layers + 1}) ` : ''}scattered on the ${side}'s side!`;
}

export const FIELD_ACTIONS: Record<string, ActionHandler> = {
  set_room: ({ action, params, user, context, result }) => {
    const kind = action.id === 'set_weather' ? 'weather' : action.id === 'set_terrain' ? 'terrain' : 'room';
    const chance = evaluateFormula(params.chance !== undefined ? String(params.chance) : '100', user, undefined, context, true);
    const value = kind === 'weather' ? (params.weather_name || 'Clear') : kind === 'terrain' ? (params.terrain_name || 'None') : (params.room_name || 'None');
    if (!rollFor(`${action.id}_${slug(value)}_${user.id}`, `${rollName(user)}: sets ${rollLabel(value)}${kind === 'terrain' ? ' Terrain' : ''}?`, { chance }, context.dmOverrides)) return;
    if (context.session) context.session.field_effects = context.session.field_effects || {};
    const field = context.session?.field_effects || {};
    const log = setFieldEffect(kind, value, user, params, field, engineState(context));
    if (!log) return;
    if (context.battleEngine) context.battleEngine[kind] = field[kind];
    result.badges.push(log);
  },

  add_hazard: ({ params, user, context, result }) => {
    // PS toxicdebris.onDamagingHit: side.addSideCondition('toxicspikes') on the holder's foe side (or its own)
    if (!context.session) return;
    const foe = user.side === 'player' ? 'opponent' : 'player';
    const side = norm(params.side) === 'user side' ? String(user.side) : foe;
    const log = addHazardLayer(context.session, side, String(params.hazard || 'Spikes'), Number(params.max_layers) || 1);
    if (log) result.badges.push(log);
  },

  remove_hazards: ({ params, user, userName, context, result }) => {
    // Rapid Spin / Mortal Spin (the user's side), Defog / Tidy Up (both), a Poison type absorbing Toxic Spikes
    // (PS removeSideCondition: spikes, toxicspikes, stealthrock, stickyweb, gmaxsteelsurge)
    const field = context.session?.field_effects;
    if (!field) return;
    const which = norm(params.side || 'user side');
    const target = eventTargetOf(context);
    const sides = which === 'both sides' ? ['player', 'opponent'] : [which === 'target side' && target ? target.side : user.side];
    // no pick or 'all' = every hazard (Rapid Spin, Defog)
    const picked = idList(params.hazards).map(norm);
    const wanted = picked.length === 0 || picked.includes('all') ? null : picked;
    for (const side of sides) {
      const hazards = field[`${side}Hazards`] || {};
      for (const name of Object.keys(hazards)) {
        if (!hazards[name] || (wanted && !wanted.includes(norm(name)))) continue;
        delete hazards[name];
        result.badges.push(fillLog(params.log_text || `🧹 The ${name} disappeared from the ${side}'s side!`, { '[name]': userName, '[ability]': abilityLabel(user) }));
      }
    }
  },

  set_side_condition: ({ params, user, userName, context, result }) => {
    // PS side.addSideCondition: a side condition (Tailwind) on the user's side for `turns` turns (this one
    // included: it counts down at the end of every turn, PS onSideResidualOrder 26); already there -> it fails
    const field = context.session?.field_effects;
    if (!field || !params.condition) return;
    // 'Both Sides' = a field-wide condition (PS pseudoWeather: Fairy Lock, Gravity) kept on both sides
    const target = eventTargetOf(context);
    const side = norm(params.side) === 'target side' && target ? target.side : user.side;
    const sides = norm(params.side) === 'both sides' ? ['player', 'opponent'] : [side];
    const name = String(params.condition);
    const own = field[`${side}SideConditions`] || {};
    // requires_weather: it fails outside that weather (PS auroraveil.onTry: field.isWeather(['hail', 'snowscape']))
    const weathers = idList(params.requires_weather);
    const weatherOk = weathers.length === 0 || weathers.some(w =>
      evaluateCondition({ id: 'check_weather', parameters: { operator: 'Equal To', value: w.trim() } }, user, context));
    if (own[name] === true || Number(own[name]) > 0 || !weatherOk) {
      result.badges.push('❌ But it failed!');
      return;
    }
    // The setter's extend_field_duration item (Light Clay: PS reflect.condition.durationCallback `return 8`)
    let turns = Number(params.turns) > 0 ? Number(params.turns) : 0;
    for (const ext of turns ? getPassiveActionParameters(user, engineState(context), 'extend_field_duration') : []) {
      const p = ext.parameters || {};
      const names = idList(p.name).map(norm);
      if (norm(p.field) === 'side condition' && (names.length === 0 || names.some(n => n === 'all' || n === norm(name)))) turns = Number(p.turns) || 8;
    }
    for (const s of sides) (field[`${s}SideConditions`] = field[`${s}SideConditions`] || {})[name] = turns || true;
    // `value`: a number it keeps from its user ([condition.value] in its rules; PS wish effectState.hp = maxhp / 2)
    if (params.value !== undefined && params.value !== '') {
      const values = field[`${side}SideConditionValues`] = field[`${side}SideConditionValues`] || {};
      values[name] = { value: evaluateFormula(String(params.value), user, user, context), source_id: user.id };
    }
    result.badges.push(fillLog(params.log_text || `🌬️ ${name} started on the ${side}'s side!`, { '[name]': userName, '[ability]': abilityLabel(user) }));
  },

  remove_side_conditions: ({ params, user, userName, context, result }) => {
    // PS brickbreak / psychicfangs / ragingbull onTryHit: removeSideCondition('reflect' | 'lightscreen' | 'auroraveil')
    // on the target's side; defog onHit: the target's screens, Safeguard and Mist
    const field = context.session?.field_effects;
    const target = eventTargetOf(context);
    if (!field) return;
    const which = norm(params.side || 'target side');
    const sides = which === 'both sides' ? ['player', 'opponent'] : [which === 'target side' && target ? target.side : user.side];
    // no pick or 'all' = every side condition
    const picked = idList(params.conditions).map(norm);
    const wanted = picked.length ? picked : ['all'];
    for (const side of sides) {
      const all = field[`${side}SideConditions`] || {};
      for (const name of Object.keys(all)) {
        if (!(all[name] === true || Number(all[name]) > 0) || !(wanted.includes('all') || wanted.includes(norm(name)))) continue;
        delete all[name];
        result.badges.push(fillLog(params.log_text || `💥 ${userName} broke the ${name} on the ${side}'s side!`, { '[name]': userName, '[condition]': name }));
      }
    }
  },

  swap_side_conditions: ({ userName, context, result }) => {
    // PS courtchange onHitField: the two sides trade their side conditions (hazards, Tailwind)
    const field = context.session?.field_effects;
    if (!field) return;
    for (const kind of ['Hazards', 'SideConditions']) {
      const mine = field[`player${kind}`];
      field[`player${kind}`] = field[`opponent${kind}`] ?? null;
      field[`opponent${kind}`] = mine ?? null;
    }
    result.badges.push(`🔄 ${userName} swapped the effects on either side of the field!`);
  }
};
FIELD_ACTIONS.set_weather = FIELD_ACTIONS.set_terrain = FIELD_ACTIONS.set_room;
