import React from 'react';
import { LinearProgress } from '@mui/material';

interface ProgressBarProps {
  current: number;
  max: number;
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({ current, max, className = '' }) => {
  const safeCurrent = Math.max(0, Math.min(current, max));
  const percent = max > 0 ? (safeCurrent / max) * 100 : 0;
  
  const barColor = percent <= 20 
    ? 'var(--color-hp-low)' 
    : percent <= 50 
      ? 'var(--color-hp-med)' 
      : 'var(--color-hp-high)';

  const barShadow = percent > 50 
    ? '0 0 10px var(--color-hp-high)' 
    : 'none';

  return (
    <LinearProgress
      variant="determinate"
      value={percent}
      aria-valuenow={safeCurrent}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label="Progress bar"
      className={`w-full rounded-full h-2 overflow-hidden border border-[var(--border-subtle)] ${className}`}
      sx={{
        backgroundColor: 'var(--bg-panel)',
        '& .MuiLinearProgress-bar': {
          transition: 'all 0.3s ease',
          backgroundColor: barColor,
          boxShadow: barShadow,
        }
      }}
    />
  );
};
