// Box wallpapers are flat tints (SYSTEM.md §1: no gradients or blur), so they read in light and dark modes.
export const BASE_COLORS = [
  { id: 'default', label: 'Default Theme', bgClass: 'bg-[var(--bg-surface)] border-[var(--border-subtle)]' },
  { id: 'red', label: 'Magma Red', bgClass: 'bg-alert-500/10 border-alert-500/40' },
  { id: 'green', label: 'Forest Green', bgClass: 'bg-leaf-500/10 border-leaf-500/40' },
  { id: 'blue', label: 'Ocean Blue', bgClass: 'bg-frost-500/10 border-frost-500/40' },
  { id: 'purple', label: 'Misty Purple', bgClass: 'bg-dusk-500/10 border-dusk-500/40' },
  { id: 'pink', label: 'Cyber Pink', bgClass: 'bg-orchid-500/10 border-orchid-500/40' },
  { id: 'orange', label: 'Amber Orange', bgClass: 'bg-ember-500/10 border-ember-500/40' }
];

/** A painted slot: a stronger tint of the hue; the border/ring carry the Outer Glow and Cyber styles. */
export const SLOT_COLORS: Record<string, { bg: string; border: string; ring: string }> = {
  default: { bg: 'bg-[var(--bg-panel)]', border: 'border-[var(--text-subtle)]', ring: 'ring-[var(--text-subtle)]/40' },
  red: { bg: 'bg-alert-500/20', border: 'border-alert-500/70', ring: 'ring-alert-500/40' },
  green: { bg: 'bg-leaf-500/20', border: 'border-leaf-500/70', ring: 'ring-leaf-500/40' },
  blue: { bg: 'bg-frost-500/20', border: 'border-frost-500/70', ring: 'ring-frost-500/40' },
  purple: { bg: 'bg-dusk-500/20', border: 'border-dusk-500/70', ring: 'ring-dusk-500/40' },
  pink: { bg: 'bg-orchid-500/20', border: 'border-orchid-500/70', ring: 'ring-orchid-500/40' },
  orange: { bg: 'bg-ember-500/20', border: 'border-ember-500/70', ring: 'ring-ember-500/40' },
};

export const TEXTURE_PATTERNS = [
  { id: 'none', label: 'None' },
  { id: 'dots', label: 'Retro Dots' },
  { id: 'stripes', label: 'Retro Scanlines' },
  { id: 'grid', label: 'Synthwave Grid' }
];

export const STYLE_EFFECTS = [
  { id: 'solid', label: 'Clean Border' },
  { id: 'glow', label: 'Outer Glow' },
  { id: 'cyber', label: 'Cyber Brackets' }
];
