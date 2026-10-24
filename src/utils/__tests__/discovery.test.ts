// UI_AUDIT #17 / TARGET Decision 3: which homebrew a player sees in the compendium
import { describe, it, expect } from 'vitest';
import { battleHomebrewIds, discoveryUpdate, playerDiscoveries, visibleToPlayer } from '../discovery';

describe('homebrew discovery', () => {
  it('a player discovers what their Pokémon own, hold or know, their bag, and their battle sightings', () => {
    const trainers = [{ id: 't1', inventory: { 'hb-potion': { quantity: 1 }, potion: { quantity: 2 } }, discovered: { 'hb-weather': true } }];
    const pokemon = [
      { id: 'a', owner_id: 't1', species_id: 'hb-astro', ability_id: 'hb-ab', held_item_id: 'hb-charm', pokeball: 'hb-ball', moveset: ['hb-comet', 'tackle'], types: ['hb-cosmic'], status_conditions: [{ type: 'hb-stardust' }] },
      { id: 'b', owner_id: 'someone-else', species_id: 'hb-other', moveset: ['hb-secret'] },
    ];
    expect([...playerDiscoveries(trainers, pokemon)].sort()).toEqual(
      ['hb-ab', 'hb-astro', 'hb-ball', 'hb-charm', 'hb-comet', 'hb-cosmic', 'hb-potion', 'hb-stardust', 'hb-weather']);
  });

  it("a battle shows the field, what's on it and the queued moves, not the foes' hidden kit", () => {
    const onField = [{ species_id: 'hb-foe', types: ['hb-cosmic'], ability_id: 'hb-secret-ability', held_item_id: 'hb-secret-item', moveset: ['hb-unused'], status_conditions: [] }];
    const session = {
      queued_actions: { x: { type: 'FIGHT', moveName: 'hb-comet' } },
      field_effects: { weather: 'hb-meteor', terrain: 'None', room: 'None', playerHazards: { 'hb-shards': true }, opponentSideConditions: { 'hb-veil': 2, Tailwind: 3 } },
    };
    expect(battleHomebrewIds(onField, session).sort()).toEqual(['hb-comet', 'hb-cosmic', 'hb-foe', 'hb-meteor', 'hb-shards', 'hb-veil']);
  });

  it('the DM override wins: listed always, hidden never; official entries are never filtered', () => {
    const discovered = new Set(['hb-a']);
    const vis = { 'hb-b': 'listed', 'hb-a2': 'hidden' };
    expect(visibleToPlayer('hb-a', vis, discovered)).toBe(true);
    expect(visibleToPlayer('hb-b', vis, discovered)).toBe(true);
    expect(visibleToPlayer('hb-c', vis, discovered)).toBe(false);
    expect(visibleToPlayer('hb-a2', vis, new Set(['hb-a2']))).toBe(false);
    expect(visibleToPlayer('thunderbolt', { thunderbolt: 'hidden' }, discovered)).toBe(true);
  });

  it('records only what the trainer has not discovered yet', () => {
    expect(discoveryUpdate({ discovered: { 'hb-a': true } }, ['hb-a', 'hb-b'])).toEqual({ 'discovered.hb-b': true });
    expect(discoveryUpdate({ discovered: { 'hb-a': true } }, ['hb-a'])).toBeNull();
  });
});
