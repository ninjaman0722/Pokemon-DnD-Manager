import React from 'react';
import { LinearProgress } from '@mui/material';
import { Typography } from '../atoms/Typography';
import { xpProgress } from '../../utils/experience';

interface Props {
  pokemon: { experience?: number | null; level?: number; growth_rate?: string | null };
}

/** The experience bar (XP levelling mode): progress through the current level of the Pokémon's growth rate. */
export const XpBar: React.FC<Props> = ({ pokemon }) => {
  if (pokemon.experience == null) return null;
  const { into, span, toNext } = xpProgress(pokemon);
  return (
    <div data-testid="xp-bar">
      <div className="flex justify-between text-meta tabular-nums text-[var(--text-subtle)] mb-1">
        <Typography component="span" className="text-label uppercase">XP</Typography>
        <Typography component="span" className="text-[var(--text-core)]">
          {Number(pokemon.experience).toLocaleString()}{toNext > 0 ? ` · ${toNext.toLocaleString()} to Lv ${(Number(pokemon.level) || 1) + 1}` : ''}
        </Typography>
      </div>
      <LinearProgress
        variant="determinate"
        value={Math.min(100, (into / span) * 100)}
        aria-label="Experience"
        className="w-full rounded-full h-2 overflow-hidden border border-[var(--border-subtle)]"
        sx={{ backgroundColor: 'var(--bg-panel)', '& .MuiLinearProgress-bar': { backgroundColor: 'var(--color-ocean-500)' } }}
      />
    </div>
  );
};
