import React, { useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import type { PCBox } from '../../../schema';
import type { BoxSortKey } from '../../../utils/pcBoxSort';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Select } from '../../atoms/Select';

interface PCBoxSortWizardProps {
  boxes: PCBox[];
  /** Box selected when the wizard opens. */
  currentBoxId: string;
  onCancel: () => void;
  onSort: (boxIds: string[], key: BoxSortKey) => void;
}

/** Toolbar to sort one or more boxes by name, level, BST or type. */
export const PCBoxSortWizard: React.FC<PCBoxSortWizardProps> = ({ boxes, currentBoxId, onCancel, onSort }) => {
  const [selection, setSelection] = useState<Record<string, boolean>>({ [currentBoxId]: true });
  const [sortKey, setSortKey] = useState<BoxSortKey>('name');
  const selectAll = () => {
    const all = boxes.every(b => selection[b.boxID]);
    setSelection(Object.fromEntries(boxes.map(b => [b.boxID, !all])));
  };

  return (
    <Card variant="panel"
      padding="sm"
      className="bg-[var(--bg-panel)] border-2 border-[var(--bg-panel)]/30 shadow-[var(--shadow-card)] flex flex-wrap items-center justify-between gap-3 shrink-0 py-2.5 px-4 rounded-xl animate-in slide-in-from-top-4 duration-200 z-30 relative" elevation={1}>
      <div className="flex items-center gap-2">
        <ArrowUpDown size={16} className="text-[var(--color-primary)] animate-pulse" />
        <Typography variant="body" className="font-bold text-[var(--text-core)] text-sm">Sort Wizard</Typography>
        <Typography variant="caption" className="text-[var(--text-subtle)] hidden lg:inline-block ml-1 font-medium text-xs">Organize multiple boxes at once</Typography>
      </div>

      <div className="flex items-center gap-3.5 flex-wrap">
        {/* 1. Inline Box Selector Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-[17.5rem] lg:max-w-[25rem] xl:max-w-[31.25rem] no-scrollbar py-0.5">
          {/* Select All Toggle Pill */}
          <button
            type="button"
            onClick={selectAll}
            className={`h-7 px-2.5 rounded-lg border text-[10px] font-black uppercase tracking-wider transition-all duration-150 cursor-pointer select-none flex items-center justify-center
              ${boxes.every(b => selection[b.boxID])
                ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/30 text-[var(--text-core)] shadow-[var(--shadow-card)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/20 text-[var(--text-core)] hover:border-[var(--border-subtle)] hover:text-[var(--text-core)]'}`}
          >
            All
          </button>

          {boxes.map((b) => {
            const isSelected = !!selection[b.boxID];
            return (
              <button
                key={`sort-chip-${b.boxID}`}
                type="button"
                onClick={() => setSelection({ ...selection, [b.boxID]: !isSelected })}
                className={`h-7 px-2.5 rounded-lg border text-[10px] font-black uppercase tracking-wider transition-all duration-150 cursor-pointer select-none whitespace-nowrap flex items-center justify-center
                  ${isSelected
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/30 text-[var(--text-core)] shadow-[var(--shadow-card)] scale-[0.98]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/10 text-[var(--text-core)] hover:border-[var(--border-subtle)] hover:text-[var(--text-core)]'}`}
              >
                {b.boxName}
              </button>
            );
          })}
        </div>

        {/* 2. Sort Parameter */}
        <div className="flex items-center gap-1.5">
          <Typography variant="label" className="text-[var(--text-core)]">Sort By:</Typography>
          <Select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as BoxSortKey)}
            fullWidth={false}
            className="font-bold text-xs h-8"
          >
            <option value="name">Name (A-Z)</option>
            <option value="level">Level (High-Low)</option>
            <option value="bst">BST Total (High-Low)</option>
            <option value="type">Primary Type</option>
          </Select>
        </div>

        {/* Cancel Button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onCancel}
          className="h-8 px-3 border border-[var(--border-subtle)] text-xs text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] cursor-pointer"
        >
          Cancel
        </Button>

        {/* Execute Sort Button */}
        <Button
          variant="primary"
          size="sm"
          onClick={() => onSort(boxes.filter(b => selection[b.boxID]).map(b => b.boxID), sortKey)}
          className="h-8 px-4 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-on-primary)] font-bold text-xs shadow-md border-0 cursor-pointer"
        >
          Execute Sort
        </Button>
      </div>
    </Card>
  );
};
