import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useTrainerManager } from '../useTrainerManager';
import { useFirebaseCollection } from '../useFirebaseCollection';
import { createTrainerCategory, createTrainer } from '../../firebase/db';
import { useDialogStore } from '../../store/zustand/useDialogStore';
import { rememberLabels } from '../../utils/slug';

vi.mock('../useFirebaseCollection', () => ({
  useFirebaseCollection: vi.fn(() => ({ data: [], loading: false }))
}));

// The campaign's live weather list (official names, then custom_environments docs of type 'weather')
vi.mock('../useDynamicList', () => ({
  useDynamicList: vi.fn((source: string, campaignId?: string) =>
    source === 'weather' && campaignId === 'campaign123' ? ['Clear', 'Rain', 'hb-meteor'] : [])
}));

vi.mock('../useFirebaseSync', () => ({
  useFirebaseSync: vi.fn(() => ({ data: { id: 'campaign123', permissions: {} }, loading: false }))
}));

const commitBagChange = vi.fn(async (..._a: unknown[]) => 'log1');
vi.mock('../../firebase/bagLog', () => ({ commitBagChange: (...a: unknown[]) => commitBagChange(...a) }));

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

  // UI_AUDIT #7: the overworld Weather select read a top-level 'environments' collection by `category`, so a
  // campaign's custom weather (custom_environments, `type: 'weather'`) never showed.
  it('lists the campaign\'s custom weather by name after the overworld weathers', () => {
    rememberLabels([{ id: 'hb-meteor', name: 'Meteor Shower' }]);
    const { result } = renderHook(() => useTrainerManager('campaign123'));
    const opts = result.current.availableWeatherOptions;
    expect(opts[0]).toEqual({ value: 'clear', label: 'Clear' });
    expect(opts).toContainEqual({ value: 'hb-meteor', label: 'Meteor Shower' });
    expect(opts.filter(o => o.value.toLowerCase() === 'rain')).toHaveLength(1);
  });

  // TARGET Decision 19: player trainers start with the campaign's starting money (default ₽3,000, Bulbapedia
  // "Pokémon Dollar": Gens I-VI); NPCs start at 0. The money is a logged bag change (BAG_MONEY.md), not part of
  // the trainer doc the create writes.
  it('gives a new player trainer the campaign starting money through the bag log, an NPC none', async () => {
    commitBagChange.mockClear();
    const { result } = renderHook(() => useTrainerManager('campaign123'));
    let done: Promise<unknown>;
    act(() => { done = result.current.handleNewTrainer('default'); });
    await act(async () => { useDialogStore.getState().close('Red'); await done; });
    expect((createTrainer as any).mock.calls[0][0].money).toBe(0);
    expect(commitBagChange).toHaveBeenCalledTimes(1);
    expect(commitBagChange.mock.calls[0][0]).toMatchObject({ campaignId: 'campaign123', kind: 'edit', changes: [{ trainerId: 'new-trainer-id', delta: { money: 3000 } }] });

    act(() => { done = result.current.handleNewTrainer('cat1'); });
    await act(async () => { useDialogStore.getState().close('Grunt'); await done; });
    expect((createTrainer as any).mock.calls[1][0].money).toBe(0);
    expect(commitBagChange).toHaveBeenCalledTimes(1);
  });
});
