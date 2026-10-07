// Wave 5: Klutz and Embargo switch off the holder's own item (PS sim/pokemon.ts ignoringItem; data/abilities.ts klutz,
// data/moves.ts embargo). L50, base 100 everywhere: Speed 120.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { getEffectiveSpeed } from '../turnOrder';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  Embargo: { name: 'Embargo', type: 'dark', category: 'status', power: 0, accuracy: 100 }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['fire'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const turn = (active: any[], plan: Record<string, [string, string]>) => {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions }, {});
  return (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
};

describe('Klutz (PS ignoringItem: hasAbility klutz && !item.ignoreKlutz)', () => {
  it('Choice Scarf does nothing; Macho Brace still halves Speed (ignoreKlutz)', () => {
    expect(getEffectiveSpeed(mon('a', 'player', { held_item_id: 'choice-scarf' }))).toBe(180);
    expect(getEffectiveSpeed(mon('a', 'player', { held_item_id: 'choice-scarf', ability_id: 'klutz' }))).toBe(120);
    expect(getEffectiveSpeed(mon('a', 'player', { held_item_id: 'macho-brace', ability_id: 'klutz' }))).toBe(60);
  });

  // Tackle on a non-STAB foe: floor(22 * 40 / 50) + 2 = 19 (Life Orb would make it modify(19, 5324/4096) = 24, recoil 20)
  it('Life Orb gives no boost and no recoil', () => {
    const get = turn([mon('a', 'player', { held_item_id: 'life-orb', ability_id: 'klutz' }), mon('t', 'opponent')], { a: ['Tackle', 't'] });
    expect(get('t').current_hp).toBe(181);
    expect(get('a').current_hp).toBe(200);
  });

  it('Gastro Acid on the Klutz holder gives the item back', () => {
    expect(getEffectiveSpeed(mon('a', 'player', { held_item_id: 'choice-scarf', ability_id: 'klutz', status_conditions: [{ type: 'gastro-acid' }] }))).toBe(180);
  });

  it('homebrew: an ability with suppress_own_item', () => {
    const custom_ability = { id: 'hb', name: 'Butterfingers', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'suppress_own_item', parameters: {} }] }] };
    expect(getEffectiveSpeed(mon('a', 'player', { held_item_id: 'choice-scarf', ability_id: 'hb', custom_ability }))).toBe(120);
  });
});

describe('Embargo (PS moves.ts embargo: volatile, 5 turns)', () => {
  it('the target gets embargo for 5 turns and its Leftovers stop healing', () => {
    // Leftovers: 200 / 16 = 12; the hurt target stays at 100
    const get = turn([mon('a', 'player'), mon('t', 'opponent', { held_item_id: 'leftovers', current_hp: 100 })], { a: ['Embargo', 't'] });
    const embargo = get('t').status_conditions.find((s: any) => s.type === 'embargo');
    expect(embargo).toBeTruthy();
    expect(get('t').current_hp).toBe(100);
    expect(turn([mon('a', 'player'), mon('t', 'opponent', { held_item_id: 'leftovers', current_hp: 100 })], {})('t').current_hp).toBe(112);
  });

  it('suppresses even Klutz-proof items (Macho Brace)', () => {
    expect(getEffectiveSpeed(mon('a', 'player', { held_item_id: 'macho-brace', status_conditions: [{ type: 'embargo', turns_left: 5 }] }))).toBe(120);
  });
});
