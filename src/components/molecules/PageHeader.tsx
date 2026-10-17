import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';

interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Nested pages only: an icon button on the left (SYSTEM.md §8). */
  onBack?: () => void;
  backLabel?: string;
  /** Right side; wraps under the title, full width, on phones. */
  actions?: React.ReactNode;
  className?: string;
}

/** One per route (SYSTEM.md §8): back, title + one-line description, actions. No icon, emoji or gradient. */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, onBack, backLabel = 'Back', actions, className = '' }) => (
  <header className={`mb-6 flex flex-wrap items-end justify-between gap-4 ${className}`}>
    <div className="flex items-center gap-3 min-w-0">
      {onBack && (
        <Button variant="ghost" className="w-11 min-w-11 h-11 p-0 shrink-0" aria-label={backLabel} onClick={onBack}>
          <ArrowLeft size={20} />
        </Button>
      )}
      <div className="min-w-0">
        <Typography variant="h1" className="text-title max-sm:text-2xl text-[var(--text-core)]">{title}</Typography>
        {description && <Typography component="p" className="text-body text-[var(--text-subtle)]">{description}</Typography>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 max-sm:w-full">{actions}</div>}
  </header>
);

interface SectionHeaderProps {
  title: React.ReactNode;
  /** Meta text after the title ("2 of 6"). */
  count?: React.ReactNode;
  actions?: React.ReactNode;
  /** PanelHeader: a divider under it, for columns and modal headers. */
  divider?: boolean;
  as?: 'h2' | 'h3';
  className?: string;
}

/** A section title inside a panel (SYSTEM.md §8): text-section, optional count, actions on the right. */
export const SectionHeader: React.FC<SectionHeaderProps> = ({ title, count, actions, divider = false, as = 'h2', className = '' }) => (
  <div className={`flex flex-wrap items-center justify-between gap-2 min-h-11 ${divider ? 'pb-3 border-b border-[var(--border-subtle)]' : ''} mb-3 ${className}`}>
    <div className="flex items-baseline gap-2 min-w-0">
      <Typography component={as} className="text-section text-[var(--text-core)]">{title}</Typography>
      {count !== undefined && <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">{count}</Typography>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);
