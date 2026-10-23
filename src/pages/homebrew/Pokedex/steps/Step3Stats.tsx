import { useState } from 'react';
import { Typography } from '../../../../components/atoms/Typography';
import { NumberInput } from '../../../../components/atoms/NumberInput';
import { Slider } from '../../../../components/atoms/Slider';
import { FieldGroup } from '../../../../components/molecules/FormSection';
import { StepHeader } from './StepHeader';
import { calcHp, calcStat } from '../../../../utils/pokemonUtils';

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
  // Neutral nature for the preview
  const calculateScaledStat = (base: number, isHp = false) => (isHp ? calcHp(base, simLevel) : calcStat(base, simLevel));

  const STATS = [
    { key: 'hp', label: 'HP', isHp: true },
    { key: 'attack', label: 'Attack', isHp: false },
    { key: 'defense', label: 'Defense', isHp: false },
    { key: 'special-attack', label: 'Sp. Atk', isHp: false },
    { key: 'special-defense', label: 'Sp. Def', isHp: false },
    { key: 'speed', label: 'Speed', isHp: false }
  ];

  const total = Object.values(pokemon.base_stats).reduce((a: any, b: any) => a + b, 0) as number;

  return (
    <div className="space-y-6">
      <StepHeader title="Base stats" description="The foundational stats that scale as the Pokémon levels up." />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <FieldGroup title="Base values" actions={<Typography component="span" className="text-meta text-[var(--text-subtle)]">Total <strong className="tabular-nums text-[var(--text-core)]">{total}</strong></Typography>}>
          <div className="space-y-2">
            {STATS.map(stat => {
              const val = pokemon.base_stats[stat.key];
              return (
                <div key={stat.key} className="flex items-center gap-3">
                  <Typography component="span" className="w-16 shrink-0 text-label uppercase text-[var(--text-subtle)]">{stat.label}</Typography>
                  <Slider
                    min={1}
                    max={255}
                    value={val}
                    onChange={(newVal) => handleStatChange(stat.key, newVal)}
                    color={`var(--color-${stat.key})`}
                    thumbSize={14}
                    className="flex-1"
                    aria-label={stat.label}
                  />
                  <NumberInput
                    min={1} max={255}
                    value={val}
                    onChange={(val) => handleStatChange(stat.key, val || 1)}
                    className="w-20 text-center tabular-nums"
                    aria-label={`${stat.label} base value`}
                  />
                </div>
              );
            })}
          </div>
        </FieldGroup>

        <FieldGroup title="Power scaling" description="The real HP and stats your players will face at a level (neutral nature).">
          <div className="mb-4">
            <div className="flex justify-between items-center mb-1">
              <Typography variant="label">Simulate Level</Typography>
              <Typography component="span" className="text-body font-semibold tabular-nums text-[var(--text-core)]">Lv {simLevel}</Typography>
            </div>
            <Slider
              min={1}
              max={100}
              value={simLevel}
              onChange={setSimLevel}
              color="var(--color-primary)"
              aria-label="Simulated level"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {STATS.map(stat => (
              <div key={`sim-${stat.key}`} className="flex flex-col gap-0.5 p-3 rounded-control bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
                <Typography component="span" className="text-label uppercase text-[var(--text-subtle)]">{stat.label}</Typography>
                <Typography component="span" className="text-section tabular-nums text-[var(--text-core)]">
                  {calculateScaledStat(pokemon.base_stats[stat.key], stat.isHp)}
                </Typography>
              </div>
            ))}
          </div>
        </FieldGroup>
      </div>
    </div>
  );
}
