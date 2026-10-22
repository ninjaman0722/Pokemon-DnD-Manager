import React from 'react';
import type { Trainer, PokemonInstance } from '../../../schema';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Sprite } from '../../atoms/PokemonSprite';
import { Tag } from '../../atoms/Tag';
import { SectionHeader } from '../../molecules/PageHeader';

const MAX_PER_TRAINER = 6;

// The two sides used to be tinted primary / burn-orange with white "Slot N" pills; side is now only in the title.
const ACCENTS = { player: {}, opponent: {} };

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
  void ACCENTS[side];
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
    <Card variant="panel" padding="lg">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-4">
        <div>
          <Typography component="h2" className="text-section text-[var(--text-core)]">{title}</Typography>
          <Typography component="p" className="text-body text-[var(--text-subtle)]">{subtitle}</Typography>
        </div>
        <Typography component="p" className="text-meta text-[var(--text-subtle)] shrink-0" title={rosterLabel}>
          Total selected <strong className="tabular-nums text-[var(--text-core)]">{teamIds.length}</strong>
        </Typography>
      </div>

      <div className="space-y-4">
        {trainerIds.map((tId) => {
          const trainer = trainers.find((t) => t.id === tId);
          if (!trainer) return null;

          const party = (trainer.active_party || [])
            .map((pId) => pokemonInstances.find((p) => p.id === pId))
            .filter((p): p is PokemonInstance => p !== undefined);
          const selectedCount = teamIds.filter((pId) => ownerOf(pId) === tId).length;

          return (
            <Card key={tId} variant="well" padding="md">
              <SectionHeader as="h3" title={`${trainer.name}'s Party`} count={`${selectedCount} / ${MAX_PER_TRAINER}`} className="!min-h-0" />
              <div className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2">
                {party.map((p) => {
                  const isSelected = teamIds.includes(p.id);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      aria-pressed={isSelected}
                      onClick={() => togglePokemon(p.id)}
                      className={`relative flex flex-col items-center justify-center gap-1 p-2 rounded-control border cursor-pointer transition-colors ${isSelected ? 'bg-[var(--bg-raised)] border-[var(--color-primary)]' : 'bg-[var(--bg-panel)] border-[var(--border-subtle)] hover:bg-[var(--bg-raised)]'}`}
                    >
                      {isSelected && (
                        <Tag className="absolute top-1 left-1 z-10 tabular-nums">Slot {teamIds.indexOf(p.id) + 1}</Tag>
                      )}
                      <div className="size-20 flex items-center justify-center">
                        <Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} isFainted={p.current_hp === 0} sprites={p.sprites} slot="tile" className="size-full" />
                      </div>
                      <Typography component="span" className="text-body font-semibold capitalize truncate w-full text-center text-[var(--text-core)]">
                        {p.nickname || p.name}
                      </Typography>
                    </button>
                  );
                })}
                {party.length === 0 && (
                  <Typography component="p" className="col-span-full text-body text-[var(--text-subtle)]">Party is empty.</Typography>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </Card>
  );
};
