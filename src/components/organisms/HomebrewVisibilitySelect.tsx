import React from 'react';
import { Select } from '../atoms/Select';
import { Typography } from '../atoms/Typography';
import { setHomebrewVisibility } from '../../firebase/db';
import { VISIBILITY_OPTIONS, type HomebrewVisibility } from '../../utils/discovery';

interface Props {
  campaignId: string;
  /** The homebrew entry's id ('hb-…'). */
  id: string;
  /** Its entry in the campaign's `homebrew_visibility` map (none = 'discovered'). */
  value?: string;
  /** Show the "Players see it" label next to the select. */
  labelled?: boolean;
  /** The entry's name, for the select's accessible label. */
  name?: string;
}

/** The DM's per-entry player visibility (TARGET Decision 3): once discovered (default), always listed, or hidden. */
export const HomebrewVisibilitySelect: React.FC<Props> = ({ campaignId, id, value, labelled = true, name }) => {
  const select = (
    <Select
      aria-label={`Who sees ${name || id}`}
      value={(value as HomebrewVisibility) || 'discovered'}
      fullWidth={false}
      className="min-w-44"
      onChange={(e) => { setHomebrewVisibility(campaignId, id, e.target.value as HomebrewVisibility).catch((err) => console.error('Failed to set visibility', err)); }}
    >
      {VISIBILITY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </Select>
  );
  if (!labelled) return select;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Typography component="span" className="text-label uppercase text-[var(--text-subtle)]">Players see it</Typography>
      {select}
    </div>
  );
};
