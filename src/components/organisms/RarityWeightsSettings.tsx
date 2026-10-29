import React from 'react';
import { Typography } from '../atoms/Typography';
import { NumberInput } from '../atoms/NumberInput';
import { RARITIES, type Rarity } from '../../utils/encounters';

interface Props {
  value: Record<Rarity, number>;
  onChange: (next: Record<Rarity, number>) => void;
}

/** Campaign Settings > Encounter rarity weights (DESIGN.md §3): each tier's weight in a section's % table. */
export const RarityWeightsSettings: React.FC<Props> = ({ value, onChange }) => (
  <div className="space-y-2" data-testid="rarity-weights">
    <Typography component="p" className="text-meta text-[var(--text-subtle)]">
      Each rarity’s weight in an encounter table. An entry’s share is its weight over the section’s total.
    </Typography>
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
      {RARITIES.map(r => (
        <div key={r.id}>
          <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">{r.label}</Typography>
          <NumberInput aria-label={`${r.label} weight`} min={0} max={1000} value={value[r.id]}
            onChange={(v) => onChange({ ...value, [r.id]: Math.max(0, Number(v) || 0) })} className="tabular-nums" />
        </div>
      ))}
    </div>
  </div>
);
