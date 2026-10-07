// Wave 5: Unnerve / As One stop foes eating berries in the real turn (PS data/abilities.ts unnerve / asoneglastrier
// onFoeTryEatItem: return !this.effectState.unnerved). The official entries give block_item_effect { item_tag: berry }.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 60, max_hp: 100, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: { Slash: { name: 'Slash', type: 'normal', category: 'physical', power: 70, accuracy: 100 } }, ...extra
});
// The DM types 20 damage: 60 -> 40, below half -> Sitrus Berry would heal 25
const hitSitrus = (attackerExtra: Record<string, any>) => {
  const holder = mon('fragile', 'player', { held_item_id: 'sitrus-berry' });
  const attacker = mon('attacker', 'opponent', attackerExtra);
  const session = { field_effects: {}, queued_actions: { attacker: { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Slash', targetIds: ['fragile'] } }, active_pokemon_ids: ['fragile', 'attacker'] };
  return resolveTurn([holder, attacker], [holder, attacker], session, { expectedDamage_attacker_Slash_fragile: 20 }).updatedCombatants!.find((c: any) => c.id === 'fragile');
};

describe('Unnerve / As One (PS onFoeTryEatItem)', () => {
  it('official: a foe with Unnerve or As One stops the Sitrus Berry; without it the berry heals (40 + 25)', () => {
    expect(hitSitrus({}).current_hp).toBe(65);
    for (const ability_id of ['unnerve', 'as-one-glastrier', 'as-one-spectrier']) {
      const f = hitSitrus({ ability_id });
      expect([f.current_hp, f.held_item_id]).toEqual([40, 'sitrus-berry']);
    }
  });

  it('homebrew: an ability with only block_item_effect { item_tag: berry } does the same', () => {
    const custom = { id: 'homebrew', name: 'Dread', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'block_item_effect', parameters: { item_tag: 'berry' } }] }] };
    expect(hitSitrus({ ability_id: 'homebrew', custom_ability: custom }).current_hp).toBe(40);
  });
});
