import React from 'react';

// Surfaces per DOCS/design/SYSTEM.md §1: cards never cast shadows; depth comes from the background step plus a
// 1px border. Only `overlay` (modals, drawers, popovers that float over the page) gets an elevation token.
//   panel   – page columns, cards, modal body (--bg-panel)
//   well    – content inset inside a panel (--bg-surface); `surface` is the old name
//   dashed  – empty slots / add targets; `ghost` is the old name
//   pop     – menus / popovers / dropdown panels anchored to something (--shadow-pop)
//   overlay – modals, drawers, sheets (--shadow-overlay, --radius-overlay)
// `glass` is kept as an alias of `panel` (no blur, no translucency). `elevation` is accepted for old callers and
// ignored; `accent` only tints an interactive card's hover border.
type Variant = 'panel' | 'well' | 'dashed' | 'pop' | 'overlay' | 'surface' | 'ghost' | 'glass';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  variant?: Variant;
  accent?: 'primary' | 'secondary' | 'none';
  interactive?: boolean;
  elevation?: number;
}

const PADDINGS = {
  none: '',
  sm: 'p-card-sm',
  md: 'p-card',
  lg: 'p-panel',
};

const PANEL = 'rounded-card bg-[var(--bg-panel)] border border-[var(--border-subtle)]';
const WELL = 'rounded-card bg-[var(--bg-surface)] border border-[var(--border-subtle)]';
const DASHED = 'rounded-card bg-transparent border border-dashed border-[var(--border-subtle)] hover:bg-[var(--bg-raised)]';
const VARIANTS: Record<Variant, string> = {
  panel: PANEL,
  glass: PANEL,
  well: WELL,
  surface: WELL,
  dashed: DASHED,
  ghost: DASHED,
  pop: `${PANEL} shadow-pop`,
  overlay: 'rounded-overlay bg-[var(--bg-panel)] border border-[var(--border-subtle)] shadow-overlay',
};

const HOVER_BORDER = {
  primary: 'hover:border-[var(--color-primary)]',
  secondary: 'hover:border-[var(--color-secondary)]',
  none: 'hover:border-[var(--text-subtle)]',
};

export const Card: React.FC<CardProps> = ({
  children,
  padding = 'md',
  variant = 'panel',
  accent = 'primary',
  interactive = false,
  elevation,
  className = '',
  ...props
}) => {
  void elevation;
  const interactiveStyles = interactive
    ? `transition-colors duration-150 hover:bg-[var(--bg-raised)] ${HOVER_BORDER[accent]} cursor-pointer`
    : '';

  return (
    <div
      className={`${VARIANTS[variant]} ${PADDINGS[padding]} ${interactiveStyles} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
