export const BASE_COLORS = [
  { id: 'default', label: 'Default Theme', bgClass: 'bg-[var(--bg-panel)] border-[var(--border-subtle)] text-[var(--text-core)]' },
  { id: 'red', label: 'Magma Red', bgClass: 'bg-gradient-to-br from-red-950/80 to-red-900/60 border-[var(--color-danger)]/40 text-[var(--color-danger)]' },
  { id: 'green', label: 'Forest Green', bgClass: 'bg-gradient-to-br from-emerald-950/80 to-green-950/60 border-[var(--color-success)]/40 text-[var(--color-success)]' },
  { id: 'blue', label: 'Ocean Blue', bgClass: 'bg-gradient-to-br from-cyan-950/80 to-blue-950/60 border-cyan-700/40 text-cyan-100' },
  { id: 'purple', label: 'Misty Purple', bgClass: 'bg-gradient-to-br from-indigo-950/80 to-violet-950/60 border-indigo-700/40 text-indigo-100' },
  { id: 'pink', label: 'Cyber Pink', bgClass: 'bg-gradient-to-br from-purple-950/90 to-fuchsia-950/80 border-fuchsia-600/40 text-fuchsia-100' },
  { id: 'orange', label: 'Amber Orange', bgClass: 'bg-gradient-to-br from-amber-950/80 to-orange-950/60 border-orange-700/40 text-orange-100' }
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
