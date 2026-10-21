import React from 'react';
import { Tag } from '../../atoms/Tag';
import { BanToggles, EntryRow, MetaText } from './CompendiumEntryParts';
import { Swords, Activity, Shield } from 'lucide-react';
import { TypeBadge } from '../../atoms/TypeBadge';

interface MoveEntry {
  name: string;
  slug: string;
  isCustom: boolean;
  type: string;
  category?: string; // e.g. 'physical', 'special', 'status'
  teamBlocked: boolean;
  wildBlocked: boolean;
}

interface CompendiumMovesTabProps {
  filteredMoves: MoveEntry[];
  isDM: boolean;
  handleSelectEntity: (name: string, category: 'pokemon' | 'item' | 'move' | 'ability') => void;
  handleToggleBlacklist: (name: string, type: 'team' | 'wild') => void;
  selectedEntityId?: string;
}

export const CompendiumMovesTab: React.FC<CompendiumMovesTabProps> = ({
  filteredMoves,
  isDM,
  handleSelectEntity,
  handleToggleBlacklist,
  selectedEntityId,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
    {filteredMoves.map(m => {
      const cat = m.category?.toLowerCase();
      const icon = cat === 'physical' ? <Swords size={20} className="text-[var(--color-danger)]" />
        : cat === 'special' ? <Activity size={20} className="text-[var(--color-info)]" />
        : cat === 'status' ? <Shield size={20} className="text-[var(--color-success)]" />
        : <Swords size={20} className="text-[var(--text-subtle)]" />;
      return (
        <EntryRow
          key={m.slug}
          name={m.name}
          selected={selectedEntityId === m.slug}
          dimmed={m.teamBlocked || m.wildBlocked}
          onSelect={() => handleSelectEntity(m.slug, 'move')}
          icon={icon}
          meta={<>
            {cat && <MetaText>{cat.charAt(0).toUpperCase() + cat.slice(1)}</MetaText>}
            {m.isCustom && <Tag>Custom</Tag>}
          </>}
          aside={m.type ? <TypeBadge type={m.type} /> : undefined}
          bans={isDM && <BanToggles teamBlocked={m.teamBlocked} wildBlocked={m.wildBlocked} teamLabel="Ban from player pools" wildLabel="Ban from wild Pokémon" onToggle={(k) => handleToggleBlacklist(m.slug, k)} />}
        />
      );
    })}
  </div>
);
