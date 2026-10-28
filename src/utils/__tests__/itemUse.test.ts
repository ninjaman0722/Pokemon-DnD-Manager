// The bag's TM learnset and ban checks (OUTSIDE.md 3.2, 3.7)
import { describe, it, expect, vi } from 'vitest';
import { giveItemBlocked, itemUseGuards } from '../itemUse';
import { applyPokemonItemEffect } from '../pokemonUtils';
import { evolutionCosts } from '../evolutionRules';

vi.mock('../pokeApi/pokemon', () => ({
  fetchPokemonLearnset: vi.fn(async () => ({ levelUp: [{ level: 1, name: 'thunder-shock' }], machine: ['thunderbolt'], egg: [], tutor: [] })),
}));
vi.mock('../pokeApi/evolution', () => ({
  fetchEvolutionOptions: vi.fn(async () => [{ species: 'raichu', species_id: 'raichu', conditions: [[{ type: 'trigger', value: 'use-item' }, { type: 'item', value: 'thunder-stone' }]] }]),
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

describe('evolution items are used up only when the Pokémon evolves (OUTSIDE.md 4.5; Bulbapedia "Methods of Evolution")', () => {
  const pika: any = { id: 'p', name: 'pikachu', species_id: 'pikachu', level: 20, current_hp: 50, max_hp: 50, moveset: [], learned_moves: [], used_items: [] };
  const stone = (id: string) => ({ id, name: id, quantity: 1, category: 'evolution', effect_text: '', sprite_url: '' });
  it("a stone that can't evolve it has no effect and is kept (Moon Stone on Pikachu)", async () => {
    const g = await itemUseGuards(pika, stone('moon-stone'), {});
    const res = applyPokemonItemEffect(pika, { 'moon-stone': stone('moon-stone') }, 'moon-stone', stone('moon-stone'), undefined, g);
    expect(res.error?.title).toBe('No Effect');
    expect(res.inventoryUpdates).toBeUndefined();
    expect(res.pokemonUpdates).toBeUndefined();
  });
  it("a stone that can evolve it stays in the bag: it is used from the Evolve wizard, so a cancelled evolution keeps it", async () => {
    const g = await itemUseGuards(pika, stone('thunder-stone'), {});
    const res = applyPokemonItemEffect(pika, { 'thunder-stone': stone('thunder-stone') }, 'thunder-stone', stone('thunder-stone'), undefined, g);
    expect(res.error?.title).toBe('Evolve from the summary');
    expect(res.inventoryUpdates).toBeUndefined();
    expect(res.pokemonUpdates).toBeUndefined();
  });
});

describe('evolutionCosts', () => {
  it("uses up the path's item from the bag (or an old used_items record) and a needed held item, nothing else", () => {
    const ctx: any = { pokemon: { used_items: [], held_item_id: 'razor-fang' }, bag: ['thunder-stone', 'razor-fang'] };
    expect(evolutionCosts([{ type: 'item', value: 'thunder stone' }], ctx)).toEqual({ consumedItems: { 'thunder-stone': 1 }, updates: {} });
    expect(evolutionCosts([{ type: 'held_item', value: 'razor-fang' }, { type: 'time_of_day', value: 'night' }], ctx)).toEqual({ consumedItems: {}, updates: { held_item_id: null } });
    expect(evolutionCosts([{ type: 'item', value: 'moon-stone' }], { pokemon: { used_items: ['moon-stone', 'x'] } } as any).updates).toEqual({ used_items: ['x'] });
    expect(evolutionCosts([{ type: 'min_level', value: 20 }], ctx)).toEqual({ consumedItems: {}, updates: {} });
  });
});
