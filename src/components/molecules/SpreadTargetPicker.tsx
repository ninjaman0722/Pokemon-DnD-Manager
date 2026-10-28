import React from 'react';
import { Typography } from '../atoms/Typography';
import { ToggleChip } from './FormSection';
import { pokemonName } from '../../utils/slug';

interface SpreadTargetPickerProps {
  /** Every legal target of the spread move */
  targets: { id: string; name: string }[];
  /** The ids it will hit */
  selected: string[];
  onChange: (next: string[]) => void;
}

/**
 * A spread move's hit list (free-roaming battles, DOCS/homebrew/TARGET.md Decision 12): one chip per legal target,
 * all ticked by default; the DM unticks the ones out of range on the table map. More than one ticked = 0.75 each.
 */
export const SpreadTargetPicker: React.FC<SpreadTargetPickerProps> = ({ targets, selected, onChange }) => {
  const hit = targets.filter(t => selected.includes(t.id));
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]);
  return (
    <div className="flex flex-col gap-2" data-testid="spread-target-picker">
      <Typography component="span" className={`text-meta tabular-nums ${hit.length === 0 ? 'text-[var(--color-warning)]' : 'text-[var(--text-subtle)]'}`}>
        Hits {hit.length} of {targets.length} in range{hit.length > 1 ? ' (spread: 0.75 each)' : ''}
      </Typography>
      <div className="flex flex-wrap gap-2">
        {targets.map(t => (
          <ToggleChip key={t.id} pressed={selected.includes(t.id)} onClick={() => toggle(t.id)} aria-label={`${selected.includes(t.id) ? 'Untick' : 'Tick'} ${pokemonName({ name: t.name })}`} className="!min-h-11">
            {pokemonName({ name: t.name })}
          </ToggleChip>
        ))}
      </div>
    </div>
  );
};
