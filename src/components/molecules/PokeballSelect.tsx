import React from 'react';
import { Select } from '../atoms/Select';

const POKEBALLS = [
  'poke-ball', 'great-ball', 'ultra-ball', 'master-ball', 'premier-ball', 'heal-ball', 'net-ball', 'nest-ball',
  'dive-ball', 'dusk-ball', 'timer-ball', 'quick-ball', 'repeat-ball', 'luxury-ball', 'cherish-ball',
];

const label = (id: string) => (id === 'poke-ball' ? 'Poké Ball' : id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '));

export const PokeballSelect: React.FC<{ value: string; onChange: (ball: string) => void; className?: string }> = ({ value, onChange, className }) => (
  <Select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
    {POKEBALLS.map((id) => <option key={id} value={id}>{label(id)}</option>)}
  </Select>
);
