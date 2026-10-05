import { useState } from 'react';
import { Activity, Zap, Shield, ShieldAlert, Heart, Swords } from 'lucide-react';
import { Card } from '../../../../components/atoms/Card';
import { Typography } from '../../../../components/atoms/Typography';
import { NumberInput } from '../../../../components/atoms/NumberInput';
import Slider from '@mui/material/Slider';

export default function Step3Stats({ pokemon, setPokemon }: any) {
  const [simLevel, setSimLevel] = useState(50);

  const handleStatChange = (stat: string, value: string | number) => {
    setPokemon({
      ...pokemon,
      base_stats: {
        ...pokemon.base_stats,
        [stat]: typeof value === 'string' ? parseInt(value) || 1 : value
      }
    });
  };

  // VTT Math Engine simulation for actual play stats
  const calculateScaledStat = (base: number, isHp = false) => {
    if (isHp) {
      return Math.floor(((2 * base + 31) * simLevel) / 100) + simLevel + 10;
    }
    // Simple scaling assuming neutral nature and flat IV/EV distribution for DM simplicity
    return Math.floor((Math.floor(((2 * base + 31) * simLevel) / 100) + 5) * 1);
  };

  const STATS = [
    { key: 'hp', label: 'HP', icon: Heart, color: 'text-[var(--color-hp)]', bg: 'bg-[var(--color-hp)]', isHp: true },
    { key: 'attack', label: 'Attack', icon: Swords, color: 'text-[var(--color-attack)]', bg: 'bg-[var(--color-attack)]', isHp: false },
    { key: 'defense', label: 'Defense', icon: Shield, color: 'text-[var(--color-defense)]', bg: 'bg-[var(--color-defense)]', isHp: false },
    { key: 'special-attack', label: 'Sp. Atk', icon: Zap, color: 'text-[var(--color-special-attack)]', bg: 'bg-[var(--color-special-attack)]', isHp: false },
    { key: 'special-defense', label: 'Sp. Def', icon: ShieldAlert, color: 'text-[var(--color-special-defense)]', bg: 'bg-[var(--color-special-defense)]', isHp: false },
    { key: 'speed', label: 'Speed', icon: Activity, color: 'text-[var(--color-speed)]', bg: 'bg-[var(--color-speed)]', isHp: false }
  ];

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-right-8 duration-300">

      <div className="border-b border-[var(--border-subtle)] pb-4">
        <Typography variant="h2">Base Stats (DNA)</Typography>
        <Typography variant="body" color="subtle" className="text-sm">Define the foundational stats that scale as the Pokémon levels up.</Typography>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">

        {/* Left: The Sliders */}
        <div className="space-y-6">
          <div className="flex justify-between items-end mb-2">
            <Typography variant="h4">Raw Base Values</Typography>
            <Typography variant="label">
              Total: <strong className="text-[var(--text-core)] ml-1 text-sm font-bold opacity-100 inline-block">{Object.values(pokemon.base_stats).reduce((a: any, b: any) => a + b, 0) as number}</strong>
            </Typography>
          </div>

          <Card variant="surface" padding="md" className="space-y-5" elevation={1}>
            {STATS.map(stat => {
              const Icon = stat.icon;
              const val = pokemon.base_stats[stat.key];

              return (
                <div key={stat.key} className="flex items-center gap-4 group">
                  <div className="w-24 flex items-center gap-2">
                    <Icon size={14} className={`${stat.color} opacity-70 group-hover:opacity-100 transition-opacity`} />
                    <Typography variant="label" className="group-hover:text-[var(--text-core)] transition-colors !mb-0">
                      {stat.label}
                    </Typography>
                  </div>

                  <Slider
                    min={1}
                    max={255}
                    value={val}
                    onChange={(_, newVal) => handleStatChange(stat.key, newVal as number)}
                    sx={{
                      color: stat.key === 'hp' ? 'var(--color-hp)' :
                        stat.key === 'attack' ? 'var(--color-attack)' :
                          stat.key === 'defense' ? 'var(--color-defense)' :
                            stat.key === 'special-attack' ? 'var(--color-special-attack)' :
                              stat.key === 'special-defense' ? 'var(--color-special-defense)' : 'var(--color-speed)',
                      height: 6,
                      flex: 1,
                      '& .MuiSlider-track': {
                        border: 'none',
                      },
                      '& .MuiSlider-thumb': {
                        width: 14,
                        height: 14,
                        backgroundColor: 'white',
                        border: '2px solid currentColor',
                        '&:hover, &.Mui-focusVisible, &.Mui-active': {
                          boxShadow: 'none',
                        },
                      },
                      '& .MuiSlider-rail': {
                        opacity: 0.28,
                      },
                    }}
                  />

                  <NumberInput
                    min={1} max={255}
                    value={val}
                    onChange={(val) => handleStatChange(stat.key, val || 1)}
                    className="w-16 py-1 px-2 text-center text-sm"
                  />
                </div>
              );
            })}
          </Card>
        </div>

        {/* Right: The Simulator */}
        <Card variant="panel" padding="lg" elevation={1}>
          <div className="flex justify-between items-start mb-6">
            <div>
              <Typography variant="h3" className="flex items-center gap-2 mb-1">
                <Activity size={20} className="text-[var(--color-hp-high)]" />
                Power Scaling Simulator
              </Typography>
              <Typography variant="caption" color="subtle" className="mt-1 max-w-sm block">
                Base stats are meaningless in isolation. Use this slider to see the actual HP and damage math your players will face at a specific level.
              </Typography>
            </div>
          </div>

          <Card variant="surface" padding="md" className="mb-6" elevation={1}>
            <div className="flex justify-between items-center mb-4">
              <Typography variant="label" className="!mb-0">
                Simulate Level
              </Typography>
              <div className="flex items-center bg-black/40 border border-[var(--border-subtle)] shadow-inner rounded px-3 py-1">
                <Typography variant="caption" className="opacity-50 font-mono text-sm mr-2 font-bold !text-[var(--text-core)]">Lv.</Typography>
                <Typography variant="body" className="text-xl font-bold font-mono !text-[var(--text-core)]">{simLevel}</Typography>
              </div>
            </div>
            <Slider
              min={1}
              max={100}
              value={simLevel}
              onChange={(_, val) => setSimLevel(val as number)}
              sx={{
                color: 'var(--color-primary)',
                height: 6,
                '& .MuiSlider-track': {
                  border: 'none',
                },
                '& .MuiSlider-thumb': {
                  width: 16,
                  height: 16,
                  backgroundColor: 'white',
                  border: '2px solid currentColor',
                  '&:hover, &.Mui-focusVisible, &.Mui-active': {
                    boxShadow: 'none',
                  },
                },
                '& .MuiSlider-rail': {
                  opacity: 0.28,
                },
              }}
            />
          </Card>

          {/* Scaled Results Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {STATS.map(stat => {
              const Icon = stat.icon;
              const scaledVal = calculateScaledStat(pokemon.base_stats[stat.key], stat.isHp);

              return (
                <Card variant="surface" padding="sm" key={`sim-${stat.key}`} className="flex flex-col items-center justify-center relative overflow-hidden group" elevation={1}>
                  <div className={`absolute top-0 w-full h-1 ${stat.bg} opacity-50 group-hover:opacity-100 transition-opacity`}></div>
                  <div className="flex items-center gap-1.5 mb-2 opacity-50 group-hover:opacity-80 transition-colors">
                    <Icon size={12} />
                    <Typography variant="label" className="!mb-0 !opacity-100">{stat.label}</Typography>
                  </div>
                  <Typography variant="body" className="text-[clamp(1.25rem,4vw,1.5rem)] font-mono font-bold group-hover:scale-110 transition-transform">
                    {scaledVal}
                  </Typography>
                </Card>
              );
            })}
          </div>

        </Card>

      </div>
    </div>
  );
}
