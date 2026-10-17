import React, { forwardRef } from 'react';
import { TextField } from '@mui/material';
import type { TextFieldProps } from '@mui/material';
import { Typography } from './Typography';

type InputProps = Omit<TextFieldProps, 'variant'> & {
  fullWidth?: boolean;
  maxLength?: number;
  minLength?: number;
  pattern?: string;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  /** Icon drawn inside the box, before the text (e.g. a search glass). */
  startIcon?: React.ReactNode;
};

export const Input = forwardRef<HTMLInputElement, InputProps>(({
  fullWidth = true,
  className = '',
  children,
  maxLength,
  minLength,
  pattern,
  min,
  max,
  step,
  startIcon,
  slotProps,
  ...props
}, ref) => {
  return (
    <TextField
      inputRef={ref}
      fullWidth={fullWidth}
      variant="outlined"
      sx={{
        '& .MuiOutlinedInput-notchedOutline': {
          border: 'none',
        }
      }}
      slotProps={{
        input: {
          ...(startIcon ? { startAdornment: <Typography component="span" className="flex shrink-0 opacity-50" aria-hidden="true">{startIcon}</Typography> } : {}),
          ...slotProps?.input,
          className: `bg-[var(--bg-surface)] border border-[var(--border-subtle)]/80 rounded-control text-[var(--text-core)] transition-all font-medium focus-within:border-[var(--color-primary)] focus-within:ring-2 focus-within:ring-[var(--color-primary)]/20 px-3.5 py-2.5 min-h-11 gap-2 w-full min-w-0 ${(slotProps?.input as any)?.className || ''}`
        },
        htmlInput: {
          maxLength,
          minLength,
          pattern,
          min,
          max,
          step,
          'aria-label': props['aria-label'] || (typeof props.label === 'string' ? props.label : undefined) || props.placeholder || 'Input field',
          ...slotProps?.htmlInput,
          className: `p-0 font-medium placeholder:opacity-40 bg-transparent border-none outline-none focus:outline-none focus:ring-0 w-full min-w-0 ${(slotProps?.htmlInput as any)?.className || ''}`
        }
      }}
      className={`border-none ${className}`}
      {...props}
    />
  );
});

Input.displayName = 'Input';