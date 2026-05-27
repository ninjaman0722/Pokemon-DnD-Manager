import { forwardRef } from 'react';
import { Select as MUISelect } from '@mui/material';
import type { SelectProps as MUISelectProps } from '@mui/material';

export interface SelectProps extends Omit<MUISelectProps, 'native' | 'onChange'> {
  native?: boolean;
  onChange?: React.ChangeEventHandler<HTMLSelectElement>;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(({ 
  fullWidth = true, 
  className = '', 
  children, 
  native = true,
  onChange,
  ...props 
}, ref) => {
  return (
    <MUISelect
      inputRef={ref}
      fullWidth={fullWidth}
      native={native}
      onChange={onChange as any}
      sx={{
        '& .MuiOutlinedInput-notchedOutline': {
          border: 'none',
        },
        '& select': {
          padding: '12px 32px 12px 12px !important',
          backgroundColor: 'var(--bg-surface)',
          color: 'var(--text-core)',
          borderRadius: '12px',
        }
      }}
      className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)]/80 rounded-xl text-[var(--text-core)] transition-all font-medium focus-within:border-[var(--color-primary)] focus-within:ring-2 focus-within:ring-[var(--color-primary)]/20 shadow-sm min-w-0 ${className}`}
      {...props}
    >
      {children}
    </MUISelect>
  );
});

Select.displayName = 'Select';