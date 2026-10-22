import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { Typography } from '../atoms/Typography';

interface HitAllocatorProps {
  /** Who the move could legally hit */
  targets: { id: string; name: string }[];
  /** Hits per target id */
  allocation: Record<string, number>;
  /** Hits to hand out */
  total: number;
  onChange: (next: Record<string, number>) => void;
}

/**
 * A multi-hit move's hits split over its targets, Magic Missile style (DOCS/SHOWDOWN_REFERENCE.md deliberate
 * differences): a − / + counter per target and "N of M hits assigned".
 */
export const HitAllocator: React.FC<HitAllocatorProps> = ({ targets, allocation, total, onChange }) => {
  const assigned = targets.reduce((sum, t) => sum + (allocation[t.id] || 0), 0);
  const set = (id: string, n: number) => {
    const next = { ...allocation, [id]: n };
    if (n <= 0) delete next[id];
    onChange(next);
  };
  const btn = 'inline-flex items-center justify-center size-11 shrink-0 rounded-control border border-[var(--border-subtle)] bg-[var(--bg-raised)] text-[var(--text-core)] cursor-pointer transition-colors hover:border-[var(--text-subtle)] disabled:opacity-40 disabled:cursor-not-allowed';
  return (
    <div className="flex flex-col gap-2" data-testid="hit-allocator">
      <Typography component="span" className={`text-meta tabular-nums ${assigned === total ? 'text-[var(--text-subtle)]' : 'text-[var(--color-warning)]'}`}>
        {assigned} of {total} hits assigned
      </Typography>
      <ul className="flex flex-col gap-2">
        {targets.map(t => {
          const n = allocation[t.id] || 0;
          return (
            <li key={t.id} className="flex items-center gap-2">
              <Typography component="span" className="flex-1 min-w-16 text-body text-[var(--text-core)] truncate">{t.name.charAt(0).toUpperCase() + t.name.slice(1)}</Typography>
              <button type="button" className={btn} aria-label={`One hit fewer on ${t.name}`} disabled={n === 0} onClick={() => set(t.id, n - 1)}><Minus size={16} aria-hidden="true" /></button>
              <Typography component="span" className="w-8 text-center text-body font-semibold tabular-nums text-[var(--text-core)]" aria-label={`Hits on ${t.name}`}>{n}</Typography>
              <button type="button" className={btn} aria-label={`One more hit on ${t.name}`} disabled={assigned >= total} onClick={() => set(t.id, n + 1)}><Plus size={16} aria-hidden="true" /></button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
