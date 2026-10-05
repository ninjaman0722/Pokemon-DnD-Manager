import { useMemo } from 'react';
import type { BaseStats } from '../schema';
import { calculateAllStats } from '../utils/pokemonUtils';

interface UsePokemonStatsProps {
  baseStats: BaseStats;
  level: number;
  nature: string;
}

export const usePokemonStats = ({ baseStats, level, nature }: UsePokemonStatsProps) => {
  const currentStats = useMemo(() => calculateAllStats(baseStats, level, nature), [baseStats, level, nature]);
  return { currentStats, maxHp: currentStats.hp };
};
