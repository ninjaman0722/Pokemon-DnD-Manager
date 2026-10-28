import React from 'react';
import { Tag } from '../atoms/Tag';
import { X } from 'lucide-react';
import type { InventoryItem, PokemonInstance } from '../../schema';
import { Sprite } from '../atoms/PokemonSprite';
import { ItemSprite } from '../atoms/ItemSprite';
import { ProgressBar } from '../atoms/ProgressBar';
import { XpBar } from '../molecules/XpBar';
import { TypeBadge } from '../atoms/TypeBadge';
import { StatusTag } from '../atoms/StatusTag';
import { Button } from '../atoms/Button';
import { MoveRow } from '../molecules/MoveRow';
import { GenderMark } from '../molecules/PokemonTile';
import { useMoveData } from '../../hooks/useMoveData';
import { displayName, pokemonName } from '../../utils/slug';
import { calculateAllStats, statNatureOf } from '../../utils/pokemonUtils';
import { statusTagProps } from '../../utils/statusTag';
import { Typography } from '../atoms/Typography';

interface PokemonDetailPanelProps {
  pokemon?: PokemonInstance | null;
  /** An inventory item to describe instead (Bag tab). */
  item?: InventoryItem | null;
  onEdit?: (id: string) => void;
  onMoveToPc?: (id: string) => void;
  /** Pick the Pokémon up to tap it into another party slot (touch reorder). */
  onReorder?: (id: string) => void;
  onRelease?: (id: string) => void;
  /** Phone bottom sheet: shows a close button. */
  onClose?: () => void;
  emptyText?: string;
}

const STATS: { key: keyof PokemonInstance['base_stats']; label: string; colour: string }[] = [
  { key: 'hp', label: 'HP', colour: 'bg-[var(--color-hp)]' },
  { key: 'attack', label: 'Atk', colour: 'bg-[var(--color-attack)]' },
  { key: 'defense', label: 'Def', colour: 'bg-[var(--color-defense)]' },
  { key: 'special-attack', label: 'SpA', colour: 'bg-[var(--color-special-attack)]' },
  { key: 'special-defense', label: 'SpD', colour: 'bg-[var(--color-special-defense)]' },
  { key: 'speed', label: 'Spe', colour: 'bg-[var(--color-speed)]' },
];

const Label: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`text-label uppercase text-[var(--text-subtle)] ${className}`}>{children}</div>
);

const Field: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="p-card-sm min-w-0 bg-[var(--bg-panel)]">
    <Label>{label}</Label>
    <div className="text-body text-[var(--text-core)] truncate">{value}</div>
  </div>
);

/**
 * The detail panel (mock B's inspector with mock C's move rows): the selected Pokémon's sprite, tags, HP,
 * nature/ability/item/status, stats, moves and its always-visible actions. On phones the page shows it as a
 * bottom sheet.
 */
export const PokemonDetailPanel: React.FC<PokemonDetailPanelProps> = ({ pokemon, item, onEdit, onMoveToPc, onReorder, onRelease, onClose, emptyText = 'Pick a Pokémon to see its summary.' }) => {
  const moveData = useMoveData(pokemon?.moveset, pokemon?.campaign_id);
  const title = pokemon ? pokemonName(pokemon) : item ? item.name : 'Summary';

  let body: React.ReactNode;
  if (pokemon) {
    const status = pokemon.status_conditions?.[0]?.type;
    const stats = pokemon.base_stats ? calculateAllStats(pokemon.base_stats, pokemon.level, displayName(statNatureOf(pokemon))) : null;
    const details: Record<string, any> = (pokemon as any).moves_details || {};
    body = (
      <div className="flex flex-col gap-4">
        <div className="relative flex items-center justify-center h-52 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <ItemSprite id={pokemon.pokeball || 'poke-ball'} name={(pokemon.pokeball || 'poke-ball').replace(/-/g, ' ')} size="sm" className="absolute top-3 left-3" />
          <Sprite slot="hero" url={pokemon.sprite_url} name={pokemon.name} isShiny={pokemon.is_shiny} gender={pokemon.gender} isFainted={pokemon.current_hp <= 0} sprites={pokemon.sprites} />
        </div>

        <div>
          <div className="flex items-center gap-1 text-section text-[var(--text-core)]">
            <Typography component="span" className="truncate">{pokemonName(pokemon)}</Typography>
            <GenderMark gender={pokemon.gender} />
            {pokemon.is_shiny && <Typography component="span" className="text-meta text-star-400" aria-label="shiny">✦</Typography>}
          </div>
          {pokemon.nickname && pokemon.nickname.toLowerCase() !== pokemon.name.toLowerCase() && <div className="text-meta text-[var(--text-subtle)]">{displayName(pokemon.name)}</div>}
          <div className="flex flex-wrap items-center gap-1 mt-2">
            <Tag className="tabular-nums">Lv {pokemon.level}</Tag>
            {pokemon.types.map((t) => <TypeBadge key={t} type={t} />)}
            {status && status !== 'None' && <StatusTag status={status} {...statusTagProps(status)} />}
          </div>
        </div>

        <div>
          <div className="flex justify-between text-meta tabular-nums text-[var(--text-subtle)] mb-1">
            <Label>HP</Label>
            <Typography component="span" className="text-[var(--text-core)]">{pokemon.current_hp} / {pokemon.max_hp}</Typography>
          </div>
          <ProgressBar current={pokemon.current_hp} max={pokemon.max_hp} />
        </div>

        <XpBar pokemon={pokemon} />

        <div className="grid grid-cols-2 gap-px rounded-control overflow-hidden border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
          <Field label="Nature" value={`${displayName(pokemon.nature || 'Hardy')}${pokemon.stat_nature && pokemon.stat_nature.toLowerCase() !== String(pokemon.nature).toLowerCase() ? ` (${displayName(pokemon.stat_nature)} Mint)` : ''}`} />
          <Field label="Ability" value={displayName(pokemon.ability_id) || '—'} />
          <Field label="Item" value={pokemon.held_item_id ? displayName(pokemon.held_item_id) : 'None'} />
          <Field label="Status" value={status && status !== 'None' ? status : 'Healthy'} />
        </div>

        {stats && (
          <div className="grid grid-cols-[2.5rem_2.5rem_1fr] items-center gap-x-2 gap-y-1.5" aria-label="Stats">
            {STATS.map(({ key, label, colour }) => {
              const value = key === 'hp' ? pokemon.max_hp : stats[key];
              const width = Math.min(100, (Number(pokemon.base_stats[key]) / 200) * 100);
              return (
                <React.Fragment key={key}>
                  <Label>{label}</Label>
                  <Typography component="span" className="text-meta tabular-nums text-right text-[var(--text-core)]">{value}</Typography>
                  <div className="h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                    <div className={`h-full rounded-full ${colour}`} style={{ width: `${width}%` }} />
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        )}

        <div>
          <Label className="mb-2">Moves</Label>
          <div className="flex flex-col gap-2">
            {(pokemon.moveset || []).filter(Boolean).map((m, i) => (
              <MoveRow key={`${m}-${i}`} moveId={m} moveData={moveData[m!]} currentPp={details[m!]?.pp} />
            ))}
            {(pokemon.moveset || []).filter(Boolean).length === 0 && <MoveRow moveId={null} />}
          </div>
        </div>

        {(onEdit || onMoveToPc || onRelease || onReorder) && (
          <div className="grid grid-cols-3 gap-2">
            {onEdit && <Button variant="primary" className="col-span-3" onClick={() => onEdit(pokemon.id)}>Edit {pokemonName(pokemon)}</Button>}
            {onReorder && <Button variant="action" size="sm" className="px-2" onClick={() => onReorder(pokemon.id)}>Reorder</Button>}
            {onMoveToPc && <Button variant="action" size="sm" className="px-2" onClick={() => onMoveToPc(pokemon.id)}>Move to PC</Button>}
            {onRelease && <Button variant="danger" size="sm" className="px-2" onClick={() => onRelease(pokemon.id)}>Release</Button>}
          </div>
        )}
      </div>
    );
  } else if (item) {
    body = (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-center h-32 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <ItemSprite id={item.id} name={item.name} url={item.sprite_url} size="lg" />
        </div>
        <div>
          <div className="text-section text-[var(--text-core)]">{displayName(item.name)}</div>
          <div className="text-meta text-[var(--text-subtle)]">{displayName(item.category)}</div>
        </div>
        <Typography component="p" className="text-body text-[var(--text-subtle)]">{item.effect_text}</Typography>
      </div>
    );
  } else {
    body = <Typography component="p" className="text-body text-[var(--text-subtle)]">{emptyText}</Typography>;
  }

  return (
    <section aria-label="Summary" className="flex flex-col rounded-card bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 sm:px-5 min-h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] rounded-t-card">
        <Typography component="h2" className="text-card text-[var(--text-core)] truncate">{title}</Typography>
        {onClose && (
          <Button variant="ghost" size="sm" aria-label="Close summary" className="w-11 min-w-11 h-11 p-0 lg:hidden" onClick={onClose}>
            <X size={18} />
          </Button>
        )}
      </header>
      <div className="p-4 sm:p-5">{body}</div>
    </section>
  );
};
