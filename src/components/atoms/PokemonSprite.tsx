import React from 'react';
import { Typography } from './Typography';

interface SpriteProps {
  url: string;
  name: string;
  isShiny?: boolean;
  gender?: 'Male' | 'Female' | 'Genderless';
  isFainted?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  sprites?: {
    front_default?: string;
    front_shiny?: string;
    front_female?: string;
    front_shiny_female?: string;
  };
}

export const Sprite: React.FC<SpriteProps> = ({
  url,
  name,
  isShiny = false,
  gender,
  isFainted = false,
  className = '',
  size = 'md',
  sprites
}) => {
  const getSpriteUrl = () => {
    if (sprites) {
      if (gender === 'Female') {
        return (isShiny ? sprites.front_shiny_female : sprites.front_female) || url || '';
      }
      return (isShiny ? sprites.front_shiny : sprites.front_default) || url || '';
    }

    return url || '';
  };

  const handleError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    const target = e.currentTarget;
    const pokeballFallback = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';
    
    if (sprites && target.src !== sprites.front_default && sprites.front_default) {
      target.src = sprites.front_default;
    } else if (target.src !== url && url) {
      target.src = url;
    } else if (target.src !== pokeballFallback) {
      target.src = pokeballFallback;
    }
  };

  const sizes = {
    sm: 'w-8 h-8',
    md: 'w-16 h-16',
    lg: 'w-24 h-24',
    xl: 'w-32 h-32'
  };

  return (
    <div className={`relative inline-block shrink-0 ${className}`}>
      <img
        src={getSpriteUrl()}
        alt={name}
        style={{
          imageRendering: 'pixelated',
        }}
        onError={handleError}
        className={`${sizes[size]} max-w-full max-h-full object-contain shrink-0 rendering-pixelated drop-shadow-lg transition-transform ${isFainted ? 'grayscale opacity-50' : ''}`}
      />
      {isFainted && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
          <Typography 
            variant="caption" 
            className="bg-[var(--color-danger)]/90 text-[var(--color-danger)] text-[8px] font-black px-1.5 py-0.5 rounded shadow-lg transform -rotate-12 border border-[var(--color-danger)] uppercase tracking-widest leading-none"
          >
            FNT
          </Typography>
        </div>
      )}
    </div>
  );
};