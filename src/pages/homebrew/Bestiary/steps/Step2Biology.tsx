import { useState } from 'react';
import { Target, Activity, Zap, Wind, Waves, Mountain } from 'lucide-react';
import { Card } from '../../../../components/atoms/Card';
import { Typography } from '../../../../components/atoms/Typography';
import { NumberInput } from '../../../../components/atoms/NumberInput';
import { Select } from '../../../../components/atoms/Select';
import Slider from '@mui/material/Slider';
import { calculateCatchMechanics } from '../../../../utils/catchFormula';

export default function Step2Biology({ pokemon, setPokemon }: any) {
  // Simulator State
  const [simHpPercent, setSimHpPercent] = useState(100);
  const [simStatus, setSimStatus] = useState('none');
  const [simBall, setSimBall] = useState('Pokéball');
  const [simIsUltraBeast, setSimIsUltraBeast] = useState(false);
  const [simIsShiny, setSimIsShiny] = useState(false);
  const [simFlatModifier, setSimFlatModifier] = useState(0);

  // Helper mappings
  const getStatusBonus = (status: string): number => {
    if (status === 'sleep' || status === 'freeze') return 2.5;
    if (status === 'paralysis' || status === 'poison' || status === 'burn') return 1.5;
    return 1.0;
  };

  const getBallBonus = (ball: string): number => {
    if (ball === 'Great Ball') return 1.5;
    if (ball === 'Ultra Ball') return 2.0;
    return 1.0; // Pokéball, Master Ball, and Beast Ball defaults
  };

  // Run the user's custom formula simulation
  const hpMax = 100;
  const hpCurrent = Math.round((simHpPercent / 100) * hpMax);

  const results = calculateCatchMechanics({
    hpMax,
    hpCurrent,
    baseCatchRate: pokemon.catch_rate || 45,
    isUltraBeast: simIsUltraBeast,
    ballName: simBall,
    ballBonus: getBallBonus(simBall),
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

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-right-8 duration-300">
      
      <div className="border-b border-[var(--border-subtle)] pb-4">
        <Typography variant="h2">Biology & Mechanics</Typography>
        <Typography variant="body" color="subtle" className="text-sm">Translate video game stats into D&D VTT mechanics.</Typography>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left: Input Fields (7 columns) */}
        <div className="lg:col-span-7 space-y-6">
          <Card variant="surface" padding="md" elevation={1}>
            <Typography variant="h4" className="text-[var(--color-primary)] mb-4 flex items-center gap-2">
              <Activity size={16} /> Physical Metrics & Dimensions
            </Typography>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Typography variant="label" className="mb-1 block">Height (m)</Typography>
                <NumberInput 
                  min={0}
                  step={0.1}
                  value={pokemon.height}
                  onChange={(val) => setPokemon({...pokemon, height: val || 0.1})}
                  className="font-mono"
                />
              </div>
              
              <div>
                <Typography variant="label" className="mb-1 block">Weight (kg)</Typography>
                <NumberInput 
                  min={0}
                  step={0.1}
                  value={pokemon.weight}
                  onChange={(val) => setPokemon({...pokemon, weight: val || 0.1})}
                  className="font-mono"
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
                  className="font-bold"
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
          </Card>

          <Card variant="surface" padding="md" elevation={1}>
            <Typography variant="h4" className="text-[var(--color-hp-high)] mb-4 flex items-center gap-2">
              <Target size={16} /> Tabletop Grid Speeds
            </Typography>
            
            <div className="space-y-4">
              {/* Ground Speed */}
              <div>
                <div className="flex justify-between items-end mb-1">
                  <Typography variant="label" className="block">Base Grid Speed (ft)</Typography>
                  <Typography variant="caption" color="subtle">(1 Square = 5ft)</Typography>
                </div>
                <NumberInput 
                  min={0} step={5}
                  value={tm.grid_movement}
                  onChange={(val) => setPokemon({
                    ...pokemon,
                    tabletop_mechanics: { ...tm, grid_movement: val || 0 }
                  })}
                  className="font-mono focus:ring-[var(--color-hp-high)]"
                />
              </div>

              {/* Special speeds controls */}
              <div className="border-t border-[var(--border-subtle)] pt-4 space-y-4">
                <Typography variant="label" className="block mb-2 text-xs uppercase tracking-wider opacity-60">Special Speeds</Typography>

                {/* Fly Speed */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-black/10 p-3 rounded-lg border border-[var(--border-subtle)]">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={!!tm.fly_enabled}
                      onChange={(e) => setPokemon({
                        ...pokemon,
                        tabletop_mechanics: { ...tm, fly_enabled: e.target.checked }
                      })}
                      className="rounded bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
                    />
                    <div className="flex items-center gap-2">
                      <Wind size={16} className="text-cyan-400" />
                      <Typography variant="body" className="font-bold">Fly Speed</Typography>
                    </div>
                  </label>
                  {tm.fly_enabled && (
                    <div className="flex items-center gap-2">
                      <NumberInput 
                        min={0} step={5}
                        value={tm.fly_speed || 0}
                        onChange={(val) => setPokemon({
                          ...pokemon,
                          tabletop_mechanics: { ...tm, fly_speed: val || 0 }
                        })}
                        className="font-mono w-24 h-9"
                      />
                      <Typography variant="caption" color="subtle">ft</Typography>
                    </div>
                  )}
                </div>

                {/* Swim Speed */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-black/10 p-3 rounded-lg border border-[var(--border-subtle)]">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={!!tm.swim_enabled}
                      onChange={(e) => setPokemon({
                        ...pokemon,
                        tabletop_mechanics: { ...tm, swim_enabled: e.target.checked }
                      })}
                      className="rounded bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
                    />
                    <div className="flex items-center gap-2">
                      <Waves size={16} className="text-[var(--color-primary)]" />
                      <Typography variant="body" className="font-bold">Swim Speed</Typography>
                    </div>
                  </label>
                  {tm.swim_enabled && (
                    <div className="flex items-center gap-2">
                      <NumberInput 
                        min={0} step={5}
                        value={tm.swim_speed || 0}
                        onChange={(val) => setPokemon({
                          ...pokemon,
                          tabletop_mechanics: { ...tm, swim_speed: val || 0 }
                        })}
                        className="font-mono w-24 h-9"
                      />
                      <Typography variant="caption" color="subtle">ft</Typography>
                    </div>
                  )}
                </div>

                {/* Burrow Speed */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-black/10 p-3 rounded-lg border border-[var(--border-subtle)]">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={!!tm.burrow_enabled}
                      onChange={(e) => setPokemon({
                        ...pokemon,
                        tabletop_mechanics: { ...tm, burrow_enabled: e.target.checked }
                      })}
                      className="rounded bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
                    />
                    <div className="flex items-center gap-2">
                      <Mountain size={16} className="text-yellow-600" />
                      <Typography variant="body" className="font-bold">Burrow Speed</Typography>
                    </div>
                  </label>
                  {tm.burrow_enabled && (
                    <div className="flex items-center gap-2">
                      <NumberInput 
                        min={0} step={5}
                        value={tm.burrow_speed || 0}
                        onChange={(val) => setPokemon({
                          ...pokemon,
                          tabletop_mechanics: { ...tm, burrow_speed: val || 0 }
                        })}
                        className="font-mono w-24 h-9"
                      />
                      <Typography variant="caption" color="subtle">ft</Typography>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Right: The Simulator (5 columns) */}
        <div className="lg:col-span-5">
          <Card variant="panel" padding="lg" className="relative overflow-hidden h-full flex flex-col justify-between" elevation={1}>
            <div className="absolute top-0 right-0 bg-[var(--color-primary)] text-[var(--bg-surface)] text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-bl-lg"><Typography>VTT Math Simulator</Typography></div>
            
            <div>
              <Typography variant="h3" className="mb-2 flex items-center gap-2">
                <Zap size={20} className="text-[var(--color-hp-med)]"/>
                Catch DC Proving Ground
              </Typography>
              <Typography variant="caption" color="subtle" className="mb-6 block leading-normal">
                This simulator runs our high-fidelity, fourth-root VTT catch mechanics engine. It calculates target base DCs, ball multipliers, status conditions, shininess, and yields the final D&D modifier applied to the player's catch roll!
              </Typography>

              <div className="space-y-4">
                {/* Target species Base catch rate display */}
                <div className="flex justify-between items-center bg-black/20 p-2.5 rounded border border-[var(--border-subtle)]">
                  <Typography variant="caption" className="font-bold">Species Catch Rate</Typography>
                  <div className="flex items-center gap-3">
                    <NumberInput 
                      min={3} max={255}
                      value={pokemon.catch_rate}
                      onChange={(val) => setPokemon({...pokemon, catch_rate: val || 3})}
                      className="font-mono w-20 h-8 text-center text-xs"
                    />
                    <Typography variant="caption" color="subtle" className="text-[10px] font-mono">(3-255)</Typography>
                  </div>
                </div>

                {/* HP Slider */}
                <Card variant="surface" padding="sm" className="!bg-black/10" elevation={1}>
                  <div className="flex justify-between items-center mb-1">
                    <Typography variant="caption" className="font-bold">Simulate HP</Typography>
                    <Typography variant="caption" className="text-[var(--text-core)] font-mono font-bold text-xs bg-black/40 border border-[var(--border-subtle)] rounded px-1.5 py-0.5">
                      {simHpPercent}%
                    </Typography>
                  </div>
                  <Slider 
                    min={1} 
                    max={100} 
                    value={simHpPercent} 
                    onChange={(_, val) => setSimHpPercent(val as number)}
                    sx={{
                      color: 'var(--color-hp-low)',
                      height: 5,
                      padding: '10px 0',
                      '& .MuiSlider-track': { border: 'none' },
                      '& .MuiSlider-thumb': {
                        width: 14, height: 14,
                        backgroundColor: 'white',
                        border: '2px solid currentColor',
                        '&:hover, &.Mui-focusVisible, &.Mui-active': { boxShadow: 'none' }
                      },
                      '& .MuiSlider-rail': { opacity: 0.2 }
                    }}
                  />
                </Card>

                {/* Dropdowns */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Typography variant="caption" className="mb-1 block font-bold">Ball Used</Typography>
                    <Select 
                      value={simBall}
                      onChange={(e) => setSimBall(e.target.value)}
                      className="font-semibold text-xs h-9"
                    >
                      <option value="Pokéball">Pokéball (x1.0)</option>
                      <option value="Great Ball">Great Ball (x1.5)</option>
                      <option value="Ultra Ball">Ultra Ball (x2.0)</option>
                      <option value="Beast Ball">Beast Ball (UB x5/Norm x0.1)</option>
                      <option value="Master Ball">Master Ball (Guaranteed)</option>
                    </Select>
                  </div>
                  
                  <div>
                    <Typography variant="caption" className="mb-1 block font-bold">Status Condition</Typography>
                    <Select 
                      value={simStatus}
                      onChange={(e) => setSimStatus(e.target.value)}
                      className="font-semibold text-xs h-9"
                    >
                      <option value="none">Healthy (No Mod)</option>
                      <option value="paralysis">Paralyzed/Poisoned/Burned (x1.5)</option>
                      <option value="sleep">Asleep/Frozen (x2.5)</option>
                    </Select>
                  </div>
                </div>

                {/* Toggles */}
                <div className="flex gap-2 flex-wrap text-xs bg-black/10 p-2 rounded-lg border border-[var(--border-subtle)]">
                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input 
                      type="checkbox" 
                      checked={simIsShiny}
                      onChange={(e) => setSimIsShiny(e.target.checked)}
                      aria-label="Shiny status modifier"
                      className="rounded bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--color-hp-med)] focus:ring-0 focus-visible:ring-2 focus-visible:ring-[var(--color-hp-med)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] focus-visible:outline-none"
                    />
                    <Typography component="span" className="font-semibold text-[var(--color-hp-med)]">✨ Shiny (x3)</Typography>
                  </label>
                  
                  <Typography component="span" className="opacity-35">|</Typography>

                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input 
                      type="checkbox" 
                      checked={simIsUltraBeast}
                      onChange={(e) => setSimIsUltraBeast(e.target.checked)}
                      aria-label="Ultra Beast status modifier"
                      className="rounded bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--color-hp-low)] focus:ring-0 focus-visible:ring-2 focus-visible:ring-[var(--color-hp-low)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] focus-visible:outline-none"
                    />
                    <Typography component="span" className="font-semibold text-purple-400">👾 Ultra Beast</Typography>
                  </label>
                </div>

                {/* Additional flat modifiers */}
                <div>
                  <Typography variant="caption" className="mb-1 block font-bold">Additional D&D Modifier (e.g. Sandwich, Talents)</Typography>
                  <NumberInput 
                    value={simFlatModifier}
                    onChange={(val) => setSimFlatModifier(val || 0)}
                    className="font-mono h-9"
                  />
                </div>
              </div>
            </div>

            {/* Calculations Output */}
            <div className="mt-6 border-t border-[var(--border-subtle)] pt-4 space-y-3">
              <div className="flex justify-between items-center text-xs opacity-80">
                <Typography variant="caption">Static Base DC (Full HP, Pokéball):</Typography>
                <Typography component="span" className="font-mono font-bold text-white text-sm bg-black/40 px-2 py-0.5 rounded border border-[var(--border-subtle)]">
                  DC {results.baseDC}
                </Typography>
              </div>

              {results.isAutoCatch ? (
                <div className="bg-[var(--color-hp-high)]/20 border border-[var(--color-hp-high)]/60 text-[var(--color-hp-high)] p-3 rounded-lg text-center font-bold tracking-wider text-sm shadow-md animate-pulse">
                  🎯 GUARANTEED CATCH (Auto-Catch)
                </div>
              ) : (
                <div className="bg-black/20 shadow-inner border border-[var(--border-subtle)] p-3.5 rounded-xl flex items-center justify-between">
                  <div>
                    <Typography variant="label" className="block text-xs uppercase tracking-wider opacity-60">Catch Roll Modifier</Typography>
                    <Typography variant="caption" color="subtle" className="text-[10px] leading-tight mt-0.5 block">Applied to player's d20 Catch Roll vs Base DC {results.baseDC}.</Typography>
                  </div>
                  <div className="text-3xl font-black font-mono text-[var(--color-hp-med)] drop-shadow-[var(--shadow-card)]">
                    {results.playerModifier >= 0 ? `+${results.playerModifier}` : results.playerModifier}
                  </div>
                </div>
              )}
            </div>

          </Card>
        </div>

      </div>
    </div>
  );
}
