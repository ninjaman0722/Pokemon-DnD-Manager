import { Minus, Plus } from 'lucide-react';
import { Select } from '../../atoms/Select';
import { Button } from '../../atoms/Button';
import { Typography } from '../../atoms/Typography';
import { displayName } from '../../../utils/slug';

interface FieldControlsProps {
  session: any;
  allWeather: string[];
  allTerrain: string[];
  allRooms: string[];
  /** Sets a session field (weather, terrain, room, round) */
  onChange: (field: string, value: any) => void;
}

/** The label sits inside the control (SYSTEM.md §5 "Weather · Clear"); on phones the aria-label carries it. */
const prefix = (label: string) => (
  <Typography component="span" className="max-sm:hidden pl-3 text-label uppercase text-[var(--text-subtle)] shrink-0">{label}</Typography>
);

/**
 * The DM's field dashboard: labelled weather, terrain and room selects, and the round stepper. It flows in the
 * top bar (no absolute centring), so on phones the three selects share a row and the round sits on the next one
 * instead of overlapping the terrain select.
 */
export function FieldControls({ session, allWeather, allTerrain, allRooms, onChange: handleGlobalStateChange }: FieldControlsProps) {
  const round = session.round || 1;
  return (
    <>
      <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 max-sm:w-full min-w-0">
        <Select
          aria-label="Weather"
          value={session.field_effects?.weather || 'Clear'}
          onChange={(e) => handleGlobalStateChange('weather', e.target.value)}
          fullWidth={false}
          className="max-sm:text-meta"
          startAdornment={prefix('Weather')}
        >
          {allWeather.map(w => <option key={w} value={w}>{displayName(w)}</option>)}
        </Select>

        <Select
          aria-label="Terrain"
          value={session.field_effects?.terrain || 'None'}
          onChange={(e) => handleGlobalStateChange('terrain', e.target.value)}
          fullWidth={false}
          className="max-sm:text-meta"
          startAdornment={prefix('Terrain')}
        >
          {allTerrain.map(t => <option key={t} value={t}>{t === 'None' ? 'No terrain' : displayName(t)}</option>)}
        </Select>

        <Select
          aria-label="Room"
          value={session.field_effects?.room || (session.field_effects?.trickRoom ? 'Trick Room' : 'None')}
          onChange={(e) => handleGlobalStateChange('room', e.target.value)}
          fullWidth={false}
          className="max-sm:text-meta"
          startAdornment={prefix('Room')}
        >
          {allRooms.map(r => <option key={r} value={r}>{r === 'None' ? 'No room' : displayName(r)}</option>)}
        </Select>
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Round tracker">
        <Button variant="ghost" className="w-11 min-w-11 h-11 p-0" aria-label="Decrease Round" onClick={() => handleGlobalStateChange('round', Math.max(1, round - 1))}>
          <Minus size={18} />
        </Button>
        <div className="flex items-baseline gap-1.5 px-1 select-none">
          <Typography component="span" className="text-label uppercase text-[var(--text-subtle)]">Round</Typography>
          <Typography component="span" className="text-section tabular-nums text-[var(--text-core)]">{round}</Typography>
        </div>
        <Button variant="ghost" className="w-11 min-w-11 h-11 p-0" aria-label="Increase Round" onClick={() => handleGlobalStateChange('round', round + 1)}>
          <Plus size={18} />
        </Button>
      </div>
    </>
  );
}
