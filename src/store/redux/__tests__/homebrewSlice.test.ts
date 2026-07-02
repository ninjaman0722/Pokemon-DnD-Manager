import { describe, it, expect } from 'vitest';
import type { HomebrewState } from '../homebrewSlice';
import homebrewReducer, {
  addCustomWeather,
  removeCustomWeather,
  addCustomStatus,
  removeCustomStatus,
  addCustomHazard,
  removeCustomHazard,
  addCustomItem,
  removeCustomItem,
  addCustomType,
  removeCustomType,
  setHomebrewData,
  clearHomebrewData,
} from '../homebrewSlice';

describe('homebrewSlice', () => {
  const initialState: HomebrewState = {
    defaultWeather: ['Clear', 'Rain', 'Harsh Sunlight', 'Sandstorm', 'Hail', 'Snow'],
    defaultStatus: ['Burn', 'Freeze', 'Paralysis', 'Poison', 'Badly Poison', 'Sleep', 'Confusion', 'Flinch'],
    defaultHazard: ['Stealth Rock', 'Spikes', 'Toxic Spikes', 'Sticky Web'],
    defaultMoveCategory: ['Physical', 'Special', 'Status', 'Any'],
    customWeather: [],
    customStatus: [],
    customHazard: [],
    customItems: [],
    customTypes: [],
    hasLoadedCampaignId: null,
  };

  it('returns initial state by default', () => {
    expect(homebrewReducer(undefined, { type: 'unknown' })).toEqual(initialState);
  });

  describe('customWeather actions', () => {
    it('adds custom weather if not already present', () => {
      const state = homebrewReducer(initialState, addCustomWeather('Acid Rain'));
      expect(state.customWeather).toEqual(['Acid Rain']);

      // Attempt to add duplicate
      const nextState = homebrewReducer(state, addCustomWeather('Acid Rain'));
      expect(nextState.customWeather).toEqual(['Acid Rain']);
    });

    it('removes custom weather correctly', () => {
      const stateWithWeather = {
        ...initialState,
        customWeather: ['Acid Rain', 'Delta Stream'],
      };
      const state = homebrewReducer(stateWithWeather, removeCustomWeather('Acid Rain'));
      expect(state.customWeather).toEqual(['Delta Stream']);
    });
  });

  describe('customStatus actions', () => {
    it('adds custom status', () => {
      const state = homebrewReducer(initialState, addCustomStatus('Bleed'));
      expect(state.customStatus).toEqual(['Bleed']);
    });

    it('removes custom status', () => {
      const stateWithStatus = { ...initialState, customStatus: ['Bleed'] };
      const state = homebrewReducer(stateWithStatus, removeCustomStatus('Bleed'));
      expect(state.customStatus).toEqual([]);
    });
  });

  describe('customHazard actions', () => {
    it('adds custom hazard', () => {
      const state = homebrewReducer(initialState, addCustomHazard('Caltrops'));
      expect(state.customHazard).toEqual(['Caltrops']);
    });

    it('removes custom hazard', () => {
      const stateWithHazard = { ...initialState, customHazard: ['Caltrops'] };
      const state = homebrewReducer(stateWithHazard, removeCustomHazard('Caltrops'));
      expect(state.customHazard).toEqual([]);
    });
  });

  describe('customItem actions', () => {
    it('adds custom item', () => {
      const state = homebrewReducer(initialState, addCustomItem('Dragon Scale'));
      expect(state.customItems).toEqual(['Dragon Scale']);
    });

    it('removes custom item', () => {
      const stateWithItem = { ...initialState, customItems: ['Dragon Scale'] };
      const state = homebrewReducer(stateWithItem, removeCustomItem('Dragon Scale'));
      expect(state.customItems).toEqual([]);
    });
  });

  describe('customType actions', () => {
    it('adds custom type', () => {
      const state = homebrewReducer(initialState, addCustomType('Cosmic'));
      expect(state.customTypes).toEqual(['Cosmic']);
    });

    it('removes custom type', () => {
      const stateWithType = { ...initialState, customTypes: ['Cosmic'] };
      const state = homebrewReducer(stateWithType, removeCustomType('Cosmic'));
      expect(state.customTypes).toEqual([]);
    });
  });

  describe('setHomebrewData & clearHomebrewData', () => {
    it('sets all homebrew data at once', () => {
      const payload = {
        campaignId: 'camp-xyz',
        customWeather: ['Acid Rain'],
        customStatus: ['Bleed'],
        customHazard: ['Caltrops'],
        customItems: ['Dragon Scale'],
        customTypes: ['Cosmic'],
      };

      const state = homebrewReducer(initialState, setHomebrewData(payload));
      expect(state.hasLoadedCampaignId).toBe('camp-xyz');
      expect(state.customWeather).toEqual(['Acid Rain']);
      expect(state.customStatus).toEqual(['Bleed']);
      expect(state.customHazard).toEqual(['Caltrops']);
      expect(state.customItems).toEqual(['Dragon Scale']);
      expect(state.customTypes).toEqual(['Cosmic']);
    });

    it('clears all homebrew data', () => {
      const populatedState: HomebrewState = {
        ...initialState,
        hasLoadedCampaignId: 'camp-xyz',
        customWeather: ['Acid Rain'],
        customStatus: ['Bleed'],
        customHazard: ['Caltrops'],
        customItems: ['Dragon Scale'],
        customTypes: ['Cosmic'],
      };

      const state = homebrewReducer(populatedState, clearHomebrewData());
      expect(state.hasLoadedCampaignId).toBeNull();
      expect(state.customWeather).toEqual([]);
      expect(state.customStatus).toEqual([]);
      expect(state.customHazard).toEqual([]);
      expect(state.customItems).toEqual([]);
      expect(state.customTypes).toEqual([]);
    });
  });
});
