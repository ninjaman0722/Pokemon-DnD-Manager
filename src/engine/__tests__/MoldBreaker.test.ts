// Wave 2 (g): Mold Breaker / Teravolt / Turboblaze (PS data/abilities.ts moldbreaker onModifyMove: move.ignoreAbility)
// ignore only the abilities PS marks flags.breakable (data/psAbilities.json, built by scripts/build-ps-data.mjs from
// data/abilities.ts; sim/battle.ts suppressingAbility). L50, every base stat 100 -> stats 120.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { calculateBaseRawDamage } from '../DamageCalculator';
import { isBreakableAbility } from '../CombatantProperties';
import { isImmuneToStatus } from '../immunity';
import { isTargetImmuneToPriority } from '../priorityCrit';
import { withShowdownData } from '../psMoves';

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['bug'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], moves_details: {}, ...extra
});
const tackle = { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40, flags: ['contact'] };
const turn = (combatants: any[], user: string, move: any, target: string) => {
  combatants.find(c => c.id === user).moves_details = { [move.name]: move };
  const session: any = { queued_actions: { [user]: { pokemonId: user, type: 'FIGHT', moveName: move.name, targetIds: [target] } }, active_pokemon_ids: combatants.map(c => c.id), field_effects: {} };
  const res = resolveTurn(combatants, combatants, session, {});
  return { res, get: (id: string) => res.updatedCombatants!.find((c: any) => c.id === id) };
};

describe('Mold Breaker family (PS flags.breakable)', () => {
  it('reads PS flags.breakable: Levitate, Sturdy, Multiscale, Dazzling, Armor Tail yes; Rough Skin, Color Change, Shadow Shield no', () => {
    for (const a of ['levitate', 'sturdy', 'multiscale', 'dazzling', 'armor-tail', 'limber', 'wonder-guard']) expect(isBreakableAbility(mon('x', 'p', { ability_id: a }))).toBe(true);
    for (const a of ['rough-skin', 'color-change', 'shadow-shield', 'static', 'perish-body']) expect(isBreakableAbility(mon('x', 'p', { ability_id: a }))).toBe(false);
  });

  it('Multiscale is ignored by Mold Breaker, Shadow Shield is not (multiscale breakable, shadowshield flags without it)', () => {
    const state = (...c: any[]) => ({ battleEngine: { combatants: c } });
    // Tackle 40 BP, Atk = Def: int(int(22 * 40) / 50) + 2 = 19; halved: modify(19, 0.5) = 9
    for (const [ability, withMb] of [['multiscale', 19], ['shadow-shield', 9]] as const) {
      const target = mon('t', 'opponent', { ability_id: ability });
      const plain = mon('a', 'player');
      const breaker = mon('a', 'player', { ability_id: 'mold-breaker' });
      expect(calculateBaseRawDamage(plain, target, tackle, 1, 1, 'clear', false, state(plain, target))).toBe(9);
      expect(calculateBaseRawDamage(breaker, target, tackle, 1, 1, 'clear', false, state(breaker, target))).toBe(withMb);
    }
  });

  it('Mold Breaker ignores Grass Pelt\'s Defense boost (grasspelt onModifyDef, breakable)', () => {
    const terrain = (...c: any[]) => ({ battleEngine: { combatants: c, terrain: 'Grassy' } });
    const target = mon('t', 'opponent', { ability_id: 'grass-pelt' });
    const plain = mon('a', 'player');
    const breaker = mon('a', 'player', { ability_id: 'mold-breaker' });
    // Def modify(120, 1.5) = 180: int(int(22 * 40 * 120 / 180) / 50) + 2 = int(586 / 50) + 2 = 13
    expect(calculateBaseRawDamage(plain, target, tackle, 1, 1, 'clear', false, terrain(plain, target))).toBe(13);
    expect(calculateBaseRawDamage(breaker, target, tackle, 1, 1, 'clear', false, terrain(breaker, target))).toBe(19);
  });

  it('Turboblaze breaks Sturdy: a full-HP holder is KOd (sturdy onDamage is breakable)', () => {
    const sturdy = () => mon('t', 'opponent', { ability_id: 'sturdy', current_hp: 10, max_hp: 10 });
    expect(turn([mon('a', 'player'), sturdy()], 'a', tackle, 't').get('t').current_hp).toBe(1);
    expect(turn([mon('a', 'player', { ability_id: 'turboblaze' }), sturdy()], 'a', tackle, 't').get('t').current_hp).toBe(0);
  });

  it('Teravolt hits a Levitate holder with a Ground move (levitate breakable)', () => {
    const quake = { name: 'Bulldoze', type: 'ground', category: 'physical', base_power: 60 };
    expect(turn([mon('a', 'player'), mon('t', 'opponent', { ability_id: 'levitate' })], 'a', quake, 't').get('t').current_hp).toBe(200);
    expect(turn([mon('a', 'player', { ability_id: 'teravolt' }), mon('t', 'opponent', { ability_id: 'levitate' })], 'a', quake, 't').get('t').current_hp).toBeLessThan(200);
  });

  it('Mold Breaker gets priority past Dazzling and Armor Tail (onFoeTryMove, breakable)', () => {
    const quickAttack = withShowdownData({ id: 'quick-attack', name: 'quick attack', type: 'normal', category: 'physical', power: 40 });
    for (const ability of ['dazzling', 'armor-tail']) {
      const target = mon('t', 'opponent', { ability_id: ability });
      const plain = mon('a', 'player');
      const breaker = mon('a', 'player', { ability_id: 'mold-breaker' });
      expect(isTargetImmuneToPriority(plain, target, quickAttack, { battleEngine: { combatants: [plain, target] } })).toBe(true);
      expect(isTargetImmuneToPriority(breaker, target, quickAttack, { battleEngine: { combatants: [breaker, target] } })).toBe(false);
    }
  });

  it('Mold Breaker ignores Limber but not the Electric type\'s paralysis immunity', () => {
    const breaker = mon('a', 'player', { ability_id: 'mold-breaker' });
    const limber = mon('t', 'opponent', { ability_id: 'limber' });
    const electric = mon('e', 'opponent', { types: ['electric'] });
    const state = { battleEngine: { combatants: [breaker, limber, electric] }, attacker: breaker };
    expect(isImmuneToStatus(limber, 'paralysis', { battleEngine: { combatants: [breaker, limber] } })).toBe(true);
    expect(isImmuneToStatus(limber, 'paralysis', state)).toBe(false);
    expect(isImmuneToStatus(electric, 'paralysis', state)).toBe(true);
  });
});

describe('homebrew Mold Breaker takes the same path', () => {
  it('a homebrew bypass_abilities ability breaks Sturdy; a homebrew ability marked mold_breaker_immune holds', () => {
    const breaker = () => mon('a', 'player', { ability_id: 'shatter', custom_ability: { name: 'Shatter', triggers: [
      { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'bypass_abilities', parameters: {} }] }] } });
    const guard = (immune: boolean) => mon('t', 'opponent', { ability_id: 'bulwark', current_hp: 10, max_hp: 10, custom_ability: { name: 'Bulwark', triggers: [
      { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'survive_fatal_hit', parameters: {} }, ...(immune ? [{ id: 'mold_breaker_immune', parameters: {} }] : [])] }] } });
    expect(turn([breaker(), guard(false)], 'a', tackle, 't').get('t').current_hp).toBe(0);
    expect(turn([breaker(), guard(true)], 'a', tackle, 't').get('t').current_hp).toBe(1);
  });
});
