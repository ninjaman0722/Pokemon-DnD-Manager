// Wave 2 (a) + (i): damage and stat modifiers count only for the Pokémon whose PS handler they are, at the PS step
// (sim/battle-actions.ts getDamage: BasePower -> Modify(Sp)Atk / Modify(Sp)Def -> ModifyDamage, each chainModify'd).
// All numbers are hand-derived: L50, every base stat 100 -> stats 120 (floor(231 * 50 / 100) + 5), no STAB unless said.
import { describe, it, expect } from 'vitest';
import { calculateBaseRawDamage } from '../DamageCalculator';

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['bug'], current_hp: 300, max_hp: 300,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], ability_id: 'none', ...extra
});
const ember = { name: 'Ember', type: 'fire', category: 'special', base_power: 40 };
const tackle = { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40, flags: ['contact'] };
const field = (...combatants: any[]) => ({ battleEngine: { combatants } });
const dmg = (a: any, d: any, move: any, state: any, typeMult = 1) => calculateBaseRawDamage(a, d, move, typeMult, 1, 'clear', false, state);
// 40 BP with Atk = Def: int(int(22 * 40) / 50) + 2 = int(880 / 50) + 2 = 19
const BASE = 19;

describe('damage modifier owners (PS data/abilities.ts, data/items.ts)', () => {
  it('Thick Fat halves a Fire hit on its holder, not the holder\'s own Fire move (thickfat onSourceModifySpA)', () => {
    const foe = mon('foe', 'player');
    const holder = mon('holder', 'opponent', { ability_id: 'thick-fat' });
    const state = field(foe, holder);
    // SpA modify(120, 0.5) = 60: int(int(880 * 60 / 120) / 50) + 2 = int(440 / 50) + 2 = 10
    expect(dmg(foe, holder, ember, state)).toBe(10);
    expect(dmg(holder, foe, ember, state)).toBe(BASE);
  });

  it('Blaze boosts only its holder\'s Fire moves, at <= 1/3 HP (blaze onModifySpA: hp <= maxhp / 3)', () => {
    const holder = mon('holder', 'player', { ability_id: 'blaze', current_hp: 100 });
    const foe = mon('foe', 'opponent');
    const state = field(holder, foe);
    // SpA modify(120, 1.5) = 180: int(int(880 * 180 / 120) / 50) + 2 = int(1320 / 50) + 2 = 28
    expect(dmg(holder, foe, ember, state)).toBe(28);
    expect(dmg(foe, holder, ember, state)).toBe(BASE);
    expect(dmg({ ...holder, current_hp: 101 }, foe, ember, state)).toBe(BASE);
  });

  it('Filter cuts a super-effective hit on its holder, not its own (filter onSourceModifyDamage)', () => {
    const holder = mon('holder', 'player', { ability_id: 'filter' });
    const foe = mon('foe', 'opponent');
    const state = field(holder, foe);
    // 19 x2 = 38; modify(38, 0.75) = int((38 * 3072 + 2047) / 4096) = 28
    expect(dmg(foe, holder, ember, state, 2)).toBe(28);
    expect(dmg(holder, foe, ember, state, 2)).toBe(38);
  });

  it('Fluffy halves contact hits on its holder and doubles Fire ones, never the holder\'s own (fluffy onSourceModifyDamage)', () => {
    const holder = mon('holder', 'player', { ability_id: 'fluffy' });
    const foe = mon('foe', 'opponent');
    const state = field(holder, foe);
    // Tackle 19 -> modify(19, 0.5) = 9; Ember 19 -> 38
    expect(dmg(foe, holder, tackle, state)).toBe(9);
    expect(dmg(foe, holder, ember, state)).toBe(38);
    expect(dmg(holder, foe, tackle, state)).toBe(BASE);
    expect(dmg(holder, foe, ember, state)).toBe(BASE);
  });

  it('Dry Skin powers up Fire hits on its holder at the base-power step (dryskin onSourceBasePower 1.25)', () => {
    const holder = mon('holder', 'player', { ability_id: 'dry-skin' });
    const foe = mon('foe', 'opponent');
    const state = field(holder, foe);
    // BP modify(40, 1.25) = 50: int(22 * 50 / 50) + 2 = 24
    expect(dmg(foe, holder, ember, state)).toBe(24);
    expect(dmg(holder, foe, ember, state)).toBe(BASE);
  });

  it('Aerilate boosts only its holder\'s Normal moves (aerilate onBasePower [4915, 4096])', () => {
    const holder = mon('holder', 'player', { ability_id: 'aerilate' });
    const ally = mon('ally', 'player');
    const foe = mon('foe', 'opponent');
    const state = field(holder, ally, foe);
    // BP modify(40, 4915/4096) = int((40 * 4915 + 2047) / 4096) = 48: int(22 * 48 / 50) + 2 = 23
    expect(dmg(holder, foe, tackle, state)).toBe(23);
    expect(dmg(ally, foe, tackle, state)).toBe(BASE);
    expect(dmg(foe, holder, tackle, state)).toBe(BASE);
  });

  it('Wonder Guard does not stop its holder\'s own neutral hits (wonderguard onTryHit: holder is the target)', () => {
    const holder = mon('holder', 'player', { ability_id: 'wonder-guard' });
    const foe = mon('foe', 'opponent');
    expect(dmg(holder, foe, tackle, field(holder, foe))).toBe(BASE);
  });

  it('A bystander\'s Charcoal or resist berry changes nothing; the holder\'s own does (charcoal onBasePower, occaberry onSourceModifyDamage)', () => {
    const attacker = mon('attacker', 'player');
    const target = mon('target', 'opponent');
    const charcoal = mon('charcoal', 'player', { held_item_id: 'charcoal' });
    const berry = mon('berry', 'opponent', { held_item_id: 'occa-berry' });
    const state = field(attacker, target, charcoal, berry);
    expect(dmg(attacker, target, ember, state, 2)).toBe(38);
    // Charcoal's own Ember: BP 48 -> 23; the berry holder takes 38 -> modify(38, 0.5) = 19
    expect(dmg(charcoal, target, ember, state)).toBe(23);
    expect(dmg(attacker, berry, ember, state, 2)).toBe(19);
  });

  it('Battery boosts an ally\'s special move, not the holder\'s own (battery onAllyBasePower [5325, 4096])', () => {
    const holder = mon('holder', 'player', { ability_id: 'battery' });
    const ally = mon('ally', 'player');
    const foe = mon('foe', 'opponent');
    const state = field(holder, ally, foe);
    // BP modify(40, 5325/4096) = int((40 * 5325 + 2047) / 4096) = 52: int(22 * 52 / 50) + 2 = 24
    expect(dmg(ally, foe, ember, state)).toBe(24);
    expect(dmg(holder, foe, ember, state)).toBe(BASE);
  });

  it('Life Orb is 5324/4096 on the holder\'s damage (items.ts lifeorb onModifyDamage), and not when the holder is hit', () => {
    const holder = mon('holder', 'player', { held_item_id: 'life-orb' });
    const foe = mon('foe', 'opponent');
    const state = field(holder, foe);
    // modify(19, 5324/4096) = int((19 * 5324 + 2047) / 4096) = 25
    expect(dmg(holder, foe, ember, state)).toBe(25);
    expect(dmg(foe, holder, ember, state)).toBe(BASE);
  });
});

describe('homebrew damage rules take the same path (owner + step parameters)', () => {
  const rule = (owner: string | undefined, step: string, multiplier: string, conditions: any[] = []) => ({
    triggers: [{ event: { id: 'passive', parameters: owner ? { owner } : {} }, conditions,
      actions: [{ id: 'multiply_damage', parameters: { multiplier, step } }] }]
  });

  it('a homebrew Thick Fat (owner Target, Attack step) matches the official one', () => {
    const foe = mon('foe', 'player');
    const holder = mon('holder', 'opponent', { custom_ability: rule('Target', 'Attack', '0.5', [{ id: 'check_move_type', parameters: { value: 'fire' } }]) });
    const state = field(foe, holder);
    expect(dmg(foe, holder, ember, state)).toBe(10);
    expect(dmg(holder, foe, ember, state)).toBe(BASE);
  });

  it('a homebrew rule with no owner is its holder\'s own attack boost (PS onBasePower default)', () => {
    const holder = mon('holder', 'player', { custom_ability: rule(undefined, 'Base Power', '4915/4096') });
    const foe = mon('foe', 'opponent');
    const state = field(holder, foe);
    expect(dmg(holder, foe, ember, state)).toBe(23);
    expect(dmg(foe, holder, ember, state)).toBe(BASE);
  });

  it('a homebrew Life Orb copy (Damage step, 5324/4096) matches the item', () => {
    const holder = mon('holder', 'player', { custom_held_item: rule('Attacker', 'Damage', '5324/4096'), held_item_id: 'homebrew-orb' });
    const foe = mon('foe', 'opponent');
    expect(dmg(holder, foe, ember, field(holder, foe))).toBe(25);
  });
});
