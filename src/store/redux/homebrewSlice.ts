import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

export interface HomebrewState {
  // Default lists (mechanics not natively in PokeAPI)
  defaultWeather: string[];
  defaultStatus: string[];
  defaultHazard: string[];
  defaultMoveCategory: string[];

  // Custom homebrew additions per campaign
  customWeather: string[];
  customStatus: string[];
  customHazard: string[];
  customItems: string[];
  customTypes: string[];

  // Status flags
  hasLoadedCampaignId: string | null;
}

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

  hasLoadedCampaignId: null
};

export const homebrewSlice = createSlice({
  name: 'homebrew',
  initialState,
  reducers: {
    addCustomWeather: (state, action: PayloadAction<string>) => {
      if (!state.customWeather.includes(action.payload)) {
        state.customWeather.push(action.payload);
      }
    },
    removeCustomWeather: (state, action: PayloadAction<string>) => {
      state.customWeather = state.customWeather.filter(w => w !== action.payload);
    },
    addCustomStatus: (state, action: PayloadAction<string>) => {
      if (!state.customStatus.includes(action.payload)) {
        state.customStatus.push(action.payload);
      }
    },
    removeCustomStatus: (state, action: PayloadAction<string>) => {
      state.customStatus = state.customStatus.filter(s => s !== action.payload);
    },
    addCustomHazard: (state, action: PayloadAction<string>) => {
      if (!state.customHazard.includes(action.payload)) {
        state.customHazard.push(action.payload);
      }
    },
    removeCustomHazard: (state, action: PayloadAction<string>) => {
      state.customHazard = state.customHazard.filter(h => h !== action.payload);
    },
    addCustomItem: (state, action: PayloadAction<string>) => {
      if (!state.customItems.includes(action.payload)) {
        state.customItems.push(action.payload);
      }
    },
    removeCustomItem: (state, action: PayloadAction<string>) => {
      state.customItems = state.customItems.filter(i => i !== action.payload);
    },
    addCustomType: (state, action: PayloadAction<string>) => {
      if (!state.customTypes.includes(action.payload)) {
        state.customTypes.push(action.payload);
      }
    },
    removeCustomType: (state, action: PayloadAction<string>) => {
      state.customTypes = state.customTypes.filter(t => t !== action.payload);
    },
    setHomebrewData: (state, action: PayloadAction<{
      campaignId: string;
      customWeather: string[];
      customStatus: string[];
      customHazard: string[];
      customItems: string[];
      customTypes: string[];
    }>) => {
      state.customWeather = action.payload.customWeather;
      state.customStatus = action.payload.customStatus;
      state.customHazard = action.payload.customHazard;
      state.customItems = action.payload.customItems;
      state.customTypes = action.payload.customTypes;
      state.hasLoadedCampaignId = action.payload.campaignId;
    },
    clearHomebrewData: (state) => {
      state.customWeather = [];
      state.customStatus = [];
      state.customHazard = [];
      state.customItems = [];
      state.customTypes = [];
      state.hasLoadedCampaignId = null;
    }
  }
});

export const {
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
  clearHomebrewData
} = homebrewSlice.actions;

export default homebrewSlice.reducer;
