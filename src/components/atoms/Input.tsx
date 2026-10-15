import { forwardRef } from 'react';
import { TextField } from '@mui/material';
import type { TextFieldProps } from '@mui/material';

type InputProps = Omit<TextFieldProps, 'variant'> & {
  fullWidth?: boolean;
  maxLength?: number;
  minLength?: number;
  pattern?: string;
  min?: number | string;
  max?: number | string;
  step?: number | string;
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
          ...slotProps?.input,
          className: `bg-[var(--bg-surface)] border border-[var(--border-subtle)]/80 rounded-xl text-[var(--text-core)] transition-all font-medium focus-within:border-[var(--color-primary)] focus-within:ring-2 focus-within:ring-[var(--color-primary)]/20 shadow-sm px-3.5 py-2.5 min-h-11 gap-2 w-full min-w-0 ${(slotProps?.input as any)?.className || ''}`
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