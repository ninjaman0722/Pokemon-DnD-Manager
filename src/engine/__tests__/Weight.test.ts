// Weight follows the Pokémon's form (PS sim/pokemon.ts setSpecies: `this.weighthg = species.weighthg`; transformInto:
// `this.weighthg = pokemon.weighthg`). L50, base 100 everywhere, so damage = floor(22 * BP / 50) + 2 (no STAB, neutral).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { applyFormChange, revertForm } from '../formChange';
import { launchResetUpdates } from '../battleSetup';
import { speciesWeight, psSpeciesId } from '../pokedex';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const moves: Record<string, any> = {
  'Low Kick': { name: 'Low Kick', type: 'fighting', category: 'physical', power: 0, accuracy: 100 },
  Splash: { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null },
  Transform: { name: 'Transform', type: 'normal', category: 'status', power: 0, accuracy: null }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['water'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const lowKick = (target: any) => {
  const k = mon('k', 'player', { types: ['normal'] });
  const res = resolveTurn([k, target], [k, target], {
    active_pokemon_ids: ['k', target.id],
    queued_actions: { k: { pokemonId: 'k', type: 'FIGHT', moveName: 'Low Kick', targetIds: [target.id] }, [target.id]: { pokemonId: target.id, type: 'FIGHT', moveName: 'Splash', targetIds: [target.id] } }
  }, {});
  const after = res.updatedCombatants!.find((c: any) => c.id === target.id);
  return { damage: 200 - after.current_hp, after };
};

describe('PS species weights (data/pokedex.ts weightkg, generated into psPokedex.json)', () => {
  it('by species id and PokéAPI form name; a dex number is not a species id', () => {
    expect(speciesWeight('charizard')).toBe(90.5);
    expect(speciesWeight('charizard-mega-x')).toBe(110.5);
    expect(speciesWeight('6')).toBeUndefined();
    expect(speciesWeight('wishiwashi-school')).toBe(78.6);
    expect(psSpeciesId('aegislash-shield')).toBe('aegislash');
    expect(psSpeciesId('necrozma-dusk')).toBe('necrozmaduskmane');
    expect(speciesWeight('my-homebrew-mon')).toBeUndefined();
  });
});

describe('A form change changes the weight (PS sim/pokemon.ts setSpecies weighthg)', () => {
  it('official: Schooling makes a 0.3 kg Wishiwashi a 78.6 kg school, so Low Kick hits it with 80 BP = 37 (was 20 BP = 10)', () => {
    const fish = mon('w', 'opponent', { species_id: 'wishiwashi', name: 'wishiwashi', ability_id: 'schooling', weight: 0.3, turns_on_field: undefined });
    const { damage, after } = lowKick(fish);
    expect(after.species_id).toBe('wishiwashi-school');
    expect(after.weight).toBe(78.6);
    expect(damage).toBe(37);
  });
  it('official: reverting restores the base weight; the battle-start cleanup does not keep the form', () => {
    const c: any = { species_id: 'wishiwashi', weight: 0.3, base_stats: stats, types: ['water'] };
    applyFormChange(c, { speciesId: 'wishiwashi-school' });
    expect(c.weight).toBe(78.6);
    expect(launchResetUpdates(c)!.weight).toBe(0.3);
    revertForm(c);
    expect(c.weight).toBe(0.3);
  });
  it('homebrew: a homebrew form takes its prefetched weight (form_stats), 150 kg -> Low Kick 100 BP = 46', () => {
    const crow = mon('s', 'opponent', {
      species_id: 'scarecrow', weight: 5, turns_on_field: undefined,
      form_stats: { 'scarecrow-torn': { base_stats: stats, types: ['water'], weight: 150 } },
      custom_ability: { triggers: [{ event: { id: 'on_enter_field', parameters: {} }, conditions: [], actions: [{ id: 'change_form', parameters: { target: 'self', species_id: 'scarecrow-torn' } }] }] }
    });
    const { damage, after } = lowKick(crow);
    expect(after.weight).toBe(150);
    expect(damage).toBe(46);
  });
  it('homebrew: a homebrew form without a known weight keeps the current one', () => {
    const c: any = { species_id: 'scarecrow', weight: 5, base_stats: stats, types: ['water'] };
    applyFormChange(c, { speciesId: 'scarecrow-torn' });
    expect(c.weight).toBe(5);
  });
});

describe('Transform copies the weight (PS sim/pokemon.ts transformInto: this.weighthg = pokemon.weighthg)', () => {
  it('official: a 4 kg Ditto transformed into a 400 kg target weighs 400 kg; switching out restores 4 kg', () => {
    const ditto = mon('d', 'player', { weight: 4 });
    const big = mon('b', 'opponent', { weight: 400 });
    const res = resolveTurn([ditto, big], [ditto, big], {
      active_pokemon_ids: ['d', 'b'],
      queued_actions: { d: { pokemonId: 'd', type: 'FIGHT', moveName: 'Transform', targetIds: ['b'] }, b: { pokemonId: 'b', type: 'FIGHT', moveName: 'Splash', targetIds: ['b'] } }
    }, {});
    const d = res.updatedCombatants!.find((c: any) => c.id === 'd');
    expect(d.weight).toBe(400);
    expect(d.original_weight).toBe(4);
  });
  it('homebrew: the transform action on a custom move copies it too', () => {
    const shift = { name: 'Shift', id: 'shift', custom: true, type: 'normal', category: 'status', power: 0, accuracy: null, priority: 0, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'transform', parameters: { target: 'target' } }] }] };
    const ditto = mon('d', 'player', { weight: 4, moves_details: { ...moves, Shift: shift } });
    const big = mon('b', 'opponent', { weight: 400 });
    const res = resolveTurn([ditto, big], [ditto, big], {
      active_pokemon_ids: ['d', 'b'],
      queued_actions: { d: { pokemonId: 'd', type: 'FIGHT', moveName: 'Shift', targetIds: ['b'] }, b: { pokemonId: 'b', type: 'FIGHT', moveName: 'Splash', targetIds: ['b'] } }
    }, {});
    expect(res.updatedCombatants!.find((c: any) => c.id === 'd').weight).toBe(400);
  });
});
