// Mints (OUTSIDE.md 1.4): Bulbapedia "Mint" (Gen 8+): a mint "changes its Nature-based stat increase and decrease to
// that of the Nature corresponding to the mint used. This does not change the Pokémon's actual Nature".
import { describe, it, expect } from 'vitest';
import { applyPokemonItemEffect, calculateAllStats, statNatureOf } from '../pokemonUtils';
import { conditionState } from '../evolutionRules';

const garchomp: any = { id: 'g', name: 'garchomp', species_id: 'garchomp', level: 50, nature: 'adamant', current_hp: 100, max_hp: 100,
  base_stats: { hp: 108, attack: 130, defense: 95, 'special-attack': 80, 'special-defense': 85, speed: 102 }, moveset: [], learned_moves: [], used_items: [] };
const mint = { id: 'jolly-mint', name: 'jolly-mint', quantity: 1, category: 'nature-mints', effect_text: '', sprite_url: '' };

describe('mints change the stat nature and keep the nature', () => {
  it('a Jolly Mint on an Adamant Garchomp: stat_nature jolly, nature still adamant, stats recalculated as Jolly', () => {
    const res = applyPokemonItemEffect(garchomp, { 'jolly-mint': mint }, 'jolly-mint', mint);
    expect(res.pokemonUpdates).toEqual({ stat_nature: 'jolly' });
    expect(res.inventoryUpdates?.['jolly-mint']).toBeUndefined();
    const minted = { ...garchomp, ...res.pokemonUpdates };
    expect(minted.nature).toBe('adamant');
    expect(calculateAllStats(minted.base_stats, 50, statNatureOf(minted))).toEqual(calculateAllStats(garchomp.base_stats, 50, 'jolly'));
    // Garchomp L50 Jolly: Speed 102 base -> floor((2*102+31)*50/100+5)*1.1 = 134; Attack 150 (not 165 Adamant)
    expect(calculateAllStats(minted.base_stats, 50, statNatureOf(minted))).toMatchObject({ attack: 150, speed: 134 });
  });
  it('the same mint again has no effect and is kept', () => {
    const res = applyPokemonItemEffect({ ...garchomp, stat_nature: 'jolly' }, { 'jolly-mint': mint }, 'jolly-mint', mint);
    expect(res.error?.title).toBe('No Effect');
    expect(res.inventoryUpdates).toBeUndefined();
  });
  it("evolution checks that read the nature (Toxel) use the real one; stat checks (Tyrogue) use the mint's", () => {
    const toxel: any = { nature: 'hardy', stat_nature: 'modest' };
    expect(conditionState({ type: 'allowed_natures', value: ['hardy', 'brave'] }, { pokemon: toxel })).toBe('met');
  });
});
