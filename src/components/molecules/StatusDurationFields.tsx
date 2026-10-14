import React from 'react';
import { Typography } from '../atoms/Typography';
import { NumberInput } from '../atoms/NumberInput';
import { Checkbox } from '../atoms/Checkbox';
import { Select } from '../atoms/Select';
import { Input } from '../atoms/Input';
import type { StatusDuration } from '../../engine/data/statuses';

type Length = 'none' | 'fixed' | 'rolled';

const FLAGS: { key: 'before_move' | 'ends_with_source' | 'ends_on_own_move' | 'ends_after_move'; label: string }[] = [
  { key: 'before_move', label: 'Counts down when it tries to move, not at the end of the turn (sleep, confusion)' },
  { key: 'ends_with_source', label: 'Ends when the Pokémon that caused it leaves the field (Infatuation, binding)' },
  { key: 'ends_on_own_move', label: 'Ends when the holder next uses a move (Destiny Bond, Glaive Rush)' },
  { key: 'ends_after_move', label: "Used up by the holder's next move (Micle Berry)" }
];

/**
 * A condition's length (data/statuses.ts StatusDurations shape): none, a fixed number of turns, or a range the table
 * rolls when it starts; plus when it counts down and what ends it early.
 */
export const StatusDurationFields: React.FC<{ value: StatusDuration | undefined; onChange: (d: StatusDuration | undefined) => void }> = ({ value, onChange }) => {
  const d = value || {};
  const length: Length = d.roll ? 'rolled' : typeof d.turns === 'number' ? 'fixed' : 'none';
  const set = (patch: Partial<StatusDuration>) => {
    const next: Record<string, any> = { ...d, ...patch };
    Object.keys(next).forEach(k => (next[k] === undefined || next[k] === false || next[k] === '') && delete next[k]);
    onChange(Object.keys(next).length ? next as StatusDuration : undefined);
  };
  const setLength = (l: Length) => set({
    turns: l === 'fixed' ? d.turns ?? 3 : undefined,
    roll: l === 'rolled' ? d.roll ?? [2, 5] : undefined
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">
          <Typography variant="label">Length</Typography>
          <Select value={length} onChange={(e) => setLength(e.target.value as Length)} aria-label="Length" fullWidth={false}>
            <option value="none">Until cured</option>
            <option value="fixed">Fixed turns</option>
            <option value="rolled">Rolled by the table</option>
          </Select>
        </label>
        {length === 'fixed' && (
          <label className="flex flex-col gap-1">
            <Typography variant="label">Turns</Typography>
            <NumberInput value={d.turns ?? 3} min={1} max={99} onChange={(turns) => set({ turns })} aria-label="Turns" className="w-24" />
          </label>
        )}
        {length === 'rolled' && (
          <>
            <label className="flex flex-col gap-1">
              <Typography variant="label">From</Typography>
              <NumberInput value={d.roll?.[0] ?? 2} min={1} max={99} onChange={(n) => set({ roll: [n, Math.max(n, d.roll?.[1] ?? n)] })} aria-label="Shortest" className="w-24" />
            </label>
            <label className="flex flex-col gap-1">
              <Typography variant="label">To</Typography>
              <NumberInput value={d.roll?.[1] ?? 5} min={1} max={99} onChange={(n) => set({ roll: [Math.min(d.roll?.[0] ?? n, n), n] })} aria-label="Longest" className="w-24" />
            </label>
          </>
        )}
      </div>
      {FLAGS.map(({ key, label }) => (
        <label key={key} className="flex items-center gap-1 min-h-[44px]">
          <Checkbox checked={!!d[key]} onChange={(e) => set({ [key]: e.target.checked })} inputProps={{ 'aria-label': label }} />
          <Typography component="span" className="text-sm">{label}</Typography>
        </label>
      ))}
      <label className="flex flex-col gap-1">
        <Typography variant="label">Log when it ends ([name])</Typography>
        <Input type="text" value={d.end_text || ''} placeholder="e.g. [name] stopped bleeding!" onChange={(e) => set({ end_text: e.target.value })} />
      </label>
    </div>
  );
};
