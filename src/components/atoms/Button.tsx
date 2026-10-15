import { forwardRef } from 'react';
import { Button as MUIButton } from '@mui/material';
import type { ButtonProps as MUIButtonProps } from '@mui/material';

type ButtonVariant = 'primary' | 'danger' | 'ghost' | 'action' | 'success' | 'outline' | 'secondary';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<MUIButtonProps, 'variant' | 'size'> {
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
  const baseStyles = "max-sm:min-h-11 max-sm:min-w-11 font-display font-bold rounded-xl transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed normal-case tracking-normal";
  
  // Padding, height and text size per size. A caller's className that sets one of these
  // (p-1.5, h-8, text-xs, or a width for icon-only buttons) replaces that part, because
  // Tailwind sorts px- after p- and the size class would otherwise win. min-h (not h) lets
  // a long label wrap inside the button instead of spilling out. sm is 44px on phones.
  const sizes = {
    sm: { pad: "px-3 py-1.5", h: "min-h-11 sm:min-h-9", text: "text-sm" },
    md: { pad: "px-5 py-2.5", h: "min-h-11", text: "text-base" },
    lg: { pad: "px-8 py-3.5", h: "min-h-[3.375rem]", text: "text-lg" }
  };
  const callerSets = (re: RegExp) => className.split(/\s+/).some(c => re.test(c.split(':').pop()!.replace(/^!/, '')));
  const sizeStyles = [
    callerSets(/^(p[xytrbl]?|w|size)-/) ? '' : sizes[size].pad,
    callerSets(/^(min-)?(h|size)-/) ? '' : sizes[size].h,
    callerSets(/^text-(xs|sm|base|lg|[2-9]?xl|\[\d)/) ? '' : sizes[size].text,
  ].join(' ');

  const variants = {
    primary: "!bg-[var(--color-primary)] hover:!opacity-90 !text-[var(--color-on-primary)] shadow-[var(--shadow-card)] border-2 !border-[var(--color-primary)] hover:shadow-[var(--shadow-card)] hover:-translate-y-0.5",
    secondary: "!bg-[var(--color-secondary)] hover:!opacity-90 !text-[var(--color-on-secondary)] shadow-[var(--shadow-card)] border-2 !border-[var(--color-secondary)] hover:shadow-[var(--shadow-card)] hover:-translate-y-0.5",
    success: "!bg-[var(--color-hp-high)] hover:!opacity-90 !text-[var(--color-success)] shadow-[var(--shadow-card)] border-2 !border-[var(--color-hp-high)] hover:-translate-y-0.5",
    danger: "!bg-[var(--color-hp-low)]/20 hover:!bg-[var(--color-hp-low)]/40 border-2 !border-[var(--color-hp-low)]/50 !text-[var(--color-hp-low)] hover:shadow-[var(--shadow-card)]",
    ghost: "!bg-transparent !text-[var(--text-subtle)] hover:!text-[var(--text-core)] hover:!bg-[var(--bg-raised)]",
    action: "!bg-[var(--bg-panel)] hover:!bg-[var(--bg-raised)] hover:!border-[var(--color-primary)]/50 !border-2 !border-[var(--border-subtle)] !text-[var(--text-core)] shadow-md",
    outline: "!bg-transparent !border-2 !border-[var(--border-subtle)] !text-[var(--text-core)] hover:!border-[var(--color-primary)] hover:!bg-[var(--color-primary)]/10"
  };

  const selectedStyles = selected ? "!border-[var(--color-secondary)] !bg-[var(--color-secondary)]/20 !text-[var(--text-core)] shadow-[var(--shadow-card)] !border-2 shadow-[var(--shadow-card)]" : "";

  const muiVariant = variant === 'ghost' ? 'text' : (variant === 'outline' || variant === 'action') ? 'outlined' : 'contained';

  return (
    <MUIButton
      ref={ref}
      fullWidth={fullWidth}
      disableRipple={false}
      variant={muiVariant}
      className={`${baseStyles} ${sizeStyles} ${selected ? selectedStyles : variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </MUIButton>
  );
});

Button.displayName = 'Button';