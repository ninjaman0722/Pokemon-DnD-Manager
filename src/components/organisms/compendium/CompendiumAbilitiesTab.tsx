import React from 'react';
import { Tag } from '../../atoms/Tag';
import { BanToggles, EntryRow } from './CompendiumEntryParts';
import { Dna } from 'lucide-react';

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
  selectedEntityId?: string;
}

export const CompendiumAbilitiesTab: React.FC<CompendiumAbilitiesTabProps> = ({
  filteredAbilities,
  isDM,
  handleSelectEntity,
  handleToggleBlacklist,
  selectedEntityId,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
    {filteredAbilities.map(a => (
      <EntryRow
        key={a.slug}
        name={a.name}
        selected={selectedEntityId === a.slug}
        dimmed={a.teamBlocked || a.wildBlocked}
        onSelect={() => handleSelectEntity(a.slug, 'ability')}
        icon={<Dna size={20} className="text-[var(--text-subtle)]" />}
        meta={a.isCustom && <Tag>Custom</Tag>}
        bans={isDM && <BanToggles teamBlocked={a.teamBlocked} wildBlocked={a.wildBlocked} teamLabel="Ban from player pools" wildLabel="Ban from wild Pokémon" onToggle={(k) => handleToggleBlacklist(a.slug, k)} />}
      />
    ))}
  </div>
);
