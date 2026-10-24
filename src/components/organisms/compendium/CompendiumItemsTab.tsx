import React from 'react';
import { ItemSprite } from '../../atoms/ItemSprite';
import { Tag } from '../../atoms/Tag';
import { itemCategoryLabel } from '../../../utils/itemGroups';
import { BanToggles, EntryRow, MetaText } from './CompendiumEntryParts';

interface ItemEntry {
  name: string;
  slug: string;
  isCustom: boolean;
  category: string;
  teamBlocked: boolean;
  wildBlocked: boolean;
  availability?: string;
  cost?: number;
}

interface CompendiumItemsTabProps {
  filteredItems: ItemEntry[];
  isDM: boolean;
  handleSelectEntity: (name: string, category: 'pokemon' | 'item' | 'move' | 'ability') => void;
  handleToggleBlacklist: (name: string, type: 'team' | 'wild') => void;
  selectedEntityId?: string;
}

export const CompendiumItemsTab: React.FC<CompendiumItemsTabProps> = ({
  filteredItems,
  isDM,
  handleSelectEntity,
  handleToggleBlacklist,
  selectedEntityId,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
    {filteredItems.map(i => (
      <EntryRow
        key={i.slug}
        name={i.name}
        selected={selectedEntityId === i.slug}
        dimmed={i.teamBlocked || i.wildBlocked}
        onSelect={() => handleSelectEntity(i.slug, 'item')}
        icon={<ItemSprite id={i.isCustom ? 'poke-ball' : i.slug} name={i.name} size="md" />}
        meta={<>
          <MetaText>{itemCategoryLabel(i.category)}</MetaText>
          {i.isCustom && <Tag>Custom</Tag>}
          {i.availability && <Tag>{i.availability}</Tag>}
          {i.cost !== undefined && i.cost > 0 && <Tag className="tabular-nums">{`₽ ${i.cost}`}</Tag>}
        </>}
        bans={isDM && <BanToggles teamBlocked={i.teamBlocked} wildBlocked={i.wildBlocked} teamLabel="Ban from player inventories" wildLabel="Ban from shops" onToggle={(k) => handleToggleBlacklist(i.slug, k)} />}
      />
    ))}
  </div>
);
