import { describe, it, expect } from 'vitest';
import { movePokemonSlot, pokemonAt } from '../movePokemonSlot';

const trainer = () => ({
  active_party: ['a', 'b'],
  pc_boxes: [{ boxID: 'b1', boxName: 'Box 1', pokemon: ['c', null, null] }],
}) as any;

describe('movePokemonSlot', () => {
  it('swaps a party Pokémon with a boxed one', () => {
    const t = trainer();
    const u = movePokemonSlot(t, { type: 'ROSTER', index: 0 }, { type: 'BOX', index: 0, boxId: 'b1' })!;
    expect(u.active_party).toEqual(['c', 'b']);
    expect(u.pc_boxes[0].pokemon).toEqual(['a', null, null]);
    expect(t.pc_boxes[0].pokemon[0]).toBe('c'); // input untouched
  });

  it('moves into an empty box slot and compacts the party', () => {
    const u = movePokemonSlot(trainer(), { type: 'ROSTER', index: 0 }, { type: 'BOX', index: 2, boxId: 'b1' })!;
    expect(u.active_party).toEqual(['b']);
    expect(u.pc_boxes[0].pokemon).toEqual(['c', null, 'a']);
  });

  it('refuses a seventh party member', () => {
    const t = { active_party: ['1', '2', '3', '4', '5', '6', '7'], pc_boxes: [] } as any;
    expect(movePokemonSlot(t, { type: 'ROSTER', index: 0 }, { type: 'ROSTER', index: 1 })).toBeNull();
  });

  it('reads slots', () => {
    expect(pokemonAt(trainer(), { type: 'BOX', index: 0, boxId: 'b1' })).toBe('c');
    expect(pokemonAt(trainer(), { type: 'ROSTER', index: 5 })).toBeNull();
  });
});
