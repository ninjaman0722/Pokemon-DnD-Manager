// Friendship changes (OUTSIDE.md 7.2) from Bulbapedia "Friendship", Gen IX (Scarlet and Violet) "Modification" table:
// bands 0-99 / 100-159 / 160+. Level up +3/+2/0, vitamin (incl. Rare Candy) +4/+2/0, other EV items +2/+1/0,
// friendship Berries +10/+5/+1, Energy Powder / Heal Powder / Energy Root / Revival Herb -5/-5/-10, fainting -1.
import { describe, it, expect } from 'vitest';
import { friendshipAfter } from '../friendship';
import { levelUpTo } from '../levelUp';
import { applyPokemonItemEffect, calcHp } from '../pokemonUtils';
import { turnUpdates } from '../../engine/battleSetup';

const mon = (friendship: number): any => ({ id: 'p', name: 'pikachu', species_id: 'pikachu', level: 9, base_stats: { hp: 35 }, max_hp: calcHp(35, 9),
  current_hp: calcHp(35, 9), moveset: ['thunder-shock'], learned_moves: ['thunder-shock'], used_items: [], friendship, owner_id: 't1' });
const bagItem = (id: string, category = 'vitamins') => ({ id, name: id, quantity: 2, category, effect_text: '', sprite_url: '' });

describe('friendshipAfter (Gen IX table)', () => {
  it('uses the band of the current friendship and stays within 0-255', () => {
    expect([friendshipAfter(70, 'level-up'), friendshipAfter(120, 'level-up'), friendshipAfter(160, 'level-up')]).toEqual([73, 122, 160]);
    expect([friendshipAfter(99, 'vitamin'), friendshipAfter(100, 'vitamin'), friendshipAfter(200, 'vitamin')]).toEqual([103, 102, 200]);
    expect([friendshipAfter(50, 'friendship-berry'), friendshipAfter(150, 'friendship-berry'), friendshipAfter(255, 'friendship-berry')]).toEqual([60, 155, 255]);
    expect([friendshipAfter(3, 'herbal-medicine'), friendshipAfter(170, 'herbal-medicine'), friendshipAfter(0, 'faint')]).toEqual([0, 160, 0]);
  });
});

describe('friendship events the app has', () => {
  it('levelling up raises it once per level gained', () => {
    expect(levelUpTo(mon(70), 11)!.updates.friendship).toBe(70 + 3 + 3);
  });
  it('Rare Candy counts as a vitamin (+4 below 100), not a vitamin plus a level-up', () => {
    const candy = bagItem('rare-candy');
    expect(applyPokemonItemEffect(mon(70), { 'rare-candy': candy }, 'rare-candy', candy).pokemonUpdates?.friendship).toBe(74);
  });
  it('a vitamin raises friendship and is spent; at 160+ it has no effect and is kept (EVs are not tracked)', () => {
    const hpUp = bagItem('hp-up');
    const res = applyPokemonItemEffect(mon(70), { 'hp-up': hpUp }, 'hp-up', hpUp);
    expect(res.pokemonUpdates).toEqual({ friendship: 74 });
    expect(res.inventoryUpdates?.['hp-up'].quantity).toBe(1);
    expect(applyPokemonItemEffect(mon(160), { 'hp-up': hpUp }, 'hp-up', hpUp).inventoryUpdates).toBeUndefined();
  });
  it('a friendship Berry still raises it past 160 (+1), up to 255', () => {
    const pomeg = bagItem('pomeg-berry', 'effort-drop');
    expect(applyPokemonItemEffect(mon(200), { 'pomeg-berry': pomeg }, 'pomeg-berry', pomeg).pokemonUpdates).toEqual({ friendship: 201 });
    expect(applyPokemonItemEffect(mon(255), { 'pomeg-berry': pomeg }, 'pomeg-berry', pomeg).error?.title).toBe('No Effect');
  });
  it('Energy Root heals and lowers friendship', () => {
    const root = bagItem('energy-root', 'healing');
    const res = applyPokemonItemEffect({ ...mon(120), current_hp: 1 }, { 'energy-root': root }, 'energy-root', root);
    expect(res.pokemonUpdates?.current_hp).toBeGreaterThan(1);
    expect(res.pokemonUpdates?.friendship).toBe(115);
  });
  it("fainting in battle lowers a trainer's Pokémon's friendship by 1 (wild ones have none to keep)", () => {
    const stored = [mon(120), { ...mon(70), id: 'w', owner_id: 'wild' }];
    const ups = turnUpdates({ hpUpdates: { p: 0, w: 0 }, statusUpdates: {}, statStageUpdates: {} }, stored);
    expect(ups.p).toMatchObject({ current_hp: 0, friendship: 119 });
    expect(ups.w.friendship).toBeUndefined();
    expect(turnUpdates({ hpUpdates: { p: 5 }, statusUpdates: {}, statStageUpdates: {} }, stored).p.friendship).toBeUndefined();
  });
});
