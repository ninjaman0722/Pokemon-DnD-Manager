import React from 'react';
import type { PokemonInstance } from '../../../schema';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Sprite } from '../../atoms/PokemonSprite';
import { Tag } from '../../atoms/Tag';
import { SectionHeader } from '../../molecules/PageHeader';
import { AlertTriangle } from 'lucide-react';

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

  const teamPanel = (title: string, team: PokemonInstance[], empty: string, isBoss = false) => (
    <Card variant="panel" padding="lg">
      <SectionHeader title={title} count={`${team.length} ${team.length === 1 ? 'combatant' : 'combatants'}`} className="!min-h-0" />
      <div className="space-y-2">
        {team.map(p => (
          <Card key={p.id} variant="well" padding="sm" className="flex items-center gap-3">
            <Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} sprites={p.sprites} slot="icon" />
            <div className="min-w-0">
              <Typography component="span" className="flex items-center gap-2 capitalize text-body font-semibold text-[var(--text-core)]">
                {p.nickname || p.name}
                {isBoss && <Tag>Boss</Tag>}
              </Typography>
              <Typography component="span" className="block text-meta tabular-nums text-[var(--text-subtle)]">Lv {p.level} · {p.current_hp}/{p.max_hp} HP</Typography>
            </div>
          </Card>
        ))}
        {team.length === 0 && (
          <Card variant="dashed" padding="md">
            <Typography component="p" className="text-body text-[var(--text-subtle)]">{empty}</Typography>
          </Card>
        )}
      </div>
    </Card>
  );

  return (
    <div className="space-y-4">
      {players.length !== opponents.length && (
        <Card variant="well" padding="md" role="status" className="flex items-start gap-2 !border-[var(--color-warning)]">
          <AlertTriangle size={18} className="text-[var(--color-warning)] shrink-0 mt-0.5" />
          <div>
            <Typography component="p" className="text-body font-semibold text-[var(--text-core)]">Asymmetric Encounter Detected</Typography>
            <Typography component="p" className="text-meta text-[var(--text-subtle)] mt-0.5">
              Player team has {players.length} Pokémon and Opponent team has {opponents.length} Pokémon.
              The simulator will initiate a custom asymmetric encounter. (This is permitted).
            </Typography>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {teamPanel('Player team', players, 'No player Pokémon selected.')}
        {teamPanel('Opponent team', opponents, 'No opponent Pokémon selected.', battleType === 'BOSS')}
      </div>
    </div>
  );
};

export default Step4Review;
