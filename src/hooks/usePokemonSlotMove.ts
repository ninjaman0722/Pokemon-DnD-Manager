import { useDragStore, type SlotDestination } from '../store/zustand/useDragStore';
import { showAlert } from '../store/zustand/useDialogStore';
import { pokemonAt, isSameSlot, movePokemonSlot } from '../utils/movePokemonSlot';
import type { PCBox, PokemonInstance } from '../schema';

/**
 * Click-to-pick-up / click-to-drop for party and PC box slots (TrainerManager and PCBoxGrid).
 * Returns the slot click handler.
 */
export function usePokemonSlotMove(
  trainer: { active_party?: (string | null)[]; pc_boxes?: PCBox[] } | undefined,
  allPokemon: PokemonInstance[],
  save: (updates: { active_party: string[]; pc_boxes: PCBox[] }) => Promise<unknown>,
) {
  const heldPokemon = useDragStore((s) => s.heldPokemon);
  const setHeldPokemon = useDragStore((s) => s.setHeldPokemon);

  return async (slot: SlotDestination) => {
    if (!trainer) return;

    if (!heldPokemon) {
      const id = pokemonAt(trainer, slot);
      const p = id ? allPokemon.find((pi) => pi.id === id) : undefined;
      if (id && p) {
        setHeldPokemon({ pokemonId: id, origin: slot, spriteUrl: p.sprite_url, isShiny: p.is_shiny, gender: p.gender as any });
      }
      return;
    }

    if (isSameSlot(heldPokemon.origin, slot)) {
      setHeldPokemon(null);
      return;
    }

    const updates = movePokemonSlot(trainer, heldPokemon.origin, slot, heldPokemon.pokemonId);
    if (!updates) {
      showAlert('Party is full!', 'Party Full');
      setHeldPokemon(null);
      return;
    }
    try {
      await save(updates);
      setHeldPokemon(null);
    } catch (err) {
      console.error('Failed to move pokemon', err);
    }
  };
}
