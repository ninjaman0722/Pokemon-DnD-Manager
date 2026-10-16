import { describe, it, expect } from 'vitest';
import { showdownMoveRules, mergeMoveRules } from '../ShowdownMoveRules';
import { toPsId, getPsMove, withShowdownData } from '../psMoves';
import { MoveMechanics } from '../data/MoveMechanics';

// Official move effects come from PS data/moves.ts (via src/engine/data/psMoves.json), read the way
// sim/battle-actions.ts does: primary effects and `secondaries` per hit, `self` / `selfBoost` / `recoil` once per move.
const actions = (id: string, event: string) =>
  showdownMoveRules({ id }).find(r => r.event.id === event)?.actions || [];

describe('ShowdownMoveRules (PS data/moves.ts -> rules)', () => {
  it('maps our ids to PS ids (PS toID) and finds the move', () => {
    expect(toPsId('close-combat')).toBe('closecombat');
    expect(toPsId("King's Shield")).toBe('kingsshield');
    expect(toPsId('u-turn')).toBe('uturn');
    expect(getPsMove('Quick Attack')?.priority).toBe(1);
    expect(getPsMove({ id: 'tackle', custom: true })).toBeUndefined();
  });

  it('withShowdownData lays PS priority, flags and crit ratio over an official move, not a homebrew one', () => {
    const qa = withShowdownData({ id: 'quick-attack', name: 'quick attack', power: 40 });
    expect(qa.priority).toBe(1);
    expect(qa.flags).toContain('contact');
    expect(qa.power).toBe(40);
    expect(withShowdownData({ id: 'stone-edge' }).critRatio).toBe(2);
    const homebrew = { id: 'quick-attack', custom: true, priority: 0, flags: [] };
    expect(withShowdownData(homebrew)).toBe(homebrew);
  });

  it("data source rule: an official move's loaded (PokéAPI) priority wins over PS's; PS's fills a move without one", () => {
    expect(withShowdownData({ id: 'quick-attack', name: 'quick attack', priority: 2 }).priority).toBe(2);
    expect(withShowdownData({ id: 'quick-attack', name: 'quick attack', priority: 0 }).priority).toBe(0);
    expect(withShowdownData({ id: 'quick-attack', name: 'quick attack' }).priority).toBe(1);
  });

  it('no PS data (homebrew or unknown move): no rules', () => {
    expect(showdownMoveRules({})).toEqual([]);
    expect(showdownMoveRules({ id: 'not-a-move' })).toEqual([]);
  });

  it('PS closecombat `self: { boosts: { def: -1, spd: -1 } }`: the user, once per move, not a secondary', () => {
    expect(actions('close-combat', 'on_attack_hit')).toEqual([]);
    expect(actions('close-combat', 'on_after_move')).toEqual([
      { id: 'modify_stat', parameters: { target: 'self', stat: 'Defense', stages: -1, chance: 100, is_secondary: false } },
      { id: 'modify_stat', parameters: { target: 'self', stat: 'Special Defense', stages: -1, chance: 100, is_secondary: false } }
    ]);
  });

  it('PS rapidspin `secondary: { chance: 100, self: { boosts: { spe: 1 } } }`: the user, per hit, a secondary (Sheer Force removes it)', () => {
    expect(actions('rapid-spin', 'on_attack_hit')).toEqual([
      { id: 'modify_stat', parameters: { target: 'self', stat: 'Speed', stages: 1, chance: 100, is_secondary: true, secondary_index: 0 } }
    ]);
  });

  it('PS firefang `secondaries`: 10% burn and 10% flinch on the target, each its own roll (secondary_index)', () => {
    expect(actions('fire-fang', 'on_attack_hit')).toEqual([
      { id: 'apply_status', parameters: { target: 'target', status_name: 'Burned', chance: 10, is_secondary: true, secondary_index: 0 } },
      { id: 'apply_status', parameters: { target: 'target', status_name: 'Flinched', chance: 10, is_secondary: true, secondary_index: 1 } }
    ]);
  });

  it('PS toxic `status: "tox"` badly poisons; PS swordsdance `boosts` on the user (target "self")', () => {
    expect(actions('toxic', 'on_attack_hit')).toEqual([
      { id: 'apply_status', parameters: { target: 'target', status_name: 'Badly Poisoned', chance: 100, is_secondary: false } }
    ]);
    expect(actions('swords-dance', 'on_attack_hit')).toEqual([
      { id: 'modify_stat', parameters: { target: 'self', stat: 'Attack', stages: 2, chance: 100, is_secondary: false } }
    ]);
  });

  it('PS recover `heal: [1, 2]`; PS gigadrain `drain: [1, 2]` per hit; PS bravebird `recoil: [33, 100]` once on the total', () => {
    expect(actions('recover', 'on_attack_hit')).toEqual([
      { id: 'restore_hp', parameters: { target: 'self', heal_type: 'Percent Max HP', amount: '50', rounding: 'Round' } }
    ]);
    expect(actions('giga-drain', 'on_attack_hit')).toEqual([
      { id: 'restore_hp', parameters: { target: 'self', heal_type: 'Percent Damage Dealt', amount: '50' } }
    ]);
    expect(actions('brave-bird', 'on_after_move')).toEqual([
      { id: 'deal_damage', parameters: { target: 'self', damage_type: 'Percent Damage Dealt', amount: '33', source: 'recoil' } }
    ]);
  });

  it('PS scaleshot `selfBoost: { boosts: { def: -1, spe: 1 } }`: once after the last hit', () => {
    expect(actions('scale-shot', 'on_attack_hit')).toEqual([]);
    expect(actions('scale-shot', 'on_after_move').map(a => [a.parameters.stat, a.parameters.stages])).toEqual([['Defense', -1], ['Speed', 1]]);
  });

  it('merging with MoveMechanics keeps engine-only rules and drops repeats of PS effects (Scale Shot +1 Spe per hit, Silk Trap)', () => {
    const scaleShot = mergeMoveRules(showdownMoveRules({ id: 'scale-shot' }), MoveMechanics['scale-shot']);
    const speedRaises = scaleShot.flatMap(r => r.actions).filter(a => a.id === 'modify_stat' && /speed/i.test(a.parameters.stat));
    expect(speedRaises).toHaveLength(1);
    // PS silktrap has only `volatileStatus: 'silktrap'`: the MoveMechanics protection status is what runs
    const silkTrap = mergeMoveRules(showdownMoveRules({ id: 'silk-trap' }), MoveMechanics['silk-trap']);
    expect(silkTrap.flatMap(r => r.actions).map(a => a.parameters?.status_name)).toContain('Silk Trap Protected');
    expect(silkTrap.flatMap(r => r.actions).some(a => a.id === 'modify_stat')).toBe(false);
  });
});
