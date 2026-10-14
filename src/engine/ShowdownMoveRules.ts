import type { Rule } from './rules/RuleEvaluator';
import { getPsMove, type PsEffect, type PsMove } from './psMoves';
import { normalizeStatKey, statusMatches } from './rules/ruleHelpers';

/** PS status ids (data/conditions.ts) -> our status names. */
const PS_STATUS: Record<string, string> = {
  brn: 'Burned', par: 'Paralyzed', frz: 'Frozen', psn: 'Poisoned', tox: 'Badly Poisoned', slp: 'Asleep'
};
/** PS volatiles the engine has a status for. Others (partiallytrapped, leechseed, taunt...) need their own conditions. */
const PS_VOLATILE: Record<string, string> = {
  confusion: 'Confused', flinch: 'Flinched', focusenergy: 'Focus Energy', dragoncheer: 'Dragon Cheer',
  leechseed: 'Leech Seed', partiallytrapped: 'Partially Trapped', taunt: 'Taunt', encore: 'Encore', torment: 'Torment',
  disable: 'Disable', attract: 'Infatuated', gastroacid: 'gastro-acid', magiccoat: 'Magic Coat',
  embargo: 'embargo', yawn: 'Yawn', roost: 'Roost', smackdown: 'Smack Down',
  aquaring: 'Aqua Ring', ingrain: 'Ingrain', healblock: 'Heal Block', destinybond: 'Destiny Bond', helpinghand: 'Helping Hand',
  defensecurl: 'Defense Curl', minimize: 'Minimize', glaiverush: 'Glaive Rush', followme: 'Follow Me', ragepowder: 'Rage Powder', imprison: 'Imprison',
  saltcure: 'Salt Cure', syrupbomb: 'Syrup Bomb', stockpile: 'Stockpile',
  tarshot: 'Tar Shot', nightmare: 'Nightmare', uproar: 'Uproar'
};
/** PS boost ids -> our stat names. */
const PS_STAT: Record<string, string> = {
  atk: 'Attack', def: 'Defense', spa: 'Special Attack', spd: 'Special Defense', spe: 'Speed', accuracy: 'Accuracy', evasion: 'Evasion'
};
/** PS field effects (move.weather / terrain / pseudoWeather) -> our weather, terrain and room names. */
const PS_FIELD: Record<string, [string, string, string]> = {
  raindance: ['set_weather', 'weather_name', 'Rain'], sunnyday: ['set_weather', 'weather_name', 'Sunshine'],
  sandstorm: ['set_weather', 'weather_name', 'Sandstorm'], snowscape: ['set_weather', 'weather_name', 'Snow'],
  hail: ['set_weather', 'weather_name', 'Hail'],
  electricterrain: ['set_terrain', 'terrain_name', 'Electric'], grassyterrain: ['set_terrain', 'terrain_name', 'Grassy'],
  mistyterrain: ['set_terrain', 'terrain_name', 'Misty'], psychicterrain: ['set_terrain', 'terrain_name', 'Psychic'],
  trickroom: ['set_room', 'room_name', 'Trick Room'], magicroom: ['set_room', 'room_name', 'Magic Room'],
  wonderroom: ['set_room', 'room_name', 'Wonder Room']
};
/** PS side conditions (move.sideCondition) -> our name and the PS condition.duration (5; Light Clay is the item's). */
const PS_SIDE: Record<string, [string, number]> = {
  reflect: ['Reflect', 5], lightscreen: ['Light Screen', 5], auroraveil: ['Aurora Veil', 5], safeguard: ['Safeguard', 5], mist: ['Mist', 5],
  wideguard: ['Wide Guard', 1], quickguard: ['Quick Guard', 1], craftyshield: ['Crafty Shield', 1], matblock: ['Mat Block', 1]
};
/** PS targets whose primary effects land on the user. */
const SELF_TARGETS = ['self', 'allySide', 'allyTeam', 'allies', 'adjacentAllyOrSelf'];

const percentOf = ([n, d]: [number, number]) => (100 * n) / d;
const statusOf = (e: PsEffect) => (e.status && PS_STATUS[e.status]) || (e.volatileStatus && PS_VOLATILE[e.volatileStatus]) || null;

/** The actions of one PS hit effect (moveHit's moveData: boosts, status, volatileStatus) on `target`. */
function effectActions(e: PsEffect, target: string, chance: number, isSecondary: boolean, secondaryIndex = 0): any[] {
  const actions: any[] = [];
  // Each secondary has its own roll (secondary_index); the actions of one secondary, its `self` part included, share it
  const extra = isSecondary ? { is_secondary: true, secondary_index: secondaryIndex } : { is_secondary: false };
  for (const [stat, stages] of Object.entries(e.boosts || {})) {
    actions.push({ id: 'modify_stat', parameters: { target, stat: PS_STAT[stat] || stat, stages, chance, ...extra } });
  }
  const status = statusOf(e);
  if (status) actions.push({ id: 'apply_status', parameters: { target, status_name: status, chance, ...extra } });
  return actions;
}

/**
 * The rules of an official move's effects, from its Showdown data (sim/battle-actions.ts):
 * - on_attack_hit, per hit and target: primary boosts/status/volatile on the move's target (or the user for
 *   self-targeting moves), `heal`, `drain` (spreadDamage: round(damage x drain), per hit), and each of
 *   `secondaries` (secondaries(): their own chance; `secondary.self` lands on the user). Only these are
 *   `is_secondary`, so Sheer Force removes them and Shield Dust blocks them, never `self` drops.
 * - on_after_move, once per move: the field effect it sets (`weather`, `terrain`, `pseudoWeather` rooms), `self` boosts (selfDrops: once unless the move is multi-hit), `selfBoost`
 *   (useMoveInner, after all hits: Scale Shot), and `recoil` on the move's total damage (applyRecoilDamage).
 * Homebrew moves carry their own rules (triggers) instead.
 */
export function showdownMoveRules(move: any): Rule[] {
  const ps: PsMove | undefined = move?.ps || getPsMove(move);
  if (!ps) return [];
  const onHit: any[] = [];
  const afterMove: any[] = [];
  const primaryTarget = SELF_TARGETS.includes(ps.target) ? 'self' : 'target';

  onHit.push(...effectActions(ps, primaryTarget, 100, false));
  // PS target 'allies' (Life Dew): the heal lands on the user and every ally, once per move
  // PS sim/battle-actions.ts moveHit: Math.round(target.baseMaxhp * heal[0] / heal[1])
  if (ps.heal && ps.target === 'allies') afterMove.push({ id: 'restore_hp', parameters: { target: 'all_allies', heal_type: 'Percent Max HP', amount: String(percentOf(ps.heal)), rounding: 'Round' } });
  else if (ps.heal) onHit.push({ id: 'restore_hp', parameters: { target: primaryTarget, heal_type: 'Percent Max HP', amount: String(percentOf(ps.heal)), rounding: 'Round' } });
  if (ps.drain) onHit.push({ id: 'restore_hp', parameters: { target: 'self', heal_type: 'Percent Damage Dealt', amount: String(percentOf(ps.drain)) } });

  (ps.secondaries || []).forEach((sec, i) => {
    const chance = sec.chance ?? 100;
    const actions = effectActions(sec, 'target', chance, true, i);
    onHit.push(...actions);
    if (sec.self) onHit.push(...effectActions(sec.self, 'self', chance, true, i));
  });

  if (ps.self) (ps.multihit ? onHit : afterMove).push(...effectActions(ps.self, 'self', ps.self.chance ?? 100, false));
  if (ps.selfBoost) afterMove.push(...effectActions(ps.selfBoost, 'self', 100, false));
  // PS moveHit: this.field.setWeather(move.weather) / setTerrain / addPseudoWeather (5 turns, see setFieldEffect)
  for (const id of [ps.weather, ps.terrain, ps.pseudoWeather]) {
    const field = id && PS_FIELD[id.toLowerCase()];
    if (field) afterMove.push({ id: field[0], parameters: { [field[1]]: field[2] } });
  }
  // PS moveHit: side.addSideCondition(move.sideCondition); Aurora Veil's onTry needs hail / snow
  const side = ps.sideCondition && PS_SIDE[ps.sideCondition];
  if (side) afterMove.push({ id: 'set_side_condition', parameters: { condition: side[0], turns: side[1], ...(ps.sideCondition === 'auroraveil' ? { requires_weather: 'hail' } : {}) } });
  if (ps.recoil) afterMove.push({ id: 'deal_damage', parameters: { target: 'self', damage_type: 'Percent Damage Dealt', amount: String(percentOf(ps.recoil)), source: 'recoil' } });

  const rules: Rule[] = [];
  if (onHit.length) rules.push({ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: onHit });
  if (afterMove.length) rules.push({ event: { id: 'on_after_move', parameters: {} }, conditions: [], actions: afterMove });
  return rules;
}

/** What an action does, for spotting the same effect in two rule sets: its id, target and stat or status. */
const effectKey = (a: any) => {
  const p = a.parameters || {};
  return [a.id, p.target || '', p.stat ? normalizeStatKey(p.stat) : '', String(p.status_name || '').toLowerCase(), p.heal_type || p.damage_type || ''].join('|');
};

/**
 * An official move's rules: its PS effects, plus the MoveMechanics entry's rules (engine actions such as
 * charge/pivot/hazards, conditional effects), minus any MoveMechanics action that repeats a PS effect.
 */
export function mergeMoveRules(psRules: Rule[], mechanicsRules: Rule[]): Rule[] {
  const fromPs = new Set(psRules.flatMap(r => r.actions || []).map(effectKey));
  const extra = mechanicsRules
    .map(r => ({ ...r, actions: (r.actions || []).filter(a => !fromPs.has(effectKey(a))) }))
    .filter((r, i) => r.actions.length > 0 || (mechanicsRules[i].actions || []).length === 0);
  return [...psRules, ...extra];
}

/**
 * A move's rules with its passive inflicted_status_turns applied to every apply_status of that status (Axe Kick's
 * confusion 3-5, PS confusion.onStart; Psychic Noise's 2-turn Heal Block, PS healblock.condition.durationCallback).
 */
export function withInflictedTurns(rules: Rule[]): Rule[] {
  const turns = rules.filter(r => r.event?.id === 'passive').flatMap(r => r.actions || []).filter(a => a.id === 'inflicted_status_turns');
  if (!turns.length) return rules;
  return rules.map(r => ({ ...r, actions: (r.actions || []).map(a => {
    const t = a.id === 'apply_status' && turns.find(o => statusMatches(a.parameters?.status_name, String(o.parameters?.status || '')));
    if (!t) return a;
    const parameters = { ...a.parameters };
    for (const k of ['duration', 'duration_min', 'duration_max']) if (t.parameters?.[k] !== undefined) parameters[k] = t.parameters[k];
    return { ...a, parameters };
  }) }));
}

/** The statuses a move's secondaries inflict on its target, with each one's roll index (the preview reads the same answers). */
export function moveSecondaryStatuses(move: any): { status: string; index: number }[] {
  const ps: PsMove | undefined = move?.ps || getPsMove(move);
  return (ps?.secondaries || []).map((sec, index) => ({ status: statusOf(sec) || '', index })).filter(s => s.status);
}
