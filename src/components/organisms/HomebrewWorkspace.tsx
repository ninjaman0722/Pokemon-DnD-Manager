import React, { useMemo, useState } from 'react';
import { Search, Save, Copy, Trash2, Plus } from 'lucide-react';
import { Button } from '../atoms/Button';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Input } from '../atoms/Input';
import type { HomebrewWorkspaceState } from '../../hooks/useHomebrewWorkspace';
import { slugify } from '../../utils/slug';

interface HomebrewWorkspaceProps<T extends { id: string; name: string }> {
  title: React.ReactNode;
  subtitle: React.ReactNode;
  /** Singular noun, lowercase, e.g. "item". */
  noun: string;
  ws: HomebrewWorkspaceState<T>;
  /** Id of the blank draft, so a fresh draft isn't shown as a base override. */
  blankId: string;
  /** Ids of the official entries that can be cloned. */
  baseIds: string[];
  /** Second line under each saved entry in the sidebar. */
  customSubtitle: (entry: any) => React.ReactNode;
  /** Extra cards under the sidebar. */
  sidebarExtra?: React.ReactNode;
  /** The editor form. */
  children: React.ReactNode;
}

const rowClass = (active: boolean) =>
  `flex justify-between items-center px-3 py-2 min-h-[44px] rounded-md cursor-pointer transition-all border ${active
    ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
    : 'bg-[var(--bg-panel)] border-transparent hover:bg-[var(--bg-hover)]'}`;

const tabClass = (active: boolean) =>
  `flex-1 py-1.5 min-h-[44px] text-xs font-bold rounded-md transition-all ${active
    ? 'bg-[var(--color-primary)] text-white shadow-sm'
    : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`;

const SearchBox: React.FC<{ value: string; onChange: (v: string) => void; placeholder: string }> = ({ value, onChange, placeholder }) => (
  <div className="relative mb-3 w-full">
    <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 opacity-50 z-10" size={14} />
    <Input
      type="text"
      placeholder={placeholder}
      className="text-xs w-full"
      slotProps={{ htmlInput: { className: 'pl-7' } }}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  </div>
);

/** Shared layout for the homebrew editors: header with save/duplicate, a Custom/Base sidebar with search, and the editor card. */
export function HomebrewWorkspace<T extends { id: string; name: string }>({
  title, subtitle, noun, ws, blankId, baseIds, customSubtitle, sidebarExtra, children,
}: HomebrewWorkspaceProps<T>) {
  const { draft, isEditingExisting, customList, isLoadingList, isFetchingBase } = ws;
  const [sidebarTab, setSidebarTab] = useState<'custom' | 'base'>('custom');
  const [customSearch, setCustomSearch] = useState('');
  const [baseSearch, setBaseSearch] = useState('');
  const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);

  const filteredCustom = customList.filter((e) => {
    const q = customSearch.toLowerCase();
    return [e.name, e.description, e.effect_text].some((s) => s?.toLowerCase().includes(q));
  });
  const filteredBase = useMemo(() => {
    const q = baseSearch.toLowerCase();
    return baseIds.filter((slug) => slug.replace(/-/g, ' ').toLowerCase().includes(q)).sort();
  }, [baseIds, baseSearch]);

  const isBaseDraft = !isEditingExisting && draft.id !== blankId && baseIds.includes(draft.id);

  return (
    <div className="mt-4 relative">
      <div className="max-w-5xl mx-auto pb-12">
        <header className="flex flex-wrap gap-3 justify-between items-center mb-6 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <Typography variant="h1" className="flex items-center gap-2">{title}</Typography>
            <Typography variant="body" color="subtle" className="mt-1">{subtitle}</Typography>
          </div>
          <div className="flex gap-2">
            {isEditingExisting && (
              <Button variant="primary" onClick={ws.duplicate} className="gap-1.5">
                <Copy size={18} />
                Duplicate as Copy
              </Button>
            )}
            <Button variant="primary" onClick={ws.save} className="gap-1.5">
              <Save size={18} />
              {isEditingExisting ? 'Save Changes' : 'Save to Campaign'}
            </Button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Sidebar */}
          <div className="lg:col-span-1 space-y-6">
            <div className="flex flex-col gap-3">
              <Button variant="primary" className="w-full justify-center gap-2 py-3 text-sm font-bold shadow-md hover:shadow-lg transition-all p-3" onClick={ws.startNew}>
                <Plus size={18} />
                Create Custom {Noun}
              </Button>

              <Card variant="panel" padding="md" className="p-3" elevation={1}>
                <div className="flex bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-1 mb-4">
                  <button type="button" onClick={() => setSidebarTab('custom')} className={tabClass(sidebarTab === 'custom')}>
                    Campaign Custom ({customList.length})
                  </button>
                  <button type="button" onClick={() => setSidebarTab('base')} className={tabClass(sidebarTab === 'base')}>
                    Official Base ({baseIds.length})
                  </button>
                </div>

                {sidebarTab === 'custom' ? (
                  <>
                    <SearchBox value={customSearch} onChange={setCustomSearch} placeholder={`Filter saved custom ${noun}s...`} />
                    <div className="space-y-1.5 max-h-[21.875rem] overflow-y-auto pr-1">
                      {isLoadingList ? (
                        <Typography variant="caption" color="subtle" className="block text-center py-4">Loading custom {noun}s...</Typography>
                      ) : filteredCustom.length === 0 ? (
                        <Typography variant="caption" color="subtle" className="block text-center py-4 italic">
                          {customSearch ? `No matching custom ${noun}s.` : `No custom ${noun}s yet.`}
                        </Typography>
                      ) : filteredCustom.map((entry) => (
                        <div key={entry.id} onClick={() => ws.load(entry)} className={rowClass(isEditingExisting && draft.id === entry.id)}>
                          <div className="truncate flex-1">
                            <Typography component="span" className="text-sm block truncate capitalize">{entry.name}</Typography>
                            <Typography component="span" className="text-[10px] text-[var(--text-subtle)] truncate block">{customSubtitle(entry)}</Typography>
                          </div>
                          <button
                            type="button"
                            aria-label={`Delete ${entry.name}`}
                            onClick={(e) => { e.stopPropagation(); ws.remove(entry.id, entry.name); }}
                            className="text-[var(--text-subtle)] hover:text-[var(--color-danger)] p-1 min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors ml-2"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <SearchBox value={baseSearch} onChange={setBaseSearch} placeholder={`Search official base ${noun}s...`} />
                    <div className="space-y-1.5 max-h-[21.875rem] overflow-y-auto pr-1">
                      {filteredBase.map((slug) => (
                        <div key={slug} onClick={() => ws.loadBase(slug)} className={rowClass(!isEditingExisting && draft.id === slug)}>
                          <div className="truncate flex-1">
                            <Typography component="span" className="text-sm block truncate capitalize">{slug.replace(/-/g, ' ')}</Typography>
                            <Typography component="span" className="text-[10px] text-[var(--text-subtle)] truncate block">Predefined rule configuration</Typography>
                          </div>
                          <Copy size={12} className="opacity-40" />
                        </div>
                      ))}
                      {filteredBase.length === 0 && baseSearch && (
                        <div className="text-center py-4">
                          <Typography variant="caption" color="subtle" className="block mb-2 italic">No predefined rules for "{baseSearch}"</Typography>
                          <Button variant="primary" size="sm" className="mx-auto animate-pulse" onClick={() => ws.loadBase(slugify(baseSearch))} disabled={isFetchingBase}>
                            {isFetchingBase ? 'Fetching...' : 'Fetch from PokeAPI'}
                          </Button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </Card>
            </div>
            {sidebarExtra}
          </div>

          {/* Editor */}
          <div className="lg:col-span-2 space-y-6">
            <Card variant="panel" padding="lg" className="relative" elevation={1}>
              {isFetchingBase && (
                <div className="absolute inset-0 bg-black/50 z-50 flex flex-col items-center justify-center rounded-xl">
                  <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[var(--color-primary)] mb-3"></div>
                  <Typography variant="body" className="font-semibold text-white">Fetching base {noun} data...</Typography>
                </div>
              )}

              {/* Mode banner */}
              <div className={`mb-6 px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold border ${isEditingExisting
                ? 'bg-highlight-500/10 border-highlight-500/30 text-highlight-200'
                : isBaseDraft
                  ? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)]/30 text-[var(--color-primary)]'
                  : 'bg-[var(--color-success)]/10 border-[var(--color-success)]/30 text-[var(--color-success)]'}`}>
                <Typography component="span">
                  {isEditingExisting
                    ? `✏️ Editing Campaign Custom ${Noun}: "${draft.name}"`
                    : isBaseDraft
                      ? `✨ Customizing Predefined Base ${Noun}: "${draft.name}" (Draft Override)`
                      : `✨ Creating New Custom ${Noun} Draft`}
                </Typography>
                <Typography component="span" className="opacity-80 font-mono text-[10px]">ID: {draft.id}</Typography>
              </div>

              {children}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
