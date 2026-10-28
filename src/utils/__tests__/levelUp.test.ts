// The shared level-up step (TARGET.md Decision 10) and Rare Candy on it (OUTSIDE.md 2.2)
import { describe, it, expect } from 'vitest';
import { levelUpTo, levelUpWrite, movesetAfterChoices, movesOnEvolving, resolveLevelUp, wildMoveset } from '../levelUp';
import { applyPokemonItemEffect } from '../pokemonUtils';
import { calcHp } from '../pokemonUtils';

const pikachu: any = { id: 'p', name: 'pikachu', species_id: 'pikachu', level: 9, base_stats: { hp: 35 }, max_hp: calcHp(35, 9), current_hp: calcHp(35, 9),
  moveset: ['thunder-shock', 'growl', null, null], learned_moves: ['thunder-shock', 'growl'], used_items: [] };
const moves = [{ level: 1, name: 'thunder-shock' }, { level: 10, name: 'quick-attack' }, { level: 10, name: 'thunder-wave' }, { level: 12, name: 'double-team' }];

describe('levelUpTo', () => {
  it('raises the level, recalculates max HP, and offers the moves learned on the way (empty slots first)', () => {
    const up = levelUpTo(pikachu, 10, moves)!;
    expect(up.updates).toMatchObject({ level: 10, max_hp: calcHp(35, 10), current_hp: calcHp(35, 10) });
    expect(up.newMoves).toEqual(['quick-attack', 'thunder-wave']);
    expect(up.updates.moveset).toEqual(['thunder-shock', 'growl', 'quick-attack', 'thunder-wave']);
  });
  it('current HP rises by the max HP gained (Bulbapedia "Rare Candy"; PS max HP change): damage taken is kept, a fainted one gets the gain', () => {
    const max9 = calcHp(35, 9), max10 = calcHp(35, 10); // 28 -> 30
    expect(levelUpTo({ ...pikachu, current_hp: max9 - 10 }, 10)!.updates.current_hp).toBe(max10 - 10);
    expect(levelUpTo({ ...pikachu, current_hp: 0 }, 10)!.updates.current_hp).toBe(max10 - max9);
  });
  it('several levels at once take every move in (old, new]; level 100 is the cap', () => {
    expect(levelUpTo(pikachu, 12, moves)!.newMoves).toEqual(['quick-attack', 'thunder-wave', 'double-team']);
    expect(levelUpTo({ ...pikachu, level: 100 }, 101, moves)).toBeNull();
  });
});

describe('Rare Candy (PokéAPI rare-candy: "Causes a level-up")', () => {
  const candy = { id: 'rare-candy', name: 'rare-candy', quantity: 2, category: 'vitamins', effect_text: '', sprite_url: '' };
  it('is +1 level through the shared step, and is spent', () => {
    const res = applyPokemonItemEffect(pikachu, { 'rare-candy': candy }, 'rare-candy', candy, undefined, { levelUpMoves: moves });
    expect(res.pokemonUpdates).toMatchObject({ level: 10, max_hp: calcHp(35, 10) });
    expect(res.pokemonUpdates?.used_items).toBeUndefined();
    expect(res.inventoryUpdates?.['rare-candy'].quantity).toBe(1);
    expect(res.infoMessage).toMatch(/level 10/);
    // The moves wait for the level-up dialog (learn or skip), like every other level gain
    expect(res.pokemonUpdates?.pending_level_up).toEqual({ from: 9, to: 10, moves: ['quick-attack', 'thunder-wave'] });
    expect(res.pokemonUpdates?.moveset).toBeUndefined();
  });
  it('has no effect at level 100 and is kept', () => {
    expect(applyPokemonItemEffect({ ...pikachu, level: 100 }, { 'rare-candy': candy }, 'rare-candy', candy).inventoryUpdates).toBeUndefined();
  });
  it('EXP Candy M gives 3,000 Exp. Points (Bulbapedia "Exp. Candy") and levels up through the shared step (OUTSIDE.md 2.3)', () => {
    const exp = { ...candy, id: 'exp-candy-m', name: 'exp-candy-m' };
    // medium (n^3): level 9 = 729, + 3000 = 3729 -> level 15 (3375 <= 3729 < 4096)
    const res = applyPokemonItemEffect(pikachu, { 'exp-candy-m': exp }, 'exp-candy-m', exp, undefined, { levelUpMoves: moves, growthRate: 'medium' });
    expect(res.pokemonUpdates).toMatchObject({ level: 15, experience: 3729, growth_rate: 'medium', max_hp: calcHp(35, 15),
      pending_level_up: { from: 9, to: 15, moves: ['quick-attack', 'thunder-wave', 'double-team'] } });
    expect(res.inventoryUpdates?.['exp-candy-m'].quantity).toBe(1);
    // XS (100) is not enough for a level: experience only
    const xs = { ...candy, id: 'exp-candy-xs', name: 'exp-candy-xs' };
    const small = applyPokemonItemEffect(pikachu, { 'exp-candy-xs': xs }, 'exp-candy-xs', xs, undefined, { growthRate: 'medium' });
    expect(small.pokemonUpdates).toEqual({ experience: 829, growth_rate: 'medium' });
  });
  it('a level-up of a Pokémon that tracks experience lifts it to at least the new level minimum', () => {
    expect(levelUpWrite({ ...pikachu, experience: 729, growth_rate: 'medium' }, 10, moves)!.experience).toBe(1000);
  });
});

describe('Shedinja (OUTSIDE.md 1.2)', () => {
  it('max HP is always 1 (Bulbapedia "HP"; PS pokedex shedinja maxHP: 1), so levelling keeps it at 1 HP', () => {
    expect(calcHp(1, 20)).toBe(1);
    expect(calcHp(1, 100)).toBe(1);
    const shedinja: any = { ...pikachu, base_stats: { hp: 1 }, max_hp: 1, current_hp: 1, level: 20 };
    expect(levelUpTo(shedinja, 21)!.updates).toMatchObject({ max_hp: 1, current_hp: 1 });
  });
});

describe('movesOnEvolving (Bulbapedia "Evolution": Evolution moves, then the moves at its current level)', () => {
  it('takes PokéAPI level-0 moves and the current level only', () => {
    const ls = [{ level: 0, name: 'air-slash' }, { level: 1, name: 'scratch' }, { level: 36, name: 'dragon-claw' }, { level: 46, name: 'flare-blitz' }];
    expect(movesOnEvolving(ls, 36)).toEqual(['air-slash', 'dragon-claw']);
    expect(movesOnEvolving(ls, 40)).toEqual(['air-slash']);
  });
});

describe('wildMoveset (Bulbapedia "Wild Pokémon": the most recent four moves it would know by levelling up; OUTSIDE.md 9.2)', () => {
  it('keeps the last four distinct level-up moves at or below its level, never a later one', () => {
    const ls = [{ level: 1, name: 'leer' }, { level: 1, name: 'tackle' }, { level: 8, name: 'horn-attack' }, { level: 14, name: 'poison-sting' },
      { level: 21, name: 'focus-energy' }, { level: 30, name: 'fury-attack' }];
    expect(wildMoveset(ls, 4)).toEqual(['leer', 'tackle']);
    expect(wildMoveset(ls, 22)).toEqual(['tackle', 'horn-attack', 'poison-sting', 'focus-energy']);
  });
});

describe('levelUpWrite / resolveLevelUp (the one level-up dialog, TARGET Decision 10)', () => {
  const full: any = { ...pikachu, moveset: ['thunder-shock', 'growl', 'tail-whip', 'play-nice'], learned_moves: ['thunder-shock', 'growl', 'tail-whip', 'play-nice'] };
  it('stores level, HP and friendship now, and keeps the moves of every level passed pending', () => {
    const w = levelUpWrite(pikachu, 12, moves)!;
    expect(w).toMatchObject({ level: 12, max_hp: calcHp(35, 12), pending_level_up: { from: 9, to: 12, moves: ['quick-attack', 'thunder-wave', 'double-team'] } });
    expect(w.moveset).toBeUndefined();
    expect(w.friendship).toBeGreaterThan(70 - 1);
  });
  it('a second gain before the dialog merges into the first (from stays, moves add up)', () => {
    const first = { ...pikachu, ...levelUpWrite(pikachu, 10, moves)! };
    expect(levelUpWrite(first, 12, moves)!.pending_level_up).toEqual({ from: 9, to: 12, moves: ['quick-attack', 'thunder-wave', 'double-team'] });
  });
  it('learn fills free slots, a move id is forgotten for the new one, skip learns nothing; four moves at most', () => {
    const p = { ...pikachu, pending_level_up: { from: 9, to: 12, moves: ['quick-attack', 'thunder-wave', 'double-team'] } };
    const r = resolveLevelUp(p, { 'quick-attack': 'learn', 'thunder-wave': 'learn', 'double-team': 'growl' });
    expect(r.moveset).toEqual(['thunder-shock', 'double-team', 'quick-attack', 'thunder-wave']);
    expect(r.pending_level_up).toBeNull();
    expect(r.learned_moves).toEqual(expect.arrayContaining(['growl', 'double-team', 'quick-attack', 'thunder-wave']));
    const skipped = resolveLevelUp({ ...full, pending_level_up: { from: 9, to: 10, moves: ['quick-attack'] } }, { 'quick-attack': 'learn' });
    expect(skipped.moveset).toEqual(full.moveset);
    expect(skipped.learned_moves).not.toContain('quick-attack');
    expect(movesetAfterChoices(full.moveset, ['quick-attack'], { 'quick-attack': 'skip' })).toHaveLength(4);
  });
});
