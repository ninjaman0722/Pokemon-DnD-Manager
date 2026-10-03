import React from 'react';
import { Typography } from '../../atoms/Typography';
import { Dna } from 'lucide-react';

interface AbilityEntry {
  name: string;
  slug: string;
  isCustom: boolean;
  teamBlocked: boolean;
  wildBlocked: boolean;
}

interface CompendiumAbilitiesTabProps {
  filteredAbilities: AbilityEntry[];
  isDM: boolean;
  handleSelectEntity: (name: string, category: 'pokemon' | 'item' | 'move' | 'ability') => void;
  handleToggleBlacklist: (name: string, type: 'team' | 'wild') => void;
  selectedEntityId?: string;
}

export const CompendiumAbilitiesTab: React.FC<CompendiumAbilitiesTabProps> = ({
  filteredAbilities,
  isDM,
  handleSelectEntity,
  handleToggleBlacklist,
  selectedEntityId,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 p-2">
      {filteredAbilities.map(a => {
        const isBanned = a.teamBlocked || a.wildBlocked;
        const isSelected = selectedEntityId === a.slug;
        
        return (
          <button 
            key={a.slug} 
            onClick={() => handleSelectEntity(a.slug, 'ability')}
            className={`w-full flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-panel)] border transition-all duration-300 ${isSelected ? 'border-[var(--color-primary)] ring-1 ring-[var(--color-primary)] shadow-md' : 'border-[var(--border-subtle)] hover:bg-[var(--bg-raised)]'} ${isBanned ? 'opacity-60' : ''}`}
          >
             <div className="flex items-center gap-3">
                <Dna size={20} className="text-[var(--color-nord15)] shrink-0" />
                <div className="flex flex-col items-start text-left">
                  <Typography variant="body" className="font-bold text-sm capitalize text-[var(--text-core)]">{a.name}</Typography>
                  {a.isCustom && <Typography variant="caption" className="mt-1 text-[9px] font-bold text-[var(--text-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] uppercase">Custom</Typography>}
                </div>
             </div>
             
             {isDM && (
               <div className="flex gap-1 shrink-0">
                  <div 
                    onClick={(e) => { e.stopPropagation(); handleToggleBlacklist(a.slug, 'team'); }}
                    className={`w-5 h-5 rounded flex items-center justify-center border text-[9px] font-bold transition-colors ${a.teamBlocked ? 'bg-[var(--color-danger)] text-white border-[var(--color-danger)]' : 'bg-[var(--bg-surface)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:border-[var(--color-danger)]'}`}
                    title="Ban from Player Pools"
                  >T</div>
                  <div 
                    onClick={(e) => { e.stopPropagation(); handleToggleBlacklist(a.slug, 'wild'); }}
                    className={`w-5 h-5 rounded flex items-center justify-center border text-[9px] font-bold transition-colors ${a.wildBlocked ? 'bg-[var(--color-warning)] text-[var(--bg-surface)] border-[var(--color-warning)]' : 'bg-[var(--bg-surface)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:border-[var(--color-warning)]'}`}
                    title="Ban from Wild Pokemon"
                  >W</div>
               </div>
             )}
          </button>
        );
      })}
    </div>
  );
};
