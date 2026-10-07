import { describe, it, expect } from 'vitest';
import { getEffectiveStat } from '../DamageCalculator';
import { runRules } from '../rules/RuleEvaluator';
import { ItemMechanics } from '../data/items';

// Wave 4 per-entry HIGH findings (DOCS/ps-audit/abilities-m-z.md). Numbers are hand-derived from PS.
// Without a level, getEffectiveStat starts from the raw stat, so a stat of 100 is 100 before modifiers.
const mon = (id: string, extra: Record<string, any> = {}): any => ({
  id, name: id, species_id: id, side: 'player', types: ['Normal'],
  current_hp: 100, max_hp: 100, stat_stages: {}, status_conditions: [],
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  ...extra
});
const field = (c: any, f: { weather?: string; terrain?: string } = {}) =>
  ({ battleEngine: { combatants: [c], weather: f.weather, terrain: f.terrain }, session: { field_effects: { ...f } } });
const homebrew = (...triggers: any[]) => ({ id: 'homebrew', name: 'Homebrew', triggers });

describe('Orichalcum Pulse / Hadron Engine (PS data/abilities.ts orichalcumpulse.onModifyAtk, hadronengine.onModifySpA)', () => {
  // PS chainModify([5461, 4096]) then modify: trunc((100 * 5461 + 2047) / 4096) = trunc(548147 / 4096) = 133
  it('official: Orichalcum Pulse gives 5461/4096 Attack in sun (100 -> 133), nothing without sun', () => {
    const k = mon('koraidon', { ability_id: 'orichalcum-pulse' });
    expect(getEffectiveStat(k, 'attack', field(k, { weather: 'Sunshine' }))).toBe(133);
    expect(getEffectiveStat(k, 'attack', field(k, { weather: 'Harsh Sunshine' }))).toBe(133);
    expect(getEffectiveStat(k, 'attack', field(k))).toBe(100);
    expect(getEffectiveStat(k, 'special-attack', field(k, { weather: 'Sunshine' }))).toBe(100);
  });

  it('official: Hadron Engine gives 5461/4096 Sp. Atk in Electric Terrain (100 -> 133)', () => {
    const m = mon('miraidon', { ability_id: 'hadron-engine' });
    expect(getEffectiveStat(m, 'special-attack', field(m, { terrain: 'Electric' }))).toBe(133);
    expect(getEffectiveStat(m, 'special-attack', field(m))).toBe(100);
  });

  it('homebrew: the same passive multiply_stat + check_weather rule boosts a custom ability the same way', () => {
    const c = mon('custom', {
      ability_id: 'homebrew', custom_ability: homebrew({
        event: { id: 'passive' }, conditions: [{ id: 'check_weather', parameters: { operator: 'Equal To', weather_value: 'Sunshine' } }],
        actions: [{ id: 'multiply_stat', parameters: { stat: 'Attack', multiplier: '5461/4096' } }]
      })
    });
    expect(getEffectiveStat(c, 'attack', field(c, { weather: 'Sunshine' }))).toBe(133);
  });
});

describe('Protosynthesis / Quark Drive (PS data/abilities.ts protosynthesis, quarkdrive; data/items.ts boosterenergy)', () => {
  const stats = (s: Partial<Record<string, number>>) => ({ hp: 100, attack: 100, defense: 90, 'special-attack': 120, 'special-defense': 80, speed: 110, ...s });
  const proto = (s: Partial<Record<string, number>> = {}, extra: Record<string, any> = {}) =>
    mon('walking-wake', { ability_id: 'protosynthesis', base_stats: stats(s), ...extra });

  // 5325/4096: trunc((120 * 5325 + 2047) / 4096) = trunc(641047 / 4096) = 156
  it('official: in sun only the best stat gets 5325/4096 (SpA 120 -> 156); Attack stays 100', () => {
    const p = proto();
    const sun = field(p, { weather: 'Sunshine' });
    expect(getEffectiveStat(p, 'special-attack', sun)).toBe(156);
    expect(getEffectiveStat(p, 'attack', sun)).toBe(100);
    expect(getEffectiveStat(p, 'special-attack', field(p))).toBe(120);
  });

  // chainModify(1.5): trunc((130 * 6144 + 2047) / 4096) = 195
  it('official: Speed as the best stat gets 1.5x (130 -> 195)', () => {
    const p = proto({ speed: 130 });
    expect(getEffectiveStat(p, 'speed', field(p, { weather: 'Sunshine' }))).toBe(195);
  });

  // PS getBestStat keeps the first of atk, def, spa, spd, spe on a tie: trunc((100 * 5325 + 2047) / 4096) = 130
  it('official: a tie picks the first stat in PS order (Attack 100 = Speed 100 -> Attack 130, Speed 100)', () => {
    const p = proto({ 'special-attack': 80, speed: 100 });
    const sun = field(p, { weather: 'Sunshine' });
    expect(getEffectiveStat(p, 'attack', sun)).toBe(130);
    expect(getEffectiveStat(p, 'speed', sun)).toBe(100);
  });

  // getBestStat(false, true) counts boosts: Attack +1 = 150 beats SpA 120; trunc((150 * 5325 + 2047) / 4096) = 195
  it('official: stat stages count when picking the best stat (+1 Attack 150 -> 195)', () => {
    const p = proto({}, { stat_stages: { attack: 1 } });
    const sun = field(p, { weather: 'Sunshine' });
    expect(getEffectiveStat(p, 'attack', sun)).toBe(195);
    expect(getEffectiveStat(p, 'special-attack', sun)).toBe(120);
  });

  it("official: Harsh Sunshine doesn't trigger it (PS field.isWeather('sunnyday')), and a suppressed ability gets nothing", () => {
    const p = proto();
    expect(getEffectiveStat(p, 'special-attack', field(p, { weather: 'Harsh Sunshine' }))).toBe(120);
    const gas = mon('weezing', { side: 'opponent', ability_id: 'neutralizing-gas' });
    expect(getEffectiveStat(p, 'special-attack', { battleEngine: { combatants: [p, gas], weather: 'Sunshine' } })).toBe(120);
  });

  it('official: Quark Drive boosts the best stat in Electric Terrain only', () => {
    const q = mon('iron-valiant', { ability_id: 'quark-drive', base_stats: stats({}) });
    expect(getEffectiveStat(q, 'special-attack', field(q, { terrain: 'Electric' }))).toBe(156);
    expect(getEffectiveStat(q, 'special-attack', field(q, { terrain: 'Psychic' }))).toBe(120);
  });

  it('official: Booster Energy is used on entry outside sun and the boost lasts without sun; in sun it is kept', () => {
    const p = proto({}, { held_item_id: 'booster-energy' });
    runRules('on_enter_field', ItemMechanics['booster-energy'], { attacker: p, activeCombatants: [p], session: { field_effects: {} } });
    expect(p.held_item_id).toBeNull();
    expect(getEffectiveStat(p, 'special-attack', field(p))).toBe(156);
    const inSun = proto({}, { held_item_id: 'booster-energy' });
    runRules('on_enter_field', ItemMechanics['booster-energy'], { attacker: inSun, activeCombatants: [inSun], session: { field_effects: { weather: 'Sunshine' } }, battleEngine: { weather: 'Sunshine' } });
    expect(inSun.held_item_id).toBe('booster-energy');
    const q = mon('iron-valiant', { ability_id: 'quark-drive', base_stats: stats({}), held_item_id: 'booster-energy' });
    runRules('on_enter_field', ItemMechanics['booster-energy'], { attacker: q, activeCombatants: [q], session: { field_effects: {} } });
    expect(getEffectiveStat(q, 'special-attack', field(q))).toBe(156);
  });

  it('homebrew: a custom ability with only boost_best_stat (any multipliers) boosts its best stat the same way', () => {
    const c = mon('custom', {
      base_stats: stats({ speed: 130 }), ability_id: 'homebrew',
      custom_ability: homebrew({ event: { id: 'passive' }, conditions: [], actions: [{ id: 'boost_best_stat', parameters: { multiplier: '5325/4096', speed_multiplier: 2 } }] })
    });
    expect(getEffectiveStat(c, 'speed', field(c))).toBe(260);
    expect(getEffectiveStat(c, 'special-attack', field(c))).toBe(120);
  });
});
