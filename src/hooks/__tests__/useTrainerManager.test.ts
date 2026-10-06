import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useTrainerManager } from '../useTrainerManager';
import { useFirebaseCollection } from '../useFirebaseCollection';
import { createTrainerCategory, createTrainer } from '../../firebase/db';
import { useDialogStore } from '../../store/zustand/useDialogStore';

vi.mock('../useFirebaseCollection', () => ({
  useFirebaseCollection: vi.fn(() => ({ data: [], loading: false }))
}));

vi.mock('../useFirebaseSync', () => ({
  useFirebaseSync: vi.fn(() => ({ data: { id: 'campaign123', permissions: {} }, loading: false }))
}));

vi.mock('../../firebase/db', () => ({
  createTrainerCategory: vi.fn(),
  deleteTrainerCategory: vi.fn(),
  createTrainer: vi.fn(() => 'new-trainer-id'),
  deleteTrainer: vi.fn(),
  updateTrainer: vi.fn(),
  updateCampaign: vi.fn()
}));

describe('useTrainerManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Setup some dummy data
    (useFirebaseCollection as any).mockImplementation((col: string) => {
      if (col === 'trainer_categories') {
        return { data: [{ id: 'cat1', name: 'Rivals', order: 1 }], loading: false };
      }
      if (col === 'trainers') {
        return { data: [{ id: 't1', name: 'Ash', categoryId: 'cat1', active_party: ['p1'] }], loading: false };
      }
      if (col === 'pokemon_instances') {
        return { data: [{ id: 'p1', name: 'pikachu' }], loading: false };
      }
      return { data: [], loading: false };
    });
  });

  it('computes display categories and sets default correctly', () => {
    const { result } = renderHook(() => useTrainerManager('campaign123'));
    
    expect(result.current.displayCategories.length).toBe(2);
    expect(result.current.displayCategories[0].name).toBe('Players');
    expect(result.current.displayCategories[1].name).toBe('Rivals');
  });

  it('resolves trainer party', () => {
    const { result } = renderHook(() => useTrainerManager('campaign123'));
    
    act(() => {
      result.current.setSelectedTrainerId('t1');
    });
    
    expect(result.current.selectedTrainer?.name).toBe('Ash');
    expect(result.current.trainerParty.length).toBe(1);
    expect(result.current.trainerParty[0].name).toBe('pikachu');
  });

  it('prompts for a new category name', async () => {
    const { result } = renderHook(() => useTrainerManager('campaign123'));

    let done: Promise<unknown>;
    act(() => { done = result.current.handleNewCategory(); });

    expect(useDialogStore.getState().dialog?.kind).toBe('prompt');

    await act(async () => {
      useDialogStore.getState().close('Gym Leaders');
      await done;
    });

    expect(createTrainerCategory).toHaveBeenCalledWith('Gym Leaders', 'campaign123');
  });

  it('prompts for a new trainer name and selects it', async () => {
    const { result } = renderHook(() => useTrainerManager('campaign123'));

    let done: Promise<unknown>;
    act(() => { done = result.current.handleNewTrainer('cat1'); });

    expect(useDialogStore.getState().dialog?.kind).toBe('prompt');

    await act(async () => {
      useDialogStore.getState().close('Gary');
      await done;
    });

    expect(createTrainer).toHaveBeenCalled();
    expect(result.current.selectedTrainerId).toBe('new-trainer-id');
  });
});
