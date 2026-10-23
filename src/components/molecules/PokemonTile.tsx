import React from 'react';
import { Tag } from '../atoms/Tag';
import { pokemonName } from '../../utils/slug';
import type { PokemonInstance } from '../../schema';
import { Sprite } from '../atoms/PokemonSprite';
import { ItemSprite } from '../atoms/ItemSprite';
import { ProgressBar } from '../atoms/ProgressBar';
import { TypeBadge } from '../atoms/TypeBadge';
import { StatusTag } from '../atoms/StatusTag';
import { statusTagProps } from '../../utils/statusTag';
import { Typography } from '../atoms/Typography';

type TilePokemon = Pick<PokemonInstance, 'id' | 'name' | 'level' | 'current_hp' | 'max_hp' | 'types' | 'sprite_url'>
  & Partial<Pick<PokemonInstance, 'nickname' | 'gender' | 'is_shiny' | 'sprites' | 'pokeball' | 'held_item_id' | 'status_conditions' | 'species_id'>>;

interface PokemonTileProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'children'> {
  pokemon: TilePokemon;
  /** The Pokémon shown in the detail panel. */
  selected?: boolean;
  /** Picked up for a move: shown faded in its old slot. */
  held?: boolean;
  /** Always-visible actions under the HP bar (never hover-only). */
  actions?: React.ReactNode;
}

export const GenderMark: React.FC<{ gender?: string }> = ({ gender }) => {
  if (gender === 'Male') return <Typography component="span" className="text-[var(--color-gender-male)]" aria-label="male">♂</Typography>;
  if (gender === 'Female') return <Typography component="span" className="text-[var(--color-gender-female)]" aria-label="female">♀</Typography>;
  return null;
};

/**
 * One party Pokémon, like the games' party screen (SYSTEM.md §10, mock C's pods): ball and held item, Lv tag,
 * a trimmed pixel sprite, name, types, HP bar. Every tile in a row has the same height.
 */
export const PokemonTile: React.FC<PokemonTileProps> = ({ pokemon, selected = false, held = false, actions, className = '', ...rest }) => {
  const status = pokemon.status_conditions?.[0]?.type;
  const fainted = pokemon.current_hp <= 0;
  return (
    <div
      data-testid="pokemon-tile"
      aria-selected={selected}
      className={`group relative flex flex-col h-full rounded-card border p-card-sm gap-2 transition-colors cursor-pointer select-none
        ${selected ? 'bg-[var(--bg-raised)] border-[var(--color-primary)]' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:bg-[var(--bg-raised)]'}
        ${held ? 'opacity-40 border-dashed' : ''} ${className}`}
      {...rest}
    >
      <div className="flex items-center justify-between gap-2 h-5">
        <div className="flex items-center gap-1">
          <ItemSprite id={pokemon.pokeball || 'poke-ball'} name={(pokemon.pokeball || 'poke-ball').replace(/-/g, ' ')} size="sm" />
          {pokemon.held_item_id && <ItemSprite id={pokemon.held_item_id} name={`Holding ${pokemon.held_item_id.replace(/-/g, ' ')}`} size="sm" />}
          {pokemon.is_shiny && <Typography component="span" className="text-meta text-star-400" aria-label="shiny">✦</Typography>}
        </div>
        <Tag className="tabular-nums">Lv {pokemon.level}</Tag>
      </div>

      <div className="flex items-center justify-center h-32">
        <Sprite
          slot="tile"
          url={pokemon.sprite_url}
          name={pokemon.name}
          isShiny={pokemon.is_shiny}
          gender={pokemon.gender}
          isFainted={fainted}
          sprites={pokemon.sprites}
        />
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-1 text-card text-[var(--text-core)] min-w-0">
          <Typography component="span" title={pokemonName(pokemon)} className="truncate">{pokemonName(pokemon)}</Typography>
          <GenderMark gender={pokemon.gender} />
        </div>
        <div className="flex flex-wrap items-center gap-1 mt-1 min-h-5">
          {pokemon.types.map((t) => <TypeBadge key={t} type={t} size="sm" />)}
          {status && status !== 'None' && <StatusTag status={status} {...statusTagProps(status)} />}
        </div>
      </div>

      <div className="mt-auto">
        <ProgressBar current={pokemon.current_hp} max={pokemon.max_hp} />
        <div className="flex justify-between text-meta tabular-nums text-[var(--text-subtle)] mt-1">
          <Typography component="span">HP</Typography>
          <Typography component="span">{pokemon.current_hp} / {pokemon.max_hp}</Typography>
        </div>
      </div>

      {actions && <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>{actions}</div>}
    </div>
  );
};

/** The empty party slot: same size as a tile, a quiet dashed outline (SYSTEM.md §9 EmptySlot). */
export const EmptyTile: React.FC<React.HTMLAttributes<HTMLDivElement> & { label: React.ReactNode; highlight?: boolean }> = ({ label, highlight = false, className = '', ...rest }) => (
  <div
    role="button"
    tabIndex={0}
    className={`flex flex-col items-center justify-center gap-1 h-full min-h-24 rounded-card border border-dashed text-meta cursor-pointer transition-colors
      ${highlight ? 'border-[var(--color-primary)] bg-[var(--bg-raised)] text-[var(--text-core)]' : 'border-[var(--border-subtle)] text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)]'} ${className}`}
    {...rest}
  >
    {label}
  </div>
);
