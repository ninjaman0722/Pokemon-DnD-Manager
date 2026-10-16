import React from 'react';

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
  const btn = 'min-h-[44px] min-w-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-core)] text-lg font-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
  return (
    <div className="flex flex-col gap-2" data-testid="hit-allocator">
      <span className={`text-xs font-bold ${assigned === total ? 'text-[var(--text-core)]' : 'text-[var(--color-warning)]'}`}>
        {assigned} of {total} hits assigned
      </span>
      <ul className="flex flex-col gap-1.5">
        {targets.map(t => {
          const n = allocation[t.id] || 0;
          return (
            <li key={t.id} className="flex items-center gap-2">
              <span className="flex-1 min-w-[4rem] capitalize text-sm text-[var(--text-core)] truncate">{t.name}</span>
              <button type="button" className={btn} aria-label={`One hit fewer on ${t.name}`} disabled={n === 0} onClick={() => set(t.id, n - 1)}>−</button>
              <span className="w-8 text-center tabular-nums font-bold text-[var(--text-core)]" aria-label={`Hits on ${t.name}`}>{n}</span>
              <button type="button" className={btn} aria-label={`One more hit on ${t.name}`} disabled={assigned >= total} onClick={() => set(t.id, n + 1)}>+</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
