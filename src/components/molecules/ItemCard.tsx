import React from 'react';
import { Button } from '../atoms/Button';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import type { InventoryItem } from '../../schema';
import { NumberInput } from '../atoms/NumberInput';
import { ItemSprite } from '../atoms/ItemSprite';

interface ItemCardProps {
  item: InventoryItem;
  onUse?: () => void;
  onGive?: () => void;
  onQuantityChange?: (newQuantity: number) => void;
  className?: string;
}

export const ItemCard: React.FC<ItemCardProps> = ({ item, onUse, onGive, onQuantityChange, className = '' }) => {
  return (
    <Card padding="md" className={`flex flex-row items-center gap-4 relative transition-colors hover:border-[var(--color-primary)] ${className}`} elevation={1}>

<div className="w-12 h-12 bg-[var(--bg-surface)] rounded-lg flex items-center justify-center shrink-0 border border-[var(--border-subtle)]">
        <ItemSprite 
          id={item.id} 
          name={item.name} 
          url={item.sprite_url} 
          size="md" 
        />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex justify-between items-center">
          <Typography variant="h4" className="capitalize truncate pr-2">
            {item.name}
          </Typography>
          <div className="flex items-center shrink-0">
            <Typography component="span" className="text-[10px] font-mono text-[var(--text-core)] opacity-80 mr-1">x</Typography>
            <NumberInput
              value={item.quantity}
              onChange={(newNum) => {
                if (onQuantityChange) onQuantityChange(newNum);
              }}
              onBlur={() => {
                if (item.quantity === 0 && onQuantityChange) {
                  onQuantityChange(0);
                }
              }}
              max={999}
              className="w-12 bg-[var(--bg-surface)] text-[var(--text-core)] font-mono text-[10px] px-1 py-0.5 rounded border border-[var(--border-subtle)] text-center"
            />
          </div>
        </div>

        <Typography variant="caption" className="uppercase tracking-widest block mb-1">
          {item.category.replace(/-/g, ' ')}
        </Typography>
        <Typography variant="body" color="subtle" className="text-xs text-left clamp-2 leading-tight">
          {item.effect_text}
        </Typography>
      </div>

      <div className="flex flex-col gap-2 shrink-0 border-l pl-4 border-[var(--border-subtle)]">
        {onUse && (
          <Button variant="ghost" onClick={onUse} className="text-xs py-1 px-4 h-auto min-h-0">
            Use
          </Button>
        )}
        {onGive && (
          <Button variant="ghost" onClick={onGive} className="text-xs py-1 px-4 h-auto min-h-0">
            Give
          </Button>
        )}
      </div>

    </Card>
  );
};