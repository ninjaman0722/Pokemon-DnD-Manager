import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

// Wave 1 of DOCS/ps-audit/FIX_PLAN.md: official move mechanics from Showdown data (src/engine/data/psMoves.json).
// Every number is hand-derived from PS sim/battle-actions.ts getDamage / modifyDamage. Unanswered rolls take their
// `assume` (hit: yes, crit: no, damage roll: 100), so the turn is deterministic.
// Damage at level 50 with Atk = Def: int(int(22 * BP) / 50) + 2 (int(2 * 50 / 5 + 2) = 22).
const mon = (id: string, side: 'player' | 'opponent', extra: Record<string, any> = {}): any => ({
  id,
  name: id.toUpperCase(),
  side,
  level: 50,
  types: ['normal'],
  ability_id: 'none',
  current_hp: 200,
  max_hp: 200,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
  status_conditions: [] as any[],
  moves_details: {},
  ...extra
});
const move = (id: string, type: string, category: string, power: number | null, extra: Record<string, any> = {}) =>
  ({ [id]: { id, name: id.replace(/-/g, ' '), type, category, power, accuracy: 100, ...extra } });

/** Each [actor, move, targets] acts this turn. */
const turn = (combatants: any[], actions: [string, string, string[]][], answers: Record<string, any> = {}) => {
  const queued: Record<string, any> = {};
  for (const [actor, moveName, targetIds] of actions) queued[actor] = { pokemonId: actor, type: 'FIGHT', moveName, targetIds };
  return resolveTurn(combatants, combatants, { active_pokemon_ids: combatants.map(c => c.id), queued_actions: queued }, answers);
};
const after = (res: any, id: string) => res.updatedCombatants.find((c: any) => c.id === id);
const hp = (res: any, id: string) => after(res, id).current_hp;

describe('Showdown move data: self vs target effects (PS data/moves.ts self / secondary.self)', () => {
  it("Close Combat lowers the user's Def and SpD, not the foe's (PS closecombat self.boosts)", () => {
    const attacker = mon('attacker', 'player', { moves_details: move('close-combat', 'fighting', 'physical', 120) });
    const target = mon('target', 'opponent');
    const res = turn([attacker, target], [['attacker', 'close-combat', ['target']]]);
    expect(after(res, 'attacker').stat_stages.defense).toBe(-1);
    expect(after(res, 'attacker').stat_stages['special-defense']).toBe(-1);
    expect(after(res, 'target').stat_stages.defense).toBe(0);
    expect(after(res, 'target').stat_stages['special-defense']).toBe(0);
  });

  it("Rapid Spin raises the user's Speed (PS rapidspin secondary.self), Scale Shot changes Def/Spe once after all hits (PS scaleshot selfBoost)", () => {
    const spinner = mon('attacker', 'player', { moves_details: move('rapid-spin', 'normal', 'physical', 50) });
    const res = turn([spinner, mon('target', 'opponent')], [['attacker', 'rapid-spin', ['target']]]);
    expect(after(res, 'attacker').stat_stages.speed).toBe(1);
    expect(after(res, 'target').stat_stages.speed).toBe(0);

    const scales = mon('attacker', 'player', { moves_details: move('scale-shot', 'dragon', 'physical', 25) });
    const multi = turn([scales, mon('target', 'opponent')], [['attacker', 'scale-shot', ['target', 'target', 'target']]], { 'hitCount_attacker_scale-shot': '3' });
    expect(after(multi, 'attacker').stat_stages.speed).toBe(1);
    expect(after(multi, 'attacker').stat_stages.defense).toBe(-1);
  });
});

describe('Recoil and drain are a share of the damage dealt (PS applyRecoilDamage, spreadDamage drain)', () => {
  it('Brave Bird recoil = round(damage x 33/100): 54 damage -> 18 recoil (PS bravebird recoil [33, 100])', () => {
    // 120 BP, no STAB (Normal user), neutral: int(22 * 120 / 50) + 2 = 54; round(54 * 0.33) = round(17.82) = 18
    const attacker = mon('attacker', 'player', { moves_details: move('brave-bird', 'flying', 'physical', 120) });
    const res = turn([attacker, mon('target', 'opponent')], [['attacker', 'brave-bird', ['target']]]);
    expect(hp(res, 'target')).toBe(200 - 54);
    expect(hp(res, 'attacker')).toBe(200 - 18);
  });

  it('Giga Drain heals round(damage / 2): 35 damage -> 18 HP (PS gigadrain drain [1, 2], Math.round)', () => {
    // 75 BP special: int(22 * 75 / 50) + 2 = 35; round(17.5) = 18
    const attacker = mon('attacker', 'player', { current_hp: 100, moves_details: move('giga-drain', 'grass', 'special', 75) });
    const res = turn([attacker, mon('target', 'opponent')], [['attacker', 'giga-drain', ['target']]]);
    expect(hp(res, 'target')).toBe(200 - 35);
    expect(hp(res, 'attacker')).toBe(100 + 18);
  });

  it('Life Orb recoil is once per move, not per hit (PS lifeorb onAfterMoveSecondarySelf): 3 Scale Shot hits -> 20 HP', () => {
    const attacker = mon('attacker', 'player', { held_item_id: 'life-orb', moves_details: move('scale-shot', 'dragon', 'physical', 25) });
    const res = turn([attacker, mon('target', 'opponent')], [['attacker', 'scale-shot', ['target', 'target', 'target']]], { 'hitCount_attacker_scale-shot': '3' });
    expect(hp(res, 'attacker')).toBe(200 - 20);
  });

  it('Shell Bell heals int(totalDamage / 8) once per move, and a Big Root effect does not boost it (PS shellbell, bigroot onTryHeal)', () => {
    // 25 BP: int(22 * 25 / 50) + 2 = 13 per hit, 39 in total -> int(39 / 8) = 4. The second run adds Big Root's
    // draining_boost through a homebrew ability (one Pokémon can't hold both items).
    const bigRootAbility = { name: 'Root', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'draining_boost', parameters: {} }] }] };
    for (const extra of [{}, { ability_id: 'root', custom_ability: bigRootAbility }]) {
      const attacker = mon('attacker', 'player', { current_hp: 100, held_item_id: 'shell-bell', ...extra, moves_details: move('scale-shot', 'dragon', 'physical', 25) });
      const res = turn([attacker, mon('target', 'opponent')], [['attacker', 'scale-shot', ['target', 'target', 'target']]], { 'hitCount_attacker_scale-shot': '3' });
      expect(hp(res, 'target')).toBe(200 - 39);
      expect(hp(res, 'attacker')).toBe(104);
    }
  });

  it('Big Root boosts drain: Giga Drain 18 -> modify(18, 5324/4096) = 23 (PS bigroot onTryHeal chainModify([5324, 4096]))', () => {
    const attacker = mon('attacker', 'player', { current_hp: 100, held_item_id: 'big-root', moves_details: move('giga-drain', 'grass', 'special', 75) });
    const res = turn([attacker, mon('target', 'opponent')], [['attacker', 'giga-drain', ['target']]]);
    expect(hp(res, 'attacker')).toBe(100 + 23);
  });
});

describe('Critical hits (PS getDamage critRatio / critMult [0, 24, 8, 2, 1], willCrit)', () => {
  const critRoll = (res: any) => res.rolls.find((r: any) => r.key.startsWith('isCrit_'));

  it('Stone Edge (critRatio 2) asks for a 12.5% crit; Tackle (critRatio 1) 4.17%', () => {
    const attacker = mon('attacker', 'player', { moves_details: { ...move('stone-edge', 'rock', 'physical', 100), ...move('tackle', 'normal', 'physical', 40) } });
    expect(critRoll(turn([attacker, mon('target', 'opponent')], [['attacker', 'stone-edge', ['target']]])).chance).toBe(12.5);
    expect(critRoll(turn([attacker, mon('target', 'opponent')], [['attacker', 'tackle', ['target']]])).chance).toBeCloseTo(100 / 24);
  });

  it('Scope Lens and Super Luck each add a stage (PS scopelens / superluck onModifyCritRatio +1): Tackle 12.5%, both 50%', () => {
    const tackle = move('tackle', 'normal', 'physical', 40);
    const lens = mon('attacker', 'player', { held_item_id: 'scope-lens', moves_details: tackle });
    expect(critRoll(turn([lens, mon('target', 'opponent')], [['attacker', 'tackle', ['target']]])).chance).toBe(12.5);
    const both = mon('attacker', 'player', { held_item_id: 'scope-lens', ability_id: 'super-luck', moves_details: tackle });
    expect(critRoll(turn([both, mon('target', 'opponent')], [['attacker', 'tackle', ['target']]])).chance).toBe(50);
  });

  it('Focus Energy (+2) on Stone Edge reaches stage 4: a sure crit, no roll (PS focusenergy onModifyCritRatio)', () => {
    const attacker = mon('attacker', 'player', {
      status_conditions: [{ type: 'Focus Energy', turns_active: 0, is_volatile: true }],
      moves_details: move('stone-edge', 'rock', 'physical', 100)
    });
    const res = turn([attacker, mon('target', 'opponent')], [['attacker', 'stone-edge', ['target']]]);
    expect(critRoll(res)).toBeUndefined();
    // int(22 * 100 / 50) + 2 = 46, crit int(46 * 1.5) = 69
    expect(hp(res, 'target')).toBe(200 - 69);
  });

  it('Frost Breath always crits without a roll (PS frostbreath willCrit): 28 -> 42 damage', () => {
    // 60 BP special: int(22 * 60 / 50) + 2 = 28; crit int(28 * 1.5) = 42
    const attacker = mon('attacker', 'player', { moves_details: move('frost-breath', 'ice', 'special', 60) });
    const res = turn([attacker, mon('target', 'opponent')], [['attacker', 'frost-breath', ['target']]]);
    expect(critRoll(res)).toBeUndefined();
    expect(hp(res, 'target')).toBe(200 - 42);
  });
});

describe('Spread moves (PS modifyDamage spreadModifier)', () => {
  it('Earthquake hitting two foes does 0.75x each: 46 -> 34; one foe takes the full 46', () => {
    // int(22 * 100 / 50) + 2 = 46; modify(46, 0.75) = int((46 * 3072 + 2047) / 4096) = 34
    const eq = move('earthquake', 'ground', 'physical', 100);
    const doubles = turn([mon('attacker', 'player', { moves_details: eq }), mon('foe1', 'opponent'), mon('foe2', 'opponent')],
      [['attacker', 'earthquake', ['foe1', 'foe2']]]);
    expect(hp(doubles, 'foe1')).toBe(200 - 34);
    expect(hp(doubles, 'foe2')).toBe(200 - 34);
    const single = turn([mon('attacker', 'player', { moves_details: eq }), mon('foe1', 'opponent')], [['attacker', 'earthquake', ['foe1']]]);
    expect(hp(single, 'foe1')).toBe(200 - 46);
  });
});

describe('Priority and flags come from PS (data/moves.ts priority, flags)', () => {
  it('Quick Attack (priority 1) goes before a faster Pokémon', () => {
    const slow = mon('slow', 'player', { base_stats: { ...mon('x', 'player').base_stats, speed: 50 }, moves_details: move('quick-attack', 'normal', 'physical', 40) });
    const fast = mon('fast', 'opponent', { base_stats: { ...mon('x', 'player').base_stats, speed: 150 }, moves_details: move('tackle', 'normal', 'physical', 40) });
    const logs = turn([slow, fast], [['slow', 'quick-attack', ['fast']], ['fast', 'tackle', ['slow']]]).logs;
    const used = (name: string) => logs.findIndex(l => l.includes(`used ${name}`));
    expect(used('quick attack')).toBeGreaterThanOrEqual(0);
    expect(used('quick attack')).toBeLessThan(used('tackle'));
  });

  it("Earthquake doesn't trigger Rough Skin (no contact flag); Drain Punch does (PS roughskin checkMoveMakesContact)", () => {
    const eqRes = turn([mon('attacker', 'player', { moves_details: move('earthquake', 'ground', 'physical', 100) }), mon('target', 'opponent', { ability_id: 'rough-skin' })],
      [['attacker', 'earthquake', ['target']]]);
    expect(hp(eqRes, 'attacker')).toBe(200);
    // Drain Punch 75 BP on a Fire type (neutral): 35 damage, drain round(17.5) = 18; Rough Skin int(200 / 8) = 25: 100 - 25 + 18 = 93
    const dpRes = turn([mon('attacker', 'player', { current_hp: 100, moves_details: move('drain-punch', 'fighting', 'physical', 75) }), mon('target', 'opponent', { types: ['fire'], ability_id: 'rough-skin' })],
      [['attacker', 'drain-punch', ['target']]]);
    expect(hp(dpRes, 'attacker')).toBe(93);
  });

  it('Iron Fist boosts Mach Punch 1.2x (PS ironfist onBasePower chainModify([4915, 4096]) on flags.punch): 19 -> 23', () => {
    // 40 BP on a Fire type (neutral): int(22 * 40 / 50) + 2 = 19; with Iron Fist BP modify(40, 4915/4096) = 48 -> int(22 * 48 / 50) + 2 = 23
    const machPunch = move('mach-punch', 'fighting', 'physical', 40);
    const plain = turn([mon('attacker', 'player', { moves_details: machPunch }), mon('target', 'opponent', { types: ['fire'] })], [['attacker', 'mach-punch', ['target']]]);
    expect(hp(plain, 'target')).toBe(200 - 19);
    const fist = turn([mon('attacker', 'player', { ability_id: 'iron-fist', moves_details: machPunch }), mon('target', 'opponent', { types: ['fire'] })], [['attacker', 'mach-punch', ['target']]]);
    expect(hp(fist, 'target')).toBe(200 - 23);
  });

  it('a homebrew move with priority 1 and the contact flag behaves like Quick Attack (moves first, triggers Rough Skin)', () => {
    const pounce = { Pounce: { id: 'pounce', name: 'Pounce', custom: true, type: 'normal', category: 'physical', power: 40, accuracy: 100, priority: 1, flags: ['contact', 'protect'], triggers: [] } };
    for (const moves of [pounce, move('quick-attack', 'normal', 'physical', 40)]) {
      const moveName = Object.keys(moves)[0];
      const slow = mon('slow', 'player', { base_stats: { ...mon('x', 'player').base_stats, speed: 50 }, moves_details: moves });
      const fast = mon('fast', 'opponent', { ability_id: 'rough-skin', base_stats: { ...mon('x', 'player').base_stats, speed: 150 }, moves_details: move('tackle', 'normal', 'physical', 40) });
      const res = turn([slow, fast], [['slow', moveName, ['fast']], ['fast', 'tackle', ['slow']]]);
      const used = (name: string) => res.logs.findIndex(l => l.toLowerCase().includes(`used ${name}`));
      expect(used(moveName.replace(/-/g, ' ').toLowerCase())).toBeLessThan(used('tackle'));
      // Rough Skin 25 on the contact move, then Tackle (contact, 40 BP, STAB 1.5: 19 -> 28) on the slow one
      expect(hp(res, 'slow')).toBe(200 - 25 - 28);
    }
  });

  it('a homebrew move without the contact flag does not trigger Rough Skin', () => {
    const blast = { Blast: { id: 'blast', name: 'Blast', custom: true, type: 'normal', category: 'physical', power: 40, accuracy: 100, priority: 0, flags: ['protect'], triggers: [] } };
    const res = turn([mon('attacker', 'player', { moves_details: blast }), mon('target', 'opponent', { ability_id: 'rough-skin' })], [['attacker', 'Blast', ['target']]]);
    expect(hp(res, 'attacker')).toBe(200);
  });
});

describe('Protect family (PS data/moves.ts protect / kingsshield / silktrap ... onTryHit, sim/battle.ts checkMoveBypassesProtect)', () => {
  const shielded = (status: string) => mon('target', 'opponent', { status_conditions: [{ type: status, turns_active: 0, is_volatile: true }] });

  it('Protect blocks Tackle (protect flag) but not Play Nice, a status move without the protect flag', () => {
    const attacker = mon('attacker', 'player', { moves_details: { ...move('tackle', 'normal', 'physical', 40), ...move('play-nice', 'normal', 'status', null) } });
    const tackled = turn([attacker, shielded('Protected')], [['attacker', 'tackle', ['target']]]);
    expect(hp(tackled, 'target')).toBe(200);
    const nice = turn([attacker, shielded('Protected')], [['attacker', 'play-nice', ['target']]]);
    expect(after(nice, 'target').stat_stages.attack).toBe(-1);
  });

  it("King's Shield lets status moves through (Growl lowers Attack) and drops a contact attacker's Attack by 1", () => {
    const attacker = mon('attacker', 'player', { moves_details: { ...move('growl', 'normal', 'status', null), ...move('tackle', 'normal', 'physical', 40) } });
    const growl = turn([attacker, shielded("King's Shield Protected")], [['attacker', 'growl', ['target']]]);
    expect(after(growl, 'target').stat_stages.attack).toBe(-1);
    const tackle = turn([mon('attacker', 'player', { moves_details: move('tackle', 'normal', 'physical', 40) }), shielded("King's Shield Protected")], [['attacker', 'tackle', ['target']]]);
    expect(hp(tackle, 'target')).toBe(200);
    expect(after(tackle, 'attacker').stat_stages.attack).toBe(-1);
  });

  it("Silk Trap protects and lowers the contact ATTACKER's Speed; a non-contact move is blocked with no drop", () => {
    // Using Silk Trap gives the user the protection, not a Speed drop (PS silktrap has no boosts of its own); the
    // protection lasts this turn only (PS duration 1), so the foe's Earthquake later this turn is blocked
    const user = mon('target', 'opponent', { moves_details: move('silk-trap', 'bug', 'status', null) });
    const used = turn([user, mon('attacker', 'player', { moves_details: move('earthquake', 'ground', 'physical', 100) })],
      [['target', 'silk-trap', ['target']], ['attacker', 'earthquake', ['target']]]);
    expect(hp(used, 'target')).toBe(200);
    expect(after(used, 'target').status_conditions.map((s: any) => s.type)).not.toContain('Silk Trap Protected');
    expect(after(used, 'target').stat_stages.speed).toBe(0);

    const tackle = turn([mon('attacker', 'player', { moves_details: move('tackle', 'normal', 'physical', 40) }), shielded('Silk Trap Protected')], [['attacker', 'tackle', ['target']]]);
    expect(hp(tackle, 'target')).toBe(200);
    expect(after(tackle, 'attacker').stat_stages.speed).toBe(-1);
    const quake = turn([mon('attacker', 'player', { moves_details: move('earthquake', 'ground', 'physical', 100) }), shielded('Silk Trap Protected')], [['attacker', 'earthquake', ['target']]]);
    expect(hp(quake, 'target')).toBe(200);
    expect(after(quake, 'attacker').stat_stages.speed).toBe(0);
  });

  it('Burning Bulwark burns a contact attacker (PS burningbulwark onTryHit trySetStatus brn)', () => {
    const res = turn([mon('attacker', 'player', { moves_details: move('tackle', 'normal', 'physical', 40) }), shielded('Burning Bulwark Protected')], [['attacker', 'tackle', ['target']]]);
    expect(after(res, 'attacker').status_conditions.map((s: any) => s.type)).toContain('Burned');
  });
});

describe('Prankster (PS data/abilities.ts prankster + sim/battle-actions.ts hitStepTryImmunity)', () => {
  it('a Prankster status move fails on a Dark-type foe, but works on others', () => {
    const attacker = mon('attacker', 'player', { ability_id: 'prankster', moves_details: move('growl', 'normal', 'status', null) });
    const dark = turn([attacker, mon('target', 'opponent', { types: ['dark'] })], [['attacker', 'growl', ['target']]]);
    expect(after(dark, 'target').stat_stages.attack).toBe(0);
    const normal = turn([attacker, mon('target', 'opponent')], [['attacker', 'growl', ['target']]]);
    expect(after(normal, 'target').stat_stages.attack).toBe(-1);
  });
});
