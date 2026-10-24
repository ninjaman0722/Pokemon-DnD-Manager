import React, { useState } from 'react';
import { Typography } from '../atoms/Typography';
import { NumberInput } from '../atoms/NumberInput';
import { Checkbox } from '../atoms/Checkbox';
import { Select } from '../atoms/Select';
import { Input } from '../atoms/Input';
import { Button } from '../atoms/Button';
import type { StatusDuration } from '../../engine/data/statuses';
import { displayName } from '../../utils/slug';

type Length = 'none' | 'fixed' | 'rolled';

const FLAGS: { key: 'before_move' | 'ends_with_source' | 'ends_on_own_move' | 'ends_after_move'; label: string }[] = [
  { key: 'before_move', label: 'Counts down when it tries to move, not at the end of the turn (sleep, confusion)' },
  { key: 'ends_with_source', label: 'Ends when the Pokémon that caused it leaves the field (Infatuation, binding)' },
  { key: 'ends_on_own_move', label: 'Ends when the holder next uses a move (Destiny Bond, Glaive Rush)' },
  { key: 'ends_after_move', label: "Used up by the holder's next move (Micle Berry)" }
];

/** The major statuses a condition can wait for (needs_status: Yawn), by the name the engine stores. */
const MAJORS = ['Asleep', 'Burned', 'Frozen', 'Paralyzed', 'Poisoned', 'Badly Poisoned'];
const LAYER_STATS: [string, string][] = [['attack', 'Attack'], ['defense', 'Defense'], ['special-attack', 'Sp. Atk'], ['special-defense', 'Sp. Def'], ['speed', 'Speed']];
const MORE_FLAGS: { key: 'end_faint' | 'needs_airborne'; label: string }[] = [
  { key: 'end_faint', label: 'The Pokémon faints when it runs out (Perish Song)' },
  { key: 'needs_airborne', label: "Only starts on a Pokémon that isn't grounded (Smack Down)" }
];

/**
 * A condition's length (data/statuses.ts StatusDurations shape): none, a fixed number of turns, or a range the table
 * rolls when it starts; plus when it counts down and what ends it early.
 */
export const StatusDurationFields: React.FC<{ value: StatusDuration | undefined; onChange: (d: StatusDuration | undefined) => void }> = ({ value, onChange }) => {
  const d = value || {};
  const [more, setMore] = useState(false);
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
      <Button variant="ghost" aria-expanded={more} onClick={() => setMore(!more)} className="!justify-between w-full">
        More: what it waits for, what it does at the end, layers{more ? ' ▴' : ' ▾'}
      </Button>
      {more && (
        <div className="space-y-3 pl-3 border-l border-[var(--border-subtle)]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <Typography variant="label">Only starts if this status could (Yawn)</Typography>
              <Select value={d.needs_status || ''} onChange={(e) => set({ needs_status: e.target.value })} aria-label="Needs status">
                <option value="">Always</option>
                {MAJORS.map(m => <option key={m} value={m}>{displayName(m)}</option>)}
              </Select>
            </label>
            <label className="flex flex-col gap-1">
              <Typography variant="label">When it runs out, it gives (Yawn: Asleep)</Typography>
              <Input type="text" value={d.end_status || ''} placeholder="e.g. Asleep" onChange={(e) => set({ end_status: e.target.value })} slotProps={{ htmlInput: { 'aria-label': 'End status' } }} />
            </label>
            <label className="flex flex-col gap-1 md:col-span-2">
              <Typography variant="label">Log each turn it doesn't end ([name], [turns] left)</Typography>
              <Input type="text" value={d.tick_text || ''} placeholder="e.g. [name]'s perish count fell to [turns]." onChange={(e) => set({ tick_text: e.target.value })} slotProps={{ htmlInput: { 'aria-label': 'Tick text' } }} />
            </label>
            <label className="flex flex-col gap-1">
              <Typography variant="label">The Pokémon loses this type while it lasts (Roost)</Typography>
              <Input type="text" value={d.removes_type || ''} placeholder="e.g. flying" onChange={(e) => set({ removes_type: e.target.value.toLowerCase() })} slotProps={{ htmlInput: { 'aria-label': 'Removes type' } }} />
            </label>
          </div>
          {MORE_FLAGS.map(({ key, label }) => (
            <label key={key} className="flex items-center gap-1 min-h-[44px]">
              <Checkbox checked={!!d[key]} onChange={(e) => set({ [key]: e.target.checked })} inputProps={{ 'aria-label': label }} />
              <Typography component="span" className="text-sm">{label}</Typography>
            </label>
          ))}
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex flex-col gap-1">
              <Typography variant="label">Turns added if it already moved (Taunt +1)</Typography>
              <NumberInput value={d.if_acted ?? 0} min={-9} max={9} onChange={(n) => set({ if_acted: n || undefined })} aria-label="If acted" className="w-24" />
            </label>
            <label className="flex flex-col gap-1">
              <Typography variant="label">Turns added if it is still to move (Disable -1)</Typography>
              <NumberInput value={d.if_pending ?? 0} min={-9} max={9} onChange={(n) => set({ if_pending: n || undefined })} aria-label="If pending" className="w-24" />
            </label>
          </div>
          <label className="flex items-center gap-1 min-h-[44px]">
            <Checkbox checked={!!d.last_move} onChange={(e) => set({ last_move: e.target.checked ? {} : undefined })} inputProps={{ 'aria-label': "Works on the Pokémon's last move" }} />
            <Typography component="span" className="text-sm">Works on the Pokémon's last move, and fails without one (Encore, Disable)</Typography>
          </label>
          {d.last_move && (
            <label className="flex flex-col gap-1">
              <Typography variant="label">Fails on moves with this flag (Encore: failencore)</Typography>
              <Input type="text" value={d.last_move.fail_flag || ''} onChange={(e) => set({ last_move: e.target.value ? { fail_flag: e.target.value } : {} })} slotProps={{ htmlInput: { 'aria-label': 'Last move fail flag' } }} />
            </label>
          )}
          <label className="flex flex-col gap-1">
            <Typography variant="label">Using it again adds a layer, up to (Stockpile 3; 0 = no layers)</Typography>
            <NumberInput value={d.max_layers ?? 0} min={0} max={9} onChange={(n) => set({ max_layers: n || undefined, layer_boosts: n ? d.layer_boosts : undefined })} aria-label="Max layers" className="w-24" />
          </label>
          {!!d.max_layers && (
            <div className="flex flex-wrap items-end gap-4">
              {LAYER_STATS.map(([stat, label]) => (
                <label key={stat} className="flex flex-col gap-1">
                  <Typography variant="label">{label} per layer</Typography>
                  <NumberInput value={d.layer_boosts?.[stat] ?? 0} min={-6} max={6} aria-label={`${label} per layer`} className="w-24"
                    onChange={(n) => {
                      const boosts: Record<string, number> = { ...d.layer_boosts, [stat]: n };
                      if (!n) delete boosts[stat];
                      set({ layer_boosts: Object.keys(boosts).length ? boosts : undefined });
                    }} />
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
