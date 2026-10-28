// The level-up dialog's evolution offer (utils/evolutionRules.ts levelUpEvolutionReady)
import { describe, it, expect } from 'vitest';
import { levelUpEvolutionReady } from '../evolutionRules';

const charmeleon = [{ species: 'charmeleon', conditions: [[{ type: 'trigger', value: 'level-up' }, { type: 'min_level', value: 16 }]] }] as any;
const trade = [{ species: 'alakazam', conditions: [[{ type: 'trigger', value: 'trade' }]] }] as any;
const stone = [{ species: 'raichu', conditions: [[{ type: 'trigger', value: 'use-item' }, { type: 'item', value: 'thunder-stone' }]] }] as any;

describe('levelUpEvolutionReady', () => {
  it('offers a level-up evolution once the level is reached', () => {
    expect(levelUpEvolutionReady(charmeleon, { pokemon: { level: 15 } })).toBe(false);
    expect(levelUpEvolutionReady(charmeleon, { pokemon: { level: 16 } })).toBe(true);
  });
  it('never offers a trade or item evolution on a level gain (those stay with the Evolve button)', () => {
    expect(levelUpEvolutionReady(trade, { pokemon: { level: 50 } })).toBe(false);
    expect(levelUpEvolutionReady(stone, { pokemon: { level: 50 }, bag: ['thunder-stone'] })).toBe(false);
  });
});
