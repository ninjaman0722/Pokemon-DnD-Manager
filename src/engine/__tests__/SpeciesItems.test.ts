// Wave 5 (items): species items match the species and its forms (PS baseSpecies) and the type pairs per species.
// L50, stats 120, 40 BP, no STAB: 19 base; the 4915/4096 base-power boost: modify(40) = trunc((40 * 4915 + 2047) / 4096)
// = 48 -> int(int(22 * 48) / 50) + 2 = 23. Thick Club: Atk x2 = 240 -> int(int(22 * 40 * 240 / 120) / 50) + 2 = 37.
import { describe, it, expect } from 'vitest';
import { calculateBaseRawDamage } from '../DamageCalculator';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mon = (species: string, item: string, extra: Record<string, any> = {}): any => ({
  id: species, name: species, species_id: species, side: 'player', level: 50, types: ['bug'], current_hp: 200, max_hp: 200,
  ability_id: 'none', held_item_id: item, base_stats: stats, stat_stages: {}, status_conditions: [], ...extra
});
const foe = mon('foe', '', { side: 'opponent' });
const hit = (a: any, type: string, category = 'special') => calculateBaseRawDamage(a, foe, { name: 'Test', type, category, power: 40 }, 1, 1, 'clear', false, { battleEngine: { combatants: [a, foe] } });

describe('species-locked items (PS data/items.ts)', () => {
  it('Adamant Orb boosts only Dialga (and Dialga-Origin), on Steel and Dragon moves (adamantorb baseSpecies.num 483)', () => {
    expect([hit(mon('dialga', 'adamant-orb'), 'steel'), hit(mon('dialga', 'adamant-orb'), 'dragon'), hit(mon('dialga-origin', 'adamant-orb'), 'dragon')]).toEqual([23, 23, 23]);
    expect([hit(mon('garchomp', 'adamant-orb'), 'dragon'), hit(mon('dialga', 'adamant-orb'), 'water')]).toEqual([19, 19]);
  });

  it('Lustrous Orb: Palkia only, Water and Dragon', () => {
    expect([hit(mon('palkia', 'lustrous-orb'), 'water'), hit(mon('palkia', 'lustrous-orb'), 'dragon'), hit(mon('dragonite', 'lustrous-orb'), 'dragon')]).toEqual([23, 23, 19]);
  });

  it('Soul Dew: both Latios and Latias get both Psychic and Dragon (souldew)', () => {
    for (const s of ['latios', 'latias']) for (const t of ['psychic', 'dragon']) expect(hit(mon(s, 'soul-dew'), t)).toBe(23);
    expect(hit(mon('alakazam', 'soul-dew'), 'psychic')).toBe(19);
  });

  it("Thick Club doubles Alolan Marowak's Attack too (thickclub baseSpecies.baseSpecies === 'Marowak')", () => {
    expect([hit(mon('marowak-alola', 'thick-club'), 'normal', 'physical'), hit(mon('marowak', 'thick-club'), 'normal', 'physical'), hit(mon('snorlax', 'thick-club'), 'normal', 'physical')]).toEqual([37, 37, 19]);
  });

  it('homebrew: an item with check_species include_forms matches the forms; without it, only the exact species', () => {
    const rule = (forms: boolean) => ({ id: 'hb', name: 'Bone', triggers: [{ event: { id: 'passive' }, conditions: [{ id: 'check_species', parameters: { target: 'self', operator: 'Equal To', species_id: 'marowak', include_forms: forms } }], actions: [{ id: 'multiply_stat', parameters: { stat: 'Attack', multiplier: 2 } }] }] });
    expect(hit(mon('marowak-alola', 'hb', { custom_held_item: rule(true) }), 'normal', 'physical')).toBe(37);
    expect(hit(mon('marowak-alola', 'hb', { custom_held_item: rule(false) }), 'normal', 'physical')).toBe(19);
  });
});
