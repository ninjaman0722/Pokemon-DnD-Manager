import React, { useState, useEffect } from 'react';
import { WEATHER_TYPES, TERRAIN_TYPES, ENTRY_HAZARDS, ROOM_TYPES } from '../../../utils/battleConstants';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import type { Trainer } from '../../../schema';
import { getCustomEnvironmentsList, getCustomHazardsList } from '../../../firebase/db';
import { Select } from '../../atoms/Select';
import { NumberInput } from '../../atoms/NumberInput';

interface Step1SettingsProps {
  battleType: string;
  setBattleType: (val: string) => void;
  raidMultiplier: number;
  setRaidMultiplier: (val: number) => void;
  fieldSettings: {
    weather: string;
    terrain: string;
    room?: string;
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
  campaignId: string;
}

const Step1Settings: React.FC<Step1SettingsProps> = ({ 
  battleType, setBattleType, raidMultiplier, setRaidMultiplier, fieldSettings, setFieldSettings,
  playerTrainerIds, setPlayerTrainerIds, opponentTrainerIds, setOpponentTrainerIds, trainers, campaignId
}) => {
  const [customWeathers, setCustomWeathers] = useState<string[]>([]);
  const [customTerrains, setCustomTerrains] = useState<string[]>([]);
  const [customRooms, setCustomRooms] = useState<string[]>([]);
  const [customHazards, setCustomHazards] = useState<string[]>([]);

  useEffect(() => {
    const fetchCustomData = async () => {
      if (!campaignId) return;
      const envs = await getCustomEnvironmentsList(campaignId);
      const haz = await getCustomHazardsList(campaignId);
      
      setCustomWeathers(envs.filter(e => e.type === 'weather').map(e => e.name));
      setCustomTerrains(envs.filter(e => e.type === 'terrain').map(e => e.name));
      setCustomRooms(envs.filter(e => e.type === 'room').map(e => e.name));
      setCustomHazards(haz.map(h => h.name));
    };
    fetchCustomData();
  }, [campaignId]);

  const allWeather = [...WEATHER_TYPES, ...customWeathers];
  const allTerrain = [...TERRAIN_TYPES, ...customTerrains];
  const allRooms = [...ROOM_TYPES, ...customRooms];
  const allHazards = [...ENTRY_HAZARDS, ...customHazards];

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
      <Card variant="panel" padding="lg" elevation={1}>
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
          <div className="bg-[var(--bg-surface)]/50 p-4 rounded-xl border border-[var(--color-danger)]/30 animate-in fade-in zoom-in duration-200">
            <Typography variant="label" className="text-[var(--color-danger)] mb-3 block">Raid HP Multiplier (Total)</Typography>
            <div className="flex flex-wrap gap-3 items-center">
              {[5, 8, 12, 20, 25, 30].map(mult => (
                <button 
                  key={mult} 
                  type="button"
                  onClick={() => setRaidMultiplier(mult)}
                  className={`px-4 py-2 rounded-lg font-bold border-2 transition-all ${raidMultiplier === mult ? 'bg-[var(--color-danger)]/50 text-[var(--color-danger)] border-[var(--color-danger)]' : 'bg-[var(--bg-panel)] border-[var(--border-subtle)] text-[var(--text-core)] hover:border-[var(--color-danger)] hover:text-[var(--color-danger)]'}`}
                >
                  {mult}x
                </button>
              ))}
              <div className="flex items-center gap-2 ml-auto">
                <Typography variant="body" as="span" className="text-sm font-bold opacity-70">Custom:</Typography>
                <NumberInput 
                  min={1}
                  value={raidMultiplier}
                  onChange={(val) => setRaidMultiplier(Math.max(1, val))}
                  className="w-20 text-center"
                  compact
                />
                <Typography variant="body" as="span" className="text-sm font-bold opacity-70">x</Typography>
              </div>
            </div>
            <Typography variant="caption" className="mt-3 italic block">
              Note: This total HP multiplier will be divided evenly among all Boss Pokémon you add to the encounter.
            </Typography>
          </div>
        )}
      </Card>

      {/* Participating Combatants (Trainers) */}
      <Card variant="panel" padding="lg" elevation={1}>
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
                  className={playerTrainerIds.includes(t.id) ? '!border-[var(--color-primary)] !bg-[var(--color-primary)]/30 !text-[var(--color-primary)]' : ''}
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
            <div className="bg-[var(--bg-surface)]/40 p-4 rounded-xl border border-[var(--border-subtle)] flex items-center justify-center">
              <Typography variant="body" color="subtle" className="italic text-center">
                {battleType === 'WILD' ? 'Wild battle: NPC trainers are not participating.' : 'Boss raid: NPC trainers are not participating.'}
              </Typography>
            </div>
          )}

        </div>
      </Card>

      {/* Field Settings */}
      <Card variant="panel" padding="lg" elevation={1}>
        <Typography variant="h3" className="mb-4">Field Conditions</Typography>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          <div>
            <Typography variant="label" className="mb-2 block">Weather</Typography>
            <Select 
              name="weather" 
              value={fieldSettings.weather} 
              onChange={(e) => handleFieldSettingChange(e as any)}
            >
              {allWeather.map(w => <option key={w} value={w}>{w}</option>)}
            </Select>
          </div>
          
          <div>
            <Typography variant="label" className="mb-2 block">Terrain</Typography>
            <Select 
              name="terrain" 
              value={fieldSettings.terrain} 
              onChange={(e) => handleFieldSettingChange(e as any)}
            >
              {allTerrain.map(t => <option key={t} value={t}>{t}</option>)}
            </Select>
          </div>

          <div className="md:col-span-2">
            <Typography variant="label" className="mb-2 block">Active Room Effect</Typography>
            <Select 
              name="room" 
              value={fieldSettings.room || 'None'} 
              onChange={(e) => {
                const val = e.target.value;
                setFieldSettings((prev: any) => ({
                  ...prev,
                  room: val,
                  trickRoom: val === 'Trick Room'
                }));
              }}
            >
              {allRooms.map(r => <option key={r} value={r}>{r === 'None' ? 'No Room' : r}</option>)}
            </Select>
          </div>

        </div>
      </Card>

      {/* Hazards */}
      <Card variant="panel" padding="lg" elevation={1}>
        <Typography variant="h3" className="mb-4">Entry Hazards</Typography>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          <div>
            <Typography variant="h4" as="h4" className="text-sm font-bold text-[var(--color-primary)] uppercase tracking-widest mb-3 border-b border-[var(--border-subtle)] pb-2">Player Side</Typography>
            <div className="space-y-3">
              {allHazards.map(hazard => (
                <label key={`p-${hazard}`} className="flex items-center gap-3 cursor-pointer group">
                  <input 
                    type="checkbox" 
                    checked={!!fieldSettings.playerHazards[hazard]} 
                    onChange={(e) => onHazardChange('player', hazard, e.target.checked)} 
                    className="w-4 h-4 rounded border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--color-primary)] focus:ring-[var(--color-primary)]" 
                  />
                  <Typography variant="body" as="span" className="text-[var(--text-core)] opacity-70 group-hover:opacity-100 transition-colors">{hazard}</Typography>
                </label>
              ))}
            </div>
          </div>
          
          <div>
            <Typography variant="h4" as="h4" className="text-sm font-bold text-[var(--color-danger)] uppercase tracking-widest mb-3 border-b border-[var(--border-subtle)] pb-2">Opponent Side</Typography>
            <div className="space-y-3">
              {allHazards.map(hazard => (
                <label key={`o-${hazard}`} className="flex items-center gap-3 cursor-pointer group">
                  <input 
                    type="checkbox" 
                    checked={!!fieldSettings.opponentHazards[hazard]} 
                    onChange={(e) => onHazardChange('opponent', hazard, e.target.checked)} 
                    className="w-4 h-4 rounded border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--color-hp-low)] focus:ring-[var(--color-hp-low)]" 
                  />
                  <Typography variant="body" as="span" className="text-[var(--text-core)] opacity-70 group-hover:opacity-100 transition-colors">{hazard}</Typography>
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