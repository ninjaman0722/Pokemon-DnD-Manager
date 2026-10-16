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
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  className?: string;
}

export const ItemCard: React.FC<ItemCardProps> = ({
  item,
  onUse,
  onGive,
  onQuantityChange,
  onMouseEnter,
  onMouseLeave,
  isExpanded = false,
  onToggleExpand,
  className = ''
}) => {
  return (
    <Card
      padding="sm"
      interactive
      onClick={onToggleExpand}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`relative group flex flex-col transition-colors overflow-hidden ${isExpanded ? 'border-[var(--color-primary)]' : ''} ${className}`}
      elevation={1}
    >
      {/* Top Row: Always Visible */}
      <div className="flex flex-row items-center gap-3 w-full">
        <div className="w-10 h-10 bg-[var(--bg-surface)] rounded-lg flex items-center justify-center shrink-0 border border-[var(--border-subtle)]">
          <ItemSprite id={item.id} name={item.name} url={item.sprite_url} size="lg" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex justify-between items-center gap-2">
            <Typography variant="h4" className="capitalize truncate text-sm">
              {item.name}
            </Typography>

            <div className="flex items-center shrink-0 gap-2" onClick={(e) => e.stopPropagation()}>
              <Typography component="span" className="text-[10px] tabular-nums text-[var(--text-subtle)]">x</Typography>
              <div className="w-14">
                <NumberInput
                  value={item.quantity}
                  compact
                  onChange={(newNum) => {
                    if (onQuantityChange) onQuantityChange(newNum);
                  }}
                  onBlur={() => {
                    if (item.quantity === 0 && onQuantityChange) onQuantityChange(0);
                  }}
                  max={999}
                />
              </div>
            </div>
          </div>

          <Typography variant="caption" className="uppercase tracking-widest block mb-1">
            {item.category.replace(/-/g, ' ')}
          </Typography>
          <Typography variant="body" color="subtle" className="text-xs text-left clamp-2 leading-tight">
            {item.effect_text}
          </Typography>
        </div>
      </div>

      <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="overflow-hidden">
          <div className="flex gap-2 pt-3">
            {onUse && (
              <Button variant="primary" onClick={(e) => { e.stopPropagation(); onUse(); }} className="flex-1 py-1.5 text-xs h-auto min-h-0">
                Use
              </Button>
            )}
            {onGive && (
              <Button variant="action" onClick={(e) => { e.stopPropagation(); onGive(); }} className="flex-1 py-1.5 text-xs h-auto min-h-0">
                Give
              </Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
};