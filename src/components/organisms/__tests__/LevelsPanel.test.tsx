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

describe('LevelsPanel: Raise party level (TARGET Decision 20)', () => {
  beforeEach(() => { learnset.mockReset(); learnset.mockResolvedValue({ levelUp: [{ level: 22, name: 'thunderbolt' }] }); });

  it('sets the party level and raises every player Pokémon, party AND PC, never NPCs, never down', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const onCampaignUpdate = vi.fn().mockResolvedValue(undefined);
    const boxed = mon('a2', 'ash', 18); // in the PC (not in active_party)
    const pokemon = [mon('a1', 'ash', 20), boxed, mon('a3', 'ash', 30), mon('g1', 'gary', 10)];
    render(<LevelsPanel campaign={{ id: 'c', levelling_mode: 'party_level', party_level: 20 }} trainers={trainers} pokemon={pokemon} onUpdate={onUpdate} onCampaignUpdate={onCampaignUpdate} />);
    const input = screen.getByLabelText('New party level') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '25' } });
    fireEvent.blur(input);
    fireEvent.click(screen.getByRole('button', { name: 'Raise party level to 25' }));
    await answer(true);
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(2));
    expect(onCampaignUpdate).toHaveBeenCalledWith({ party_level: 25 });
    expect(onUpdate).toHaveBeenCalledWith('a1', expect.objectContaining({ level: 25, pending_level_up: { from: 20, to: 25, moves: ['thunderbolt'] } }));
    expect(onUpdate).toHaveBeenCalledWith('a2', expect.objectContaining({ level: 25 }));
    expect(onUpdate.mock.calls.map(c => c[0])).not.toContain('g1');
    expect(onUpdate.mock.calls.map(c => c[0])).not.toContain('a3');
  });
});

describe('party level: catch sync and new Pokémon (utils/levelling.ts)', () => {
  beforeEach(() => { learnset.mockReset(); learnset.mockResolvedValue({ levelUp: [{ level: 7, name: 'quick-attack' }] }); });
  it('a player catch below the party level is synced up through the shared step; never down; NPC catches and other modes untouched', async () => {
    const { catchSyncWrite } = await import('../../../utils/levelling');
    const camp = { id: 'c', levelling_mode: 'party_level', party_level: 25 };
    const w = await catchSyncWrite(mon('w1', 'ash', 5), trainers[0], camp);
    expect(w).toMatchObject({ level: 25, max_hp: calcHp(35, 25), pending_level_up: { from: 5, to: 25, moves: ['quick-attack'] } });
    expect(await catchSyncWrite(mon('w1', 'ash', 30), trainers[0], camp)).toBeNull();
    expect(await catchSyncWrite(mon('w1', 'gary', 5), trainers[1], camp)).toBeNull();
    expect(await catchSyncWrite(mon('w1', 'ash', 5), trainers[0], { ...camp, levelling_mode: 'milestone' })).toBeNull();
  });
  it('new Pokémon default to the party level plus the encounter offset (1-100); null outside party level mode', async () => {
    const { defaultNewLevel } = await import('../../../utils/levelling');
    expect(defaultNewLevel({ levelling_mode: 'party_level', party_level: 20 })).toBe(20);
    expect(defaultNewLevel({ levelling_mode: 'party_level', party_level: 20 }, -3)).toBe(17);
    expect(defaultNewLevel({ levelling_mode: 'party_level', party_level: 99 }, 5)).toBe(100);
    expect(defaultNewLevel({ levelling_mode: 'milestone', party_level: 20 })).toBeNull();
  });
});

describe('LevelsPanel: Bonus XP (XP mode)', () => {
  beforeEach(() => { learnset.mockReset(); learnset.mockResolvedValue({ levelUp: [] }); });
  it('gives the chosen amount to the trainers\' parties; a passed threshold levels up', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const pokemon = [mon('a1', 'ash', 10, { experience: 1000, growth_rate: 'medium' })];
    render(<LevelsPanel campaign={{ id: 'c', levelling_mode: 'xp' }} trainers={trainers} pokemon={pokemon} onUpdate={onUpdate} />);
    const input = screen.getByLabelText('Bonus XP') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '400' } });
    fireEvent.blur(input);
    fireEvent.click(screen.getByRole('button', { name: 'Give 400 XP to 1 Pokémon' }));
    await answer(true);
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledWith('a1', expect.objectContaining({ experience: 1400, level: 11 })));
  });
});
