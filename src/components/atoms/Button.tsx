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
    lg: "px-8 py-3.5 text-lg h-[54px]"
  };

  const variants = {
    primary: "!bg-[var(--color-primary)] hover:!opacity-90 !text-white shadow-[0_0_20px_var(--color-primary)] border-2 !border-[var(--color-primary)] hover:shadow-[0_0_30px_var(--color-primary)] hover:-translate-y-0.5",
    secondary: "!bg-[var(--color-secondary)] hover:!opacity-90 !text-white shadow-[0_0_20px_var(--color-secondary)] border-2 !border-[var(--color-secondary)] hover:shadow-[0_0_30px_var(--color-secondary)] hover:-translate-y-0.5",
    success: "!bg-[var(--color-hp-high)] hover:!opacity-90 !text-[#052e16] shadow-[0_0_15px_var(--color-hp-high)] border-2 !border-[var(--color-hp-high)] hover:-translate-y-0.5",
    danger: "!bg-[var(--color-hp-low)]/20 hover:!bg-[var(--color-hp-low)]/40 border-2 !border-[var(--color-hp-low)]/50 !text-[var(--color-hp-low)] hover:shadow-[0_0_15px_rgba(239,68,68,0.4)]",
    ghost: "!bg-transparent !text-[var(--text-core)] opacity-70 hover:opacity-100 hover:!bg-[var(--bg-raised)]",
    action: "!bg-[var(--bg-panel)] hover:!bg-[var(--bg-raised)] hover:!border-[var(--color-primary)]/50 !border-2 !border-[var(--border-subtle)] !text-[var(--text-core)] shadow-md",
    outline: "!bg-transparent !border-2 !border-[var(--border-subtle)] !text-[var(--text-core)] hover:!border-[var(--color-brand)] hover:!bg-[var(--color-brand)]/10"
  };

  const selectedStyles = selected ? "!border-[var(--color-secondary)] !bg-[var(--color-secondary)]/20 !text-[var(--color-secondary)] shadow-[inset_0_0_15px_rgba(0,0,0,0.15)] !border-2 shadow-[0_0_15px_var(--color-secondary)]" : "";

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