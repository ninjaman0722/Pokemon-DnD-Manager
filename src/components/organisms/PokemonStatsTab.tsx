import React from 'react';
import { Heart, Sword, Shield, Zap, ShieldAlert, Swords } from 'lucide-react';
import { StatAdjustmentRow } from '../molecules/StatAdjustmentRow';
import { NATURE_MODIFIERS } from '../../utils/constants';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';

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
  const natureInfo = NATURE_MODIFIERS[nature || 'Hardy'] || { up: 'none', down: 'none' };
  const getNatureMult = (stat: string) => (natureInfo.up === stat ? 1.1 : natureInfo.down === stat ? 0.9 : 1);

  const currentStats = {
    hp: Math.floor(((2 * baseStats.hp + 31) * level) / 100) + level + 10,
    attack: Math.floor((Math.floor(((2 * baseStats.attack + 31) * level) / 100) + 5) * getNatureMult('attack')),
    defense: Math.floor((Math.floor(((2 * baseStats.defense + 31) * level) / 100) + 5) * getNatureMult('defense')),
    "special-attack": Math.floor((Math.floor(((2 * baseStats["special-attack"] + 31) * level) / 100) + 5) * getNatureMult('special-attack')),
    "special-defense": Math.floor((Math.floor(((2 * baseStats["special-defense"] + 31) * level) / 100) + 5) * getNatureMult('special-defense')),
    speed: Math.floor((Math.floor(((2 * baseStats.speed + 31) * level) / 100) + 5) * getNatureMult('speed')),
  };

  const renderRow = (label: string, key: keyof BaseStats, icon: React.ReactNode) => {
    const val = showBaseStats ? baseStats[key] : currentStats[key];
    return (
      <StatAdjustmentRow
        label={label}
        value={val}
        icon={icon}
        isUp={natureInfo.up === key}
        isDown={natureInfo.down === key}
      />
    );
  };

  return (
    <div className="space-y-6">
      <Card variant="panel" padding="md" className="flex justify-between items-center" elevation={1}>
        <div>
          <Typography variant="h4">Toggle View</Typography>
          <Typography variant="caption" color="subtle" className="mt-1 block">Switch between raw Base Stats and calculated stats for Level {level}.</Typography>
        </div>
        <div className="flex bg-[var(--bg-surface)] rounded-xl p-1 border border-[var(--border-subtle)]/80 shadow-inner">
          <Button
            variant={!showBaseStats ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => setShowBaseStats(false)}
            className="px-4"
          >
            Lvl {level}
          </Button>
          <Button
            variant={showBaseStats ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => setShowBaseStats(true)}
            className="px-4"
          >
            Base Stats
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {renderRow('HP', 'hp', <Heart size={16} className="text-[var(--color-hp)]" />)}
        {renderRow('Attack', 'attack', <Sword size={16} className="text-[var(--color-attack)]" />)}
        {renderRow('Defense', 'defense', <Shield size={16} className="text-[var(--color-defense)]" />)}
        {renderRow('Sp. Atk', 'special-attack', <Zap size={16} className="text-[var(--color-special-attack)]" />)}
        {renderRow('Sp. Def', 'special-defense', <ShieldAlert size={16} className="text-[var(--color-special-defense)]" />)}
        {renderRow('Speed', 'speed', <Swords size={16} className="text-[var(--color-speed)]" />)}
      </div>
    </div>
  );
};
