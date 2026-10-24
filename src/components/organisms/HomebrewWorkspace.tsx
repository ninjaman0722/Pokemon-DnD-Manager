import React, { useContext, useMemo, useState } from 'react';
import { Search, Save, Copy, Trash2, Plus } from 'lucide-react';
import { Button } from '../atoms/Button';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Input } from '../atoms/Input';
import type { HomebrewWorkspaceState } from '../../hooks/useHomebrewWorkspace';
import { displayName, isHomebrewId, slugify } from '../../utils/slug';
import { HomebrewVisibilitySelect } from './HomebrewVisibilitySelect';
import { HomebrewVisibilityContext } from '../../hooks/homebrewVisibilityContext';
import { Tabs } from '../molecules/Tabs';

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
  `flex justify-between items-center gap-2 pl-3 min-h-11 rounded-control cursor-pointer transition-colors border ${active
    ? 'bg-[var(--bg-raised)] border-[var(--color-primary)]'
    : 'border-transparent hover:bg-[var(--bg-raised)]'}`;

const SearchBox: React.FC<{ value: string; onChange: (v: string) => void; placeholder: string; label: string }> = ({ value, onChange, placeholder, label }) => (
  <Input
    startIcon={<Search size={14} />}
    type="text"
    aria-label={label}
    placeholder={placeholder}
    className="w-full"
    value={value}
    onChange={(e) => onChange(e.target.value)}
  />
);

/** Shared layout for the homebrew editors: header with save/duplicate, a Custom/Base sidebar with search, and the editor card. */
export function HomebrewWorkspace<T extends { id: string; name: string }>({
  title, subtitle, noun, ws, blankId, baseIds, customSubtitle, sidebarExtra, children,
}: HomebrewWorkspaceProps<T>) {
  const { draft, isEditingExisting, customList, isLoadingList, isFetchingBase } = ws;
  const nouns = noun.endsWith('y') ? `${noun.slice(0, -1)}ies` : `${noun}s`;
  const [sidebarTab, setSidebarTab] = useState<'custom' | 'base'>('custom');
  const [customSearch, setCustomSearch] = useState('');
  const [baseSearch, setBaseSearch] = useState('');
  // Player visibility lives on the campaign (homebrew_visibility), not on the entry, so saving the entry can't drop it
  const visibility = useContext(HomebrewVisibilityContext);

  const filteredCustom = customList.filter((e) => {
    const q = customSearch.toLowerCase();
    return [e.name, e.description, e.effect_text].some((s) => s?.toLowerCase().includes(q));
  });
  const filteredBase = useMemo(() => {
    const q = baseSearch.toLowerCase();
    return baseIds.filter((slug) => slug.replace(/-/g, ' ').toLowerCase().includes(q)).sort();
  }, [baseIds, baseSearch]);

  const isBaseDraft = !isEditingExisting && draft.id !== blankId && baseIds.includes(draft.id);

  const listEmpty = (text: string) => <Typography component="p" className="text-meta text-[var(--text-subtle)] px-1 py-3">{text}</Typography>;

  return (
    <div className="pb-12">
      {/* The editor's header: title + one-line description on the left, Duplicate / Save on the right (SYSTEM.md §8). */}
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div className="min-w-0">
          <Typography component="h2" className="text-section text-[var(--text-core)]">{title}</Typography>
          <Typography component="p" className="text-body text-[var(--text-subtle)]">{subtitle}</Typography>
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
          {isEditingExisting && (
            <Button variant="action" onClick={ws.duplicate}>
              <Copy size={16} />
              Duplicate as copy
            </Button>
          )}
          <Button variant="primary" onClick={ws.save}>
            <Save size={16} />
            {isEditingExisting ? 'Save changes' : 'Save to campaign'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sidebar */}
        <div className="lg:col-span-1 flex flex-col gap-4">
          <Card variant="panel" padding="md" className="flex flex-col gap-3">
            <Button variant="action" fullWidth onClick={ws.startNew}>
              <Plus size={16} />
              New custom {noun}
            </Button>
            <Tabs<'custom' | 'base'>
              variant="segmented"
              aria-label={`Custom or official ${nouns}`}
              className="w-full [&>button]:flex-1"
              value={sidebarTab}
              onChange={setSidebarTab}
              items={[
                { value: 'custom', label: 'Campaign', count: customList.length },
                { value: 'base', label: 'Official base', count: baseIds.length },
              ]}
            />

            {sidebarTab === 'custom' ? (
              <>
                <SearchBox label={`Filter custom ${nouns}`} value={customSearch} onChange={setCustomSearch} placeholder={`Filter custom ${nouns}...`} />
                <div className="flex flex-col gap-1 max-h-[21.875rem] overflow-y-auto">
                  {isLoadingList ? listEmpty(`Loading custom ${nouns}...`)
                    : filteredCustom.length === 0 ? listEmpty(customSearch ? `No matching custom ${nouns}.` : `No custom ${nouns} yet.`)
                    : filteredCustom.map((entry) => (
                      <div key={entry.id} role="button" tabIndex={0} onClick={() => ws.load(entry)}
                        onKeyDown={(e) => { if (e.key === 'Enter') ws.load(entry); }}
                        className={rowClass(isEditingExisting && draft.id === entry.id)}>
                        <div className="truncate flex-1 py-1.5">
                          <Typography component="span" className="text-body font-semibold text-[var(--text-core)] block truncate">{displayName(entry.name)}</Typography>
                          <Typography component="span" className="text-meta text-[var(--text-subtle)] truncate block">{customSubtitle(entry)}</Typography>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${entry.name}`}
                          onClick={(e) => { e.stopPropagation(); ws.remove(entry.id, entry.name); }}
                          className="w-11 min-w-11 px-0 shrink-0 hover:!text-[var(--color-danger)]"
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    ))}
                </div>
              </>
            ) : (
              <>
                <SearchBox label={`Search official ${nouns}`} value={baseSearch} onChange={setBaseSearch} placeholder={`Search official ${nouns}...`} />
                <div className="flex flex-col gap-1 max-h-[21.875rem] overflow-y-auto">
                  {filteredBase.map((slug) => (
                    <div key={slug} role="button" tabIndex={0} onClick={() => ws.loadBase(slug)}
                      onKeyDown={(e) => { if (e.key === 'Enter') ws.loadBase(slug); }}
                      className={`${rowClass(!isEditingExisting && draft.id === slug)} pr-3`}>
                      <Typography component="span" className="text-body text-[var(--text-core)] truncate">{displayName(slug)}</Typography>
                      <Copy size={14} className="text-[var(--text-subtle)] shrink-0" aria-hidden="true" />
                    </div>
                  ))}
                  {filteredBase.length === 0 && baseSearch && (
                    <div className="flex flex-col gap-2 py-2">
                      {listEmpty(`No official ${noun} called "${baseSearch}" is loaded.`)}
                      <Button variant="action" size="sm" onClick={() => ws.loadBase(slugify(baseSearch))} disabled={isFetchingBase}>
                        {isFetchingBase ? 'Fetching...' : 'Fetch from PokeAPI'}
                      </Button>
                    </div>
                  )}
                </div>
              </>
            )}
          </Card>
          {sidebarExtra}
        </div>

        {/* Editor */}
        <div className="lg:col-span-2 flex flex-col gap-6 min-w-0">
          <Card variant="panel" padding="lg" className="relative">
            {isFetchingBase && (
              <div className="absolute inset-0 bg-[var(--bg-panel)]/90 z-50 flex items-center justify-center gap-3 rounded-card">
                <div className="animate-spin rounded-full size-6 border-2 border-[var(--color-primary)] border-t-transparent" />
                <Typography component="span" className="text-body text-[var(--text-core)]">Fetching base {noun} data...</Typography>
              </div>
            )}

            {/* What this draft is: a neutral line, not a success-coloured banner (AUDIT §3 Homebrew). */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2 min-h-11 px-3 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <Typography component="span" className="text-meta text-[var(--text-core)]">
                {isEditingExisting
                  ? `Editing campaign ${noun}: ${draft.name}`
                  : isBaseDraft
                    ? `Customising official ${noun}: ${draft.name} (saved as an override; rename it first to make a new ${noun})`
                    : `New custom ${noun} (draft)`}
              </Typography>
              <Typography component="span" className="font-mono text-meta text-[var(--text-subtle)]">{draft.id ? `ID: ${draft.id}` : 'ID: given on save'}</Typography>
            </div>
            {visibility && isEditingExisting && isHomebrewId(draft.id) && (
              <div className="mb-6">
                <HomebrewVisibilitySelect campaignId={ws.campaignId} id={draft.id} value={visibility[draft.id]} name={draft.name} />
              </div>
            )}

            {children}
          </Card>
        </div>
      </div>
    </div>
  );
}
