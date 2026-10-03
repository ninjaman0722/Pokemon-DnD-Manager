import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  variant?: 'panel' | 'surface' | 'ghost' | 'glass';
  accent?: 'primary' | 'secondary' | 'none';
  interactive?: boolean;
  elevation?: number;
}

export const Card: React.FC<CardProps> = ({ 
  children, 
  padding = 'md', 
  variant = 'panel',
  accent = 'primary',
  interactive = false,
  elevation = 1,
  className = '', 
  ...props 
}) => {
  const paddings = {
    none: '',
    sm: 'p-2',
    md: 'p-4',
    lg: 'p-6'
  };

  const variants = {
    panel: 'bg-[var(--bg-panel)] border border-[var(--border-subtle)]/75 shadow-[var(--shadow-card)]',
    surface: 'bg-[var(--bg-surface)] border border-[var(--border-subtle)]/75 shadow-inner',
    ghost: 'bg-transparent border border-dashed border-[var(--border-subtle)]/75 hover:bg-[var(--bg-raised)]',
    glass: accent === 'none' 
      ? 'bg-[var(--bg-panel)]/80 backdrop-blur-xl border border-[var(--border-subtle)]/75 shadow-[var(--shadow-glass)]'
      : accent === 'secondary'
        ? 'bg-[var(--bg-panel)]/80 backdrop-blur-xl border border-[var(--color-secondary)]/30 shadow-[var(--shadow-glass)]'
        : 'bg-[var(--bg-panel)]/80 backdrop-blur-xl border border-[var(--color-primary)]/30 shadow-[var(--shadow-glass)]'
  };

  const interactiveStyles = interactive 
    ? accent === 'none'
      ? 'transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-card)] hover:border-[var(--text-subtle)]/50 hover:bg-[var(--bg-raised)] cursor-pointer'
      : accent === 'secondary'
        ? 'transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-card)] hover:border-[var(--color-secondary)]/80 hover:bg-[var(--bg-raised)] cursor-pointer'
        : 'transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-card)] hover:border-[var(--color-primary)]/80 hover:bg-[var(--bg-raised)] cursor-pointer' 
    : '';

  return (
    <div 
      className={`rounded-2xl ${paddings[padding]} ${variants[variant]} ${interactiveStyles} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};