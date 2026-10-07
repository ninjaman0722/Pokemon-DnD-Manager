// Wave 4: Sturdy and Focus Sash (PS data/abilities.ts sturdy.onTryHit / onDamage priority -30; data/items.ts
// focussash.onDamage priority -40). L50, every base stat 100; Tackle does 19 (int(int(22 * 40) / 50) + 2) at Atk = Def.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['bug'], current_hp: 10, max_hp: 10, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], moves_details: {}, ...extra
});
const tackle = { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40, accuracy: 100, flags: ['contact'] };
const fissure = { name: 'Fissure', type: 'ground', category: 'physical', base_power: 0, accuracy: 30 };
const turn = (attacker: any, target: any, move: any) => {
  attacker.moves_details = { [move.name]: move };
  const session: any = { queued_actions: { [attacker.id]: { pokemonId: attacker.id, type: 'FIGHT', moveName: move.name, targetIds: [target.id] } }, active_pokemon_ids: [attacker.id, target.id], field_effects: {} };
  const overrides = { [`willHit_${attacker.id}_with_${move.name.replace(/ /g, '_')}_on_${target.id}`]: true };
  const res = resolveTurn([attacker, target], [attacker, target], session, overrides);
  return res.updatedCombatants!.find((c: any) => c.id === target.id);
};
const homebrew = (...triggers: any[]) => ({ id: 'homebrew', name: 'Homebrew Sturdy', triggers });

describe('Sturdy (PS data/abilities.ts sturdy)', () => {
  it('official: survives a lethal hit at 1 HP only from full HP (onDamage: target.hp === target.maxhp)', () => {
    expect(turn(mon('a', 'player'), mon('t', 'opponent', { ability_id: 'sturdy' }), tackle).current_hp).toBe(1);
    expect(turn(mon('a', 'player'), mon('t', 'opponent', { ability_id: 'sturdy', current_hp: 9 }), tackle).current_hp).toBe(0);
  });

  it('official: one-hit KO moves fail against it (onTryHit move.ohko), unless the attacker has Mold Breaker', () => {
    expect(turn(mon('a', 'player'), mon('t', 'opponent', { ability_id: 'sturdy' }), fissure).current_hp).toBe(10);
    expect(turn(mon('a', 'player', { ability_id: 'mold-breaker' }), mon('t', 'opponent', { ability_id: 'sturdy' }), fissure).current_hp).toBe(0);
  });

  it('official: with Focus Sash too, Sturdy holds first and the Sash is kept (priority -30 before -40)', () => {
    const t = turn(mon('a', 'player'), mon('t', 'opponent', { ability_id: 'sturdy', held_item_id: 'focus-sash' }), tackle);
    expect(t.current_hp).toBe(1);
    expect(t.held_item_id).toBe('focus-sash');
  });

  it('homebrew: survive_fatal_hit gated on full HP plus ohko_immunity behaves the same', () => {
    const custom = homebrew(
      { event: { id: 'passive' }, conditions: [{ id: 'check_hp_percent', parameters: { target: 'self', operator: 'Equal To', threshold: 100 } }], actions: [{ id: 'survive_fatal_hit', parameters: {} }] },
      { event: { id: 'passive' }, conditions: [], actions: [{ id: 'ohko_immunity', parameters: {} }] }
    );
    const t = (hp: number) => mon('t', 'opponent', { ability_id: 'homebrew', custom_ability: custom, current_hp: hp });
    expect(turn(mon('a', 'player'), t(10), tackle).current_hp).toBe(1);
    expect(turn(mon('a', 'player'), t(9), tackle).current_hp).toBe(0);
    expect(turn(mon('a', 'player'), t(10), fissure).current_hp).toBe(10);
  });
});

describe('Focus Sash (PS data/items.ts focussash)', () => {
  it('official: survives at 1 HP from full HP and is used up; not below full HP', () => {
    const t = turn(mon('a', 'player'), mon('t', 'opponent', { held_item_id: 'focus-sash' }), tackle);
    expect(t.current_hp).toBe(1);
    expect(t.held_item_id).toBeNull();
    expect(turn(mon('a', 'player'), mon('t', 'opponent', { held_item_id: 'focus-sash', current_hp: 9 }), tackle).current_hp).toBe(0);
  });

  it("official: Mold Breaker doesn't stop it (an item), even when the holder's ability is breakable", () => {
    const t = turn(mon('a', 'player', { ability_id: 'mold-breaker' }), mon('t', 'opponent', { ability_id: 'levitate', held_item_id: 'focus-sash' }), tackle);
    expect(t.current_hp).toBe(1);
  });
});
