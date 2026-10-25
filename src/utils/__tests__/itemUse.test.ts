// The bag's TM learnset and ban checks (OUTSIDE.md 3.2, 3.7)
import { describe, it, expect, vi } from 'vitest';
import { giveItemBlocked, itemUseGuards } from '../itemUse';

vi.mock('../pokeApi/pokemon', () => ({
  fetchPokemonLearnset: vi.fn(async () => ({ levelUp: [{ level: 1, name: 'thunder-shock' }], machine: ['thunderbolt'], egg: [], tutor: [] })),
}));

const pikachu: any = { species_id: 'pikachu' };
const blacklist = { moves: { thunderbolt: { teamBlocked: true, wildBlocked: false } }, items: { leftovers: { teamBlocked: true, wildBlocked: false } } };

describe('itemUseGuards', () => {
  it("a TM checks the species' machine learnset (Pikachu: Thunderbolt yes, Surf no)", async () => {
    const g = await itemUseGuards(pikachu, { category: 'machines' }, {});
    expect(g.canLearn!('thunderbolt')).toBe(true);
    expect(g.canLearn!('surf')).toBe(false);
  });
  it('team bans: moves and items', async () => {
    const g = await itemUseGuards(pikachu, { category: 'healing' }, blacklist);
    expect(g.canLearn).toBeUndefined();
    expect(g.isBanned!('moves', 'thunderbolt')).toBe(true);
    expect(g.isBanned!('items', 'potion')).toBe(false);
    expect(giveItemBlocked('leftovers', blacklist)).toMatch(/banned/);
    expect(giveItemBlocked('potion', blacklist)).toBeNull();
  });
});
