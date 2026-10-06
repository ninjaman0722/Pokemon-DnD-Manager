import React from 'react';
import { Typography } from '../atoms/Typography';
import { Search, Info } from 'lucide-react';
import { Sprite } from '../atoms/PokemonSprite';
import { Badge } from '../atoms/Badge';
import { ProgressBar } from '../atoms/ProgressBar';
import { MoveButton } from '../molecules/MoveButton';
import { useMoveData } from '../../hooks/useMoveData';
import { STATUS_COLORS, TYPE_COLORS } from '../../utils/constants';

// --- ADDITION 1: Import ItemSprite and InventoryItem ---
import { ItemSprite } from '../atoms/ItemSprite';
import type { PokemonInstance, InventoryItem } from '../../schema';

// --- ADDITION 2: Update Interface ---
interface HoverSummarySidebarProps {
  hoveredPokemon?: PokemonInstance | null; // Added '?' so it can be omitted
  hoveredItem?: InventoryItem | null;      // Added this new prop
}

// --- ADDITION 3: Add hoveredItem to the component parameters ---
export const HoverSummarySidebar: React.FC<HoverSummarySidebarProps> = ({ hoveredPokemon, hoveredItem }) => {
  const moveData = useMoveData(hoveredPokemon?.moveset);
  return (
    <div className="bg-[var(--bg-panel)]/80 backdrop-blur-md border border-[var(--border-subtle)] rounded-2xl shadow-xl overflow-hidden flex flex-col h-full max-h-[calc(100dvh-3rem)] sticky top-6">
      {/* Title */}
      <div className="bg-[var(--bg-surface)]/50 border-b border-[var(--border-subtle)] p-4 relative shrink-0">
        <div className="absolute inset-0 bg-[var(--color-primary)]/5 pattern-grid opacity-20"></div>
        <Typography variant="h3" className="text-lg font-bold text-[var(--text-core)] relative z-10 flex items-center gap-2">
          <Info size={18} className="text-[var(--color-primary)]" />
          Summary
        </Typography>
      </div>
      {/* Content */}
      <div className="flex-grow p-4 flex flex-col items-center overflow-y-auto custom-scrollbar">
        {hoveredPokemon ? (

          /* ==========================================
             YOUR ORIGINAL POKEMON RENDER CODE (UNTOUCHED) 
             ========================================== */
          <div className="w-full animate-in fade-in duration-200">
            <div className="relative w-full aspect-square max-h-48 bg-[var(--bg-surface)]/50 rounded-xl border border-[var(--border-subtle)] mb-4 flex items-center justify-center overflow-hidden">
              <div className="absolute inset-0 pattern-dots opacity-10 text-[var(--text-core)]"></div>

              <div className="relative z-10 scale-[2]">
                <Sprite
                  url={hoveredPokemon.sprite_url}
                  name={hoveredPokemon.name}
                  isShiny={hoveredPokemon.is_shiny}
                  gender={hoveredPokemon.gender as any}
                  sprites={hoveredPokemon.sprites}
                  size="lg"
                />
              </div>

              {hoveredPokemon.is_shiny && <Typography component="span" className="absolute top-2 left-2 text-sm z-20">✨</Typography>}
              <div className="absolute top-2 right-2 bg-[var(--bg-panel)]/80 p-0.5 rounded-full border border-[var(--border-subtle)] z-20">
                <img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${hoveredPokemon.pokeball || 'poke-ball'}.png`} alt="pokeball" className="w-5 h-5 rendering-pixelated" title={(hoveredPokemon.pokeball || 'poke-ball').replace('-', ' ')} onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />
              </div>
              {hoveredPokemon.held_item_id && (
                <div className="absolute bottom-2 right-2 bg-[var(--bg-panel)]/80 p-1 rounded-full border border-[var(--border-subtle)] z-20">
                  <img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${hoveredPokemon.held_item_id}.png`} alt="held item" className="w-5 h-5 rendering-pixelated" title={hoveredPokemon.held_item_id.replace('-', ' ')} onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />
                </div>
              )}
            </div>
            <div className="flex justify-center gap-1 flex-wrap mb-4">
              {hoveredPokemon.status_conditions?.length > 0 && hoveredPokemon.status_conditions[0].type !== 'None' && (
                <Badge
                  variant="status"
                  color={STATUS_COLORS[hoveredPokemon.status_conditions[0].type.toLowerCase()]}
                >
                  {hoveredPokemon.status_conditions[0].type}
                </Badge>
              )}
            </div>
            <Typography variant="h4" className="text-xl font-bold text-[var(--text-core)] capitalize text-center flex items-center justify-center gap-1">
              {hoveredPokemon.nickname || hoveredPokemon.name}
              {hoveredPokemon.gender === 'Male' && <strong className="text-[var(--color-gender-male)] text-sm">♂</strong>}
              {hoveredPokemon.gender === 'Female' && <strong className="text-[var(--color-gender-female)] text-sm">♀</strong>}
            </Typography>
            <Typography variant="body" className="text-[var(--text-subtle)] font-mono text-center text-sm mb-3">Lv. {hoveredPokemon.level}</Typography>

            <div className="mb-4">
              <div className="flex justify-between text-xs text-[var(--text-subtle)] mb-1 font-mono">
                <Typography component="span">HP</Typography>
                <Typography component="span" className={hoveredPokemon.current_hp < hoveredPokemon.max_hp / 2 ? "text-[var(--color-hp-med)]" : "text-[var(--color-hp-high)]"}>
                  {hoveredPokemon.current_hp} / {hoveredPokemon.max_hp}
                </Typography>
              </div>
              <ProgressBar current={hoveredPokemon.current_hp} max={hoveredPokemon.max_hp} />
            </div>
            <div className="flex justify-center gap-1 flex-wrap mb-4">
              {hoveredPokemon.types.map(t => (
                <Badge key={t} variant="type" color={TYPE_COLORS[t.toLowerCase()]}>
                  {t}
                </Badge>
              ))}
            </div>

            <div className="bg-[var(--bg-surface)]/50 rounded-xl border border-[var(--border-subtle)] p-3 space-y-2 text-xs mb-4">
              <div className="flex justify-between"><Typography component="span" className="text-[var(--text-subtle)]">Nature</Typography><Typography component="span" className="text-[var(--text-core)] font-bold">{hoveredPokemon.nature || 'Hardy'}</Typography></div>
              <div className="flex justify-between"><Typography component="span" className="text-[var(--text-subtle)]">Ability</Typography><Typography component="span" className="text-[var(--text-core)] font-bold capitalize truncate max-w-[7.5rem]" title={hoveredPokemon.ability_id.replace('-', ' ')}>{hoveredPokemon.ability_id.replace('-', ' ')}</Typography></div>
              <div className="flex justify-between"><Typography component="span" className="text-[var(--text-subtle)]">Item</Typography><Typography component="span" className="text-[var(--text-core)] font-bold capitalize truncate max-w-[7.5rem]" title={hoveredPokemon.held_item_id ? hoveredPokemon.held_item_id.replace('-', ' ') : 'None'}>{hoveredPokemon.held_item_id ? hoveredPokemon.held_item_id.replace('-', ' ') : 'None'}</Typography></div>
            </div>

            <div>
              <Typography variant="body" as="h5" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase tracking-widest mb-1 border-b border-[var(--border-subtle)] pb-1">Moves</Typography>
              <div className="grid grid-cols-1 gap-1">
                {hoveredPokemon.moveset.map((m, i) => (
                  <MoveButton key={i} moveId={m} moveData={m ? moveData[m] : undefined} />
                ))}
              </div>
            </div>

          </div>

        ) : hoveredItem ? (

          /* ==========================================
             ADDITION 4: THE NEW ITEM RENDER BLOCK
             ========================================== */
          <div className="w-full animate-in fade-in duration-200">
            <div className="relative w-full aspect-square max-h-48 bg-[var(--bg-surface)]/50 rounded-xl border border-[var(--border-subtle)] mb-6 flex items-center justify-center overflow-hidden">
              <div className="absolute inset-0 pattern-dots opacity-10 text-[var(--text-core)]"></div>
              <div className="relative z-10 scale-[1.5] drop-shadow-xl">
                <ItemSprite id={hoveredItem.id} name={hoveredItem.name} url={hoveredItem.sprite_url} size="lg" />
              </div>
            </div>

            <Typography variant="h4" className="text-2xl font-bold text-[var(--text-core)] capitalize text-center mb-1">
              {hoveredItem.name}
            </Typography>
            <Typography variant="label" className="text-[var(--color-primary)] text-center block mb-6">
              {hoveredItem.category.replace(/-/g, ' ')}
            </Typography>

            <div className="bg-[var(--bg-surface)]/50 rounded-xl border border-[var(--border-subtle)] p-5">
              <Typography variant="body" color="subtle" className="text-sm leading-relaxed text-center">
                {hoveredItem.effect_text}
              </Typography>
            </div>
          </div>

        ) : (

          /* ==========================================
             ORIGINAL EMPTY STATE (TWEAKED TEXT)
             ========================================== */
          <div className="flex flex-col items-center justify-center h-full text-[var(--text-subtle)] opacity-50 space-y-4 pt-10">
            <Search size={48} className="opacity-50" />
            {/* Tweak: Changed "Hover Pokémon" to "Hover an entity" since it now handles both items and pokemon */}
            <Typography variant="body" className="text-sm font-bold uppercase tracking-widest text-center">Hover an entity<br />to view details</Typography>
          </div>
        )}
      </div>
    </div>
  );
};