import React from 'react';
import { StatAdjustmentRow } from '../molecules/StatAdjustmentRow';
import { calculateAllStats, natureInfoOf } from '../../utils/pokemonUtils';
import { Typography } from '../atoms/Typography';
import { Tabs } from '../molecules/Tabs';

interface BaseStats {
  hp: number;
  attack: number;
  defense: number;
  "special-attack": number;
  "special-defense": number;
  speed: number;
}

interface PokemonStatsTabProps {
  level: number;
  nature: string;
  baseStats: BaseStats;
  showBaseStats: boolean;
  setShowBaseStats: (val: boolean) => void;
}

export const PokemonStatsTab: React.FC<PokemonStatsTabProps> = ({
  level,
  nature,
  baseStats,
  showBaseStats,
  setShowBaseStats
}) => {
  const natureInfo = natureInfoOf(nature);
  const currentStats = calculateAllStats(baseStats, level, nature);

  const renderRow = (label: string, key: keyof BaseStats) => {
    const val = showBaseStats ? baseStats[key] : currentStats[key];
    return (
      <StatAdjustmentRow
        key={key}
        label={label}
        value={val}
        isUp={natureInfo.up === key}
        isDown={natureInfo.down === key}
      />
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Typography component="p" className="text-body text-[var(--text-subtle)]">
          {showBaseStats ? 'The species\' base stats.' : `Stats at level ${level} with its nature.`}
        </Typography>
        <Tabs
          variant="segmented"
          aria-label="Stat view"
          value={showBaseStats ? 'base' : 'level'}
          onChange={(v) => setShowBaseStats(v === 'base')}
          items={[
            { value: 'level', label: `Lv ${level}` },
            { value: 'base', label: 'Base stats' },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {renderRow('HP', 'hp')}
        {renderRow('Attack', 'attack')}
        {renderRow('Defense', 'defense')}
        {renderRow('Sp. Atk', 'special-attack')}
        {renderRow('Sp. Def', 'special-defense')}
        {renderRow('Speed', 'speed')}
      </div>
    </div>
  );
};
