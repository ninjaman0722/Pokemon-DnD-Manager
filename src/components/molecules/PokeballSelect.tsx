import React from 'react';
import { Select } from '../atoms/Select';
import { allPokeBalls, ballLabel } from '../../engine/catching';

/** The ball a Pokémon lives in: the official balls plus the campaign's own (item data, CLEANUP_PLAN 3.10). */
export const PokeballSelect: React.FC<{ value: string; onChange: (ball: string) => void; className?: string }> = ({ value, onChange, className }) => (
  <Select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
    {allPokeBalls().map((id) => <option key={id} value={id}>{ballLabel(id)}</option>)}
  </Select>
);
