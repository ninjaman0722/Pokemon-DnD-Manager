import React from 'react';
import { TYPE_COLORS } from '../../utils/constants';
import { displayName, isHomebrewId } from '../../utils/slug';
import { Typography } from './Typography';

interface TypeBadgeProps {
  type: string;
  size?: 'sm' | 'md';
  /** Fill for a custom (homebrew) type with no --color-type-* variable. Unknown types otherwise show as Normal. */
  color?: string;
  className?: string;
  /** Extra content after the name (e.g. a remove button in an editor). */
  children?: React.ReactNode;
}

// "fire" / "FIRE" -> "Fire": types are Title case everywhere (SYSTEM.md §4, §6); a homebrew type id shows its name.
const label = (type: string) => (isHomebrewId(type) ? displayName(type) : type ? type.charAt(0).toUpperCase() + type.slice(1).toLowerCase() : '');

// The only type pill in the app (SYSTEM.md §6). The fill is the type's --color-type-* variable and the text colour
// is computed from its lightness by the .type-badge rule in index.css, so light types (Grass, Electric, Ice, Ground,
// Bug, Fairy, Steel...) get near-black text and dark ones white: every type passes WCAG AA.
export const TypeBadge: React.FC<TypeBadgeProps> = ({ type, size = 'md', color, className = '', children }) => {
  const key = (type || 'normal').toLowerCase();
  const fill = TYPE_COLORS[key] ? `var(--color-type-${key})` : color || 'var(--color-type-normal)';
  const height = size === 'sm' ? 'h-[18px] px-1.5' : 'h-5 px-2';
  return (
    <Typography
      component="span"
      data-testid="type-badge"
      className={`type-badge inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 rounded-chip text-label tracking-normal ${height} ${className}`}
      style={{ '--type-c': fill } as React.CSSProperties}
    >
      {label(type)}
      {children}
    </Typography>
  );
};
