import { useMemo } from 'react';
import type { BaseStats } from '../schema';
import { NATURE_MODIFIERS } from '../utils/constants';

interface UsePokemonStatsProps {
  baseStats: BaseStats;
  level: number;
  nature: string;
}

export const usePokemonStats = ({ baseStats, level, nature }: UsePokemonStatsProps) => {
  const natureInfo = useMemo(() => NATURE_MODIFIERS[nature || 'Hardy'] || { up: 'none', down: 'none' }, [nature]);

  const getNatureMult = (stat: string) => {
    if (natureInfo.up === stat) return 1.1;
    if (natureInfo.down === stat) return 0.9;
    return 1;
  };

  const calculateStat = (stat: keyof BaseStats, isHp: boolean = false) => {
    const base = baseStats[stat];
    // In this D&D system, there are no EVs or IVs. Stats assume a base IV of 31 and 0 EVs.
    const core = Math.floor(((2 * base + 31) * level) / 100);
    
    if (isHp) {
      return core + level + 10;
    }
    return Math.floor((core + 5) * getNatureMult(stat));
  };

  const currentStats = useMemo(() => {
    return {
      hp: calculateStat('hp', true),
      attack: calculateStat('attack'),
      defense: calculateStat('defense'),
      "special-attack": calculateStat('special-attack'),
      "special-defense": calculateStat('special-defense'),
      speed: calculateStat('speed'),
    };
  }, [baseStats, level, natureInfo]);

  const maxHp = useMemo(() => {
    return calculateStat('hp', true);
  }, [baseStats.hp, level]);

  return {
    currentStats,
    maxHp,
    natureInfo,
    getNatureMult
  };
};
