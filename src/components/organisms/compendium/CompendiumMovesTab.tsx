import React from 'react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Badge } from '../../atoms/Badge';
import { TYPE_COLORS } from '../../../constants/compendium';

interface MoveEntry {
  name: string;
  slug: string;
  isCustom: boolean;
  type: string;
  teamBlocked: boolean;
  wildBlocked: boolean;
}

interface CompendiumMovesTabProps {
  filteredMoves: MoveEntry[];
  isDM: boolean;
  handleSelectEntity: (name: string, category: 'pokemon' | 'item' | 'move' | 'ability') => void;
  handleToggleBlacklist: (name: string, type: 'team' | 'wild') => void;
}

export const CompendiumMovesTab: React.FC<CompendiumMovesTabProps> = ({
  filteredMoves,
  isDM,
  handleSelectEntity,
  handleToggleBlacklist,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {filteredMoves.map(m => {
        const isBanned = m.teamBlocked || m.wildBlocked;
        return (
          <Card key={m.slug}
            variant={isBanned ? 'surface' : 'panel'}
            className={`relative border transition-all duration-300 group flex flex-col justify-between ${isBanned ? 'opacity-55 hover:opacity-80 border-[var(--color-danger)]/20' : 'hover:border-[var(--color-primary)] hover:shadow-lg'}`} elevation={1}>
            <div className="flex justify-between items-start gap-4 p-4">
              <div className="flex-1 cursor-pointer flex gap-3 items-center" onClick={() => handleSelectEntity(m.slug, 'move')}>
                <Typography component="span" style={{ backgroundColor: TYPE_COLORS[m.type] || 'rgb(168,168,120)' }}
                  className="w-4 h-8 rounded-full shadow shrink-0 block" />
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Typography variant="h3" className="font-extrabold group-hover:text-[var(--color-primary)] transition-colors">
                      {m.name}
                    </Typography>
                    {m.isCustom && <Badge variant="secondary" className="text-[10px] py-0">HOMEBREW</Badge>}
                    {isBanned && <Badge variant="status" className="text-[10px] py-0">Banned</Badge>}
                  </div>
                  <Badge variant="default" className="text-[10px] py-0 capitalize opacity-75">{m.type}</Badge>
                </div>
              </div>

              {isDM && (
                <div className="flex flex-col gap-2 shrink-0 bg-black/10 p-2 rounded-xl border border-[var(--border-subtle)]">
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input 
                      type="checkbox" 
                      checked={m.teamBlocked} 
                      onChange={() => handleToggleBlacklist(m.slug, 'team')}
                      className="w-4 h-4 accent-red-500 rounded cursor-pointer"
                    />
                    <Typography component="span" className={m.teamBlocked ? 'text-[var(--color-danger)] font-bold' : 'opacity-60'}>Ban Party</Typography>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input 
                      type="checkbox" 
                      checked={m.wildBlocked} 
                      onChange={() => handleToggleBlacklist(m.slug, 'wild')}
                      className="w-4 h-4 accent-orange-500 rounded cursor-pointer"
                    />
                    <Typography component="span" className={m.wildBlocked ? 'text-orange-400 font-bold' : 'opacity-60'}>Ban Wild</Typography>
                  </label>
                </div>
              )}
            </div>
          </Card>
        );
      })}
      {filteredMoves.length === 0 && (
        <div className="col-span-2 text-center py-12">
          <Typography variant="body" color="subtle" className="italic">No Moves found matching filter criteria.</Typography>
        </div>
      )}
    </div>
  );
};
