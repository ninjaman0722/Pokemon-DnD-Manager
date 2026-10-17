import React from 'react';
import type { Trainer, PokemonInstance } from '../../../schema';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Sprite } from '../../atoms/PokemonSprite';

const MAX_PER_TRAINER = 6;

const ACCENTS = {
  player: {
    box: 'bg-[var(--color-primary)]/40 border-[var(--color-primary)]/20',
    boxText: 'text-[var(--color-primary)]',
    heading: 'text-[var(--color-primary)]',
    selected: 'border-[var(--color-primary)] bg-[var(--color-primary)]/30',
    idle: 'hover:border-[var(--color-primary)]/50',
    slot: 'bg-[var(--color-primary)] text-[var(--color-on-primary)]',
  },
  opponent: {
    box: 'bg-[var(--color-danger)]/40 border-[var(--color-danger)]/20',
    boxText: 'text-[var(--color-danger)]',
    heading: 'text-[var(--color-status-brn)]',
    selected: 'border-[var(--color-status-brn)] bg-[var(--color-status-brn)]/20',
    idle: 'hover:border-[var(--color-status-brn)]/50',
    slot: 'bg-[var(--color-status-brn)] text-white',
  },
};

interface TeamPickerProps {
  side: keyof typeof ACCENTS;
  title: string;
  subtitle: string;
  rosterLabel: string;
  trainers: Trainer[];
  pokemonInstances: PokemonInstance[];
  trainerIds: string[];
  teamIds: string[];
  setTeamIds: React.Dispatch<React.SetStateAction<string[]>>;
}

/** Pick up to six Pokémon from each selected trainer's party (BattleSetup steps 2 and 3). */
export const TeamPicker: React.FC<TeamPickerProps> = ({
  side, title, subtitle, rosterLabel, trainers, pokemonInstances, trainerIds, teamIds, setTeamIds,
}) => {
  const accent = ACCENTS[side];
  const ownerOf = (id: string) => pokemonInstances.find((p) => p.id === id)?.owner_id;

  const togglePokemon = (id: string) => {
    const owner = ownerOf(id);
    if (!owner) return;
    setTeamIds((prev) => {
      if (prev.includes(id)) return prev.filter((pId) => pId !== id);
      if (prev.filter((pId) => ownerOf(pId) === owner).length >= MAX_PER_TRAINER) return prev;
      return [...prev, id];
    });
  };

  return (
    <Card variant="panel" padding="lg" elevation={1}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        <div>
          <Typography variant="h3" className="mb-1">{title}</Typography>
          <Typography variant="body" color="subtle">{subtitle}</Typography>
        </div>

        <div className={`border px-4 py-2 rounded-xl text-right ${accent.box}`}>
          <div className={`text-xs font-bold uppercase tracking-wider ${accent.boxText}`}><Typography>{rosterLabel}</Typography></div>
          <div className="text-sm font-mono font-bold text-white">
            Total Selected: <Typography component="span" className="text-[var(--color-success)]">{teamIds.length}</Typography>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {trainerIds.map((tId) => {
          const trainer = trainers.find((t) => t.id === tId);
          if (!trainer) return null;

          const party = (trainer.active_party || [])
            .map((pId) => pokemonInstances.find((p) => p.id === pId))
            .filter((p): p is PokemonInstance => p !== undefined);
          const selectedCount = teamIds.filter((pId) => ownerOf(pId) === tId).length;

          return (
            <Card key={tId} variant="surface" padding="md" elevation={1}>
              <div className="flex justify-between items-center mb-3">
                <Typography variant="h4" className={accent.heading}>{trainer.name}'s Party</Typography>
                <Typography variant="caption" className="font-mono text-xs opacity-75">
                  Selected: {selectedCount} / {MAX_PER_TRAINER}
                </Typography>
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-3">
                {party.map((p) => {
                  const isSelected = teamIds.includes(p.id);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      aria-pressed={isSelected}
                      onClick={() => togglePokemon(p.id)}
                      className={`relative aspect-square rounded-xl border-2 transition-all cursor-pointer flex flex-col items-center justify-center p-2
                        ${isSelected ? accent.selected : `border-[var(--border-subtle)] bg-[var(--bg-panel)] ${accent.idle}`}`}
                    >
                      {isSelected && (
                        <div className={`absolute top-1 left-1 z-10 text-[10px] font-black px-1.5 rounded shadow ${accent.slot}`}>
                          Slot {teamIds.indexOf(p.id) + 1}
                        </div>
                      )}
                      <Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} isFainted={p.current_hp === 0} sprites={p.sprites} slot="tile" className="mb-1" />
                      <Typography variant="caption" className="font-bold capitalize truncate w-full text-center">
                        {p.nickname || p.name}
                      </Typography>
                    </button>
                  );
                })}
                {party.length === 0 && (
                  <Typography variant="caption" color="subtle" className="col-span-full italic">Party is empty.</Typography>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </Card>
  );
};
