// Wave 2 (d): every spelling of a status compares through one place (ruleHelpers statusId / statusMatches), and
// expecting poison also matches bad poison where PS checks `status === 'psn' || status === 'tox'`.
// Numbers are hand-derived: L50, every base stat 100 -> stats 120 (floor(231 * 50 / 100) + 5), max HP 200.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { calculateBaseRawDamage } from '../DamageCalculator';
import { getCritChance } from '../priorityCrit';
import { isImmuneToStatus } from '../immunity';
import { statusMatches, hasStatus, statusRules } from '../rules/ruleHelpers';
import { StatusMechanics } from '../data/statuses';

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], moves_details: {}, ...extra
});
const st = (type: string, extra: Record<string, any> = {}) => ({ type, turns_active: 0, ...extra });
const idleTurn = (combatants: any[]) => {
  const session: any = { queued_actions: {}, active_pokemon_ids: combatants.map(c => c.id), field_effects: {} };
  const res = resolveTurn(combatants, combatants, session, {});
  return { res, get: (id: string) => res.updatedCombatants!.find((c: any) => c.id === id) };
};
const types = (c: any) => (c.status_conditions || []).map((s: any) => s.type);

describe('status spellings (PS data/conditions.ts ids brn/frz/par/slp/psn/tox, volatiles attract/disable)', () => {
  it('statusMatches: each spelling pair, poison covers bad poison but not the reverse', () => {
    for (const [a, b] of [['Burned', 'burn'], ['Frozen', 'freeze'], ['Paralyzed', 'paralysis'], ['Asleep', 'sleep'],
      ['Poisoned', 'poison'], ['Badly Poisoned', 'toxic'], ['infatuated', 'attract'], ['disabled', 'disable'], ['heal-block', 'heal block']]) {
      expect(statusMatches(a, b)).toBe(true);
      expect(statusMatches(b, a)).toBe(true);
    }
    expect(statusMatches('Badly Poisoned', 'Poisoned')).toBe(true);
    expect(statusMatches('Poisoned', 'Badly Poisoned')).toBe(false);
    expect(statusMatches('Burned', 'Frozen')).toBe(false);
  });

  it('Rawst Berry cures a stored "Burned" (PS rawstberry onUpdate: status === "brn")', () => {
    const { get } = idleTurn([mon('a', 'player', { held_item_id: 'rawst-berry', status_conditions: [st('Burned')] }), mon('b', 'opponent')]);
    expect(types(get('a'))).toEqual([]);
    expect(get('a').held_item_consumed).toBe(true);
    // the cure came before the residual, so no burn damage (1/16 = 12)
    expect(get('a').current_hp).toBe(200);
  });

  it('Aspear Berry cures a stored "Frozen" (PS aspearberry onUpdate: status === "frz")', () => {
    const { get } = idleTurn([mon('a', 'player', { held_item_id: 'aspear-berry', status_conditions: [st('Frozen')] }), mon('b', 'opponent')]);
    expect(types(get('a'))).toEqual([]);
  });

  it('Pecha Berry cures bad poison (PS pechaberry onUpdate: status === "psn" || status === "tox")', () => {
    const { get } = idleTurn([mon('a', 'player', { held_item_id: 'pecha-berry', status_conditions: [st('Badly Poisoned')] }), mon('b', 'opponent')]);
    expect(types(get('a'))).toEqual([]);
    expect(get('a').current_hp).toBe(200);
  });

  it('Lum Berry cures the major status and confusion only (PS lumberry onEat: cureStatus + removeVolatile confusion)', () => {
    const { get } = idleTurn([mon('a', 'player', { held_item_id: 'lum-berry', status_conditions: [st('Paralyzed'), st('confused', { is_volatile: true }), st('infatuated', { is_volatile: true })] }), mon('b', 'opponent')]);
    expect(hasStatus(get('a'), 'paralysis')).toBe(false);
    expect(hasStatus(get('a'), 'confusion')).toBe(false);
    expect(hasStatus(get('a'), 'attract')).toBe(true);
  });

  it('Mental Herb cures "infatuated" and "disabled" but not confusion (PS mentalherb onUpdate conditions list)', () => {
    const { get } = idleTurn([mon('a', 'player', { held_item_id: 'mental-herb', status_conditions: [
      st('infatuated', { is_volatile: true }), st('disabled', { is_volatile: true, disabled_move: 'Tackle' }), st('confused', { is_volatile: true })] }), mon('b', 'opponent')]);
    expect(hasStatus(get('a'), 'attract')).toBe(false);
    expect(hasStatus(get('a'), 'disable')).toBe(false);
    expect(hasStatus(get('a'), 'confusion')).toBe(true);
    expect(get('a').held_item_consumed).toBe(true);
  });

  it('Merciless always crits a badly poisoned target (PS merciless onModifyCritRatio: ["psn", "tox"].includes)', () => {
    const user = mon('user', 'player', { ability_id: 'merciless' });
    const tackle = { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40 };
    const state = { combatants: [user] };
    expect(getCritChance(user, mon('t', 'opponent', { status_conditions: [st('Badly Poisoned')] }), tackle, state)).toBe(100);
    expect(getCritChance(user, mon('t', 'opponent', { status_conditions: [st('Poisoned')] }), tackle, state)).toBe(100);
    expect(getCritChance(user, mon('t', 'opponent'), tackle, state)).toBeCloseTo(100 / 24);
  });

  it('Toxic Boost works while badly poisoned (PS toxicboost: status === "psn" || status === "tox", 1.5x physical)', () => {
    const user = mon('user', 'player', { ability_id: 'toxic-boost', status_conditions: [st('Badly Poisoned')] });
    const foe = mon('foe', 'opponent');
    const tackle = { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40 };
    // no STAB (Tackle is Normal: give the user a non-Normal type). Atk 120 x1.5 = 180:
    // int(int(22 * 40 * 180 / 120) / 50) + 2 = int(1320 / 50) + 2 = 28 (19 without the boost)
    const u = { ...user, types: ['bug'] };
    const state = { battleEngine: { combatants: [u, foe] } };
    expect(calculateBaseRawDamage(u, foe, tackle, 1, 1, 'clear', false, state)).toBe(28);
    expect(calculateBaseRawDamage({ ...u, status_conditions: [] }, foe, tackle, 1, 1, 'clear', false, state)).toBe(19);
  });

  it('Poison Heal heals 1/8 instead of taking bad poison damage (PS poisonheal onDamage: psn or tox -> heal maxhp / 8)', () => {
    const { get } = idleTurn([mon('a', 'player', { ability_id: 'poison-heal', current_hp: 100, status_conditions: [st('Badly Poisoned', { turns_active: 3 })] }), mon('b', 'opponent')]);
    // 100 + floor(200 / 8) = 125, and no toxic damage
    expect(get('a').current_hp).toBe(125);
  });

  it('a poison immunity also blocks bad poison (PS immunity onSetStatus: psn or tox)', () => {
    expect(isImmuneToStatus(mon('a', 'player', { ability_id: 'immunity' }), 'Badly Poisoned', {})).toBe(true);
    expect(isImmuneToStatus(mon('a', 'player', { types: ['steel'] }), 'badly poisoned', {})).toBe(true);
    expect(isImmuneToStatus(mon('a', 'player', { types: ['fire'] }), 'Burned', {})).toBe(true);
  });
});

describe('homebrew statuses take the same path', () => {
  it('a homebrew berry written as "burned" cures a Flame Orb "burn"; a homebrew immunity to "poisoned" blocks "toxic"', () => {
    const berry = { name: 'Ash Berry', triggers: [{
      event: { id: 'on_turn_start', parameters: {} },
      conditions: [{ id: 'check_status', parameters: { target: 'self', operator: 'Specific Status', status_value: 'Burned' } }],
      actions: [{ id: 'cure_status', parameters: { target: 'self', status_name: 'burned' } }, { id: 'consume_held_item', parameters: { target: 'self' } }]
    }] };
    const { get } = idleTurn([mon('a', 'player', { held_item_id: 'ash-berry', custom_held_item: berry, status_conditions: [st('burn')] }), mon('b', 'opponent')]);
    expect(types(get('a'))).toEqual([]);
    const shielded = mon('s', 'player', { ability_id: 'venom-ward', custom_ability: { name: 'Venom Ward', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'block_status', parameters: { status: 'poisoned' } }] }] } });
    expect(isImmuneToStatus(shielded, 'toxic', {})).toBe(true);
    expect(isImmuneToStatus(shielded, 'Burned', {})).toBe(false);
  });

  it('a homebrew Merciless copy written as "Poison" also crits a badly poisoned target', () => {
    const user = mon('user', 'player', { ability_id: 'cruel', custom_ability: { name: 'Cruel', triggers: [{
      event: { id: 'passive', parameters: {} },
      conditions: [{ id: 'check_is_attacker', parameters: {} }, { id: 'check_status', parameters: { target: 'target', operator: 'Specific Status', status_value: 'Poison' } }],
      actions: [{ id: 'always_critical', parameters: {} }]
    }] } });
    const tackle = { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40 };
    expect(getCritChance(user, mon('t', 'opponent', { status_conditions: [st('Badly Poisoned')] }), tackle, { combatants: [user] })).toBe(100);
  });
});

describe('StatusMechanics is keyed by PS id; statusRules finds every spelling (CLEANUP_PLAN 2.3)', () => {
  it('each spelling of burn, poison, bad poison, paralysis and infatuation reads the one entry', () => {
    for (const [id, names] of [['brn', ['Burned', 'burn', 'burned']], ['psn', ['Poisoned', 'poison']],
      ['tox', ['Badly Poisoned', 'bad_poison', 'toxic']], ['par', ['Paralyzed', 'paralysis']],
      ['attract', ['infatuated', 'Infatuation', 'attract']]] as const) {
      expect(StatusMechanics[id]?.length).toBeGreaterThan(0);
      for (const name of names) expect(statusRules(name)).toBe(StatusMechanics[id]);
    }
    expect(statusRules('Leech Seed')).toBe(StatusMechanics['leech seed']);
    expect(statusRules('no such status')).toEqual([]);
  });

  it('a homebrew condition named like an alias wins for its own name and leaves the official entry when removed', () => {
    const custom = [{ event: { id: 'on_turn_end', parameters: {} }, conditions: [], actions: [] }] as any;
    const official = StatusMechanics.brn;
    StatusMechanics['burned'] = custom; // useHomebrewSync registers a 'Burned' condition under its lowercased name
    try {
      expect(statusRules('Burned')).toBe(custom);
      expect(statusRules('burn')).toBe(official);
    } finally {
      delete StatusMechanics['burned']; // the hook's cleanup
    }
    expect(statusRules('Burned')).toBe(official);
  });
});
