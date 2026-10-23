import React from 'react';
import { ArrowLeftRight, SearchX } from 'lucide-react';
import { BanToggles } from './CompendiumEntryParts';
import { TypeBadge } from '../../atoms/TypeBadge';
import { Typography } from '../../atoms/Typography';
import { Sprite } from '../../atoms/PokemonSprite';
import { Card } from '../../atoms/Card';
import { Tag } from '../../atoms/Tag';

interface PokemonItem {
  id: number;
  name: string;
  slug: string;
  sprite: string;
  isCustom: boolean;
  /** the base species' label when this entry is a form (listed right after its base) */
  formOf?: string;
  types: string[];
  teamBlocked: boolean;
  wildBlocked: boolean;
}

interface CompendiumPokemonTabProps {
  filteredPokemon: PokemonItem[];
  isDM: boolean;
  handleSelectEntity: (name: string, category: 'pokemon' | 'item' | 'move' | 'ability') => void;
  handleToggleBlacklist: (name: string, type: 'team' | 'wild') => void;
  selectedEntityId?: string;
  onToggleCompare?: (mon: { id: string; name: string; slug: string }) => void;
  onOpenCompareTab?: () => void;
}

export const CompendiumPokemonTab: React.FC<CompendiumPokemonTabProps> = ({
  filteredPokemon,
  isDM,
  handleSelectEntity,
  handleToggleBlacklist,
  selectedEntityId,
  onToggleCompare,
  onOpenCompareTab,
}) => {
  if (filteredPokemon.length === 0) {
    return (
      <Card variant="panel" padding="lg" className="flex items-center gap-3">
        <SearchX size={24} className="text-[var(--text-subtle)] shrink-0" />
        <Typography component="p" className="text-body text-[var(--text-subtle)]">No Pokémon match this search.</Typography>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 auto-rows-fr">
      {filteredPokemon.map((mon) => {
        const isBanned = mon.teamBlocked || mon.wildBlocked;
        const isSelected = selectedEntityId === mon.slug;
        const idStr = mon.isCustom ? 'Custom' : `#${mon.id.toString().padStart(3, '0')}`;
        const spriteUrl = mon.sprite || (mon.isCustom ? 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png' : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${mon.id}.png`);

        return (
          <div
            key={mon.slug}
            role="button"
            tabIndex={0}
            onClick={() => handleSelectEntity(mon.slug, 'pokemon')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSelectEntity(mon.slug, 'pokemon'); } }}
            className={`relative flex flex-col gap-2 p-card-sm rounded-card border cursor-pointer transition-colors ${isSelected ? 'bg-[var(--bg-raised)] border-[var(--color-primary)]' : 'bg-[var(--bg-panel)] border-[var(--border-subtle)] hover:bg-[var(--bg-raised)]'}`}
          >
            <div className="flex items-center justify-between gap-2 h-5">
              <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">{idStr}</Typography>
              <button
                type="button"
                aria-label={`Compare ${mon.name}`}
                title="Compare"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onToggleCompare) onToggleCompare({ id: String(mon.id), name: mon.name, slug: mon.slug });
                  if (onOpenCompareTab) onOpenCompareTab();
                }}
                className="relative -mr-1 size-8 flex items-center justify-center rounded-control text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:bg-[var(--bg-raised)] cursor-pointer after:absolute after:-inset-1.5 after:content-['']"
              >
                <ArrowLeftRight size={14} />
              </button>
            </div>

            <div className={`flex items-center justify-center h-28 ${isBanned ? 'opacity-50' : ''}`}>
              <Sprite slot="tile" url={spriteUrl} name={mon.name} />
            </div>

            <div className="min-w-0">
              <Typography component="span" className="block text-card text-[var(--text-core)] truncate" title={mon.name}>{mon.name}</Typography>
              <div className="flex flex-wrap items-center gap-1 mt-1 min-h-5">
                {(mon.types || []).map(t => <TypeBadge key={t} type={t} size="sm" />)}
                {mon.formOf && <Tag>Form of {mon.formOf}</Tag>}
                {isBanned && <Tag className="text-[var(--color-danger)]">Banned by DM</Tag>}
              </div>
            </div>

            {isDM && <BanToggles className="mt-auto" teamBlocked={mon.teamBlocked} wildBlocked={mon.wildBlocked} onToggle={(k) => handleToggleBlacklist(mon.slug, k)} />}
          </div>
        );
      })}
    </div>
  );
};
