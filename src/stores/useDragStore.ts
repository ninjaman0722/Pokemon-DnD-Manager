import { create } from 'zustand';

export type SlotDestination = { type: 'ROSTER' | 'BOX', index: number, boxId?: string };

export type HeldPokemon = {
  pokemonId: string;
  origin: SlotDestination;
  spriteUrl: string;
  isShiny: boolean;
  gender?: 'Male' | 'Female' | 'Genderless';
};

interface DragStore {
  heldPokemon: HeldPokemon | null;
  setHeldPokemon: (pokemon: HeldPokemon | null) => void;
  mousePos: { x: number; y: number };
  setMousePos: (pos: { x: number; y: number }) => void;
}

export const useDragStore = create<DragStore>((set) => ({
  heldPokemon: null,
  setHeldPokemon: (pokemon) => set({ heldPokemon: pokemon }),
  mousePos: { x: 0, y: 0 },
  setMousePos: (pos) => set({ mousePos: pos }),
}));