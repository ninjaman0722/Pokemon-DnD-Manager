import { describe, it, expect, vi, beforeEach } from 'vitest';
import pokeApiReducer, { fetchAllPokeApiData } from '../pokeApiSlice';
import { fetchItemList, fetchTypes } from '../../../utils/pokeApi';
import { configureStore } from '@reduxjs/toolkit';

vi.mock('../../../utils/pokeApi', () => ({
  fetchItemList: vi.fn(),
  fetchTypes: vi.fn(),
}));

describe('pokeApiSlice', () => {
  const initialState = {
    items: [],
    types: [],
    isLoading: false,
    error: null,
    hasLoaded: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the initial state by default', () => {
    expect(pokeApiReducer(undefined, { type: 'unknown' })).toEqual(initialState);
  });

  describe('fetchAllPokeApiData thunk', () => {
    it('sets isLoading to true and resets error on pending status', () => {
      const state = pokeApiReducer(
        { ...initialState, error: 'previous error' },
        fetchAllPokeApiData.pending('', undefined)
      );
      expect(state.isLoading).toBe(true);
      expect(state.error).toBeNull();
    });

    it('sets isLoading to false, sets hasLoaded to true, and populates data on fulfilled status', () => {
      const payload = {
        items: ['poke-ball', 'great-ball'],
        types: ['normal', 'fire'],
      };

      const state = pokeApiReducer(
        { ...initialState, isLoading: true },
        fetchAllPokeApiData.fulfilled(payload, '', undefined)
      );

      expect(state.isLoading).toBe(false);
      expect(state.hasLoaded).toBe(true);
      expect(state.items).toEqual(['poke-ball', 'great-ball']);
      expect(state.types).toEqual(['normal', 'fire']);
      expect(state.error).toBeNull();
    });

    it('sets isLoading to false and populates error on rejected status', () => {
      const state = pokeApiReducer(
        { ...initialState, isLoading: true },
        fetchAllPokeApiData.rejected(null, '', undefined, 'Failed to fetch')
      );

      expect(state.isLoading).toBe(false);
      expect(state.hasLoaded).toBe(false);
      expect(state.error).toBe('Failed to fetch');
    });

    it('successfully updates store state via thunk dispatch flow', async () => {
      vi.mocked(fetchItemList).mockResolvedValue(['ultra-ball']);
      vi.mocked(fetchTypes).mockResolvedValue(['electric', 'water']);

      const store = configureStore({
        reducer: {
          pokeApi: pokeApiReducer,
        },
      });

      await store.dispatch(fetchAllPokeApiData());

      const state = store.getState().pokeApi;
      expect(state.isLoading).toBe(false);
      expect(state.hasLoaded).toBe(true);
      expect(state.items).toEqual(['ultra-ball']);
      expect(state.types).toEqual(['electric', 'water']);
      expect(state.error).toBeNull();
    });

    it('handles dispatch failure flow', async () => {
      const errorMsg = 'Network Error';
      vi.mocked(fetchItemList).mockRejectedValue(new Error(errorMsg));
      vi.mocked(fetchTypes).mockResolvedValue([]);

      const store = configureStore({
        reducer: {
          pokeApi: pokeApiReducer,
        },
      });

      await store.dispatch(fetchAllPokeApiData());

      const state = store.getState().pokeApi;
      expect(state.isLoading).toBe(false);
      expect(state.hasLoaded).toBe(false);
      expect(state.error).toBe(errorMsg);
    });
  });
});
