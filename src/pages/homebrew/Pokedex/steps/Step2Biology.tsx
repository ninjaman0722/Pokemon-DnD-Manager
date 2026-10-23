import { useState } from 'react';
import { Typography } from '../../../../components/atoms/Typography';
import { NumberInput } from '../../../../components/atoms/NumberInput';
import { Select } from '../../../../components/atoms/Select';
import { Slider } from '../../../../components/atoms/Slider';
import { calculateCatchMechanics } from '../../../../utils/catchFormula';
import { ballCatch, ballLabel, catchBalls } from '../../../../engine/catching';
import { Checkbox } from '../../../../components/atoms/Checkbox';
import { FieldGroup } from '../../../../components/molecules/FormSection';
import { StepHeader } from './StepHeader';
import { useHomebrewSync } from '../../../../hooks/useHomebrewSync';

export default function Step2Biology({ pokemon, setPokemon, campaignId }: any) {
  // The campaign's Poké Balls (custom items with catch rules) join the simulator's ball list (GAPS A5)
  useHomebrewSync(campaignId || undefined);
  // Simulator State
  const [simHpPercent, setSimHpPercent] = useState(100);
  const [simStatus, setSimStatus] = useState('none');
  const [simBall, setSimBall] = useState('poke-ball');
  const [simIsUltraBeast, setSimIsUltraBeast] = useState(false);
  const [simIsShiny, setSimIsShiny] = useState(false);
  const [simFlatModifier, setSimFlatModifier] = useState(0);

  // Helper mappings
  const getStatusBonus = (status: string): number => {
    if (status === 'sleep' || status === 'freeze') return 2.5;
    if (status === 'paralysis' || status === 'poison' || status === 'burn') return 1.5;
    return 1.0;
  };


  // Run the user's custom formula simulation. The ball's catch data are its on_catch_attempt rules; the Ultra Beast
  // box gives the simulated Pokémon the ultrabeast tag (Beast Ball)
  const ball = ballCatch(simBall, {
    name: pokemon.name, types: pokemon.types, tags: simIsUltraBeast ? ['ultrabeast'] : [],
    weight: pokemon.weight, base_stats: pokemon.base_stats,
    status_conditions: simStatus === 'none' ? [] : [{ type: simStatus }]
  });
  const hpMax = 100;
  const hpCurrent = Math.round((simHpPercent / 100) * hpMax);

  const results = calculateCatchMechanics({
    hpMax,
    hpCurrent,
    baseCatchRate: pokemon.catch_rate || 45,
    ballBonus: ball.multiplier,
    rateModifier: ball.rateModifier,
    autoCatch: ball.autoCatch,
    statusBonus: getStatusBonus(simStatus),
    isShiny: simIsShiny,
    additionalModifier: simFlatModifier
  });

  const tm = pokemon.tabletop_mechanics || {
    grid_movement: 30,
    fly_speed: 0,
    swim_speed: 0,
    burrow_speed: 0,
    fly_enabled: false,
    swim_enabled: false,
    burrow_enabled: false,
    size_class: 'Medium'
  };

  // Fly / Swim / Burrow: a checkbox row with the speed field once it's on.
  const speedRow = (key: 'fly' | 'swim' | 'burrow', label: string) => {
    const enabled = `${key}_enabled` as const;
    const speed = `${key}_speed` as const;
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 min-h-14 px-3 py-1.5 rounded-control bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
        <label className="flex items-center gap-1 cursor-pointer">
          <Checkbox
            checked={!!tm[enabled]}
            onChange={(e) => setPokemon({
              ...pokemon,
              tabletop_mechanics: { ...tm, [enabled]: e.target.checked }
            })}
            inputProps={{ 'aria-label': label }}
          />
          <Typography component="span" className="text-body font-semibold text-[var(--text-core)]">{label}</Typography>
        </label>
        {tm[enabled] && (
          <div className="flex items-center gap-2">
            <NumberInput
              min={0} step={5}
              value={tm[speed] || 0}
              onChange={(val) => setPokemon({
                ...pokemon,
                tabletop_mechanics: { ...tm, [speed]: val || 0 }
              })}
              className="tabular-nums w-24"
              aria-label={`${label} (ft)`}
            />
            <Typography component="span" className="text-meta text-[var(--text-subtle)]">ft</Typography>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <StepHeader title="Biology and mechanics" description="Translate video game stats into tabletop mechanics." />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <FieldGroup title="Physical metrics">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Typography variant="label" className="mb-1 block">Height (m)</Typography>
                <NumberInput
                  min={0}
                  step={0.1}
                  value={pokemon.height}
                  onChange={(val) => setPokemon({...pokemon, height: val || 0.1})}
                  className="tabular-nums"
                  aria-label="Height (m)"
                />
              </div>

              <div>
                <Typography variant="label" className="mb-1 block">Weight (kg)</Typography>
                <NumberInput
                  min={0}
                  step={0.1}
                  value={pokemon.weight}
                  onChange={(val) => setPokemon({...pokemon, weight: val || 0.1})}
                  className="tabular-nums"
                  aria-label="Weight (kg)"
                />
              </div>

              <div>
                <Typography variant="label" className="mb-1 block">Size Class</Typography>
                <Select
                  value={tm.size_class || 'Medium'}
                  onChange={(e) => setPokemon({
                    ...pokemon,
                    tabletop_mechanics: { ...tm, size_class: e.target.value }
                  })}
                >
                  <option value="Tiny">Tiny (0.5x0.5 grid)</option>
                  <option value="Small">Small (1x1 grid)</option>
                  <option value="Medium">Medium (1x1 grid)</option>
                  <option value="Large">Large (2x2 grid)</option>
                  <option value="Huge">Huge (3x3 grid)</option>
                  <option value="Gargantuan">Gargantuan (4x4+ grid)</option>
                </Select>
              </div>
            </div>
          </FieldGroup>

          <FieldGroup title="Tabletop grid speeds" description="1 square = 5 ft.">
            <div className="space-y-4">
              <div>
                <Typography variant="label" className="mb-1 block">Base Grid Speed (ft)</Typography>
                <NumberInput
                  min={0} step={5}
                  value={tm.grid_movement}
                  onChange={(val) => setPokemon({
                    ...pokemon,
                    tabletop_mechanics: { ...tm, grid_movement: val || 0 }
                  })}
                  className="tabular-nums"
                  aria-label="Base grid speed (ft)"
                />
              </div>

              <div className="space-y-2">
                <Typography variant="label" className="block">Special Speeds</Typography>
                {speedRow('fly', 'Fly speed')}
                {speedRow('swim', 'Swim speed')}
                {speedRow('burrow', 'Burrow speed')}
              </div>
            </div>
          </FieldGroup>
        </div>

        <div className="lg:col-span-5">
          <FieldGroup
            title="Catch DC simulator"
            description="Runs the catch formula: base DC, ball, status and shininess give the modifier on the player's d20 catch roll."
            className="h-full flex flex-col"
          >
            <div className="space-y-4 flex-1">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <Typography component="span" className="text-body font-semibold text-[var(--text-core)]">Species catch rate</Typography>
                <div className="flex items-center gap-2">
                  <NumberInput
                    min={3} max={255}
                    value={pokemon.catch_rate}
                    onChange={(val) => setPokemon({...pokemon, catch_rate: val || 3})}
                    className="tabular-nums w-20 text-center"
                    aria-label="Species catch rate"
                  />
                  <Typography component="span" className="text-meta text-[var(--text-subtle)] tabular-nums">3–255</Typography>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <Typography component="span" className="text-body font-semibold text-[var(--text-core)]">Simulated HP</Typography>
                  <Typography component="span" className="text-body tabular-nums text-[var(--text-core)]">{simHpPercent}%</Typography>
                </div>
                <Slider
                  min={1}
                  max={100}
                  value={simHpPercent}
                  onChange={setSimHpPercent}
                  color="var(--color-hp-low)"
                  thickness={5}
                  thumbSize={14}
                  aria-label="Simulated HP percent"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Typography variant="label" className="mb-1 block">Ball Used</Typography>
                  <Select
                    value={simBall}
                    onChange={(e) => setSimBall(e.target.value)}
                    aria-label="Ball used"
                  >
                    {catchBalls().map(id => (
                      <option key={id} value={id}>{ballLabel(id)}</option>
                    ))}
                  </Select>
                </div>

                <div>
                  <Typography variant="label" className="mb-1 block">Status Condition</Typography>
                  <Select
                    value={simStatus}
                    onChange={(e) => setSimStatus(e.target.value)}
                    aria-label="Status condition"
                  >
                    <option value="none">Healthy (No Mod)</option>
                    <option value="paralysis">Paralyzed/Poisoned/Burned (x1.5)</option>
                    <option value="sleep">Asleep/Frozen (x2.5)</option>
                  </Select>
                </div>
              </div>

              <div className="flex gap-x-4 flex-wrap">
                <label className="flex items-center gap-1 cursor-pointer select-none">
                  <Checkbox
                    checked={simIsShiny}
                    onChange={(e) => setSimIsShiny(e.target.checked)}
                    inputProps={{ 'aria-label': 'Shiny status modifier' }}
                  />
                  <Typography component="span" className="text-body text-[var(--text-core)]">Shiny (×3)</Typography>
                </label>
                <label className="flex items-center gap-1 cursor-pointer select-none">
                  <Checkbox
                    checked={simIsUltraBeast}
                    onChange={(e) => setSimIsUltraBeast(e.target.checked)}
                    inputProps={{ 'aria-label': 'Ultra Beast status modifier' }}
                  />
                  <Typography component="span" className="text-body text-[var(--text-core)]">Ultra Beast</Typography>
                </label>
              </div>

              <div>
                <Typography variant="label" className="mb-1 block">Additional Modifier (Sandwich, Talents)</Typography>
                <NumberInput
                  value={simFlatModifier}
                  onChange={(val) => setSimFlatModifier(val || 0)}
                  className="tabular-nums"
                  aria-label="Additional modifier"
                />
              </div>
            </div>

            <div className="mt-4 border-t border-[var(--border-subtle)] pt-4 space-y-3">
              <div className="flex justify-between items-center">
                <Typography component="span" className="text-meta text-[var(--text-subtle)]">Static base DC (full HP, Poké Ball)</Typography>
                <Typography component="span" className="text-body font-semibold tabular-nums text-[var(--text-core)]">DC {results.baseDC}</Typography>
              </div>

              {results.isAutoCatch ? (
                <div className="flex items-center gap-2 p-3 rounded-control bg-[var(--bg-panel)] border border-[var(--color-success)]">
                  <Typography component="span" className="text-body font-semibold text-[var(--text-core)]">Guaranteed catch (auto-catch)</Typography>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 p-3 rounded-control bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
                  <div>
                    <Typography component="span" className="block text-body font-semibold text-[var(--text-core)]">Catch roll modifier</Typography>
                    <Typography component="span" className="block text-meta text-[var(--text-subtle)]">Added to the player's d20 catch roll vs base DC {results.baseDC}.</Typography>
                  </div>
                  <Typography component="span" className="text-section tabular-nums text-[var(--text-core)]">
                    {results.playerModifier >= 0 ? `+${results.playerModifier}` : results.playerModifier}
                  </Typography>
                </div>
              )}
            </div>
          </FieldGroup>
        </div>
      </div>
    </div>
  );
}
