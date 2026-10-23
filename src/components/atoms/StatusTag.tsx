import React from 'react';
import { Typography } from './Typography';
import { displayName, isHomebrewId } from '../../utils/slug';

/** Status names (schema / engine spellings) -> the 3-letter code and its --color-status-* fill (SYSTEM.md §6). */
const STATUS: Record<string, { code: string; fill: string }> = {
  burned: { code: 'BRN', fill: 'var(--color-status-brn)' },
  burn: { code: 'BRN', fill: 'var(--color-status-brn)' },
  paralyzed: { code: 'PAR', fill: 'var(--color-status-prz)' },
  paralysis: { code: 'PAR', fill: 'var(--color-status-prz)' },
  poisoned: { code: 'PSN', fill: 'var(--color-status-psn)' },
  poison: { code: 'PSN', fill: 'var(--color-status-psn)' },
  'badly poisoned': { code: 'TOX', fill: 'var(--color-status-tox)' },
  toxic: { code: 'TOX', fill: 'var(--color-status-tox)' },
  asleep: { code: 'SLP', fill: 'var(--color-status-slp)' },
  sleep: { code: 'SLP', fill: 'var(--color-status-slp)' },
  frozen: { code: 'FRZ', fill: 'var(--color-status-frz)' },
  freeze: { code: 'FRZ', fill: 'var(--color-status-frz)' },
  fainted: { code: 'FNT', fill: 'var(--color-status-fnt)' },
  confused: { code: 'CNF', fill: 'var(--color-condition-confusion)' },
};

/**
 * The status pill: 20px, 3-letter code, status fill. The full name is the tooltip and accessible label.
 * A campaign condition's own abbreviation and colour (Status editor) come in as props from callers that read the
 * registry (utils/statusTag.ts statusTagProps); they win over the built-in table.
 */
export const StatusTag: React.FC<{ status: string; abbreviation?: string; color?: string; className?: string }> = ({ status, abbreviation, color, className = '' }) => {
  const known = STATUS[status.toLowerCase()];
  // A homebrew status is stored by id ('hb-…'): show its name ("Missing: hb-…" once deleted)
  const label = isHomebrewId(status) ? displayName(status) : status;
  const s = {
    code: abbreviation || known?.code || label.slice(0, 3).toUpperCase(),
    fill: color || known?.fill || 'var(--color-status-fnt)'
  };
  return (
    <Typography component="span"
      data-testid="status-tag"
      title={label}
      aria-label={label}
      className={`type-badge inline-flex items-center h-5 px-1.5 rounded-chip text-label tracking-normal ${className}`}
      style={{ '--type-c': s.fill } as React.CSSProperties}
    >
      {s.code}
    </Typography>
  );
};
