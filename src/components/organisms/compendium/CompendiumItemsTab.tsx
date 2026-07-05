import React from 'react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Badge } from '../../atoms/Badge';

interface ItemEntry {
  name: string;
  slug: string;
  isCustom: boolean;
  category: string;
  teamBlocked: boolean;
  wildBlocked: boolean;
}

interface CompendiumItemsTabProps {
  filteredItems: ItemEntry[];
  isDM: boolean;
  handleSelectEntity: (name: string, category: 'pokemon' | 'item' | 'move' | 'ability') => void;
  handleToggleBlacklist: (name: string, type: 'team' | 'wild') => void;
}

export const CompendiumItemsTab: React.FC<CompendiumItemsTabProps> = ({
  filteredItems,
  isDM,
  handleSelectEntity,
  handleToggleBlacklist,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {filteredItems.map(i => {
        const isBanned = i.teamBlocked || i.wildBlocked;
        return (
          <Card key={i.slug}
            variant={isBanned ? 'surface' : 'panel'}
            className={`relative border transition-all duration-300 group flex flex-col justify-between ${isBanned ? 'opacity-55 hover:opacity-80 border-[var(--color-danger)]/20' : 'hover:border-[var(--color-primary)] hover:shadow-lg'}`} elevation={1}>
            <div className="flex justify-between items-start gap-4 p-4">
              <div className="flex-1 cursor-pointer flex gap-3 items-center" onClick={() => handleSelectEntity(i.slug, 'item')}>
                <div className="w-12 h-12 bg-black/20 rounded-xl flex items-center justify-center overflow-hidden shrink-0 border border-[var(--border-subtle)]">
                  <img src={i.isCustom ? 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png' : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${i.slug}.png`}
                    alt={i.name}
                    className="w-8 h-8 object-contain scale-110 rendering-pixelated"
                    onError={(e) => {
                      (e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';
                    }} />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Typography variant="h3" className="font-extrabold group-hover:text-[var(--color-primary)] transition-colors">
                      {i.name}
                    </Typography>
                    {i.isCustom && <Badge variant="secondary" className="text-[10px] py-0">HOMEBREW</Badge>}
                    {isBanned && <Badge variant="status" className="text-[10px] py-0">Banned</Badge>}
                  </div>
                  <Badge variant="default" className="text-[10px] py-0 capitalize opacity-75">{i.category.replace(/-/g, ' ')}</Badge>
                </div>
              </div>

              {isDM && (
                <div className="flex flex-col gap-2 shrink-0 bg-black/10 p-2 rounded-xl border border-[var(--border-subtle)]">
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input 
                      type="checkbox" 
                      checked={i.teamBlocked} 
                      onChange={() => handleToggleBlacklist(i.slug, 'team')}
                      className="w-4 h-4 accent-red-500 rounded cursor-pointer"
                    />
                    <Typography component="span" className={i.teamBlocked ? 'text-[var(--color-danger)] font-bold' : 'opacity-60'}>Ban Party</Typography>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input 
                      type="checkbox" 
                      checked={i.wildBlocked} 
                      onChange={() => handleToggleBlacklist(i.slug, 'wild')}
                      className="w-4 h-4 accent-orange-500 rounded cursor-pointer"
                    />
                    <Typography component="span" className={i.wildBlocked ? 'text-orange-400 font-bold' : 'opacity-60'}>Ban Wild</Typography>
                  </label>
                </div>
              )}
            </div>
          </Card>
        );
      })}
      {filteredItems.length === 0 && (
        <div className="col-span-2 text-center py-12">
          <Typography variant="body" color="subtle" className="italic">No Items found matching filters.</Typography>
        </div>
      )}
    </div>
  );
};
