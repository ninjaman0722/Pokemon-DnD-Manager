import React from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { TYPE_COLORS } from '../../../constants/compendium';
import { Typography } from '../../atoms/Typography';

interface PokemonItem {
  id: number;
  name: string;
  slug: string;
  sprite: string;
  isCustom: boolean;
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

const TypeBadge = ({ type }: { type: string }) => (
  <span className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider shadow-sm ${TYPE_COLORS[type?.toLowerCase()] || TYPE_COLORS.normal}`}>
    {type}
  </span>
);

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
      <div className="py-16 text-center bg-[var(--bg-panel)] rounded-3xl border border-[var(--border-subtle)] my-8">
        <Typography variant="h3" className="font-bold text-xl text-[var(--text-core)] mb-2">No Pokémon Found</Typography>
        <Typography variant="body" className="text-sm text-[var(--text-subtle)]">
          No Pokémon found matching current search queries.
        </Typography>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
      {filteredPokemon.map((mon) => {
        const isBanned = mon.teamBlocked || mon.wildBlocked;
        const isSelected = selectedEntityId === mon.slug;
        const idStr = mon.isCustom ? 'CUST' : mon.id.toString().padStart(3, '0');
        const spriteUrl = mon.sprite || (mon.isCustom ? 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png' : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${mon.id}.png`);
        
        return (
          <button 
            key={mon.slug} 
            onClick={() => handleSelectEntity(mon.slug, 'pokemon')}
            className={`group flex flex-col items-center p-4 rounded-3xl bg-[var(--bg-panel)] border text-center transition-all hover:bg-[var(--bg-raised)] hover:-translate-y-1 relative overflow-hidden min-h-[160px] ${isSelected ? 'border-[var(--color-primary)] shadow-md ring-1 ring-[var(--color-primary)]' : 'border-[var(--border-subtle)]'} ${isBanned ? 'opacity-60' : ''}`}
          >
            <div className="absolute inset-0 opacity-0 group-hover:opacity-10 transition-opacity duration-500 bg-[radial-gradient(ellipse_at_center,_var(--text-core)_0%,_transparent_70%)] pointer-events-none"></div>
            
            {/* Compare Button */}
            <button 
              type="button"
              aria-label="Compare"
              onClick={(e) => { 
                e.stopPropagation(); 
                if (onToggleCompare) {
                  onToggleCompare({ id: String(mon.id), name: mon.name, slug: mon.slug });
                }
                if (onOpenCompareTab) {
                  onOpenCompareTab();
                }
              }} 
              className="absolute top-3 right-3 p-2 rounded-full border transition-colors cursor-pointer z-10 bg-[var(--bg-surface)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:bg-[var(--border-subtle)] hover:text-[var(--text-core)]" 
              title="Compare"
            >
               <ArrowLeftRight size={14} />
            </button>

            <img 
              src={spriteUrl} 
              alt={mon.name} 
              className="w-20 h-20 sm:w-24 sm:h-24 object-contain drop-shadow-md group-hover:scale-110 transition-transform duration-300 mb-2 relative z-10 rendering-pixelated" 
              onError={(e) => { (e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }}
            />
            
            <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] mb-1">
              #{idStr}
            </Typography>
            
            <Typography variant="body" className="text-sm sm:text-base font-bold text-[var(--text-core)] mb-3 truncate w-full">
              {mon.name}
            </Typography>
            
            <div className="flex flex-wrap justify-center gap-1.5 mt-auto">
              {(mon.types || []).map(t => <TypeBadge key={t} type={t} />)}
            </div>

            {isBanned && (
              <span className="mt-2 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--color-danger)] text-white shadow-sm">
                Banned by DM
              </span>
            )}

            {isDM && (
               <div className="absolute top-3 left-3 flex flex-col gap-1 z-20">
                  <div 
                    onClick={(e) => { e.stopPropagation(); handleToggleBlacklist(mon.slug, 'team'); }}
                    className={`w-6 h-6 rounded-full flex items-center justify-center border text-[10px] font-bold shadow-sm transition-colors ${mon.teamBlocked ? 'bg-[var(--color-danger)] text-white border-[var(--color-danger)]' : 'bg-[var(--bg-surface)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:border-[var(--color-danger)] hover:text-[var(--color-danger)]'}`}
                    title="Ban from Player Teams"
                  >
                    T
                  </div>
                  <div 
                    onClick={(e) => { e.stopPropagation(); handleToggleBlacklist(mon.slug, 'wild'); }}
                    className={`w-6 h-6 rounded-full flex items-center justify-center border text-[10px] font-bold shadow-sm transition-colors ${mon.wildBlocked ? 'bg-[var(--color-warning)] text-[var(--bg-surface)] border-[var(--color-warning)]' : 'bg-[var(--bg-surface)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:border-[var(--color-warning)] hover:text-[var(--color-warning)]'}`}
                    title="Ban from Wild Encounters"
                  >
                    W
                  </div>
               </div>
            )}
          </button>
        );
      })}
    </div>
  );
};
