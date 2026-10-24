import React, { useState, useEffect } from 'react';
import { ENTRY_HAZARDS } from '../../../utils/battleConstants';
import { fieldOptions } from '../../../engine/fieldOptions';
import { Card } from '../../atoms/Card';
import { Checkbox } from '../../atoms/Checkbox';
import { Typography } from '../../atoms/Typography';
import { Info } from 'lucide-react';
import { Tabs } from '../../molecules/Tabs';
import { SectionHeader } from '../../molecules/PageHeader';
import { ToggleChip } from '../../molecules/FormSection';
import type { Trainer } from '../../../schema';
import { getCustomList } from '../../../firebase/db';
import { displayName, isHomebrewId } from '../../../utils/slug';
import { useDynamicList } from '../../../hooks/useDynamicList';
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
    playerSideConditions?: Record<string, boolean>;
    opponentSideConditions?: Record<string, boolean>;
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
      const envs = await getCustomList(campaignId, 'environments');
      const haz = await getCustomList(campaignId, 'hazards');
      
      setCustomWeathers(envs.filter(e => e.type === 'weather').map(e => e.id));
      setCustomTerrains(envs.filter(e => e.type === 'terrain').map(e => e.id));
      setCustomRooms(envs.filter(e => e.type === 'room').map(e => e.id));
      setCustomHazards(haz.map(h => h.id));
    };
    fetchCustomData();
  }, [campaignId]);

  const allWeather = fieldOptions('weather', customWeathers);
  const allTerrain = fieldOptions('terrain', customTerrains);
  const allRooms = fieldOptions('room', customRooms);
  const allHazards = [...ENTRY_HAZARDS, ...customHazards];
  // Official side conditions (Tailwind, Reflect...) and the campaign's own, from the shared list (UI_AUDIT #18). An
  // official one is stored the way moves set it ('Light Screen'), a homebrew one by its id.
  const allSideConditions = useDynamicList('side_condition', campaignId).map(id => (isHomebrewId(id) ? id : displayName(id)));

  const partyMembers = trainers.filter(t => t.categoryId === 'default' || (t.role ?? '').toLowerCase().includes('player'));
  const npcTrainers = trainers.filter(t => t.categoryId !== 'default' && !(t.role ?? '').toLowerCase().includes('player'));

  const handleFieldSettingChange = (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFieldSettings((prev: any) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  // One side's hazards or side conditions: `true` = one layer / no countdown (setupFieldEffects)
  const onSideFieldChange = (key: string, entry: string, isChecked: boolean) => {
    setFieldSettings((prev: any) => {
      const next = { ...(prev[key] || {}) };
      if (isChecked) next[entry] = true;
      else delete next[entry];
      return { ...prev, [key]: next };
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
    <div className="space-y-4">
      <Card variant="panel" padding="lg">
        <SectionHeader title="Encounter type" />
        <Tabs
          variant="segmented"
          aria-label="Encounter type"
          className="w-full [&>button]:flex-1"
          value={battleType}
          onChange={setBattleType}
          items={[
            { value: 'TRAINER', label: 'Player vs Trainer' },
            { value: 'WILD', label: 'Player vs Wild' },
            { value: 'BOSS', label: 'Player vs Boss' },
          ]}
        />

        {battleType === 'BOSS' && (
          <Card variant="well" padding="md" className="mt-4">
            <Typography variant="label" className="mb-2 block">Raid HP Multiplier (Total)</Typography>
            <div className="flex flex-wrap gap-2 items-center">
              {[5, 8, 12, 20, 25, 30].map(mult => (
                <ToggleChip key={mult} pressed={raidMultiplier === mult} onClick={() => setRaidMultiplier(mult)} className="tabular-nums">
                  {mult}x
                </ToggleChip>
              ))}
              <div className="flex items-center gap-2 sm:ml-auto">
                <Typography component="span" className="text-body text-[var(--text-subtle)]">Custom</Typography>
                <NumberInput
                  min={1}
                  value={raidMultiplier}
                  onChange={(val) => setRaidMultiplier(Math.max(1, val))}
                  className="w-20 text-center tabular-nums"
                  aria-label="Custom raid HP multiplier"
                />
                <Typography component="span" className="text-body text-[var(--text-subtle)]">x</Typography>
              </div>
            </div>
            <Typography component="p" className="mt-2 text-meta text-[var(--text-subtle)]">
              Note: This total HP multiplier will be divided evenly among all Boss Pokémon you add to the encounter.
            </Typography>
          </Card>
        )}
      </Card>

      <Card variant="panel" padding="lg">
        <SectionHeader title="Participating trainers" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <Typography variant="label" className="mb-2 block">Select Player Trainers</Typography>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Player trainers">
              {partyMembers.map(t => (
                <ToggleChip key={t.id} pressed={playerTrainerIds.includes(t.id)} onClick={() => togglePlayerTrainer(t.id)}>
                  {t.name}
                </ToggleChip>
              ))}
              {partyMembers.length === 0 && (
                <Typography component="p" className="text-body text-[var(--text-subtle)]">No player trainers found in the Manager.</Typography>
              )}
            </div>
          </div>

          {battleType === 'TRAINER' ? (
            <div>
              <Typography variant="label" className="mb-2 block">Select Opponent Trainers</Typography>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Opponent trainers">
                {npcTrainers.map(t => (
                  <ToggleChip key={t.id} pressed={opponentTrainerIds.includes(t.id)} onClick={() => toggleOpponentTrainer(t.id)}>
                    {t.name}
                  </ToggleChip>
                ))}
                {npcTrainers.length === 0 && (
                  <Typography component="p" className="text-body text-[var(--text-subtle)]">No NPC trainers found in the Manager.</Typography>
                )}
              </div>
            </div>
          ) : (
            <Card variant="well" padding="md" className="flex items-start gap-2">
              <Info size={16} className="text-[var(--text-subtle)] shrink-0 mt-0.5" />
              <Typography component="p" className="text-body text-[var(--text-subtle)]">
                {battleType === 'WILD' ? 'Wild battle: NPC trainers are not participating.' : 'Boss raid: NPC trainers are not participating.'}
              </Typography>
            </Card>
          )}
        </div>
      </Card>

      <Card variant="panel" padding="lg">
        <SectionHeader title="Field conditions" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Typography variant="label" className="mb-1 block">Weather</Typography>
            <Select
              name="weather"
              aria-label="Weather"
              value={fieldSettings.weather}
              onChange={(e) => handleFieldSettingChange(e as any)}
            >
              {allWeather.map(w => <option key={w} value={w}>{displayName(w)}</option>)}
            </Select>
          </div>

          <div>
            <Typography variant="label" className="mb-1 block">Terrain</Typography>
            <Select
              name="terrain"
              aria-label="Terrain"
              value={fieldSettings.terrain}
              onChange={(e) => handleFieldSettingChange(e as any)}
            >
              {allTerrain.map(t => <option key={t} value={t}>{displayName(t)}</option>)}
            </Select>
          </div>

          <div>
            <Typography variant="label" className="mb-1 block">Active Room Effect</Typography>
            <Select
              name="room"
              aria-label="Room effect"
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
              {allRooms.map(r => <option key={r} value={r}>{r === 'None' ? 'No Room' : displayName(r)}</option>)}
            </Select>
          </div>
        </div>
      </Card>

      {([
        { title: 'Entry hazards', entries: allHazards, keyOf: (side: string) => `${side}Hazards` },
        { title: 'Side conditions', entries: allSideConditions, keyOf: (side: string) => `${side}SideConditions` },
      ]).map(group => (
        <Card key={group.title} variant="panel" padding="lg">
          <SectionHeader title={group.title} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {(['player', 'opponent'] as const).map(side => (
              <div key={side}>
                <Typography component="h3" className="text-card text-[var(--text-core)] mb-1">{side === 'player' ? 'Player side' : 'Opponent side'}</Typography>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                  {group.entries.map(entry => (
                    <label key={`${side}-${entry}`} className="flex items-center gap-1 min-h-11 cursor-pointer">
                      <Checkbox
                        checked={!!(fieldSettings as any)[group.keyOf(side)]?.[entry]}
                        onChange={(e) => onSideFieldChange(group.keyOf(side), entry, e.target.checked)}
                        inputProps={{ 'aria-label': `${displayName(entry)} on the ${side} side` }}
                      />
                      <Typography component="span" className="text-body text-[var(--text-core)]">{displayName(entry)}</Typography>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
};

export default Step1Settings;
