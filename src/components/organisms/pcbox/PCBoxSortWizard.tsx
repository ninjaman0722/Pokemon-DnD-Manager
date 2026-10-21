import React, { useState } from 'react';
import type { PCBox } from '../../../schema';
import type { BoxSortKey } from '../../../utils/pcBoxSort';
import { PCBoxToolbar, LabelledSelect } from '../../molecules/PCBoxToolbar';

interface PCBoxSortWizardProps {
  boxes: PCBox[];
  /** Box selected when the wizard opens. */
  currentBoxId: string;
  onCancel: () => void;
  onSort: (boxIds: string[], key: BoxSortKey) => void;
}

const chip = (on: boolean) =>
  `min-h-9 pointer-coarse:min-h-11 px-3 rounded-chip border text-meta font-semibold whitespace-nowrap cursor-pointer select-none transition-colors ${on
    ? 'border-[var(--color-primary)] bg-[var(--bg-raised)] text-[var(--text-core)]'
    : 'border-[var(--border-subtle)] text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:bg-[var(--bg-raised)]'}`;

/** Toolbar to sort one or more boxes by name, level, BST or type. */
export const PCBoxSortWizard: React.FC<PCBoxSortWizardProps> = ({ boxes, currentBoxId, onCancel, onSort }) => {
  const [selection, setSelection] = useState<Record<string, boolean>>({ [currentBoxId]: true });
  const [sortKey, setSortKey] = useState<BoxSortKey>('name');
  const allOn = boxes.every(b => selection[b.boxID]);
  const selectAll = () => setSelection(Object.fromEntries(boxes.map(b => [b.boxID, !allOn])));

  return (
    <PCBoxToolbar
      title="Sort boxes"
      hint="Pick the boxes, then a sort order."
      onCancel={onCancel}
      onApply={() => onSort(boxes.filter(b => selection[b.boxID]).map(b => b.boxID), sortKey)}
      applyLabel="Sort"
    >
      <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Boxes to sort">
        <button type="button" aria-pressed={allOn} onClick={selectAll} className={chip(allOn)}>All</button>
        {boxes.map((b) => {
          const on = !!selection[b.boxID];
          return (
            <button key={`sort-chip-${b.boxID}`} type="button" aria-pressed={on} onClick={() => setSelection({ ...selection, [b.boxID]: !on })} className={chip(on)}>
              {b.boxName}
            </button>
          );
        })}
      </div>
      <LabelledSelect label="Sort by" value={sortKey} onChange={(v) => setSortKey(v as BoxSortKey)}>
        <option value="name">Name (A–Z)</option>
        <option value="level">Level (high–low)</option>
        <option value="bst">Base stat total (high–low)</option>
        <option value="type">Primary type</option>
      </LabelledSelect>
    </PCBoxToolbar>
  );
};
