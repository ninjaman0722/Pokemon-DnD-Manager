// LEVELLING.md leftover: the DM's plain Level number in Edit Pokémon only rescaled HP. Raising it now goes through the
// level-up flow (utils/levelUp.ts levelUpWrite: the moves of every level passed wait for the level-up dialog, which
// Trainer Manager's LevelUpHost opens); lowering only recalculates (levelEditWrite), with no move offers.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import EditPokemonModal from '../EditPokemonModal';
import { levelEditWrite } from '../../../../utils/levelUp';
import { calcHp } from '../../../../utils/pokemonUtils';

vi.mock('../../../../utils/pokeApi/moves', () => ({
  fetchMoveData: vi.fn(async (id: string) => ({ id, name: id, type: 'normal', power: 40, pp: 35, max_pp: 35 })),
  fetchMoveList: vi.fn(async () => []),
}));
vi.mock('../../../../utils/pokeApi/pokemon', () => ({
  fetchAbilityData: vi.fn(async (id: string) => ({ id, name: id, effect_text: '' })),
  fetchPokemonLearnset: vi.fn(async () => ({
    levelUp: [{ level: 1, name: 'tackle' }, { level: 11, name: 'ember' }, { level: 12, name: 'bite' }, { level: 20, name: 'flamethrower' }],
    machine: [], egg: [], tutor: [],
  })),
  fetchSpeciesData: vi.fn(async () => null),
  fetchTypes: vi.fn(async () => []),
}));
vi.mock('../../../../utils/pokeApi/evolution', () => ({ fetchEvolutionOptions: vi.fn(async () => []) }));
vi.mock('../../../../utils/pokeApi/items', () => ({ fetchItemList: vi.fn(async () => []) }));
vi.mock('../../../../hooks/useFirebaseSync', () => ({ useFirebaseSync: vi.fn(() => ({ data: null, loading: false })) }));

const base = { hp: 39, attack: 52, defense: 43, 'special-attack': 60, 'special-defense': 50, speed: 65 };
const charmander = (): any => ({
  id: 'p1', name: 'charmander', species_id: 'charmander', campaign_id: 'camp-1', level: 10, friendship: 70,
  current_hp: calcHp(39, 10), max_hp: calcHp(39, 10), base_stats: base, types: ['fire'], moveset: ['tackle'],
  learned_moves: ['tackle'], ability_id: 'blaze', status_conditions: [], nature: 'hardy',
});

async function saveAtLevel(level: number) {
  const onSave = vi.fn();
  render(<EditPokemonModal pokemon={charmander()} isOpen onClose={() => {}} onSave={onSave} />);
  fireEvent.change(screen.getByLabelText('Level'), { target: { value: String(level) } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Save/ })); });
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  return onSave.mock.calls[0][1];
}

describe('Edit Pokémon level number uses the level-up flow (LEVELLING.md)', () => {
  it('raising the level parks the moves of every level passed for the level-up dialog and keeps the moveset', async () => {
    const saved = await saveAtLevel(12);
    expect(saved.level).toBe(12);
    expect(saved.pending_level_up).toEqual({ from: 10, to: 12, moves: ['ember', 'bite'] });
    expect(saved.moveset).toEqual(['tackle']);
    expect(saved.max_hp).toBe(calcHp(39, 12));
    // friendship rises per level gained, as on any level-up (utils/friendship.ts)
    expect(saved.friendship).toBeGreaterThan(70);
  });

  it('lowering the level recalculates stats only: no move offers, no friendship change', async () => {
    const saved = await saveAtLevel(8);
    expect(saved.level).toBe(8);
    expect(saved.max_hp).toBe(calcHp(39, 8));
    expect(saved.pending_level_up).toBeUndefined();
    expect(saved.moveset).toEqual(['tackle']);
    expect(saved.friendship).toBe(70);
  });
});

describe('levelEditWrite', () => {
  it('lowering: HP by the max HP change, experience into the new level, a pending gain above it dropped', () => {
    const p = { ...charmander(), current_hp: 20, experience: 1500, growth_rate: 'medium-slow', pending_level_up: { from: 9, to: 10, moves: ['ember'] } };
    const w = levelEditWrite(p, 5)!;
    expect(w.level).toBe(5);
    expect(w.max_hp).toBe(calcHp(39, 5));
    expect(w.current_hp).toBe(Math.max(1, 20 - (calcHp(39, 10) - calcHp(39, 5))));
    expect(w.experience).toBe(178); // medium-slow: level 6 starts at 179 (PokéAPI growth-rate)
    expect(w.pending_level_up).toBeNull();
    expect(w).not.toHaveProperty('moveset');
  });
  it('same level: nothing to write', () => {
    expect(levelEditWrite(charmander(), 10)).toBeNull();
  });
});
