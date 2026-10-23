import React, { useEffect, useRef } from 'react';
import { Typography } from '../atoms/Typography';

export interface TabItem<T extends string> {
  value: T;
  label: React.ReactNode;
  /** Meta count after the label ("Party 2/6"). */
  count?: React.ReactNode;
  disabled?: boolean;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** underline: page-level sections. segmented: a filter or mode choice inside a panel (SYSTEM.md §5). */
  variant?: 'underline' | 'segmented';
  'aria-label': string;
  className?: string;
}

/** The one tab bar (SYSTEM.md §5): sentence case, 44px targets, two looks. */
export function Tabs<T extends string>({ items, value, onChange, variant = 'underline', className = '', ...rest }: TabsProps<T>) {
  const segmented = variant === 'segmented';
  const listRef = useRef<HTMLDivElement>(null);
  // A phone shows only part of a long underline bar: keep the open tab in view (sideways only, the page doesn't jump).
  useEffect(() => {
    const list = listRef.current;
    const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !tab || segmented || list.scrollWidth <= list.clientWidth) return;
    list.scrollLeft += tab.getBoundingClientRect().left - list.getBoundingClientRect().left - (list.clientWidth - tab.offsetWidth) / 2;
  }, [value, segmented]);
  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={rest['aria-label']}
      className={segmented
        ? `inline-flex flex-wrap gap-1 p-1 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)] ${className}`
        : `flex gap-1 overflow-x-auto scrollbar-none border-b border-[var(--border-subtle)] ${className}`}
    >
      {items.map((t) => {
        const active = t.value === value;
        const look = segmented
          ? `min-h-9 pointer-coarse:min-h-11 px-3 rounded-chip ${active ? 'bg-[var(--bg-raised)] text-[var(--text-core)] border border-[var(--border-subtle)]' : 'border border-transparent text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`
          : `relative min-h-11 px-3 ${active ? 'text-[var(--text-core)] after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-[var(--color-primary)]' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={t.disabled}
            onClick={() => onChange(t.value)}
            className={`flex items-center justify-center gap-1.5 shrink-0 text-body font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${look}`}
          >
            {t.label}
            {t.count !== undefined && <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">{t.count}</Typography>}
          </button>
        );
      })}
    </div>
  );
}
