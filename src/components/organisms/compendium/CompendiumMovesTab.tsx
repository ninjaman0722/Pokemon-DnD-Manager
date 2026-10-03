import React from 'react';
import { Swords, Activity, Shield } from 'lucide-react';
import { Typography } from '../../atoms/Typography';
import { TYPE_COLORS } from '../../../constants/compendium';

interface MoveEntry {
  name: string;
  slug: string;
  isCustom: boolean;
  type: string;
  category?: string; // e.g. 'physical', 'special', 'status'
  teamBlocked: boolean;
  wildBlocked: boolean;
}

interface CompendiumMovesTabProps {
  filteredMoves: MoveEntry[];
  isDM: boolean;
  handleSelectEntity: (name: string, category: 'pokemon' | 'item' | 'move' | 'ability') => void;
  handleToggleBlacklist: (name: string, type: 'team' | 'wild') => void;
  selectedEntityId?: string;
}

const TypeBadge = ({ type }: { type: string }) => (
  <span className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider shadow-sm ${TYPE_COLORS[type?.toLowerCase()] || TYPE_COLORS.normal}`}>
    {type}
  </span>
);

export const CompendiumMovesTab: React.FC<CompendiumMovesTabProps> = ({
  filteredMoves,
  isDM,
  handleSelectEntity,
  handleToggleBlacklist,
  selectedEntityId,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 p-2">
      {filteredMoves.map(m => {
        const isBanned = m.teamBlocked || m.wildBlocked;
        const isSelected = selectedEntityId === m.slug;
        const cat = m.category?.toLowerCase();
        
        return (
          <button 
            key={m.slug} 
            onClick={() => handleSelectEntity(m.slug, 'move')}
            className={`w-full flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-panel)] border transition-all duration-300 ${isSelected ? 'border-[var(--color-primary)] ring-1 ring-[var(--color-primary)] shadow-md' : 'border-[var(--border-subtle)] hover:bg-[var(--bg-raised)]'} ${isBanned ? 'opacity-60' : ''}`}
          >
             <div className="flex items-center gap-3">
                {cat === 'physical' ? <Swords size={20} className="text-[var(--color-danger)]" /> :
                 cat === 'special' ? <Activity size={20} className="text-[var(--color-info)]" /> :
                 cat === 'status' ? <Shield size={20} className="text-[var(--color-success)]" /> :
                 <Swords size={20} className="text-[var(--text-subtle)]" />}
                 
                <div className="flex flex-col items-start text-left">
                  <Typography variant="body" className="font-bold text-sm capitalize text-[var(--text-core)]">{m.name}</Typography>
                  <div className="flex gap-2 items-center mt-1">
                    {m.isCustom && <Typography variant="caption" className="text-[9px] font-bold text-[var(--text-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] uppercase">Custom</Typography>}
                  </div>
                </div>
             </div>
             
             <div className="flex items-center gap-3 shrink-0">
               <TypeBadge type={m.type || 'normal'} />
               {isDM && (
                 <div className="flex flex-col gap-1">
                    <div 
                      onClick={(e) => { e.stopPropagation(); handleToggleBlacklist(m.slug, 'team'); }}
                      className={`w-5 h-5 rounded flex items-center justify-center border text-[9px] font-bold transition-colors ${m.teamBlocked ? 'bg-[var(--color-danger)] text-white border-[var(--color-danger)]' : 'bg-[var(--bg-surface)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:border-[var(--color-danger)]'}`}
                      title="Ban from Player Pools"
                    >T</div>
                    <div 
                      onClick={(e) => { e.stopPropagation(); handleToggleBlacklist(m.slug, 'wild'); }}
                      className={`w-5 h-5 rounded flex items-center justify-center border text-[9px] font-bold transition-colors ${m.wildBlocked ? 'bg-[var(--color-warning)] text-[var(--bg-surface)] border-[var(--color-warning)]' : 'bg-[var(--bg-surface)] text-[var(--text-subtle)] border-[var(--border-subtle)] hover:border-[var(--color-warning)]'}`}
                      title="Ban from Wild Pokemon"
                    >W</div>
                 </div>
               )}
             </div>
          </button>
        );
      })}
    </div>
  );
};
