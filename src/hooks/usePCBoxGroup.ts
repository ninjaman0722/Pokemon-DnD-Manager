import { useState } from 'react';
import type { PCBox } from '../schema';
import { showAlert, showConfirm } from '../store/zustand/useDialogStore';
import { deletePokemon } from '../firebase/db';

type Selected = { pokemonId: string; originBoxId: string; originIndex: number };

/** Removes every selected Pokémon from its origin slot in `boxes` (mutates the copy it is given). */
const liftSelected = (boxes: PCBox[], selected: Selected[]) => {
  for (const item of selected) {
    const origin = boxes.find((b) => b.boxID === item.originBoxId);
    if (origin) origin.pokemon[item.originIndex] = null;
  }
};

/** Multi-select in the PC box: pick a group, then drop it into empty slots, move it to another box, or release it. */
export function usePCBoxGroup(boxes: PCBox[], currentBoxIndex: number, save: (updates: { pc_boxes: PCBox[] }) => Promise<unknown>) {
  const [active, setActive] = useState(false);
  const [selected, setSelected] = useState<Selected[]>([]);

  const done = () => { setSelected([]); setActive(false); };

  const toggleActive = () => { setActive(!active); setSelected([]); };

  const toggle = (pokemonId: string, index: number) => {
    setSelected(selected.some((s) => s.pokemonId === pokemonId)
      ? selected.filter((s) => s.pokemonId !== pokemonId)
      : [...selected, { pokemonId, originBoxId: boxes[currentBoxIndex].boxID, originIndex: index }]);
  };

  /** Drop the group into the current box's empty slots, starting at `start` and wrapping around. */
  const fillAndDrop = async (start: number) => {
    if (selected.length === 0) return;
    const newBoxes = structuredClone(boxes);
    const target = newBoxes[currentBoxIndex];
    const order = [...Array(30).keys()].map((i) => (start + i) % 30);
    const empty = order.filter((i) => target.pokemon[i] === null);
    if (empty.length < selected.length) {
      showAlert(`This box only has ${empty.length} empty slot(s), but you are dropping ${selected.length} Pokémon.`, "Insufficient Space");
      return;
    }
    liftSelected(newBoxes, selected);
    selected.forEach((item, i) => { target.pokemon[empty[i]] = item.pokemonId; });
    try {
      await save({ pc_boxes: newBoxes });
      done();
    } catch (err) {
      console.error("Failed to execute group fill and drop", err);
    }
  };

  const moveToBox = async (targetIndex: number) => {
    if (targetIndex === currentBoxIndex || !boxes[targetIndex]) return;
    const newBoxes = structuredClone(boxes);
    const target = newBoxes[targetIndex];
    const free = target.pokemon.flatMap((id, i) => (id === null ? [i] : []));
    if (free.length < selected.length) {
      showAlert(`The destination box only has ${free.length} slot(s) free, but you selected ${selected.length} Pokémon.`, "Insufficient Box Space");
      return;
    }
    liftSelected(newBoxes, selected);
    selected.forEach((item, i) => { target.pokemon[free[i]] = item.pokemonId; });
    await save({ pc_boxes: newBoxes });
    done();
  };

  const release = async () => {
    if (!await showConfirm(
      `Are you sure you want to permanently release all ${selected.length} selected Pokémon? Releasing them removes them completely from this trainer's custody. This action cannot be undone.`,
      { title: "Release Pokémon Group", confirmText: "Release Pokémon", isDangerous: true },
    )) return;
    const newBoxes = structuredClone(boxes);
    liftSelected(newBoxes, selected);
    // Empty the slots first, so a failed delete can only leave an unreferenced record, never a box pointing at a deleted Pokémon.
    await save({ pc_boxes: newBoxes });
    await Promise.all(selected.map((s) => deletePokemon(s.pokemonId)));
    done();
  };

  return { active, toggleActive, selected, toggle, fillAndDrop, moveToBox, release, clear: () => setSelected([]) };
}
