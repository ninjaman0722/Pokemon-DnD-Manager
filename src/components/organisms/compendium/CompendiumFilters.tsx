import { Info, Layers, Search, Sliders } from 'lucide-react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Input } from '../../atoms/Input';
import { Select } from '../../atoms/Select';
import { getTypeList } from '../../../constants/compendium';
import { typeColor } from '../../../utils/constants';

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
}

/** The Compendium's left column: search and filters for the list tabs, the attack-type picker for Types, the DM note. */
export function CompendiumFilters({
  activeTab, isDM, searchQuery, setSearchQuery, typeFilter, setTypeFilter, categoryFilter, setCategoryFilter,
  sourceFilter, setSourceFilter, selectedAttackType, setSelectedAttackType
}: CompendiumFiltersProps) {
  return (
    <div className="lg:col-span-1 space-y-6">
      
      {activeTab !== 'types' && activeTab !== 'weather' && (
        <Card variant="panel" padding="md" className="space-y-4" elevation={1}>
          <Typography variant="h3" className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2">
            <Sliders size={18} className="text-[var(--color-primary)]" />
            Refine Search
          </Typography>
          
          <div className="space-y-3">
            <div>
              <Typography variant="label" className="mb-1 block">Keywords</Typography>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-3 opacity-50" />
                <Input 
                  type="text"
                  placeholder="Type to filter..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            {activeTab === 'moves' && (
              <div>
                <Typography variant="label" className="mb-1 block">Filter by Type</Typography>
                <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                  <option value="All">All Types</option>
                  {getTypeList().map(t => <option key={t} value={t}>{t}</option>)}
                </Select>
              </div>
            )}

            {activeTab === 'items' && (
              <div>
                <Typography variant="label" className="mb-1 block">Filter by Category</Typography>
                <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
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
              <Typography variant="label" className="mb-1 block">Content Source</Typography>
              <div className="grid grid-cols-3 bg-[var(--bg-surface)] p-1 rounded-xl border border-[var(--border-subtle)]">
                {['all', 'official', 'homebrew'].map((src) => (
                  <button
                    key={src}
                    onClick={() => setSourceFilter(src as any)}
                    className={`text-xs font-bold py-1.5 rounded-lg capitalize transition-colors ${sourceFilter === src ? 'bg-[var(--bg-panel)] text-[var(--color-primary)] shadow-sm' : 'opacity-60 hover:opacity-100'}`}
                  >
                    {src}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>
      )}

      {activeTab === 'types' && (
        <Card variant="panel" padding="md" className="space-y-4" elevation={1}>
          <Typography variant="h3" className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2">
            <Layers size={18} className="text-[var(--color-primary)]" />
            Select Attack Type
          </Typography>
          <div className="grid grid-cols-2 gap-2 max-h-[25rem] overflow-y-auto pr-1">
            {getTypeList().map(t => (
              <button
                key={t}
                onClick={() => setSelectedAttackType(t)}
                style={{ backgroundColor: selectedAttackType === t ? typeColor(t) : undefined }}
                className={`px-3 py-2 rounded-xl text-center text-xs font-bold border tracking-wider uppercase transition-all duration-300 ${selectedAttackType === t ? 'text-white border-transparent shadow-md scale-105' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--color-primary)]'}`}
              >
                <Typography component="span" style={{ color: selectedAttackType !== t ? typeColor(t) : 'var(--color-white)' }}>{t}</Typography>
              </button>
            ))}
          </div>
        </Card>
      )}

      <Card variant="surface" padding="md" className="text-sm border-l-4 border-l-[var(--color-primary)]" elevation={1}>
         <Typography variant="h4" className="text-[var(--color-primary)] mb-1 flex items-center gap-2">
            <Info size={16} />
            DM Rules Override
         </Typography>
         <Typography variant="caption" color="subtle" className="block leading-relaxed">
           {isDM ? 
             "Use the direct Team / Wild toggles on the cards below to instantly moderate which options are available to your players." : 
             "Certain species, custom content, or item forge files may have been restricted or modified by your Game Master to match campaign lore."
           }
         </Typography>
      </Card>
    </div>
  );
}
