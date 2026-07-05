import React from 'react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Badge } from '../../atoms/Badge';

interface PokemonItem {
  name: string;
  slug: string;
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
}

export const CompendiumPokemonTab: React.FC<CompendiumPokemonTabProps> = ({
  filteredPokemon,
  isDM,
  handleSelectEntity,
  handleToggleBlacklist,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {filteredPokemon.map(p => {
        const isBanned = p.teamBlocked || p.wildBlocked;
        return (
          <Card key={p.slug}
            variant={isBanned ? 'surface' : 'panel'}
            className={`relative border transition-all duration-300 group flex flex-col justify-between ${isBanned ? 'opacity-55 hover:opacity-80 border-[var(--color-danger)]/20' : 'hover:border-[var(--color-primary)] hover:shadow-lg'}`} elevation={1}>
            <div className="flex justify-between items-start gap-4 p-4">
              <div className="flex-1 cursor-pointer" onClick={() => handleSelectEntity(p.slug, 'pokemon')}>
                <div className="flex items-center gap-2 mb-1">
                  <Typography variant="h3" className="font-extrabold group-hover:text-[var(--color-primary)] transition-colors">
                    {p.name}
                  </Typography>
                  {p.isCustom && <Badge variant="secondary" className="text-[10px] py-0">HOMEBREW</Badge>}
                  {isBanned && <Badge variant="status" className="text-[10px] py-0">Banned by DM</Badge>}
                </div>
                <Typography variant="caption" color="subtle">#{p.slug}</Typography>
              </div>

              {/* DM Checkbox Controls */}
              {isDM && (
                <div className="flex flex-col gap-2 shrink-0 bg-black/10 p-2 rounded-xl border border-[var(--border-subtle)]">
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input 
                      type="checkbox" 
                      checked={p.teamBlocked} 
                      onChange={() => handleToggleBlacklist(p.slug, 'team')}
                      className="w-4 h-4 accent-red-500 rounded cursor-pointer"
                    />
                    <Typography component="span" className={p.teamBlocked ? 'text-[var(--color-danger)] font-bold' : 'opacity-60'}>Ban Party</Typography>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input 
                      type="checkbox" 
                      checked={p.wildBlocked} 
                      onChange={() => handleToggleBlacklist(p.slug, 'wild')}
                      className="w-4 h-4 accent-orange-500 rounded cursor-pointer"
                    />
                    <Typography component="span" className={p.wildBlocked ? 'text-orange-400 font-bold' : 'opacity-60'}>Ban Wild</Typography>
                  </label>
                </div>
              )}
            </div>
          </Card>
        );
      })}
      {filteredPokemon.length === 0 && (
        <div className="col-span-2 text-center py-12">
          <Typography variant="body" color="subtle" className="italic">No Pokémon found matching current search queries.</Typography>
        </div>
      )}
    </div>
  );
};
