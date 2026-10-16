import React from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';

interface StatAdjustmentRowProps {
  label: string;
  value: number;
  icon: React.ReactNode;
  isUp: boolean;
  isDown: boolean;
}

export const StatAdjustmentRow: React.FC<StatAdjustmentRowProps> = ({ label, value, icon, isUp, isDown }) => {
  return (
    <Card padding="sm" variant="surface" className="flex items-center justify-between" elevation={1}>
      <div className="flex items-center gap-2">
        {icon}
        <Typography variant="label" color="subtle">{label}</Typography>
      </div>
      <div className="flex items-center gap-2">
        <Typography variant="h4" className="tabular-nums">{value}</Typography>
        {isUp && <ArrowUp size={14} className="text-[var(--color-hp-high)]" />}
        {isDown && <ArrowDown size={14} className="text-[var(--color-status-brn)]" />}
        {!isUp && !isDown && <Typography component="span" className="w-[14px]"></Typography>}
      </div>
    </Card>
  );
};
