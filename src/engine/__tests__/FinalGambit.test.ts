// Wave 4: Final Gambit and the selfdestruct 'ifHit' moves (PS data/moves.ts finalgambit damageCallback
// `const damage = pokemon.hp; pokemon.faint(); return damage;` + selfdestruct: "ifHit"; memento / healingwish /
// lunardance selfdestruct: "ifHit"; sim/battle-actions.ts spreadMoveHit faints the user only when the move hit;
// data/abilities.ts damp blocks only explosion, selfdestruct, mistyexplosion, mindblown).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['bug'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], moves_details: {}, ...extra
});
const finalGambit = { name: 'Final Gambit', type: 'fighting', category: 'special', base_power: 0, accuracy: 100 };
const memento = { name: 'Memento', type: 'dark', category: 'status', base_power: 0, accuracy: 100 };
const turn = (a: any, t: any, move: any, hits = true) => {
  a.moves_details = { [move.name]: move };
  const session: any = { queued_actions: { [a.id]: { pokemonId: a.id, type: 'FIGHT', moveName: move.name, targetIds: [t.id] } }, active_pokemon_ids: [a.id, t.id], field_effects: {} };
  const res = resolveTurn([a, t], [a, t], session, { [`willHit_${a.id}_with_${move.name.replace(/ /g, '_')}_on_${t.id}`]: hits });
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { user: get(a.id), target: get(t.id) };
};

describe('Final Gambit (PS data/moves.ts finalgambit)', () => {
  it("official: deals the user's current HP (37) to the target, then the user faints", () => {
    const { user, target } = turn(mon('a', 'player', { current_hp: 37 }), mon('t', 'opponent'), finalGambit);
    expect(target.current_hp).toBe(200 - 37);
    expect(user.current_hp).toBe(0);
  });

  it("official: on a miss the user doesn't faint (selfdestruct 'ifHit')", () => {
    const { user, target } = turn(mon('a', 'player', { current_hp: 37 }), mon('t', 'opponent'), finalGambit, false);
    expect(target.current_hp).toBe(200);
    expect(user.current_hp).toBe(37);
  });

  it('official: a Ghost-type target is immune, so the user stays in', () => {
    const { user, target } = turn(mon('a', 'player', { current_hp: 37 }), mon('t', 'opponent', { types: ['ghost'] }), finalGambit);
    expect([user.current_hp, target.current_hp]).toEqual([37, 200]);
  });

  it("official: Damp doesn't stop it (damp lists only Explosion, Self-Destruct, Misty Explosion, Mind Blown)", () => {
    const { user, target } = turn(mon('a', 'player', { current_hp: 37 }), mon('t', 'opponent', { ability_id: 'damp' }), finalGambit);
    expect([user.current_hp, target.current_hp]).toEqual([0, 163]);
  });

  it('homebrew: a custom move with fixed_damage_move user_hp + self_destruct_move ifHit behaves the same', () => {
    const custom = {
      name: 'Last Stand', type: 'normal', category: 'physical', base_power: 0, accuracy: 100, custom: true, triggers: [
        { event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'fixed_damage_move', parameters: { damage_type: 'user_hp' } }] },
        { event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'self_destruct_move', parameters: { when: 'ifHit' } }] }
      ]
    };
    const hit = turn(mon('a', 'player', { current_hp: 37 }), mon('t', 'opponent'), custom);
    expect([hit.user.current_hp, hit.target.current_hp]).toEqual([0, 163]);
    const miss = turn(mon('a', 'player', { current_hp: 37 }), mon('t', 'opponent'), custom, false);
    expect([miss.user.current_hp, miss.target.current_hp]).toEqual([37, 200]);
  });
});

describe("Memento (PS data/moves.ts memento selfdestruct 'ifHit')", () => {
  it('official: the user faints only when it hits; the target loses 2 Atk and 2 SpA', () => {
    const hit = turn(mon('a', 'player'), mon('t', 'opponent'), memento);
    expect(hit.user.current_hp).toBe(0);
    expect(hit.target.stat_stages.attack).toBe(-2);
    const miss = turn(mon('a', 'player'), mon('t', 'opponent'), memento, false);
    expect(miss.user.current_hp).toBe(200);
  });
});
