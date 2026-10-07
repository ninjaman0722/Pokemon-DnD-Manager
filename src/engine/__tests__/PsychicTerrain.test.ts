// Wave 3 (g): Psychic Terrain stops priority moves aimed at grounded foes (PS data/moves.ts psychicterrain.condition.onTryHit).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { TerrainMechanics } from '../data/fields';

const move = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'physical', power: 40, accuracy: 100, ...extra });
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: { 'Quick Attack': move('Quick Attack'), Tackle: move('Tackle'), 'Thunder Wave': move('Thunder Wave', { type: 'electric', category: 'status', power: 0, accuracy: 90 }) },
  ...extra
});
const turn = (user: any, foe: any, moveName: string, terrain = 'Psychic') => {
  const session = { queued_actions: { user: { pokemonId: 'user', type: 'FIGHT', moveName, targetIds: ['foe'] } }, active_pokemon_ids: ['user', 'foe'], field_effects: { terrain } };
  const res = resolveTurn([user, foe], [user, foe], session, { [`willHit_user_with_${moveName.replace(/ /g, '_')}_on_foe`]: true });
  return { res, foe: res.updatedCombatants!.find(c => c.id === 'foe') };
};

describe('Psychic Terrain priority block (PS psychicterrain.condition.onTryHit)', () => {
  it('Quick Attack (+1) fails against a grounded foe', () => {
    const { res, foe } = turn(mon('user', 'player'), mon('foe', 'opponent'), 'Quick Attack');
    expect(res.logs.some(l => l.includes('protected by the Psychic Terrain'))).toBe(true);
    expect(foe.current_hp).toBe(200);
  });

  it('a Flying (not grounded) foe is hit, and so is a grounded foe by a priority-0 move', () => {
    expect(turn(mon('user', 'player'), mon('foe', 'opponent', { types: ['flying'] }), 'Quick Attack').foe.current_hp).toBeLessThan(200);
    expect(turn(mon('user', 'player'), mon('foe', 'opponent'), 'Tackle').foe.current_hp).toBeLessThan(200);
  });

  it('a Prankster status move counts as priority +1 (effect.priority after onModifyPriority)', () => {
    const { foe } = turn(mon('user', 'player', { ability_id: 'prankster' }), mon('foe', 'opponent'), 'Thunder Wave');
    expect(foe.status_conditions).toEqual([]);
  });

  it('without the terrain the priority move lands', () => {
    expect(turn(mon('user', 'player'), mon('foe', 'opponent'), 'Quick Attack', 'None').foe.current_hp).toBeLessThan(200);
  });

  it('homebrew: a custom terrain with the same priority_immunity passive blocks the same way', () => {
    TerrainMechanics['mind field'] = [{ event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_grounded', parameters: { target: 'self' } }],
      actions: [{ id: 'priority_immunity', parameters: {} }] }];
    try {
      expect(turn(mon('user', 'player'), mon('foe', 'opponent'), 'Quick Attack', 'Mind Field').foe.current_hp).toBe(200);
    } finally {
      delete TerrainMechanics['mind field'];
    }
  });
});
