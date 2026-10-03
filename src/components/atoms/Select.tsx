import React, { Children, isValidElement, forwardRef } from 'react';
import { Select as MUISelect, MenuItem } from '@mui/material';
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
  const processedChildren = Children.map(children, (child) => {
    if (isValidElement(child) && child.type === 'option') {
      const optionProps = child.props as React.OptionHTMLAttributes<HTMLOptionElement>;
      return (
        <MenuItem value={optionProps.value} disabled={optionProps.disabled}>
          {optionProps.children}
        </MenuItem>
      );
    }
    return child;
  });

  return (
    <MUISelect
      inputRef={ref}
      fullWidth={fullWidth}
      native={native}
      onChange={onChange as any}
      aria-label={props['aria-label'] || (typeof props.label === 'string' ? props.label : undefined) || 'Select option'}
      sx={{
        '& .MuiOutlinedInput-notchedOutline': {
          border: 'none',
        },
        '& .MuiSelect-select': {
          padding: '8px 32px 8px 12px !important',
          minHeight: 'auto',
          display: 'flex',
          alignItems: 'center',
        }
      }}
      className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)]/80 rounded-xl text-[var(--text-core)] transition-all font-medium focus-within:border-[var(--color-primary)] focus-within:ring-2 focus-within:ring-[var(--color-primary)]/20 shadow-sm min-w-0 ${className}`}
      {...props}
    >
      {native ? children : processedChildren}
    </MUISelect>
  );
});

Select.displayName = 'Select';