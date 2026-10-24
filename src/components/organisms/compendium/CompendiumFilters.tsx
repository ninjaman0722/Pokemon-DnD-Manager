import { Info, Search } from 'lucide-react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Input } from '../../atoms/Input';
import { Select } from '../../atoms/Select';
import { TypeBadge } from '../../atoms/TypeBadge';
import { Tabs } from '../../molecules/Tabs';
import { displayName } from '../../../utils/slug';

export type CompendiumTab = 'pokemon' | 'items' | 'moves' | 'abilities' | 'conditions' | 'types' | 'weather' | 'compare';
export type SourceFilter = 'all' | 'official' | 'homebrew';

interface CompendiumFiltersProps {
  activeTab: CompendiumTab;
  isDM: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  typeFilter: string;
  setTypeFilter: (t: string) => void;
  categoryFilter: string;
  setCategoryFilter: (c: string) => void;
  sourceFilter: SourceFilter;
  setSourceFilter: (s: SourceFilter) => void;
  selectedAttackType: string;
  setSelectedAttackType: (t: string) => void;
  /** Type options: official then the campaign's own (useTypeOptions). */
  typeList: string[];
}

/** The Compendium's left column: search and filters for the list tabs, the attack-type picker for Types, the DM note. */
export function CompendiumFilters({
  activeTab, isDM, searchQuery, setSearchQuery, typeFilter, setTypeFilter, categoryFilter, setCategoryFilter,
  sourceFilter, setSourceFilter, selectedAttackType, setSelectedAttackType, typeList
}: CompendiumFiltersProps) {
  const showSearch = activeTab !== 'types' && activeTab !== 'weather';
  return (
    <div className="lg:col-span-1 flex flex-col gap-4">

      {showSearch && (
        <Card variant="panel" padding="md" className="flex flex-col gap-3">
          <Typography component="h2" className="text-card text-[var(--text-core)]">Filters</Typography>
          <div>
            <Typography variant="label" className="mb-1 block">Keywords</Typography>
            <Input
              startIcon={<Search size={16} />}
              type="text"
              aria-label="Keywords"
              placeholder="Type to filter..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {activeTab === 'moves' && (
            <div>
              <Typography variant="label" className="mb-1 block">Type</Typography>
              <Select aria-label="Type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="All">All Types</option>
                {typeList.map(t => <option key={t} value={t}>{displayName(t)}</option>)}
              </Select>
            </div>
          )}

          {activeTab === 'items' && (
            <div>
              <Typography variant="label" className="mb-1 block">Category</Typography>
              <Select aria-label="Category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="All">All Categories</option>
                <option value="held_item">Held Item</option>
                <option value="healing">Medicine (Healing)</option>
                <option value="status-cures">Medicine (Status Cure)</option>
                <option value="standard-balls">Pokéball</option>
                <option value="berries">Berry</option>
                <option value="key-items">Key Item</option>
              </Select>
            </div>
          )}

          <div>
            <Typography variant="label" className="mb-1 block">Source</Typography>
            <Tabs<SourceFilter>
              variant="segmented"
              aria-label="Content source"
              className="w-full [&>button]:flex-1"
              value={sourceFilter}
              onChange={setSourceFilter}
              items={[{ value: 'all', label: 'All' }, { value: 'official', label: 'Official' }, { value: 'homebrew', label: 'Homebrew' }]}
            />
          </div>
        </Card>
      )}

      {activeTab === 'types' && (
        <Card variant="panel" padding="md" className="flex flex-col gap-3">
          <Typography component="h2" className="text-card text-[var(--text-core)]">Attacking type</Typography>
          <div className="grid grid-cols-3 lg:grid-cols-2 gap-1.5" role="group" aria-label="Attacking type">
            {typeList.map(t => (
              <button
                key={t}
                type="button"
                aria-pressed={selectedAttackType === t}
                onClick={() => setSelectedAttackType(t)}
                className={`flex items-center justify-center min-h-11 rounded-control border cursor-pointer transition-colors ${selectedAttackType === t ? 'bg-[var(--bg-raised)] border-[var(--color-primary)]' : 'border-transparent hover:bg-[var(--bg-raised)]'}`}
              >
                <TypeBadge type={t} />
              </button>
            ))}
          </div>
        </Card>
      )}

      <Card variant="well" padding="md" className="flex gap-2">
        <Info size={16} className="text-[var(--text-subtle)] shrink-0 mt-0.5" />
        <Typography component="p" className="text-meta text-[var(--text-subtle)]">
          {isDM
            ? 'Use the Team ban / Wild ban toggles on each card to control what your players can use and meet.'
            : 'Your DM may have restricted or changed some species, items or moves for this campaign.'}
        </Typography>
      </Card>
    </div>
  );
}
