import React from 'react';
import { Typography } from '../../atoms/Typography';
import { Badge } from '../../atoms/Badge';
import { Plus, X, Users } from 'lucide-react';
import IconButton from '@mui/material/IconButton';
import { TYPE_COLORS } from '../../../constants/compendium';

// Gradient helper based on first type. Uses type-specific CSS custom properties
const TYPE_BG_GRADIENTS: Record<string, string> = {
  grass: 'from-[var(--color-type-grass)]/35 to-[var(--bg-panel)]',
  fire: 'from-[var(--color-type-fire)]/35 to-[var(--bg-panel)]',
  water: 'from-[var(--color-type-water)]/35 to-[var(--bg-panel)]',
  electric: 'from-[var(--color-type-electric)]/35 to-[var(--bg-panel)]',
  ground: 'from-[var(--color-type-ground)]/35 to-[var(--bg-panel)]',
  fighting: 'from-[var(--color-type-fighting)]/35 to-[var(--bg-panel)]',
  psychic: 'from-[var(--color-type-psychic)]/35 to-[var(--bg-panel)]',
  dark: 'from-[var(--color-type-dark)]/20 to-[var(--bg-panel)]',
  ghost: 'from-[var(--color-type-ghost)]/25 to-[var(--bg-panel)]',
  normal: 'from-[var(--color-type-normal)]/35 to-[var(--bg-panel)]',
  poison: 'from-[var(--color-type-poison)]/35 to-[var(--bg-panel)]',
  bug: 'from-[var(--color-type-bug)]/35 to-[var(--bg-panel)]',
  ice: 'from-[var(--color-type-ice)]/35 to-[var(--bg-panel)]',
  rock: 'from-[var(--color-type-rock)]/30 to-[var(--bg-panel)]',
  dragon: 'from-[var(--color-type-dragon)]/35 to-[var(--bg-panel)]',
  steel: 'from-[var(--color-type-steel)]/35 to-[var(--bg-panel)]',
  fairy: 'from-[var(--color-type-fairy)]/35 to-[var(--bg-panel)]',
  flying: 'from-[var(--color-type-flying)]/35 to-[var(--bg-panel)]'
};

const TypeBadge: React.FC<{ type: string }> = ({ type }) => {
  const normalizedType = type.charAt(0).toUpperCase() + type.slice(1).toLowerCase();
  const colorClass = TYPE_COLORS[normalizedType] || TYPE_COLORS.Normal;
  return (
    <Badge variant="type" color={colorClass} className="text-[10px] tracking-wider py-0 opacity-90">
      {normalizedType}
    </Badge>
  );
};

interface CompendiumTeamTabProps {
  party: any[];
  onToggleParty: (mon: any) => void;
  onNavigateToDex: () => void;
}

export const CompendiumTeamTab: React.FC<CompendiumTeamTabProps> = ({
  party,
  onToggleParty,
  onNavigateToDex,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center border-b border-[var(--border-subtle)] pb-4">
        <div>
          <Typography variant="h2" className="flex items-center gap-3 font-extrabold text-xl md:text-2xl">
            <Users className="text-[var(--color-primary)]" size={24} /> Active Party Team
          </Typography>
          <Typography variant="body" color="subtle" className="text-xs mt-1">
            Build your custom 6-slot active training party.
          </Typography>
        </div>
        <Typography variant="label" className="text-sm font-black bg-black/10 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] font-mono">
          Party size: {party.length} / 6
        </Typography>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[...Array(6)].map((_, i) => {
          const mon = party[i];
          if (!mon) {
            return (
              <div 
                key={`empty-${i}`} 
                onClick={onNavigateToDex}
                className="h-32 border-2 border-dashed border-[var(--border-subtle)] rounded-3xl flex flex-col items-center justify-center text-[var(--text-subtle)] hover:bg-black/10 hover:text-[var(--color-primary)] hover:border-[var(--color-primary)]/40 transition-all cursor-pointer group p-4"
              >
                <Plus size={24} className="mb-2 opacity-50 group-hover:scale-110 transition-transform" />
                <Typography component="span" className="text-xs font-black uppercase tracking-wider opacity-60">Add Slot</Typography>
              </div>
            );
          }

          const firstType = (mon.types?.[0] || 'normal').toLowerCase();
          const gradient = TYPE_BG_GRADIENTS[firstType] || TYPE_BG_GRADIENTS.normal;

          return (
            <div 
              key={mon.id || mon.slug} 
              className={`h-32 rounded-3xl border border-[var(--border-subtle)] bg-gradient-to-r ${gradient} flex items-center p-4 relative overflow-hidden group shadow-md hover:shadow-lg transition-all`}
            >
              {/* Delete button shown on hover */}
              <IconButton 
                aria-label="Remove from Party"
                onClick={() => onToggleParty(mon)}
                className="absolute top-3 right-3 w-11 h-11 bg-black/40 hover:bg-[var(--color-danger)] text-white backdrop-blur-sm opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all z-20 shadow-sm border border-white/5"
                title="Remove from Party"
              >
                <X size={14} />
              </IconButton>
              
              <div className="absolute -bottom-4 -left-4 w-24 h-24 bg-white/5 rounded-full blur-xl pointer-events-none"></div>
              
              <img 
                src={mon.sprite || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${mon.id || mon.slug}.png`} 
                className="w-20 h-20 object-contain drop-shadow-md scale-110 group-hover:scale-125 transition-transform duration-300 z-10" 
                style={{ imageRendering: 'pixelated' }} 
                alt={mon.name}
                onError={(e) => {
                  (e.target as HTMLImageElement).onerror = null;
                  (e.target as HTMLImageElement).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';
                }}
              />
              
              <div className="flex-1 ml-4 z-10 flex flex-col justify-center min-w-0">
                <Typography 
                  variant="h3" 
                  className="font-extrabold text-[var(--text-core)] text-lg mb-1.5 truncate"
                  style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.8))' }}
                >
                  {mon.name}
                </Typography>
                <div className="flex gap-1.5">
                  {mon.types?.map((t: string) => (
                    <TypeBadge key={t} type={t} />
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
