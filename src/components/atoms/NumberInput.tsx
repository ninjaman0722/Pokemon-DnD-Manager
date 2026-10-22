import React, { useState, useEffect } from 'react';
import { InputBase } from '@mui/material';

interface NumberInputProps {
  value: number;
  onChange: (newValue: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  onBlur?: () => void;
  disabled?: boolean;
  compact?: boolean;
  'aria-label'?: string;
}

export const NumberInput: React.FC<NumberInputProps> = ({
  value,
  onChange,
  min = 0,
  max = 999,
  step,
  className = '',
  onBlur,
  disabled,
  compact = false,
  ...props
}) => {
  const [localValue, setLocalValue] = useState(value.toString());

  useEffect(() => {
    setLocalValue(value.toString());
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    if (text === '') {
      setLocalValue('');
      return;
    }
    const num = parseInt(text, 10);
    if (!isNaN(num) && num >= min && num <= max) {
      setLocalValue(num.toString());
      onChange(num);
    }
  };

  const handleBlur = () => {
    if (localValue === '') {
      setLocalValue(min.toString());
      onChange(min);
    }
    if (onBlur) onBlur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['e', 'E', '+', '-', '.'].includes(e.key)) {
      e.preventDefault();
    }
  };

  return (
    <InputBase
      type="number"
      value={localValue}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      disabled={disabled}
      fullWidth
      // Outer wrapper styling
      className={compact
        ? `bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-control min-h-11 transition-all tabular-nums focus-within:border-[var(--color-primary)] focus-within:ring-2 focus-within:ring-[var(--color-primary)]/20 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed text-[var(--text-core)] ${className}`
        : `bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-control min-h-11 transition-all tabular-nums focus-within:border-[var(--color-primary)] focus-within:ring-2 focus-within:ring-[var(--color-primary)]/20 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed text-[var(--text-core)] ${className}`
      }
      inputProps={{
        min,
        max,
        step,
        'aria-label': (props as any)['aria-label'] || 'Numeric input',
        // Inner raw <input> styling
        className: compact
          ? "!p-1 text-center tabular-nums font-black"
          : "px-3 py-2 tabular-nums font-medium [text-align:inherit]"
      }}
    />
  );
};