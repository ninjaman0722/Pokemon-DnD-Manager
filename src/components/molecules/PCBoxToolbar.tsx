import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Select } from '../atoms/Select';
import { Button } from '../atoms/Button';

/**
 * The PC box's tool bars (sort, wallpaper, paintbrush) share one look: a well with a title and a one-line
 * hint, labelled selects, then Cancel (ghost) and the one primary action on the right (SYSTEM.md §5, §8).
 */
export const PCBoxToolbar: React.FC<{
  title: string;
  hint?: string;
  children: React.ReactNode;
  onCancel: () => void;
  onApply: () => void;
  applyLabel: string;
}> = ({ title, hint, children, onCancel, onApply, applyLabel }) => (
  <Card variant="well" padding="sm" className="flex flex-col gap-3 shrink-0">
    <div className="flex flex-wrap items-baseline gap-x-2">
      <Typography component="h3" className="text-card text-[var(--text-core)]">{title}</Typography>
      {hint && <Typography component="span" className="text-meta text-[var(--text-subtle)]">{hint}</Typography>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {children}
      <div className="flex gap-2 ml-auto max-sm:w-full max-sm:[&>*]:flex-1">
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" size="sm" onClick={onApply}>{applyLabel}</Button>
      </div>
    </div>
  </Card>
);

/** A select with its label inside the control, like the Trainer Manager's Time / Weather selects. */
export const LabelledSelect: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}> = ({ label, value, onChange, children }) => (
  <Select
    aria-label={label}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    fullWidth={false}
    className="max-sm:w-full"
    startAdornment={<Typography component="span" className="pl-3 text-label uppercase text-[var(--text-subtle)] whitespace-nowrap">{label}</Typography>}
  >
    {children}
  </Select>
);

/** "Reset" menu shared by the wallpaper designer and the paintbrush. */
export const PCBoxResetMenu: React.FC<{
  onResetTheme: () => void;
  onClearSlots: () => void;
  onResetEverything: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}> = ({ onResetTheme, onClearSlots, onResetEverything, open: controlledOpen, onOpenChange }) => {
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = onOpenChange ?? setLocalOpen;
  const item = (label: string, run: () => void, danger = false) => (
    <button
      type="button"
      role="menuitem"
      onClick={() => { run(); setOpen(false); }}
      className={`w-full text-left px-3 min-h-11 rounded-control text-body font-semibold cursor-pointer transition-colors hover:bg-[var(--bg-raised)] ${danger ? 'text-[var(--color-danger)]' : 'text-[var(--text-core)]'}`}
    >
      {label}
    </button>
  );
  return (
    <div className="relative">
      <Button variant="action" size="sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        Reset <ChevronDown size={14} />
      </Button>
      {open && (
        <Card variant="pop" padding="none" role="menu" className="absolute top-full mt-1 right-0 w-48 p-1 z-50">
          {item('Reset theme', onResetTheme)}
          {item('Clear painted slots', onClearSlots, true)}
          {item('Reset everything', onResetEverything, true)}
        </Card>
      )}
    </div>
  );
};
