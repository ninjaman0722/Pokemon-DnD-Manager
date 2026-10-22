import React from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';

interface StatAdjustmentRowProps {
  label: string;
  value: number;
  /** Optional leading icon (old callers); the editor shows none. */
  icon?: React.ReactNode;
  isUp: boolean;
  isDown: boolean;
}

/** One stat in the editor (SYSTEM.md StatRow): label left, tabular value right, the nature arrow after it. */
export const StatAdjustmentRow: React.FC<StatAdjustmentRowProps> = ({ label, value, icon, isUp, isDown }) => (
  <Card padding="sm" variant="well" className="flex items-center justify-between min-h-11">
    <div className="flex items-center gap-2">
      {icon}
      <Typography component="span" className="text-label uppercase text-[var(--text-subtle)]">{label}</Typography>
    </div>
    <div className="flex items-center gap-1">
      <Typography component="span" className="text-card tabular-nums text-[var(--text-core)]">{value}</Typography>
      <Typography component="span" className="w-4 flex justify-center">
        {isUp && <ArrowUp size={14} className="text-[var(--color-success)]" aria-label="Raised by nature" />}
        {isDown && <ArrowDown size={14} className="text-[var(--color-danger)]" aria-label="Lowered by nature" />}
      </Typography>
    </div>
  </Card>
);
