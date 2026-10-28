import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '../atoms/Button';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import type { InventoryItem } from '../../schema';
import { NumberInput } from '../atoms/NumberInput';
import { ItemSprite } from '../atoms/ItemSprite';
import { Tag } from '../atoms/Tag';
import { displayName } from '../../utils/slug';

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
  // The quantity commits on blur, so typing "12" is one bag change (one activity-log entry), not two
  const [draft, setDraft] = useState(item.quantity);
  useEffect(() => setDraft(item.quantity), [item.quantity]);
  return (
    <Card
      padding="sm"
      interactive
      onClick={onToggleExpand}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`flex flex-col ${isExpanded ? '!border-[var(--color-primary)] bg-[var(--bg-raised)]' : ''} ${className}`}
    >
      <div className="flex flex-row items-start gap-3 w-full">
        <div className="size-11 bg-[var(--bg-surface)] rounded-control flex items-center justify-center shrink-0 border border-[var(--border-subtle)]">
          <ItemSprite id={item.id} name={item.name} url={item.sprite_url} size="lg" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex justify-between items-start gap-2">
            <div className="min-w-0 pt-0.5">
              <Typography component="h3" className="capitalize truncate text-card text-[var(--text-core)]">
                {displayName(item.name)}
              </Typography>
              <Tag className="capitalize mt-1">{item.category.replace(/-/g, ' ')}</Tag>
            </div>

            <div className="flex items-center shrink-0 gap-1" onClick={(e) => e.stopPropagation()}>
              <Typography component="span" aria-hidden="true" className="text-meta text-[var(--text-subtle)]">×</Typography>
              {onQuantityChange ? (
                <div className="w-16">
                  <NumberInput
                    value={draft}
                    compact
                    aria-label={`${displayName(item.name)} quantity`}
                    className="tabular-nums"
                    onChange={setDraft}
                    onBlur={() => {
                      if (draft !== item.quantity || draft === 0) onQuantityChange(draft);
                    }}
                    max={999}
                  />
                </div>
              ) : (
                <Typography component="span" className="min-w-8 text-body tabular-nums text-[var(--text-core)]" aria-label={`${displayName(item.name)} quantity`}>{item.quantity}</Typography>
              )}
              {(onUse || onGive) && onToggleExpand && (
                <Button variant="ghost" aria-label={`${isExpanded ? 'Hide' : 'Show'} actions for ${displayName(item.name)}`} aria-expanded={isExpanded}
                  onClick={onToggleExpand} className="w-11 min-w-11 h-11 p-0 shrink-0">
                  <ChevronDown size={16} className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                </Button>
              )}
            </div>
          </div>

          {item.effect_text && (
            <Typography component="p" className="text-meta text-[var(--text-subtle)] text-left clamp-2 mt-1.5">
              {item.effect_text}
            </Typography>
          )}
        </div>
      </div>

      {isExpanded && (onUse || onGive) && (
        <div className="flex gap-2 pt-3">
          {onUse && (
            <Button variant="primary" size="sm" onClick={(e) => { e.stopPropagation(); onUse(); }} className="flex-1">
              Use
            </Button>
          )}
          {onGive && (
            <Button variant="action" size="sm" onClick={(e) => { e.stopPropagation(); onGive(); }} className="flex-1">
              Give
            </Button>
          )}
        </div>
      )}
    </Card>
  );
};
