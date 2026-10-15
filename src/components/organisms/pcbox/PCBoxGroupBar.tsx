import React from 'react';
import { FolderSync, Trash2, X } from 'lucide-react';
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
  <Card variant="panel" padding="sm" className="bg-gradient-to-r from-ocean-950 to-dusk-950 border-[var(--color-primary)] shadow-[var(--shadow-card)] flex items-center justify-between gap-4 shrink-0 px-4 py-3 border-2 animate-in slide-in-from-bottom-6 duration-200" elevation={1}>
    <div className="flex items-center gap-2">
      <div className="bg-[var(--color-primary)]/20 text-[var(--color-primary)] px-2.5 py-1 rounded-lg border border-[var(--color-primary)]/40 font-mono font-bold text-xs">
        {count} SELECTED
      </div>
      <Typography variant="caption" className="text-white/60 hidden sm:block">Click an empty slot to place them starting there!</Typography>
    </div>

    <div className="flex items-center gap-2.5">
      {/* Move selected to box selection */}
      <div className="flex items-center gap-1">
        <FolderSync size={14} className="opacity-70 text-frost-400" />
        <Select
          onChange={(e) => {
            const targetIdx = parseInt(e.target.value);
            if (!isNaN(targetIdx)) onMoveToBox(targetIdx);
            e.target.value = ''; // Reset select
          }}
          fullWidth={false}
          className="font-bold text-xs h-8"
        >
          <option value="">Move Group To...</option>
          {boxes.map((b, idx) => (
            idx !== currentBoxIndex ? <option key={b.boxID} value={idx}>{b.boxName}</option> : null
          ))}
        </Select>
      </div>

      <Button
        variant="ghost"
        size="sm"
        onClick={onRelease}
        className="h-8 px-3 text-xs bg-[var(--color-danger)]/40 hover:bg-[var(--color-danger)]/30 text-[var(--color-danger)] border border-[var(--color-danger)]/40 font-bold hover:text-[var(--color-danger)] flex items-center gap-1.5"
      >
        <Trash2 size={12} /> Release Selected
      </Button>

      <button
        type="button"
        aria-label="Clear selection"
        onClick={onClear}
        className="text-white/40 hover:text-white transition-colors p-1 min-w-[44px] min-h-[44px] flex items-center justify-center"
        title="Clear Selection"
      >
        <X size={16} />
      </button>
    </div>
  </Card>
);
