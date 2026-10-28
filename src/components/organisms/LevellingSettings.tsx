import React from 'react';
import { Typography } from '../atoms/Typography';
import { Select } from '../atoms/Select';
import { Checkbox } from '../atoms/Checkbox';
import { NumberInput } from '../atoms/NumberInput';
import { LEVELLING_MODES, type LevellingSettings as Settings } from '../../utils/levelling';

interface Props {
  value: Settings;
  onChange: (next: Settings) => void;
}

const row = 'flex items-center gap-1 bg-[var(--bg-surface)] px-2 rounded-control border border-[var(--border-subtle)]';

/** Campaign Settings > Levelling (TARGET Decisions 10 and 20). Home saves the fields flat on the campaign. */
export const LevellingSettings: React.FC<Props> = ({ value, onChange }) => {
  const set = <K extends keyof Settings>(key: K, v: Settings[K]) => onChange({ ...value, [key]: v });
  const mode = LEVELLING_MODES.find(m => m.id === value.levelling_mode);
  return (
    <div className="space-y-3" data-testid="levelling-settings">
      <div>
        <label htmlFor="levellingMode" className="text-meta text-[var(--text-subtle)] mb-1 block">How Pokémon level up</label>
        <Select id="levellingMode" aria-label="Levelling mode" value={value.levelling_mode} onChange={(e) => set('levelling_mode', e.target.value as Settings['levelling_mode'])}>
          {LEVELLING_MODES.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
        </Select>
        {mode && <Typography component="p" className="text-meta text-[var(--text-subtle)] mt-1">{mode.help}</Typography>}
      </div>
      {value.levelling_mode === 'party_level' && (
        <div>
          <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">Party level (raise it with Raise party level in Trainer Manager)</Typography>
          <NumberInput aria-label="Party level" min={1} max={100} value={value.party_level} onChange={(v) => set('party_level', v)} className="tabular-nums" />
        </div>
      )}
      {value.levelling_mode === 'xp' && (
        <div className={row}>
          <Checkbox id="expShare" checked={value.exp_share} onChange={(e) => set('exp_share', e.target.checked)} />
          <label htmlFor="expShare" className="flex-1 py-3 text-body text-[var(--text-core)] cursor-pointer select-none">
            Exp. Share: party Pokémon that didn’t battle get half
          </label>
        </div>
      )}
    </div>
  );
};
