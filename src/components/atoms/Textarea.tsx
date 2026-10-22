import { forwardRef } from 'react';
import { TextField } from '@mui/material';
import type { TextFieldProps } from '@mui/material';

type TextareaProps = Omit<TextFieldProps, 'variant'> & {
  fullWidth?: boolean;
};

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(({ 
  fullWidth = true, 
  className = '', 
  ...props 
}, ref) => {
  return (
    <TextField
      inputRef={ref}
      fullWidth={fullWidth}
      multiline
      minRows={3}
      maxRows={8}
      sx={{
        '& .MuiOutlinedInput-notchedOutline': {
          border: 'none',
        },
        '& .MuiInputBase-root': {
          padding: 0,
        }
      }}
      slotProps={{
        input: {
          className: "bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-control text-[var(--text-core)] transition-all font-medium focus-within:border-[var(--color-primary)] focus-within:ring-2 focus-within:ring-[var(--color-primary)]/20 px-3 py-2.5",
        },
        htmlInput: {
          'aria-label': props['aria-label'] || (typeof props.label === 'string' ? props.label : undefined) || props.placeholder || 'Multiline text input',
          className: "p-0 font-medium placeholder:opacity-40"
        }
      }}
      className={`border-none ${className}`}
      {...props}
    />
  );
});

Textarea.displayName = 'Textarea';