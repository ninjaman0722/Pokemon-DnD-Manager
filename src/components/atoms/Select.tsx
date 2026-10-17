import React, { Children, isValidElement, forwardRef } from 'react';
import { Select as MUISelect, MenuItem } from '@mui/material';
import type { SelectProps as MUISelectProps } from '@mui/material';

interface SelectProps extends Omit<MUISelectProps, 'native' | 'onChange'> {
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
        // MUI pads an adorned root by 14px; the label prefix carries its own padding.
        '&.MuiInputBase-adornedStart': { paddingLeft: 0 },
        // MUI's default arrow is black at 54%, faint on light panels; use the text colour so it reads in every mode.
        '& .MuiSelect-icon, & .MuiNativeSelect-icon': {
          color: 'var(--text-core)',
          right: '8px',
        },
        // Native selects use .MuiNativeSelect-select. The select fills the 44px root so the whole box opens it.
        '& .MuiSelect-select, & .MuiNativeSelect-select': {
          padding: '0 32px 0 12px !important',
          minHeight: 'auto',
          height: 'auto',
          alignSelf: 'stretch',
          flex: '1 1 auto',
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
        }
      }}
      className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)]/80 rounded-control min-h-11 text-[var(--text-core)] transition-all font-medium focus-within:border-[var(--color-primary)] focus-within:ring-2 focus-within:ring-[var(--color-primary)]/20 min-w-0 ${className}`}
      {...props}
    >
      {native ? children : processedChildren}
    </MUISelect>
  );
});

Select.displayName = 'Select';