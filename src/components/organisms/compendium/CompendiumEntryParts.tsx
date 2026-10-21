import React from 'react';
import { Ban } from 'lucide-react';
import { Typography } from '../../atoms/Typography';

/**
 * The DM's two ban switches on a Compendium entry: labelled 44px toggles (they were 20px unlabelled T / W
 * squares inside the entry's own button). Used by every list tab so they look and read the same.
 */
export const BanToggles: React.FC<{
  teamBlocked: boolean;
  wildBlocked: boolean;
  onToggle: (kind: 'team' | 'wild') => void;
  teamLabel?: string;
  wildLabel?: string;
  className?: string;
}> = ({ teamBlocked, wildBlocked, onToggle, teamLabel = 'Ban from player teams', wildLabel = 'Ban from wild encounters', className = '' }) => {
  const toggle = (on: boolean, label: string, short: string, kind: 'team' | 'wild') => (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={(e) => { e.stopPropagation(); onToggle(kind); }}
      className={`flex-1 inline-flex items-center justify-center gap-1 min-h-11 sm:min-h-9 pointer-coarse:min-h-11 px-2 rounded-control border text-meta font-semibold whitespace-nowrap cursor-pointer transition-colors ${on
        ? `bg-[var(--bg-raised)] text-[var(--text-core)] ${kind === 'team' ? 'border-[var(--color-danger)]' : 'border-[var(--color-warning)]'}`
        : 'border-[var(--border-subtle)] text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:bg-[var(--bg-raised)]'}`}
    >
      {on && <Ban size={12} className={kind === 'team' ? 'text-[var(--color-danger)]' : 'text-[var(--color-warning)]'} />}
      {short}
    </button>
  );
  return (
    <div className={`flex gap-1.5 ${className}`}>
      {toggle(teamBlocked, teamLabel, 'Team ban', 'team')}
      {toggle(wildBlocked, wildLabel, 'Wild ban', 'wild')}
    </div>
  );
};

/** One entry in the Items / Moves / Abilities lists: icon, name, meta line, an optional right slot, DM bans. */
export const EntryRow: React.FC<{
  name: string;
  icon?: React.ReactNode;
  meta?: React.ReactNode;
  aside?: React.ReactNode;
  selected?: boolean;
  dimmed?: boolean;
  onSelect: () => void;
  bans?: React.ReactNode;
}> = ({ name, icon, meta, aside, selected = false, dimmed = false, onSelect, bans }) => (
  <div
    role="button"
    tabIndex={0}
    onClick={onSelect}
    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}
    className={`relative flex flex-col gap-2 p-card-sm rounded-card border cursor-pointer transition-colors ${selected ? 'bg-[var(--bg-raised)] border-[var(--color-primary)]' : 'bg-[var(--bg-panel)] border-[var(--border-subtle)] hover:bg-[var(--bg-raised)]'}`}
  >
    <div className="flex items-center gap-3 min-h-11">
      {icon && <div className={`shrink-0 flex items-center justify-center size-8 ${dimmed ? 'opacity-50' : ''}`}>{icon}</div>}
      <div className="flex flex-col min-w-0 flex-1">
        <Typography component="span" className="text-card text-[var(--text-core)] truncate" title={name}>{name}</Typography>
        {meta && <div className="flex flex-wrap items-center gap-1.5 mt-0.5">{meta}</div>}
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </div>
    {bans}
  </div>
);

export const MetaText: React.FC<{ children: React.ReactNode }> = ({ children }) => <Typography component="span" className="text-meta text-[var(--text-subtle)]">{children}</Typography>;
