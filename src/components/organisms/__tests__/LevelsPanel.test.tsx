// The DM's levelling actions (TARGET Decisions 10, 20): milestone Level up through the shared step
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const learnset = vi.fn();
vi.mock('../../../utils/pokeApi/pokemon', () => ({ fetchPokemonLearnset: (...a: any[]) => learnset(...a) }));
import { LevelsPanel } from '../LevelsPanel';
import { useDialogStore } from '../../../store/zustand/useDialogStore';
import { calcHp } from '../../../utils/pokemonUtils';

const mon = (id: string, owner: string, level: number, extra: any = {}): any => ({
  id, owner_id: owner, name: 'pikachu', species_id: 'pikachu', level, base_stats: { hp: 35 }, max_hp: calcHp(35, level), current_hp: calcHp(35, level),
  moveset: ['thunder-shock', null, null, null], learned_moves: ['thunder-shock'], ...extra,
});
const trainers: any[] = [
  { id: 'ash', name: 'Ash', role: 'Player', categoryId: 'players', user_id: 'u1', active_party: ['a1'] },
  { id: 'gary', name: 'Gary', role: 'Rival', categoryId: 'npcs', active_party: ['g1'] },
];
const answer = async (v: unknown = true) => {
  await vi.waitFor(() => expect(useDialogStore.getState().dialog).toBeTruthy());
  await act(async () => { useDialogStore.getState().close(v as any); });
};

describe('LevelsPanel: milestone Level up', () => {
  beforeEach(() => { learnset.mockReset(); learnset.mockResolvedValue({ levelUp: [{ level: 10, name: 'quick-attack' }, { level: 11, name: 'thunder-wave' }] }); });

  it('levels the player parties (by default) by +2 (NPCs and the PC are left alone), moves pending for the dialog', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const pokemon = [mon('a1', 'ash', 9), mon('a2', 'ash', 9), mon('g1', 'gary', 9)];
    render(<LevelsPanel campaign={{ id: 'c' }} trainers={trainers} pokemon={pokemon} onUpdate={onUpdate} />);
    const input = screen.getByLabelText('Levels to add') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '2' } });
    fireEvent.blur(input);
    const go = screen.getByRole('button', { name: 'Level up 1 Pokémon by 2' });
    fireEvent.click(go);
    await answer(true);
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate).toHaveBeenCalledWith('a1', expect.objectContaining({
      level: 11, max_hp: calcHp(35, 11), pending_level_up: { from: 9, to: 11, moves: ['quick-attack', 'thunder-wave'] },
    }));
  });

  it('chosen Pokémon: only the picked ones, any trainer', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const pokemon = [mon('a1', 'ash', 9), mon('g1', 'gary', 30)];
    render(<LevelsPanel campaign={{ id: 'c' }} trainers={trainers} pokemon={pokemon} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Chosen Pokémon' }));
    fireEvent.click(screen.getByRole('button', { name: /Lv 30 \(Gary\)/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Level up 1 Pokémon by 1' }));
    await answer(true);
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledWith('g1', expect.objectContaining({ level: 31 })));
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });
});
