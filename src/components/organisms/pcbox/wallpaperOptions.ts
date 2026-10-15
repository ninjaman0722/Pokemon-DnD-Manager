export const BASE_COLORS = [
  { id: 'default', label: 'Default Theme', bgClass: 'bg-[var(--bg-panel)] border-[var(--border-subtle)] text-[var(--text-core)]' },
  { id: 'red', label: 'Magma Red', bgClass: 'bg-gradient-to-br from-alert-950/80 to-alert-900/60 border-[var(--color-danger)]/40 text-[var(--color-danger)]' },
  { id: 'green', label: 'Forest Green', bgClass: 'bg-gradient-to-br from-jade-950/80 to-leaf-950/60 border-[var(--color-success)]/40 text-[var(--color-success)]' },
  { id: 'blue', label: 'Ocean Blue', bgClass: 'bg-gradient-to-br from-frost-950/80 to-ocean-950/60 border-frost-700/40 text-frost-100' },
  { id: 'purple', label: 'Misty Purple', bgClass: 'bg-gradient-to-br from-dusk-950/80 to-twilight-950/60 border-dusk-700/40 text-dusk-100' },
  { id: 'pink', label: 'Cyber Pink', bgClass: 'bg-gradient-to-br from-arcane-950/90 to-orchid-950/80 border-orchid-600/40 text-orchid-100' },
  { id: 'orange', label: 'Amber Orange', bgClass: 'bg-gradient-to-br from-highlight-950/80 to-ember-950/60 border-ember-700/40 text-ember-100' }
];

export const TEXTURE_PATTERNS = [
  { id: 'none', label: 'Plain Gradient' },
  { id: 'dots', label: 'Retro Dots' },
  { id: 'stripes', label: 'Retro Scanlines' },
  { id: 'grid', label: 'Synthwave Grid' }
];

export const STYLE_EFFECTS = [
  { id: 'solid', label: 'Clean Border' },
  { id: 'glow', label: 'Outer Glow' },
  { id: 'cyber', label: 'Glowing Cyber Brackets' }
];
