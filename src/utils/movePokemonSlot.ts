import type { PCBox } from '../schema';
import type { SlotDestination } from '../store/zustand/useDragStore';

interface SlotOwner {
  active_party?: (string | null)[];
  pc_boxes?: PCBox[];
}

/** The Pokémon id in a party or box slot, or null when it is empty. */
export function pokemonAt(trainer: SlotOwner, slot: SlotDestination): string | null {
  if (slot.type === 'ROSTER') return trainer.active_party?.[slot.index] || null;
  return trainer.pc_boxes?.find((b) => b.boxID === slot.boxId)?.pokemon?.[slot.index] || null;
}

export const isSameSlot = (a: SlotDestination, b: SlotDestination) =>
  a.type === b.type && a.index === b.index && a.boxId === b.boxId;

/**
 * Swap the Pokémon in `from` with whatever is in `to` (party or box, either way).
 * Empty party slots are compacted out. Returns null if the party would end up with more than six.
 */
export function movePokemonSlot(trainer: SlotOwner, from: SlotDestination, to: SlotDestination, moving = pokemonAt(trainer, from)) {
  const displaced = pokemonAt(trainer, to);
  const party: (string | null)[] = [...(trainer.active_party || [])];
  while (party.length < 6) party.push(null);
  const boxes = structuredClone(trainer.pc_boxes || []);

  const put = (slot: SlotDestination, id: string | null) => {
    if (slot.type === 'ROSTER') party[slot.index] = id;
    else {
      const box = boxes.find((b) => b.boxID === slot.boxId);
      if (box) box.pokemon[slot.index] = id;
    }
  };
  put(from, displaced);
  put(to, moving);

  const active_party = party.filter((id): id is string => id !== null);
  if (active_party.length > 6) return null;
  return { active_party, pc_boxes: boxes };
}
