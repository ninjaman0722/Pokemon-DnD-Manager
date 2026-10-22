import React from 'react';
import { TypeBadge } from '../atoms/TypeBadge';
import { displayName } from '../../utils/slug';
import { Typography } from '../atoms/Typography';

interface MoveRowProps {
  moveId: string | null;
  /** Loaded move (fetchMoveData); undefined while it loads. */
  moveData?: {
    name?: string;
    type?: string;
    category?: string;
    power?: number | null;
    accuracy?: number | null;
    pp?: number;
    max_pp?: number;
  };
  /** Current PP when the Pokémon tracks it (moves_details); defaults to the move's max. */
  currentPp?: number;
  onClick?: (e: React.MouseEvent) => void;
  /** Can't be picked right now (Disable, Taunt, choice lock…): greyed out, with `note` saying why. */
  disabled?: boolean;
  note?: React.ReactNode;
  /** The move's data failed to load (shown instead of "Loading…"). */
  failed?: boolean;
  /** Hover text, e.g. the move's effect. */
  title?: string;
  'data-testid'?: string;
  className?: string;
}

/** "Physical · 40 power · 100%" (mock C): category, then power and accuracy when the move has them. */
const moveMeta = (m: NonNullable<MoveRowProps['moveData']>) => {
  const parts = [displayName(m.category || '') || '—'];
  if (m.category !== 'status' && m.power) parts.push(`${m.power} power`);
  parts.push(m.accuracy ? `${m.accuracy}%` : 'never misses');
  return parts.join(' · ');
};

/**
 * One move (mock C's move row): name, then category · power · accuracy, the type pill and PP on the right.
 * A row is at least 44px tall and the same in the summary panel, editor and battle menus.
 */
export const MoveRow: React.FC<MoveRowProps> = ({ moveId, moveData, currentPp, onClick, disabled = false, note, failed = false, title, 'data-testid': testId = 'move-row', className = '' }) => {
  const base = `flex items-center gap-3 w-full min-h-14 px-3 py-2.5 rounded-control border text-left ${className}`;
  if (!moveId) {
    const Empty = onClick ? 'button' : 'div';
    return (
      <Empty type={onClick ? 'button' : undefined} onClick={onClick} data-testid={testId}
        className={`${base} border-dashed border-[var(--border-subtle)] text-meta text-[var(--text-subtle)] ${onClick ? 'hover:bg-[var(--bg-raised)] cursor-pointer' : ''}`}>
        <Typography component="span">{note ?? 'Empty move slot'}</Typography>
      </Empty>
    );
  }
  const maxPp = moveData?.max_pp ?? moveData?.pp;
  const Tag = onClick ? 'button' : 'div';
  const live = onClick && !disabled;
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      disabled={onClick ? disabled : undefined}
      title={title}
      data-testid={testId}
      className={`${base} bg-[var(--bg-surface)] border-[var(--border-subtle)] ${live ? 'hover:bg-[var(--bg-raised)] hover:border-[var(--text-subtle)] cursor-pointer' : ''} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      <div className="min-w-0 flex-1">
        <div className="text-body font-semibold text-[var(--text-core)] truncate">{displayName(moveData?.name || moveId)}</div>
        <div className="text-meta text-[var(--text-subtle)] truncate">
          {moveData ? moveMeta(moveData) : failed ? 'Failed to load' : 'Loading…'}
          {note && <Typography component="span" className="text-[var(--color-danger)]"> · {note}</Typography>}
        </div>
      </div>
      {moveData?.type && <TypeBadge type={moveData.type} />}
      <Typography component="span" className="text-meta tabular-nums text-[var(--text-core)] w-12 text-right shrink-0" aria-label="PP">
        {maxPp != null ? `${currentPp ?? maxPp}/${maxPp}` : '—'}
      </Typography>
    </Tag>
  );
};
