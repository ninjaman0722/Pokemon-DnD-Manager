import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { RestPanel } from '../RestPanel';
import { useDialogStore } from '../../../store/zustand/useDialogStore';

const trainers = [
  { id: 'ash', name: 'Ash', role: 'Player', categoryId: 'default' },
  { id: 'brock', name: 'Brock', role: 'Gym Leader', categoryId: 'gyms' },
] as any[];
const pokemon = [
  { id: 'a1', owner_id: 'ash', max_hp: 30, current_hp: 0, status_conditions: [] },
  { id: 'a2', owner_id: 'ash', max_hp: 30, current_hp: 5, status_conditions: [{ name: 'Burned' }] },
  { id: 'b1', owner_id: 'brock', max_hp: 30, current_hp: 5, status_conditions: [] },
] as any[];

describe('RestPanel (TARGET Decision 16)', () => {
  it('rests the whole party (players only) with the picked type after a confirm summary', async () => {
    const onUpdate = vi.fn(async (_id: string, _u: Record<string, any>) => {});
    render(<RestPanel trainers={trainers} pokemon={pokemon} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Quick rest' }));
    expect(screen.getByText(/Fainted Pokémon stay fainted/)).toBeDefined();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Quick rest for 1 trainer: 2 Pokémon' })); });
    expect(useDialogStore.getState().dialog?.message).toBe('Quick rest for 1 trainer: 2 Pokémon?');
    await act(async () => { useDialogStore.getState().close(true); });
    expect(onUpdate.mock.calls.map(c => c[0])).toEqual(['a1', 'a2']);
    expect(onUpdate).toHaveBeenCalledWith('a1', expect.objectContaining({ current_hp: 0 }));
    await act(async () => { useDialogStore.getState().close(true); });
  });

  it('writes every Pokémon even when one write fails, and says so', async () => {
    const onUpdate = vi.fn(async (id: string, _u: Record<string, any>) => { if (id === 'a1') throw new Error('offline'); });
    render(<RestPanel trainers={trainers} pokemon={pokemon} onUpdate={onUpdate} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Full rest for 1 trainer: 2 Pokémon' })); });
    await act(async () => { useDialogStore.getState().close(true); });
    expect(onUpdate.mock.calls.map(c => c[0])).toEqual(['a1', 'a2']);
    expect(useDialogStore.getState().dialog?.message).toContain('1 Pokémon could not be saved');
    await act(async () => { useDialogStore.getState().close(true); });
  });

  it('rests chosen trainers, NPCs included, and does nothing when the confirm is cancelled', async () => {
    const onUpdate = vi.fn(async (_id: string, _u: Record<string, any>) => {});
    render(<RestPanel trainers={trainers} pokemon={pokemon} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Chosen trainers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Brock (NPC)' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Full rest for 1 trainer: 1 Pokémon' })); });
    await act(async () => { useDialogStore.getState().close(false); });
    expect(onUpdate).not.toHaveBeenCalled();
  });
});
