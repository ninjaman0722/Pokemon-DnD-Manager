import React from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Tag } from './Tag';
import { statStageLabel } from '../../utils/statStage';

/**
 * A stat-stage chip ("Atk −1", "SpA +2"). The text stays --text-core on the neutral Tag fill, so it meets AA in every
 * theme (red text on a red-hued theme didn't); the rise/fall colour is only on the arrow, and the sign says it too.
 */
export const StatStageTag: React.FC<{ stat: string; stage: number; className?: string; children?: React.ReactNode }> = ({ stat, stage, className = '', children }) => {
  const label = statStageLabel(stat);
  const amount = stage > 0 ? `+${stage}` : `−${Math.abs(stage)}`;
  const Arrow = stage > 0 ? ArrowUp : ArrowDown;
  return (
    <Tag className={`tabular-nums ${className}`} title={`${label} ${amount}`}>
      <Arrow size={12} aria-hidden="true" className={stage > 0 ? 'text-[var(--color-hp-high)]' : 'text-[var(--color-danger)]'} />
      {label} {amount}
      {children}
    </Tag>
  );
};
