import React from 'react';
import { withOverrides } from '../../utils/classOverrides';
import { Typography } from './Typography';

/**
 * The neutral meta tag (SYSTEM.md §6): "Trainer", "Owner · Brock", "Modest", "Lv 5". 22px, sentence case,
 * no border. The fill is the subtle text colour at low strength rather than --bg-raised: on a white light-mode
 * panel --bg-raised is ~1.1:1 and the chip all but vanished. Text is --text-core for AA in every theme.
 */
export const Tag: React.FC<{ children: React.ReactNode; className?: string; title?: string }> = ({ children, className = '', ...rest }) => (
  <Typography
    component="span"
    data-testid="tag"
    className={withOverrides('inline-flex items-center gap-1 h-[1.375rem] px-2 rounded-chip whitespace-nowrap shrink-0 bg-[color-mix(in_oklab,var(--text-subtle)_16%,transparent)] text-meta text-[var(--text-core)]', className)}
    {...rest}
  >
    {children}
  </Typography>
);
