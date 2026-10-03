import { forwardRef } from 'react';
import { Checkbox as MUICheckbox } from '@mui/material';
import type { CheckboxProps as MUICheckboxProps } from '@mui/material';

export interface CheckboxProps extends Omit<MUICheckboxProps, 'color'> {
  color?: 'primary' | 'secondary' | 'success' | 'danger' | 'warning';
  inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
}

export const Checkbox = forwardRef<HTMLButtonElement, CheckboxProps>(({
  color = 'primary',
  className = '',
  sx,
  inputProps,
  slotProps,
  ...props
}, ref) => {
  const colorMap = {
    primary: 'var(--color-primary)',
    secondary: 'var(--color-secondary)',
    success: 'var(--color-success)',
    danger: 'var(--color-danger)',
    warning: 'var(--color-warning)',
  };

  const selectedColor = colorMap[color] || 'var(--color-primary)';

  // Merge legacy inputProps into slotProps.input for MUI v9 compatibility
  const mergedSlotProps = {
    ...slotProps,
    input: {
      'aria-label': inputProps?.['aria-label'] || (slotProps?.input as any)?.['aria-label'] || (props as any)['aria-label'] || 'Checkbox',
      ...inputProps,
      ...slotProps?.input,
    },
  };

  return (
    <MUICheckbox
      ref={ref}
      sx={{
        color: 'var(--border-subtle)',
        padding: '8px',
        '&.Mui-checked': {
          color: selectedColor,
        },
        '&.Mui-disabled': {
          color: 'var(--text-subtle)',
          opacity: 0.5,
        },
        '& .MuiSvgIcon-root': {
          fontSize: '1.25rem',
        },
        ...sx,
      }}
      className={`transition-colors ${className}`}
      slotProps={mergedSlotProps}
      {...props}
    />
  );
});

Checkbox.displayName = 'Checkbox';
