import React from 'react';
import { Chip } from '@mui/material';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'type' | 'status' | 'default' | 'primary' | 'secondary';
  color?: string; // Optional custom color mapping
  className?: string;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'default', color, className = '', onClick }) => {
  const isType = variant === 'type';
  const baseStyles = `text-[10px] ${isType
    ? 'uppercase font-black tracking-widest px-0 h-[22px] rounded-full shadow-sm border border-black/10 text-[9px]'
    : 'normal-case font-bold tracking-wider px-2 py-0.5 rounded-sm border h-auto'
    } inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-all duration-300 hover:scale-105 cursor-default`;

  let variantStyles = "bg-[var(--bg-surface)] text-[var(--text-core)] border-[var(--border-subtle)]";

  if (variant === 'status') {
    variantStyles = "bg-[var(--color-status-brn)]/20 text-[var(--color-status-brn)] border-[var(--color-status-brn)]/50";
  } else if (variant === 'primary') {
    variantStyles = "bg-[var(--color-primary)]/15 text-[var(--color-primary)] border-[var(--color-primary)]/40";
  } else if (variant === 'secondary') {
    variantStyles = "bg-[var(--color-secondary)]/15 text-[var(--color-secondary)] border-[var(--color-secondary)]/40";
  } else if (variant === 'type') {
    variantStyles = color || "bg-[var(--bg-surface)] text-[var(--text-core)] border-[var(--border-subtle)]";
  }

  const finalStyles = color && variant !== 'type' && variant !== 'primary' && variant !== 'secondary' ? color : variantStyles;

  return (
    <Chip
      label={children}
      className={`${baseStyles} ${finalStyles} ${className}`}
      onClick={onClick}
      sx={{
        '& .MuiChip-label': {
          paddingLeft: isType ? '12px' : '0px',
          paddingRight: isType ? '12px' : '0px',
          overflow: 'visible',
          textTransform: 'inherit',
          fontWeight: 'inherit',
          fontSize: 'inherit',
          letterSpacing: 'inherit',
        },
        border: 'inherit',
        borderRadius: isType ? '9999px' : '2px',
        backgroundColor: 'inherit',
        color: 'inherit',
        height: 'inherit',
        boxShadow: 'inherit'
      }}
    />
  );
};
