import React from 'react';
import type { PokemonInstance } from '../../../schema';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Sprite } from '../../atoms/PokemonSprite';

interface Step4ReviewProps {
  battleType: string;
  playerTeamIds: string[];
  opponentTeamIds: string[];
  pokemonInstances: PokemonInstance[];
  customOpponents: PokemonInstance[];
  raidMultiplier: number;
}

const Step4Review: React.FC<Step4ReviewProps> = ({ battleType, playerTeamIds, opponentTeamIds, pokemonInstances, customOpponents, raidMultiplier }) => {
  const players = playerTeamIds.map(id => pokemonInstances.find(p => p.id === id)).filter(Boolean) as PokemonInstance[];
  
  let opponents: PokemonInstance[] = [];
  if (battleType === 'TRAINER') {
    opponents = opponentTeamIds.map(id => pokemonInstances.find(p => p.id === id)).filter(Boolean) as PokemonInstance[];
  } else if (battleType === 'WILD') {
    opponents = customOpponents;
  } else if (battleType === 'BOSS') {
    const mult = Math.max(1, Math.floor(raidMultiplier / customOpponents.length));
    opponents = customOpponents.map(p => ({
      ...p,
      current_hp: p.max_hp * mult,
      max_hp: p.max_hp * mult
    }));
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
      
      {players.length !== opponents.length && (
        <div className="bg-highlight-950/20 border border-highlight-500/30 p-4 rounded-xl text-highlight-400 font-bold flex items-start gap-3 animate-in fade-in slide-in-from-top-4 duration-300">
          <Typography component="span" className="text-xl">⚠️</Typography>
          <div>
            <div className="text-sm font-bold"><Typography>Asymmetric Encounter Detected</Typography></div>
            <div className="text-xs font-normal opacity-85 mt-0.5">
              Player team has {players.length} Pokémon and Opponent team has {opponents.length} Pokémon. 
              The simulator will initiate a custom asymmetric encounter. (This is permitted).
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Player Team Review */}
        <Card variant="panel" padding="lg" elevation={1}>
          <Typography variant="h3" className="text-[var(--color-primary)] mb-4 flex items-center justify-between">
            Player Team
            <strong className="text-sm bg-[var(--bg-surface)] px-3 py-1 rounded-full text-[var(--text-core)] border border-[var(--border-subtle)]">
              {players.length} Combatants
            </strong>
          </Typography>
          <div className="space-y-2">
            {players.map(p => (
              <Card key={p.id} variant="surface" padding="sm" className="flex items-center gap-4" elevation={1}>
                <Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} sprites={p.sprites} size="sm" />
                <div>
                  <Typography variant="h4" className="capitalize">{p.nickname || p.name}</Typography>
                  <Typography variant="caption" className="font-mono">Lv. {p.level} • {p.current_hp}/{p.max_hp} HP</Typography>
                </div>
              </Card>
            ))}
            {players.length === 0 && (
              <Typography variant="body" color="subtle" className="text-center py-4 border-2 border-dashed border-[var(--border-subtle)] rounded-lg italic block">
                No player Pokémon selected.
              </Typography>
            )}
          </div>
        </Card>

        {/* Opponent Team Review */}
        <Card variant="panel" padding="lg" elevation={1}>
          <Typography variant="h3" className="text-[var(--color-status-brn)] mb-4 flex items-center justify-between">
            Opponent Team
            <strong className="text-sm bg-[var(--bg-surface)] px-3 py-1 rounded-full text-[var(--text-core)] border border-[var(--border-subtle)]">
              {opponents.length} Combatants
            </strong>
          </Typography>
          <div className="space-y-2">
            {opponents.map(p => (
              <Card key={p.id} variant="surface" padding="sm" className={`flex items-center gap-4 ${battleType === 'BOSS' ? 'border-[var(--color-status-brn)] shadow-[var(--shadow-card)]' : ''}`} elevation={1}>
                <Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} sprites={p.sprites} size="sm" />
                <div>
                  <Typography variant="h4" className="capitalize flex items-center gap-2">
                    {p.nickname || p.name}
                    {battleType === 'BOSS' && <strong className="bg-[var(--color-status-brn)]/20 text-[var(--color-status-brn)] text-[10px] px-1.5 py-0.5 rounded uppercase tracking-widest border border-[var(--color-status-brn)]/50">Boss</strong>}
                  </Typography>
                  <Typography variant="caption" className="font-mono">Lv. {p.level} • {p.current_hp}/{p.max_hp} HP</Typography>
                </div>
              </Card>
            ))}
            {opponents.length === 0 && (
              <Typography variant="body" color="subtle" className="text-center py-4 border-2 border-dashed border-[var(--border-subtle)] rounded-lg italic block">
                No opponent Pokémon selected.
              </Typography>
            )}
          </div>
        </Card>

      </div>

    </div>
  );
};

export default Step4Review;