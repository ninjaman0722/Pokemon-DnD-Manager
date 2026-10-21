/**
 * Native drag image for a Pokémon slot: the slot's sprite, held at the point where it was grabbed, so the sprite
 * stays under the cursor. A grab outside the sprite (on the name or HP bar) is clamped to the sprite's nearest
 * edge, so the sprite still touches the cursor instead of floating away from it.
 */
export function setSlotDragImage(e: Pick<DragEvent, 'clientX' | 'clientY' | 'dataTransfer'>, slotEl: Element): void {
  if (!e.dataTransfer) return;
  const sprite = slotEl.querySelector('[data-slot]') ?? slotEl;
  const rect = sprite.getBoundingClientRect();
  const clamp = (v: number, max: number) => (Number.isFinite(v) ? Math.round(Math.min(Math.max(v, 0), Math.max(max, 0))) : Math.round(max / 2));
  e.dataTransfer.setDragImage(sprite, clamp(e.clientX - rect.left, rect.width), clamp(e.clientY - rect.top, rect.height));
  e.dataTransfer.effectAllowed = 'move';
}
