import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { fetchItemList, fetchTypes } from '../../utils/pokeApi';

export const fetchAllPokeApiData = createAsyncThunk(
  'pokeApi/fetchAllData',
  async (_, { rejectWithValue }) => {
    try {
      const [items, types] = await Promise.all([
        fetchItemList(2000),
        fetchTypes()
      ]);
      return { items, types };
    } catch (err: any) {
      return rejectWithValue(err.message || 'Failed to fetch PokeAPI lists');
    }
  }
);

interface PokeApiState {
  items: string[];
  types: string[];
  isLoading: boolean;
  error: string | null;
  hasLoaded: boolean;
}

const initialState: PokeApiState = {
  items: [],
  types: [],
  isLoading: false,
  error: null,
  hasLoaded: false,
};

export const pokeApiSlice = createSlice({
  name: 'pokeApi',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchAllPokeApiData.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchAllPokeApiData.fulfilled, (state, action) => {
        state.items = action.payload.items;
        state.types = action.payload.types;
        state.isLoading = false;
        state.hasLoaded = true;
      })
      .addCase(fetchAllPokeApiData.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export default pokeApiSlice.reducer;
