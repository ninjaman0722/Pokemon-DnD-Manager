import { Select } from '../../atoms/Select';
import { Typography } from '../../atoms/Typography';

interface FieldControlsProps {
  session: any;
  allWeather: string[];
  allTerrain: string[];
  allRooms: string[];
  /** Sets a session field (weather, terrain, room, round) */
  onChange: (field: string, value: any) => void;
}

/** The DM's field dashboard: weather, terrain and room pickers, and the round tracker (centred in the top bar). */
export function FieldControls({ session, allWeather, allTerrain, allRooms, onChange: handleGlobalStateChange }: FieldControlsProps) {
  return (
    <>
          {/* Left: Weather & Terrain & Combat Mode */}
          <div className="flex items-center gap-4">
            <Select
              value={session.field_effects?.weather || 'Clear'}
              onChange={(e) => handleGlobalStateChange('weather', e.target.value)}
              fullWidth={false}
              className="min-w-[7.5rem] font-bold text-sm h-10"
            >
              {allWeather.map(w => (
                <option key={w} value={w} className="bg-[var(--bg-panel)] font-sans">{w}</option>
              ))}
            </Select>

            <Select
              value={session.field_effects?.terrain || 'None'}
              onChange={(e) => handleGlobalStateChange('terrain', e.target.value)}
              fullWidth={false}
              className="min-w-[7.5rem] font-bold text-sm h-10"
            >
              {allTerrain.map(t => (
                <option key={t} value={t} className="bg-[var(--bg-panel)] font-sans">{t === 'None' ? 'No Terrain' : `${t} Terrain`}</option>
              ))}
            </Select>

            <Select
              value={session.field_effects?.room || (session.field_effects?.trickRoom ? 'Trick Room' : 'None')}
              onChange={(e) => handleGlobalStateChange('room', e.target.value)}
              fullWidth={false}
              className="min-w-[7.5rem] font-bold text-sm h-10"
            >
              {allRooms.map(r => (
                <option key={r} value={r} className="bg-[var(--bg-panel)] font-sans">{r === 'None' ? 'No Room' : r}</option>
              ))}
            </Select>
          </div>

          {/* Center: Round Tracker */}
          <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2 flex items-center gap-4">
            <button 
              onClick={() => handleGlobalStateChange('round', Math.max(1, (session.round || 1) - 1))} 
              className="w-11 h-11 flex items-center justify-center bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] border border-[var(--border-subtle)] text-[var(--text-core)] rounded-full transition-colors font-black text-xl cursor-pointer"
              aria-label="Decrease Round"
            >-</button>
            <div className="flex flex-col items-center select-none" title="Round Tracker">
              <Typography variant="label" className="leading-none mb-1">Round</Typography>
              <Typography variant="h1" className="leading-none">{session.round || 1}</Typography>
            </div>
            <button 
              onClick={() => handleGlobalStateChange('round', (session.round || 1) + 1)} 
              className="w-11 h-11 flex items-center justify-center bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] border border-[var(--border-subtle)] text-[var(--text-core)] rounded-full transition-colors font-black text-xl cursor-pointer"
              aria-label="Increase Round"
            >+</button>
          </div>
    </>
  );
}
