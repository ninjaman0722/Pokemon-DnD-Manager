import React from 'react';

interface ItemSpriteProps {
  id: string;
  name: string;
  url?: string; // Optional, because some items might not have a custom URL in your database
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const ItemSprite: React.FC<ItemSpriteProps> = ({ 
  id, 
  name, 
  url, 
  size = 'md',
  className = '' 
}) => {
  // We can standardize the sizes just like you did in your Pokemon Sprite atom!
  const sizes = {
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12'
  };

  const defaultUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${id}.png`;

  return (
    <img
      src={url || defaultUrl}
      alt={name}
      className={`${sizes[size]} max-w-full max-h-full object-contain shrink-0 rendering-pixelated drop-shadow-sm transition-transform ${className}`}
      onError={(e) => { 
        // Fallback to standard Pokeball icon if item sprite fails to load
        const target = e.currentTarget;
        const fallbackUrl = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';
        if (target.src !== fallbackUrl) {
          target.src = fallbackUrl;
        }
      }}
    />
  );
};