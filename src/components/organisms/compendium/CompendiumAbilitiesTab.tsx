import React from 'react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Badge } from '../../atoms/Badge';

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
}

export const CompendiumAbilitiesTab: React.FC<CompendiumAbilitiesTabProps> = ({
  filteredAbilities,
  isDM,
  handleSelectEntity,
  handleToggleBlacklist,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {filteredAbilities.map(a => {
        const isBanned = a.teamBlocked || a.wildBlocked;
        return (
          <Card key={a.slug}
            variant={isBanned ? 'surface' : 'panel'}
            className={`relative border transition-all duration-300 group flex flex-col justify-between ${isBanned ? 'opacity-55 hover:opacity-80 border-[var(--color-danger)]/20' : 'hover:border-[var(--color-primary)] hover:shadow-lg'}`} elevation={1}>
            <div className="flex justify-between items-start gap-4 p-4">
              <div className="flex-1 cursor-pointer" onClick={() => handleSelectEntity(a.slug, 'ability')}>
                <div className="flex items-center gap-2 mb-1">
                  <Typography variant="h3" className="font-extrabold group-hover:text-[var(--color-primary)] transition-colors">
                    {a.name}
                  </Typography>
                  {a.isCustom && <Badge variant="secondary" className="text-[10px] py-0">HOMEBREW</Badge>}
                  {isBanned && <Badge variant="status" className="text-[10px] py-0">Banned</Badge>}
                </div>
                <Typography variant="caption" color="subtle">#{a.slug}</Typography>
              </div>

              {isDM && (
                <div className="flex flex-col gap-2 shrink-0 bg-black/10 p-2 rounded-xl border border-[var(--border-subtle)]">
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input 
                      type="checkbox" 
                      checked={a.teamBlocked} 
                      onChange={() => handleToggleBlacklist(a.slug, 'team')}
                      className="w-4 h-4 accent-red-500 rounded cursor-pointer"
                    />
                    <Typography component="span" className={a.teamBlocked ? 'text-[var(--color-danger)] font-bold' : 'opacity-60'}>Ban Party</Typography>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input 
                      type="checkbox" 
                      checked={a.wildBlocked} 
                      onChange={() => handleToggleBlacklist(a.slug, 'wild')}
                      className="w-4 h-4 accent-orange-500 rounded cursor-pointer"
                    />
                    <Typography component="span" className={a.wildBlocked ? 'text-orange-400 font-bold' : 'opacity-60'}>Ban Wild</Typography>
                  </label>
                </div>
              )}
            </div>
          </Card>
        );
      })}
      {filteredAbilities.length === 0 && (
        <div className="col-span-2 text-center py-12">
          <Typography variant="body" color="subtle" className="italic">No Abilities found.</Typography>
        </div>
      )}
    </div>
  );
};
