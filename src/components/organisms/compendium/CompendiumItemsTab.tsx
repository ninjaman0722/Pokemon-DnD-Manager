import React from 'react';
import { Typography } from '../../atoms/Typography';

interface ItemEntry {
  name: string;
  slug: string;
  isCustom: boolean;
  category: string;
  teamBlocked: boolean;
  wildBlocked: boolean;
  availability?: string;
  cost?: number;
}

interface CompendiumItemsTabProps {
  filteredItems: ItemEntry[];
  isDM: boolean;
  handleSelectEntity: (name: string, category: 'pokemon' | 'item' | 'move' | 'ability') => void;
  handleToggleBlacklist: (name: string, type: 'team' | 'wild') => void;
  selectedEntityId?: string;
}

export const CompendiumItemsTab: React.FC<CompendiumItemsTabProps> = ({
  filteredItems,
  isDM,
  handleSelectEntity,
  handleToggleBlacklist,
  selectedEntityId,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 p-2">
      {filteredItems.map(i => {
        const isBanned = i.teamBlocked || i.wildBlocked;
        const isSelected = selectedEntityId === i.slug;
        
        return (
          <button 
            key={i.slug} 
            onClick={() => handleSelectEntity(i.slug, 'item')}
            className={`w-full flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-panel)] border transition-all duration-300 relative ${isSelected ? 'border-[var(--color-primary)] ring-1 ring-[var(--color-primary)] shadow-md' : 'border-[var(--border-subtle)] hover:bg-[var(--bg-raised)]'} ${isBanned ? 'opacity-60' : ''}`}
          >
             <div className="flex items-center gap-3">
                <img 
                  src={i.isCustom ? 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png' : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${i.slug}.png`}
                  className="w-8 h-8 object-contain rendering-pixelated drop-shadow-sm" 
                  alt={i.name}
                  onError={(e) => { (e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }}
                />
                <div className="flex flex-col items-start text-left">
                  <Typography variant="body" className="font-bold text-sm capitalize text-[var(--text-core)]">{i.name}</Typography>
                  <div className="flex gap-2 items-center mt-1 flex-wrap">
                    {i.isCustom && <Typography variant="caption" className="text-[9px] font-bold text-[var(--text-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] uppercase">Custom</Typography>}
                    <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase truncate max-w-[120px]">{i.category.replace(/-/g, ' ')}</Typography>
                    {i.availability && (
                      <Typography variant="caption" className="text-[9px] font-bold text-highlight-400 bg-highlight-950/40 px-1.5 py-0.5 rounded border border-highlight-800/40 uppercase">
                        {i.availability}
                      </Typography>
                    )}
                    {i.cost !== undefined && i.cost > 0 && (
                      <Typography variant="caption" className="text-[9px] font-bold text-jade-400">
                        {`₽${i.cost}`}
                      </Typography>
                    )}
                  </div>
                </div>
             </div>
             {isDM && (
               <div className="flex gap-1">
                  <div 
                    onClick={(e) => { e.stopPropagation(); handleToggleBlacklist(i.slug, 'team'); }}
                    className={`w-5 h-5 rounded flex items-center justify-center border text-[9px] font-bold transition-colors ${i.teamBlocked ? 'bg-[var(--color-danger)] text-white border-[var(--color-danger)]' : 'bg-[var(--bg-surface)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:border-[var(--color-danger)]'}`}
                    title="Ban from Player Inventories"
                  >T</div>
                  <div 
                    onClick={(e) => { e.stopPropagation(); handleToggleBlacklist(i.slug, 'wild'); }}
                    className={`w-5 h-5 rounded flex items-center justify-center border text-[9px] font-bold transition-colors ${i.wildBlocked ? 'bg-[var(--color-warning)] text-[var(--bg-surface)] border-[var(--color-warning)]' : 'bg-[var(--bg-surface)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:border-[var(--color-warning)]'}`}
                    title="Ban from Shops"
                  >W</div>
               </div>
             )}
          </button>
        );
      })}
    </div>
  );
};
