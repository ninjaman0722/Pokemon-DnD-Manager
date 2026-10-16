import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'status' | 'default' | 'primary' | 'secondary';
  color?: string; // Optional custom colour classes
  className?: string;
  onClick?: () => void;
}

const VARIANT_STYLES: Record<NonNullable<BadgeProps['variant']>, string> = {
  default: 'bg-[var(--bg-raised)] text-[var(--text-core)] border-[var(--border-subtle)]',
  status: 'bg-[var(--color-status-brn)]/20 text-[var(--color-status-brn)] border-[var(--color-status-brn)]/50',
  primary: 'bg-[var(--color-primary)]/15 text-[var(--color-primary)] border-[var(--color-primary)]/40',
  secondary: 'bg-[var(--color-secondary)]/15 text-[var(--color-secondary)] border-[var(--color-secondary)]/40',
};

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'default', color, className = '', onClick }) => {
  // Type pills are the TypeBadge atom; this is the neutral/status tag.
  const shape = 'normal-case font-bold tracking-wider px-2 py-0.5 rounded-sm border text-[10px]';
  // A custom colour replaces the variant colours, except on primary/secondary.
  const colors = color && variant !== 'primary' && variant !== 'secondary' ? color : VARIANT_STYLES[variant];

  const Tag = onClick ? 'button' : 'span';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      data-testid="badge"
      className={`${shape} ${colors} inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-all duration-300 hover:scale-105 ${onClick ? 'cursor-pointer' : 'cursor-default'} ${className}`}
    >
      {children}
    </Tag>
  );
};
