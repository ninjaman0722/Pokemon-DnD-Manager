import { forwardRef } from 'react';
import { Button as MUIButton } from '@mui/material';
import type { ButtonProps as MUIButtonProps } from '@mui/material';

type ButtonVariant = 'primary' | 'danger' | 'ghost' | 'action' | 'success' | 'outline' | 'secondary';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<MUIButtonProps, 'variant' | 'size'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  selected?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({
  children,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  selected = false,
  className = '',
  ...props
}, ref) => {
  const baseStyles = "font-display font-bold rounded-xl transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed normal-case tracking-normal";
  
  const sizes = {
    sm: "px-3 py-1.5 text-sm h-[36px]",
    md: "px-5 py-2.5 text-base h-[44px]", // Satisfies minimum 44px touch targets
    lg: "px-8 py-3.5 text-lg h-[3.375rem]"
  };

  const variants = {
    primary: "!bg-[var(--color-primary)] hover:!opacity-90 !text-white shadow-[var(--shadow-card)] border-2 !border-[var(--color-primary)] hover:shadow-[var(--shadow-card)] hover:-translate-y-0.5",
    secondary: "!bg-[var(--color-secondary)] hover:!opacity-90 !text-white shadow-[var(--shadow-card)] border-2 !border-[var(--color-secondary)] hover:shadow-[var(--shadow-card)] hover:-translate-y-0.5",
    success: "!bg-[var(--color-hp-high)] hover:!opacity-90 !text-[var(--color-success)] shadow-[var(--shadow-card)] border-2 !border-[var(--color-hp-high)] hover:-translate-y-0.5",
    danger: "!bg-[var(--color-hp-low)]/20 hover:!bg-[var(--color-hp-low)]/40 border-2 !border-[var(--color-hp-low)]/50 !text-[var(--color-hp-low)] hover:shadow-[var(--shadow-card)]",
    ghost: "!bg-transparent !text-[var(--text-core)] opacity-70 hover:opacity-100 hover:!bg-[var(--bg-raised)]",
    action: "!bg-[var(--bg-panel)] hover:!bg-[var(--bg-raised)] hover:!border-[var(--color-primary)]/50 !border-2 !border-[var(--border-subtle)] !text-[var(--text-core)] shadow-md",
    outline: "!bg-transparent !border-2 !border-[var(--border-subtle)] !text-[var(--text-core)] hover:!border-[var(--color-primary)] hover:!bg-[var(--color-primary)]/10"
  };

  const selectedStyles = selected ? "!border-[var(--color-secondary)] !bg-[var(--color-secondary)]/20 !text-[var(--color-secondary)] shadow-[var(--shadow-card)] !border-2 shadow-[var(--shadow-card)]" : "";

  const muiVariant = variant === 'ghost' ? 'text' : (variant === 'outline' || variant === 'action') ? 'outlined' : 'contained';

  return (
    <MUIButton
      ref={ref}
      fullWidth={fullWidth}
      disableRipple={false}
      variant={muiVariant}
      className={`${baseStyles} ${sizes[size]} ${selected ? selectedStyles : variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </MUIButton>
  );
});

Button.displayName = 'Button';