import React from 'react';
import MuiSlider from '@mui/material/Slider';

interface SliderProps {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** CSS colour for the track and thumb border, e.g. 'var(--color-primary)'. */
  color: string;
  /** 'thumb': thin track with a round thumb. 'bar': a thick drag-anywhere bar (HP bars) with no visible thumb. */
  variant?: 'thumb' | 'bar';
  /** Track height in px. */
  thickness?: number;
  thumbSize?: number;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

/** The app's one slider: MUI Slider with the shared look, so pages don't restyle MUI themselves. */
export const Slider: React.FC<SliderProps> = ({
  value, min, max, onChange, color, variant = 'thumb', thickness = 6, thumbSize = 16, disabled, className, 'aria-label': ariaLabel,
}) => {
  const bar = variant === 'bar';
  return (
    <MuiSlider
      min={min}
      max={max}
      value={value}
      disabled={disabled}
      className={className}
      aria-label={ariaLabel}
      onChange={(_, v) => onChange(v as number)}
      sx={{
        color,
        height: thickness,
        ...(bar && { padding: `${thickness}px 0` }),
        cursor: disabled ? 'default' : bar ? 'ew-resize' : 'pointer',
        '& .MuiSlider-track': { border: 'none', borderRadius: thickness / 2, transition: 'none' },
        '& .MuiSlider-rail': bar
          ? { backgroundColor: 'var(--slider-rail-dark)', opacity: 1, borderRadius: thickness / 2 }
          : { opacity: 0.28 },
        '& .MuiSlider-thumb': bar
          ? { width: thumbSize, height: thumbSize, backgroundColor: 'transparent', border: 'none', boxShadow: 'none', transition: 'none', '&:hover, &.Mui-focusVisible, &.Mui-active': { boxShadow: 'none' } }
          : { width: thumbSize, height: thumbSize, backgroundColor: 'var(--slider-thumb-bg)', border: '2px solid currentColor', '&:hover, &.Mui-focusVisible, &.Mui-active': { boxShadow: 'none' } },
        '&:hover .MuiSlider-track': bar && !disabled ? { filter: 'brightness(1.15)' } : {},
        '&.Mui-disabled': { color, '& .MuiSlider-thumb': { display: 'none' } },
      }}
    />
  );
};
