import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { useDynamicList as useDynamicListType } from '../useDynamicList';

// Mock firestore
const mockCollection = vi.fn((database: any, ...pathSegments: any[]) => {
  return {
    pathSegments,
    database,
  };
});

const mockOnSnapshot = vi.fn((_ref: any, _callback: any, _errorCallback?: any) => {
  const unsub = vi.fn();
  return unsub;
});

vi.mock('firebase/firestore', () => ({
  collection: (database: any, ...pathSegments: any[]) => mockCollection(database, ...pathSegments),
  onSnapshot: (ref: any, callback: any, errorCallback?: any) => mockOnSnapshot(ref, callback, errorCallback),
}));

// Mock firebase config
vi.mock('../../firebase/config', () => ({
  db: { mockDb: true },
}));

// Mock redux store
const mockDispatch = vi.fn();
const mockSelector = vi.fn();

vi.mock('../../store/redux/store', () => ({
  useAppDispatch: () => mockDispatch,
  useAppSelector: (selectorFn: any) => mockSelector(selectorFn),
}));

// Mock slice actions
vi.mock('../../store/redux/pokeApiSlice', () => ({
  fetchAllPokeApiData: vi.fn(() => ({ type: 'pokeApi/fetchAllData' }))
}));

vi.mock('../../store/redux/homebrewSlice', () => ({
  setHomebrewData: vi.fn((payload) => ({ type: 'homebrew/setHomebrewData', payload })),
  clearHomebrewData: vi.fn(() => ({ type: 'homebrew/clearHomebrewData' }))
}));

describe('useDynamicList', () => {
  let useDynamicList: typeof useDynamicListType;
  let mockState: any;

  beforeEach(async () => {
    vi.resetModules();
    const module = await import('../useDynamicList');
    useDynamicList = module.useDynamicList;

    mockState = {
      pokeApi: {
        items: ['potion', 'poke-ball'],
        types: ['fire', 'water'],
        hasLoaded: true,
        isLoading: false,
      },
      homebrew: {
        defaultWeather: ['Clear', 'Rain'],
        customWeather: ['Acid Rain'],
        defaultStatus: ['Burn', 'Freeze'],
        customStatus: ['Cursed'],
        defaultHazard: ['Spikes'],
        customHazard: ['Stealth Spikes'],
        customItems: ['custom-potion'],
        customTypes: ['Shadow'],
        defaultMoveCategory: ['Physical', 'Special', 'Status'],
      }
    };

    mockDispatch.mockClear();
    mockSelector.mockClear();
    mockCollection.mockClear();
    mockOnSnapshot.mockClear();

    mockSelector.mockImplementation((selectorFn) => selectorFn(mockState));
  });

  it('sets up campaign subscriptions in Firestore when campaign ID is provided', () => {
    const campaignId = 'campaign-123';
    renderHook(() => useDynamicList('weather', campaignId));

    expect(mockCollection).toHaveBeenCalledTimes(5);
    expect(mockOnSnapshot).toHaveBeenCalledTimes(5);

    const collectionCalls = mockCollection.mock.calls;
    expect(collectionCalls[0]).toEqual([{ mockDb: true }, 'campaigns', campaignId, 'custom_items']);
    expect(collectionCalls[1]).toEqual([{ mockDb: true }, 'campaigns', campaignId, 'custom_types']);
    expect(collectionCalls[2]).toEqual([{ mockDb: true }, 'campaigns', campaignId, 'custom_hazards']);
    expect(collectionCalls[3]).toEqual([{ mockDb: true }, 'campaigns', campaignId, 'custom_conditions']);
    expect(collectionCalls[4]).toEqual([{ mockDb: true }, 'campaigns', campaignId, 'custom_environments']);
  });

  it('dispatches setHomebrewData when snapshot callbacks trigger', () => {
    const campaignId = 'campaign-123';
    const callbacks: Record<string, any> = {};

    mockOnSnapshot.mockImplementation((ref, callback) => {
      const path = ref.pathSegments[ref.pathSegments.length - 1];
      callbacks[path] = callback;
      return vi.fn();
    });

    renderHook(() => useDynamicList('weather', campaignId));

    // Simulate item callback
    callbacks['custom_items']({
      docs: [
        { id: 'item1', data: () => ({ name: 'Custom Item 1' }) },
        { id: 'item2', data: () => ({}) } // uses fallback id
      ]
    });

    expect(mockDispatch).toHaveBeenLastCalledWith({
      type: 'homebrew/setHomebrewData',
      payload: {
        campaignId,
        customItems: ['Custom Item 1', 'item2'],
        customTypes: [],
        customHazard: [],
        customStatus: [],
        customWeather: [],
      }
    });
  });

  it('increments refCount on multiple mounts with same campaign ID and does not duplicate listeners', () => {
    const campaignId = 'campaign-123';

    // Track unsubs
    const unsubs: Mock[] = [];
    mockOnSnapshot.mockImplementation(() => {
      const unsub = vi.fn();
      unsubs.push(unsub);
      return unsub;
    });

    // Mount first instance
    const { unmount: unmount1 } = renderHook(() => useDynamicList('weather', campaignId));
    expect(mockCollection).toHaveBeenCalledTimes(5);
    expect(mockOnSnapshot).toHaveBeenCalledTimes(5);
    expect(unsubs).toHaveLength(5);

    // Clear mocks to verify new calls
    mockCollection.mockClear();
    mockOnSnapshot.mockClear();

    // Mount second instance
    const { unmount: unmount2 } = renderHook(() => useDynamicList('status', campaignId));
    expect(mockCollection).not.toHaveBeenCalled();
    expect(mockOnSnapshot).not.toHaveBeenCalled();

    // Unmount first instance - should NOT trigger unsubs
    unmount1();
    unsubs.forEach((unsub) => {
      expect(unsub).not.toHaveBeenCalled();
    });

    // Unmount second instance - should trigger unsubs since refCount reaches 0
    unmount2();
    unsubs.forEach((unsub) => {
      expect(unsub).toHaveBeenCalledTimes(1);
    });
  });

  it('keeps subscriptions active when decremented until refCount reaches 0', () => {
    const campaignId = 'campaign-123';

    const unsubs: Mock[] = [];
    mockOnSnapshot.mockImplementation(() => {
      const unsub = vi.fn();
      unsubs.push(unsub);
      return unsub;
    });

    // Mount three instances
    const { unmount: unmount1 } = renderHook(() => useDynamicList('weather', campaignId));
    const { unmount: unmount2 } = renderHook(() => useDynamicList('status', campaignId));
    const { unmount: unmount3 } = renderHook(() => useDynamicList('type', campaignId));

    expect(unsubs).toHaveLength(5);

    // Unmount 1
    unmount1();
    unsubs.forEach((unsub) => expect(unsub).not.toHaveBeenCalled());

    // Unmount 2
    unmount2();
    unsubs.forEach((unsub) => expect(unsub).not.toHaveBeenCalled());

    // Unmount 3 -> refCount = 0, unsubscribes
    unmount3();
    unsubs.forEach((unsub) => expect(unsub).toHaveBeenCalledTimes(1));
  });

  it('keeps different campaign ID subscriptions independent without clashing or unsubscribing the other', () => {
    const campaignId1 = 'campaign-A';
    const campaignId2 = 'campaign-B';

    const campaign1Unsubs: Mock[] = [];
    const campaign2Unsubs: Mock[] = [];

    mockOnSnapshot.mockImplementation((ref) => {
      const unsub = vi.fn();
      if (ref.pathSegments.includes(campaignId1)) {
        campaign1Unsubs.push(unsub);
      } else if (ref.pathSegments.includes(campaignId2)) {
        campaign2Unsubs.push(unsub);
      }
      return unsub;
    });

    const { unmount: unmount1 } = renderHook(() => useDynamicList('weather', campaignId1));
    expect(campaign1Unsubs).toHaveLength(5);

    const { unmount: unmount2 } = renderHook(() => useDynamicList('status', campaignId2));
    expect(campaign2Unsubs).toHaveLength(5);

    // Unmount Campaign A
    unmount1();
    campaign1Unsubs.forEach((unsub) => expect(unsub).toHaveBeenCalledTimes(1));
    campaign2Unsubs.forEach((unsub) => expect(unsub).not.toHaveBeenCalled());

    // Unmount Campaign B
    unmount2();
    campaign2Unsubs.forEach((unsub) => expect(unsub).toHaveBeenCalledTimes(1));
  });

  it('dispatches fetchAllPokeApiData if PokeAPI data is not loaded', () => {
    mockState.pokeApi.hasLoaded = false;
    mockState.pokeApi.isLoading = false;

    renderHook(() => useDynamicList('weather', 'campaign-123'));

    expect(mockDispatch).toHaveBeenCalledWith({ type: 'pokeApi/fetchAllData' });
  });

  it('correctly maps and sorts different sources', () => {
    const { result: weatherResult } = renderHook(() => useDynamicList('weather', 'campaign-123'));
    // defaultWeather: ['Clear', 'Rain'], customWeather: ['Acid Rain'] -> sorted
    expect(weatherResult.current).toEqual(['Acid Rain', 'Clear', 'Rain']);

    const { result: statusResult } = renderHook(() => useDynamicList('status', 'campaign-123'));
    // defaultStatus: ['Burn', 'Freeze'], customStatus: ['Cursed']
    expect(statusResult.current).toEqual(['Burn', 'Cursed', 'Freeze']);

    const { result: typeResult } = renderHook(() => useDynamicList('type', 'campaign-123'));
    // types: ['fire', 'water'], customTypes: ['Shadow'] -> TitleCased & sorted
    expect(typeResult.current).toEqual(['Fire', 'Shadow', 'Water']);

    const { result: itemResult } = renderHook(() => useDynamicList('item', 'campaign-123'));
    // items: ['potion', 'poke-ball'], customItems: ['custom-potion'] -> split-dash TitleCased & sorted
    expect(itemResult.current).toEqual(['Custom Potion', 'Poke Ball', 'Potion']);

    const { result: hazardResult } = renderHook(() => useDynamicList('hazard', 'campaign-123'));
    // defaultHazard: ['Spikes'], customHazard: ['Stealth Spikes']
    expect(hazardResult.current).toEqual(['Spikes', 'Stealth Spikes']);

    const { result: moveCatResult } = renderHook(() => useDynamicList('move_category', 'campaign-123'));
    // defaultMoveCategory: ['Physical', 'Special', 'Status']
    expect(moveCatResult.current).toEqual(['Physical', 'Special', 'Status']);
  });
});
