import React from 'react';
import { WEATHER_TYPES, TERRAIN_TYPES, ENTRY_HAZARDS } from '../../../utils/battleConstants';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import type { Trainer } from '../../../schema';

interface Step1SettingsProps {
  battleType: string;
  setBattleType: (val: string) => void;
  raidMultiplier: number;
  setRaidMultiplier: (val: number) => void;
  fieldSettings: {
    weather: string;
    terrain: string;
    trickRoom: boolean;
    playerHazards: Record<string, boolean>;
    opponentHazards: Record<string, boolean>;
  };
  setFieldSettings: React.Dispatch<React.SetStateAction<any>>;
  playerTrainerIds: string[];
  setPlayerTrainerIds: React.Dispatch<React.SetStateAction<string[]>>;
  opponentTrainerIds: string[];
  setOpponentTrainerIds: React.Dispatch<React.SetStateAction<string[]>>;
  trainers: Trainer[];
}

const Step1Settings: React.FC<Step1SettingsProps> = ({ 
  battleType, setBattleType, raidMultiplier, setRaidMultiplier, fieldSettings, setFieldSettings,
  playerTrainerIds, setPlayerTrainerIds, opponentTrainerIds, setOpponentTrainerIds, trainers
}) => {

  const partyMembers = trainers.filter(t => t.categoryId === 'default' || t.role.toLowerCase().includes('player'));
  const npcTrainers = trainers.filter(t => t.categoryId !== 'default' && !t.role.toLowerCase().includes('player'));

  const handleFieldSettingChange = (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFieldSettings((prev: any) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const onHazardChange = (side: 'player' | 'opponent', hazard: string, isChecked: boolean) => {
    setFieldSettings((prev: any) => {
      const newState = { ...prev };
      if (side === 'player') {
        if (isChecked) newState.playerHazards[hazard] = true;
        else delete newState.playerHazards[hazard];
      } else {
        if (isChecked) newState.opponentHazards[hazard] = true;
        else delete newState.opponentHazards[hazard];
      }
      return newState;
    });
  };

  const togglePlayerTrainer = (id: string) => {
    setPlayerTrainerIds(prev => 
      prev.includes(id) ? prev.filter(tId => tId !== id) : [...prev, id]
    );
  };

  const toggleOpponentTrainer = (id: string) => {
    setOpponentTrainerIds(prev => 
      prev.includes(id) ? prev.filter(tId => tId !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
      
      {/* Battle Mode */}
      <Card variant="panel" padding="lg">
        <Typography variant="h3" className="mb-4">Encounter Type</Typography>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          {['TRAINER', 'WILD', 'BOSS'].map(type => (
            <Button
              key={type}
              variant="outline"
              selected={battleType === type}
              onClick={() => setBattleType(type)}
            >
              {type === 'TRAINER' ? 'Player vs Trainer' : type === 'WILD' ? 'Player vs Wild' : 'Player vs Boss'}
            </Button>
          ))}
        </div>
        
        {battleType === 'BOSS' && (
          <div className="bg-slate-900/50 p-4 rounded-xl border border-red-500/30 animate-in fade-in zoom-in duration-200">
            <Typography variant="label" className="text-red-400 mb-3 block">Raid HP Multiplier (Total)</Typography>
            <div className="flex flex-wrap gap-3 items-center">
              {[5, 8, 12, 20, 25, 30].map(mult => (
                <button 
                  key={mult} 
                  type="button"
                  onClick={() => setRaidMultiplier(mult)}
                  className={`px-4 py-2 rounded-lg font-bold border-2 transition-all ${raidMultiplier === mult ? 'bg-red-900/50 text-red-400 border-red-500' : 'bg-[var(--bg-panel)] border-[var(--border-subtle)] text-[var(--text-core)] hover:border-red-400 hover:text-red-300'}`}
                >
                  {mult}x
                </button>
              ))}
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-sm font-bold opacity-70">Custom:</span>
                <input 
                  type="number" 
                  min="1"
                  value={raidMultiplier}
                  onChange={(e) => setRaidMultiplier(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-20 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 focus:border-red-500 focus:outline-none text-center"
                />
                <span className="text-sm font-bold opacity-70">x</span>
              </div>
            </div>
            <Typography variant="caption" className="mt-3 italic block">
              Note: This total HP multiplier will be divided evenly among all Boss Pokémon you add to the encounter.
            </Typography>
          </div>
        )}
      </Card>

      {/* Participating Combatants (Trainers) */}
      <Card variant="panel" padding="lg">
        <Typography variant="h3" className="mb-4">Participating Trainers</Typography>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Player Trainers */}
          <div>
            <Typography variant="label" className="mb-2 block">Select Player Trainers</Typography>
            <div className="flex flex-wrap gap-2.5">
              {partyMembers.map(t => (
                <Button
                  key={t.id}
                  variant="outline"
                  selected={playerTrainerIds.includes(t.id)}
                  onClick={() => togglePlayerTrainer(t.id)}
                  className={playerTrainerIds.includes(t.id) ? '!border-blue-500 !bg-blue-950/30 !text-blue-400' : ''}
                >
                  {t.name}
                </Button>
              ))}
              {partyMembers.length === 0 && (
                <Typography variant="body" color="subtle" className="italic">No player trainers found in the Manager.</Typography>
              )}
            </div>
          </div>

          {/* Opponent Trainers (Trainer Encounter only) */}
          {battleType === 'TRAINER' ? (
            <div>
              <Typography variant="label" className="mb-2 block">Select Opponent Trainers</Typography>
              <div className="flex flex-wrap gap-2.5">
                {npcTrainers.map(t => (
                  <Button
                    key={t.id}
                    variant="outline"
                    selected={opponentTrainerIds.includes(t.id)}
                    onClick={() => toggleOpponentTrainer(t.id)}
                    className={opponentTrainerIds.includes(t.id) ? '!border-[var(--color-status-brn)] !bg-[var(--color-status-brn)]/20 !text-[var(--color-status-brn)]' : ''}
                  >
                    {t.name}
                  </Button>
                ))}
                {npcTrainers.length === 0 && (
                  <Typography variant="body" color="subtle" className="italic">No NPC trainers found in the Manager.</Typography>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-slate-900/40 p-4 rounded-xl border border-[var(--border-subtle)] flex items-center justify-center">
              <Typography variant="body" color="subtle" className="italic text-center">
                {battleType === 'WILD' ? 'Wild battle: NPC trainers are not participating.' : 'Boss raid: NPC trainers are not participating.'}
              </Typography>
            </div>
          )}

        </div>
      </Card>

      {/* Field Settings */}
      <Card variant="panel" padding="lg">
        <Typography variant="h3" className="mb-4">Field Conditions</Typography>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          <div>
            <Typography variant="label" className="mb-2 block">Weather</Typography>
            <select 
              name="weather" 
              value={fieldSettings.weather} 
              onChange={handleFieldSettingChange}
              className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-3 focus:outline-none focus:border-blue-500"
            >
              {WEATHER_TYPES.map(w => <option key={w} value={w}>{w}</option>)}
            </select>
          </div>
          
          <div>
            <Typography variant="label" className="mb-2 block">Terrain</Typography>
            <select 
              name="terrain" 
              value={fieldSettings.terrain} 
              onChange={handleFieldSettingChange}
              className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-3 focus:outline-none focus:border-blue-500"
            >
              {TERRAIN_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="flex items-center gap-3 bg-purple-100 dark:bg-purple-950/20 border border-purple-300 dark:border-purple-800/50 p-4 rounded-lg cursor-pointer hover:bg-purple-200 dark:hover:bg-purple-950/30 transition-colors">
              <input
                name="trickRoom"
                type="checkbox"
                checked={fieldSettings.trickRoom}
                onChange={handleFieldSettingChange}
                className="w-5 h-5 rounded border-purple-300 bg-white dark:border-slate-600 dark:bg-slate-800 text-purple-500 focus:ring-purple-500"
              />
              <div>
                <span className="font-bold text-purple-800 dark:text-purple-400">Trick Room Active</span>
                <p className="text-xs text-purple-700/80 dark:text-purple-300/70">Slower Pokémon move first.</p>
              </div>
            </label>
          </div>

        </div>
      </Card>

      {/* Hazards */}
      <Card variant="panel" padding="lg">
        <Typography variant="h3" className="mb-4">Entry Hazards</Typography>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          <div>
            <h4 className="text-sm font-bold text-blue-400 uppercase tracking-widest mb-3 border-b border-[var(--border-subtle)] pb-2">Player Side</h4>
            <div className="space-y-3">
              {ENTRY_HAZARDS.map(hazard => (
                <label key={`p-${hazard}`} className="flex items-center gap-3 cursor-pointer group">
                  <input 
                    type="checkbox" 
                    checked={!!fieldSettings.playerHazards[hazard]} 
                    onChange={(e) => onHazardChange('player', hazard, e.target.checked)} 
                    className="w-4 h-4 rounded border-[var(--border-subtle)] bg-[var(--bg-surface)] text-blue-500 focus:ring-blue-500" 
                  />
                  <span className="text-[var(--text-core)] opacity-70 group-hover:opacity-100 transition-colors">{hazard}</span>
                </label>
              ))}
            </div>
          </div>
          
          <div>
            <h4 className="text-sm font-bold text-red-400 uppercase tracking-widest mb-3 border-b border-[var(--border-subtle)] pb-2">Opponent Side</h4>
            <div className="space-y-3">
              {ENTRY_HAZARDS.map(hazard => (
                <label key={`o-${hazard}`} className="flex items-center gap-3 cursor-pointer group">
                  <input 
                    type="checkbox" 
                    checked={!!fieldSettings.opponentHazards[hazard]} 
                    onChange={(e) => onHazardChange('opponent', hazard, e.target.checked)} 
                    className="w-4 h-4 rounded border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--color-hp-low)] focus:ring-[var(--color-hp-low)]" 
                  />
                  <span className="text-[var(--text-core)] opacity-70 group-hover:opacity-100 transition-colors">{hazard}</span>
                </label>
              ))}
            </div>
          </div>

        </div>
      </Card>

    </div>
  );
};

export default Step1Settings;