import React from 'react';
import { Trash2, X } from 'lucide-react';
import type { PCBox } from '../../../schema';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Select } from '../../atoms/Select';

interface PCBoxGroupBarProps {
  count: number;
  boxes: PCBox[];
  currentBoxIndex: number;
  onMoveToBox: (boxIndex: number) => void;
  onRelease: () => void;
  onClear: () => void;
}

/** Action bar shown while a group of Pokémon is selected in the PC box. */
export const PCBoxGroupBar: React.FC<PCBoxGroupBarProps> = ({ count, boxes, currentBoxIndex, onMoveToBox, onRelease, onClear }) => (
  <Card variant="well" padding="sm" className="border-[var(--color-primary)] flex flex-wrap items-center justify-between gap-2 shrink-0">
    <div className="flex items-baseline gap-2 min-w-0">
      <Typography component="span" className="text-card tabular-nums text-[var(--text-core)]">{count} selected</Typography>
      <Typography component="span" className="text-meta text-[var(--text-subtle)] max-sm:hidden">Tap an empty slot to place them from there.</Typography>
    </div>

    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label="Move group to box"
        onChange={(e) => {
          const targetIdx = parseInt(e.target.value);
          if (!isNaN(targetIdx)) onMoveToBox(targetIdx);
          e.target.value = ''; // Reset select
        }}
        fullWidth={false}
      >
        <option value="">Move to box…</option>
        {boxes.map((b, idx) => (
          idx !== currentBoxIndex ? <option key={b.boxID} value={idx}>{b.boxName}</option> : null
        ))}
      </Select>
      <Button variant="danger" size="sm" onClick={onRelease}>
        <Trash2 size={14} /> Release
      </Button>
      <Button variant="ghost" size="sm" aria-label="Clear selection" title="Clear selection" onClick={onClear} className="w-11 min-w-11 px-0">
        <X size={16} />
      </Button>
    </div>
  </Card>
);
