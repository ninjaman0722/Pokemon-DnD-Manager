import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useTrainerManager } from '../useTrainerManager';
import { useFirebaseCollection } from '../useFirebaseCollection';
import { createTrainerCategory, createTrainer } from '../../firebase/db';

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

  it('can open modal for new category', () => {
    const { result } = renderHook(() => useTrainerManager('campaign123'));
    
    act(() => {
      result.current.handleNewCategory();
    });
    
    expect(result.current.promptModal?.isOpen).toBe(true);
    
    act(() => {
      if (result.current.promptModal?.onSubmit) {
        result.current.promptModal.onSubmit('Gym Leaders');
      }
    });
    
    expect(createTrainerCategory).toHaveBeenCalledWith('Gym Leaders', 'campaign123');
  });

  it('can open modal for new trainer', async () => {
    const { result } = renderHook(() => useTrainerManager('campaign123'));
    
    act(() => {
      result.current.handleNewTrainer('cat1');
    });
    
    expect(result.current.promptModal?.isOpen).toBe(true);
    
    await act(async () => {
      if (result.current.promptModal?.onSubmit) {
        await result.current.promptModal.onSubmit('Gary');
      }
    });
    
    expect(createTrainer).toHaveBeenCalled();
    expect(result.current.selectedTrainerId).toBe('new-trainer-id');
  });
});
