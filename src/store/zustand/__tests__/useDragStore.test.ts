import { describe, it, expect, beforeEach } from 'vitest';
import { useDragStore } from '../useDragStore';
import type { HeldPokemon } from '../useDragStore';

describe('useDragStore', () => {
  beforeEach(() => {
    // Reset Zustand store state before each test
    useDragStore.setState({
      heldPokemon: null,
      mousePos: { x: 0, y: 0 },
    });
  });

  it('should initialize with default values', () => {
    const state = useDragStore.getState();
    expect(state.heldPokemon).toBeNull();
    expect(state.mousePos).toEqual({ x: 0, y: 0 });
  });

  it('should update mouse coordinates correctly', () => {
    useDragStore.getState().setMousePos({ x: 150, y: 250 });

    const state = useDragStore.getState();
    expect(state.mousePos).toEqual({ x: 150, y: 250 });
  });

  it('should set and reset held pokemon correctly', () => {
    const mockHeldPokemon: HeldPokemon = {
      pokemonId: 'pika-123',
      origin: { type: 'ROSTER', index: 0 },
      spriteUrl: 'pikachu.png',
      isShiny: false,
      gender: 'Male',
    };

    useDragStore.getState().setHeldPokemon(mockHeldPokemon);
    expect(useDragStore.getState().heldPokemon).toEqual(mockHeldPokemon);

    // Reset back to null
    useDragStore.getState().setHeldPokemon(null);
    expect(useDragStore.getState().heldPokemon).toBeNull();
  });
});
