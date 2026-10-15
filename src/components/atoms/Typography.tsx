import { Typography as MUITypography } from '@mui/material';
import type { TypographyProps as MUITypographyProps } from '@mui/material';
import { withOverrides } from '../../utils/classOverrides';

type TypographyVariant = 'h1' | 'h2' | 'h3' | 'h4' | 'body' | 'label' | 'caption';
type TypographyColor = 'core' | 'subtle' | 'danger' | 'success' | 'warning' | 'brand';

interface TypographyProps extends Omit<MUITypographyProps, 'color' | 'variant'> {
  variant?: TypographyVariant;
  color?: TypographyColor;
  as?: React.ElementType;
}

/**
 * With no variant and no color, the text inherits its parent's size, weight, font and colour
 * (a plain wrapper inside a styled badge or button). Pass a variant for a typographic role.
 * Captions and labels default to --text-subtle at full opacity: the old 50-60% opacity
 * dropped them below WCAG AA (about 3:1) on the panel backgrounds.
 */
export const Typography: React.FC<TypographyProps> = ({
  variant,
  color,
  as,
  children,
  className = '',
  ...props
}) => {
  const variants = {
    h1: 'text-[clamp(1.75rem,3vw+1rem,3rem)] font-black tracking-tight leading-none',
    h2: 'text-[clamp(1.5rem,2.5vw+0.75rem,2.25rem)] font-extrabold tracking-tight leading-snug',
    h3: 'text-[clamp(1.25rem,2vw+0.5rem,1.75rem)] font-bold tracking-tight leading-snug',
    h4: 'text-[clamp(1.1rem,1.5vw+0.4rem,1.35rem)] font-bold leading-normal',
    body: 'text-base',
    label: 'text-xs font-bold uppercase tracking-widest',
    caption: 'text-xs font-medium'
  };

  const colors = {
    core: 'text-[var(--text-core)]',
    brand: 'text-[var(--color-primary)]',
    subtle: 'text-[var(--text-subtle)]',
    danger: 'text-[var(--color-hp-low)]',
    success: 'text-[var(--color-hp-high)]',
    warning: 'text-[var(--color-hp-med)]'
  };

  const componentMap = {
    h1: 'h1',
    h2: 'h2',
    h3: 'h3',
    h4: 'h4',
    body: 'p',
    label: 'span',
    caption: 'span'
  } as const;

  const component = as || (variant ? componentMap[variant] : 'p');
  const base = variant
    ? `font-display ${variants[variant]} ${colors[color ?? (variant === 'caption' || variant === 'label' ? 'subtle' : 'core')]}`
    : (color ? colors[color] : '');

  return (
    <MUITypography
      component={component}
      variant={variant ? undefined : 'inherit'}
      className={withOverrides(base, className)}
      {...props}
    >
      {children}
    </MUITypography>
  );
};