// Kendon's Magic Missile rule for multi-hit moves (DOCS/SHOWDOWN_REFERENCE.md "Deliberate differences"): the hit
// count is decided the PS way (sim/battle-actions.ts hitStepMoveHitLoop: fixed multihit, the 35/35/15/15 roll,
// data/abilities.ts skilllink, data/items.ts loadeddice), then the attacker splits the hits over legal targets.
// Each hit has its own crit and damage roll; once-per-move effects (Life Orb, PS onAfterMoveSecondarySelf) run once.
// L50, base 100 everywhere: Atk = Def = 120, 200 max HP. Normal-type user, Normal-type targets: no STAB, neutral.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { calculateTurnPreview } from '../TurnPreviewCalculator';
import { fitHitAllocation, hitAllocationKey } from '../battleSetup';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
// Triple Dive: PS multihit 3, 30 BP. Per hit at roll r: floor(floor(22 * 30 * 120 / 120) / 50) + 2 = 15, then floor(15 * r / 100)
const tripleDive = { name: 'Triple Dive', type: 'water', category: 'physical', power: 30, accuracy: 100 };
// Bullet Seed: PS multihit [2, 5], 25 BP: floor(550 / 50) + 2 = 13 per hit at roll 100
const bulletSeed = { name: 'Bullet Seed', type: 'grass', category: 'physical', power: 25, accuracy: 100 };
// A homebrew 3-hit move (its own multi_hit_move rule, no PS entry), same numbers as Triple Dive
const hydroBarrage = { name: 'Hydro Barrage', type: 'water', category: 'physical', power: 30, accuracy: 100, custom: true, flags: ['protect'],
  triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'multi_hit_move', parameters: { min_hits: 3, max_hits: 3 } }] }] };
const moves = { 'Triple Dive': tripleDive, 'Bullet Seed': bulletSeed, 'Hydro Barrage': hydroBarrage };

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const fight = (moveName: string, targetIds: string[], hitAllocation?: Record<string, number>) =>
  ({ a: { pokemonId: 'a', type: 'FIGHT', moveName, targetIds, ...(hitAllocation ? { hitAllocation } : {}) } });
const run = (active: any[], queued: Record<string, any>, answers: Record<string, any> = {}) => {
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions: queued }, answers);
  return Object.assign((id: string) => res.updatedCombatants!.find((c: any) => c.id === id), { res });
};
const foes = (...ids: string[]) => ids.map(id => mon(id, 'opponent'));

describe('Multi-hit moves split their hits like Magic Missile (deliberate difference; count per PS hitStepMoveHitLoop)', () => {
  const splitCheck = (move: string) => {
    // x: hit 1 at roll 100 = 15, hit 2 at roll 85 = floor(12.75) = 12; y: its one hit at roll 90 = floor(13.5) = 13
    const get = run([mon('a', 'player'), ...foes('x', 'y')], fight(move, ['x', 'y'], { x: 2, y: 1 }), {
      [`damageRoll_a_with_${move.replace(/ /g, '_')}_on_x`]: 100,
      [`damageRoll_a_with_${move.replace(/ /g, '_')}_on_x_hit_1`]: 85,
      [`damageRoll_a_with_${move.replace(/ /g, '_')}_on_y`]: 90
    });
    expect(get('x').current_hp).toBe(200 - 15 - 12);
    expect(get('y').current_hp).toBe(200 - 13);
    // every hit asks its own crit and damage roll, keyed by target and hit index
    const keys = get.res.rolls!.map((r: any) => r.key);
    for (const k of ['isCrit_a_with_X_on_x', 'isCrit_a_with_X_on_x_hit_1', 'isCrit_a_with_X_on_y', 'damageRoll_a_with_X_on_x', 'damageRoll_a_with_X_on_x_hit_1', 'damageRoll_a_with_X_on_y']) {
      expect(keys).toContain(k.replace('X', move.replace(/ /g, '_')));
    }
    expect(keys).not.toContain(`damageRoll_a_with_${move.replace(/ /g, '_')}_on_y_hit_1`);
  };
  it('official: Triple Dive split 2 + 1 deals each hit\'s own damage (no 0.75 spread modifier)', () => splitCheck('Triple Dive'));
  it('homebrew: a custom 3-hit move behaves the same', () => splitCheck('Hydro Barrage'));

  it('1 + 1 + 1 over three foes (triples): 15 each at max roll', () => {
    const get = run([mon('a', 'player'), ...foes('x', 'y', 'z')], fight('Triple Dive', ['x', 'y', 'z'], { x: 1, y: 1, z: 1 }));
    expect(['x', 'y', 'z'].map(id => get(id).current_hp)).toEqual([185, 185, 185]);
  });

  it('the default puts every hit on the selected target (the base game)', () => {
    const get = run([mon('a', 'player'), ...foes('x', 'y')], fight('Triple Dive', ['x']));
    expect([get('x').current_hp, get('y').current_hp]).toEqual([155, 200]);
  });

  it('a hit allocated to a target that has already fainted fizzles (it is not redirected)', () => {
    // x at 10 HP faints to its first hit; its second hit fizzles, y still takes only its own one hit
    const get = run([mon('a', 'player'), mon('x', 'opponent', { current_hp: 10 }), mon('y', 'opponent')], fight('Triple Dive', ['x', 'y'], { x: 2, y: 1 }));
    expect(get('x').current_hp).toBe(0);
    expect(get('y').current_hp).toBe(185);
    expect(get.res.logs.some((l: string) => /fizzled/.test(l))).toBe(true);
  });

  it('Life Orb recoil (PS lifeorb.onAfterMoveSecondarySelf: maxhp / 10) is taken once per move, not per hit or target', () => {
    const get = run([mon('a', 'player', { held_item_id: 'life-orb' }), ...foes('x', 'y')], fight('Triple Dive', ['x', 'y'], { x: 2, y: 1 }));
    expect(get('a').current_hp).toBe(180);
    // each hit: 15 x 5324/4096 = floor((15 * 5324 + 2047) / 4096) = 19
    expect([get('x').current_hp, get('y').current_hp]).toEqual([200 - 38, 200 - 19]);
  });

  it('Skill Link\'s 5 hits (PS skilllink.onModifyMove: multihit[1]) are distributable, with no hit-count roll', () => {
    const get = run([mon('a', 'player', { ability_id: 'skill-link' }), ...foes('x', 'y')], fight('Bullet Seed', ['x', 'y'], { x: 3, y: 2 }));
    expect([get('x').current_hp, get('y').current_hp]).toEqual([200 - 39, 200 - 26]);
    expect(get.res.rolls!.some((r: any) => r.key.startsWith('hitCount_'))).toBe(false);
  });

  it('a rolled count below the allocation takes hits off the last target first; the DM\'s re-split wins when it sums', () => {
    const queued = fight('Bullet Seed', ['x', 'y'], { x: 3, y: 2 });
    const get = run([mon('a', 'player'), ...foes('x', 'y')], queued, { hitCount_a_Bullet_Seed: '3' });
    expect([get('x').current_hp, get('y').current_hp]).toEqual([200 - 39, 200]);
    const resplit = run([mon('a', 'player'), ...foes('x', 'y')], queued, { hitCount_a_Bullet_Seed: '3', [hitAllocationKey('a', 'Bullet Seed')]: { x: 1, y: 2 } });
    expect([resplit('x').current_hp, resplit('y').current_hp]).toEqual([200 - 13, 200 - 26]);
  });

  it('fitHitAllocation: legacy per-hit lists count, a short allocation fills the first target', () => {
    expect(fitHitAllocation(['x', 'x', 'y'], undefined, 3)).toEqual({ x: 2, y: 1 });
    expect(fitHitAllocation(['x'], undefined, 4)).toEqual({ x: 4 });
    expect(fitHitAllocation(['x', 'y'], { x: 1, y: 1 }, 5)).toEqual({ x: 4, y: 1 });
  });

  it('the turn preview shows each hit\'s damage range per target and the split', () => {
    const active = [mon('a', 'player'), ...foes('x', 'y')];
    const preview = calculateTurnPreview(active, fight('Triple Dive', ['x', 'y'], { x: 2, y: 1 }) as any, false, {}, { active_pokemon_ids: ['a', 'x', 'y'] }, active);
    const act: any = preview.previewActions.find((p: any) => p.pokemonId === 'a');
    expect(act.targetResolutions.map((r: any) => [r.targetId, r.minDamage, r.expectedDamage])).toEqual([['x', 12, 15], ['x', 12, 15], ['y', 12, 15]]);
    expect(act.multiHit).toMatchObject({ hits: 3, allocation: { x: 2, y: 1 }, candidates: [{ id: 'x', name: 'x' }, { id: 'y', name: 'y' }] });
  });
});
