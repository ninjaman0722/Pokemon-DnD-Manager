// PP Up / PP Max (OUTSIDE.md 3.5). Bulbapedia "PP Up": +1/5 of the move's base PP per PP Up, up to 3 PP Ups or one PP
// Max; not on Sketch or Revival Blessing. PokéAPI pp-up "Raises a move's max PP by 20%", pp-max "by 60%".
import { describe, it, expect } from 'vitest';
import { ppWithUps } from '../ppUps';
import { applyPokemonItemEffect } from '../pokemonUtils';
import { buildCombatants } from '../../engine/battleSetup';

const item = (id: string) => ({ id, name: id, quantity: 2, category: 'vitamins', effect_text: '', sprite_url: '' });
const mon = (extra: Record<string, any> = {}): any => ({ id: 'p', owner_id: 't', name: 'pikachu', species_id: 'pikachu', level: 20, current_hp: 50, max_hp: 50,
  moveset: ['thunderbolt', 'sketch'], learned_moves: [], used_items: [], friendship: 70, ...extra });

describe('ppWithUps', () => {
  it('adds floor(base/5) per PP Up, at most 3 (Thunderbolt 15 -> 18, 21, 24; 40 base PP -> 64)', () => {
    expect([1, 2, 3, 4].map(n => ppWithUps(15, n))).toEqual([18, 21, 24, 24]);
    expect(ppWithUps(40, 3)).toBe(64);
    expect(ppWithUps(5, 3)).toBe(8);
  });
});

describe('PP Up / PP Max from the bag', () => {
  it('PP Up counts one more on the chosen move, raises the stored max and current PP, and is spent', () => {
    const res = applyPokemonItemEffect(mon({ moves_details: { thunderbolt: { name: 'thunderbolt', pp: 10, max_pp: 15 } } }), { 'pp-up': item('pp-up') }, 'pp-up', item('pp-up'), 'thunderbolt');
    expect(res.pokemonUpdates?.pp_ups).toEqual({ thunderbolt: 1 });
    expect((res.pokemonUpdates as any).moves_details.thunderbolt).toMatchObject({ max_pp: 18, pp: 13 });
    expect(res.inventoryUpdates?.['pp-up'].quantity).toBe(1);
  });
  it('PP Max goes straight to 3; a fourth PP Up, Sketch, or no move chosen has no effect and the item is kept', () => {
    expect(applyPokemonItemEffect(mon(), { 'pp-max': item('pp-max') }, 'pp-max', item('pp-max'), 'thunderbolt').pokemonUpdates?.pp_ups).toEqual({ thunderbolt: 3 });
    expect(applyPokemonItemEffect(mon({ pp_ups: { thunderbolt: 3 } }), { 'pp-up': item('pp-up') }, 'pp-up', item('pp-up'), 'thunderbolt').inventoryUpdates).toBeUndefined();
    expect(applyPokemonItemEffect(mon(), { 'pp-up': item('pp-up') }, 'pp-up', item('pp-up'), 'sketch').inventoryUpdates).toBeUndefined();
    expect(applyPokemonItemEffect(mon(), { 'pp-up': item('pp-up') }, 'pp-up', item('pp-up')).inventoryUpdates).toBeUndefined();
  });
  it('the battle starts with the raised max PP', () => {
    const [c] = buildCombatants({ playerTeamIds: ['p'] }, [mon({ pp_ups: { thunderbolt: 2 } })], [], [], { thunderbolt: { name: 'thunderbolt', pp: 15, max_pp: 15 } });
    expect(c.moves_details!.thunderbolt).toMatchObject({ max_pp: 21, pp: 21 });
  });
});
