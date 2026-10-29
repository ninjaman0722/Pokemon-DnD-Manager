// The section editor (DOCS/encounters/DESIGN.md §3 "Building a section"): pick habitats and the list fills with every
// Wild-allowed species that lives there (homebrew included); untick to remove, add from outside the habitats, override
// rarity / weight / levels per entry. Saving stores the resulting entries explicitly (only the ticked ones), so the table
// stays the same if the habitat data changes later; 'Refresh from habitats' re-pulls the list on demand.
import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, RefreshCw } from 'lucide-react';
import type { Habitat } from '../../../engine/habitats';
import { HABITATS } from '../../../engine/habitats';
import { banOf } from '../../../utils/policy';
import { displayName } from '../../../utils/slug';
import { rankedMatches } from '../../../utils/search';
import {
  METHODS, RARITIES, defaultRarityOf, encounterTable, habitatPool, refreshEntries, savedEntries, shareLabel, spriteUrlOf, wildCandidateIds,
  type EncounterCustomDoc, type EncounterEntry, type EncounterSection, type LevelMode, type Rarity,
} from '../../../utils/encounters';
import { Modal } from '../../atoms/Modal';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { Checkbox } from '../../atoms/Checkbox';
import { Input } from '../../atoms/Input';
import { NumberInput } from '../../atoms/NumberInput';
import { Select } from '../../atoms/Select';
import { Tag } from '../../atoms/Tag';
import { Typography } from '../../atoms/Typography';
import { Sprite } from '../../atoms/PokemonSprite';
import { SectionHeader } from '../../molecules/PageHeader';
import { BulbapediaCredit } from '../../molecules/BulbapediaCredit';

type Campaign = Record<string, any> | null | undefined;
interface Props {
  section: EncounterSection;
  campaign: Campaign;
  customDocs: EncounterCustomDoc[];
  onSave: (next: EncounterSection) => Promise<void> | void;
  onClose: () => void;
}

const PAGE = 60;
const label = (id: string) => displayName(id);
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

export const SectionEditor: React.FC<Props> = ({ section, campaign, customDocs, onSave, onClose }) => {
  const [habitats, setHabitats] = useState<Habitat[]>(section.habitats || []);
  const [method, setMethod] = useState(section.method || '');
  const [levels, setLevels] = useState(section.levels);
  const [entries, setEntries] = useState<EncounterEntry[]>(section.entries || []);
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [query, setQuery] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState('');

  const pool = (hs: Habitat[]) => habitatPool(hs, campaign, customDocs);
  const toggleHabitat = (h: Habitat) => {
    const next = habitats.includes(h) ? habitats.filter(x => x !== h) : [...habitats, h];
    setHabitats(next);
    setEntries(prev => refreshEntries(prev, pool(next)));
  };
  const refresh = () => { setEntries(prev => refreshEntries(prev, pool(habitats))); setUnticked(new Set()); };

  const ticked = useMemo(() => entries.filter(e => !unticked.has(e.speciesId)), [entries, unticked]);
  const table = useMemo(() => new Map(encounterTable(ticked, campaign, customDocs).map(r => [r.entry.speciesId, r])), [ticked, campaign, customDocs]);
  const patch = (id: string, change: Partial<EncounterEntry>) =>
    setEntries(prev => prev.map(e => (e.speciesId === id ? JSON.parse(JSON.stringify({ ...e, ...change })) : e)));
  const tick = (id: string, on: boolean) => setUnticked(prev => { const n = new Set(prev); if (on) n.delete(id); else n.add(id); return n; });

  const visible = useMemo(() => (filter.trim() ? entries.filter(e => norm(label(e.speciesId)).includes(norm(filter))) : entries), [entries, filter]);
  const tickAll = (on: boolean) => setUnticked(prev => { const n = new Set(prev); visible.forEach(e => (on ? n.delete(e.speciesId) : n.add(e.speciesId))); return n; });

  const wildBanned = (id: string) => banOf(campaign?.blacklist, 'pokemon', id).wildBlocked;
  const results = useMemo(() => {
    if (!query.trim()) return [];
    const have = new Set(entries.map(e => e.speciesId));
    const ids = wildCandidateIds(customDocs).filter(id => !have.has(id) && (showHidden || !wildBanned(id)));
    return rankedMatches(ids, norm(query), id => norm(label(id))).slice(0, 8);
  }, [query, entries, customDocs, showHidden]); // eslint-disable-line react-hooks/exhaustive-deps
  // Shown first, so a pick from outside is visible at once in a long list
  const addOutside = (id: string) => { setEntries(prev => [{ speciesId: id, outside: true }, ...prev]); setQuery(''); };

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ ...section, habitats, method: method || undefined, levels, entries: savedEntries(entries, unticked) });
      onClose();
    } finally { setSaving(false); }
  };

  const offset = levels.mode === 'relative';
  return (
    <Modal isOpen onClose={onClose} title={`Edit ${section.name}`} maxWidth="4xl">
      <div className="flex flex-col gap-4" data-testid="section-editor">
        <div>
          <SectionHeader as="h3" title="Habitats" count={habitats.length ? `${habitats.length} picked` : 'none'} className="!min-h-0" />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Habitats">
            {HABITATS.map(h => (
              <Button key={h} variant="action" size="sm" selected={habitats.includes(h)} aria-pressed={habitats.includes(h)} onClick={() => toggleHabitat(h)}>{h}</Button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">Method</Typography>
            <Select aria-label="Method" value={method} onChange={e => setMethod(e.target.value)}>
              <option value="">Any</option>
              {METHODS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </Select>
          </div>
          <div>
            <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">Levels</Typography>
            <Select aria-label="Level mode" value={levels.mode} onChange={e => setLevels({ ...levels, mode: e.target.value as LevelMode })}>
              <option value="relative">Party level + offset</option>
              <option value="fixed">Fixed range</option>
            </Select>
          </div>
          <div>
            <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">{offset ? 'From offset' : 'From level'}</Typography>
            <NumberInput aria-label="Lowest level" min={offset ? -99 : 1} max={100} value={levels.min} onChange={v => setLevels({ ...levels, min: v })} className="tabular-nums" />
          </div>
          <div>
            <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">{offset ? 'To offset' : 'To level'}</Typography>
            <NumberInput aria-label="Highest level" min={offset ? -99 : 1} max={100} value={levels.max} onChange={v => setLevels({ ...levels, max: v })} className="tabular-nums" />
          </div>
        </div>

        <div>
          <SectionHeader as="h3" title="Pokémon" count={`${ticked.length} of ${entries.length} ticked`} className="!min-h-0"
            actions={<Button variant="action" size="sm" onClick={refresh} disabled={!habitats.length}><RefreshCw size={16} /> Refresh from habitats</Button>} />
          {entries.length > 100 && (
            <Typography component="p" className="text-meta text-[var(--text-subtle)] mb-2">
              More than 100 Pokémon: a d100 can only land on 100 of them. Untick some here, or narrow the campaign’s Wild list in Campaign Pokémon.
            </Typography>
          )}
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <div className="flex-1 min-w-48"><Input aria-label="Filter this list" placeholder="Filter this list" value={filter} onChange={e => { setFilter(e.target.value); setShown(PAGE); }} fullWidth /></div>
            <Button variant="ghost" size="sm" onClick={() => tickAll(true)}>Tick all{filter ? ' shown' : ''}</Button>
            <Button variant="ghost" size="sm" onClick={() => tickAll(false)}>Untick all{filter ? ' shown' : ''}</Button>
          </div>
          <div className="flex flex-col gap-1" role="list" aria-label="Section Pokémon">
            {visible.slice(0, shown).map(e => {
              const on = !unticked.has(e.speciesId);
              const row = table.get(e.speciesId);
              const rarity = e.rarity || defaultRarityOf(e.speciesId, campaign, customDocs);
              const name = label(e.speciesId);
              return (
                <Card key={e.speciesId} variant="well" padding="sm" role="listitem" className={on ? '' : 'opacity-60'}>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={on} onChange={ev => tick(e.speciesId, ev.target.checked)} inputProps={{ 'aria-label': `Include ${name}` }} />
                    <Sprite slot="icon" url={spriteUrlOf(e.speciesId, customDocs) || ''} name={name} />
                    <div className="flex-1 min-w-0">
                      <Typography component="span" className="block truncate text-body font-semibold text-[var(--text-core)]">{name}</Typography>
                      <Typography component="span" className="block text-meta text-[var(--text-subtle)]">
                        {e.weight !== undefined ? `Weight ${e.weight}` : RARITIES.find(r => r.id === rarity)?.label}
                        {e.rarity || e.weight !== undefined ? ' (override)' : ''}
                        {e.levelMin !== undefined ? ` · ${offset ? 'offset' : 'Lv'} ${e.levelMin}..${e.levelMax ?? e.levelMin}` : ''}
                      </Typography>
                      {(e.outside || wildBanned(e.speciesId)) && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {e.outside && <Tag title="Added from outside this section's habitats">Outside</Tag>}
                          {wildBanned(e.speciesId) && <Tag title="Wild-banned in this campaign">Hidden</Tag>}
                        </div>
                      )}
                    </div>
                    <Typography component="span" className="w-12 text-right text-body tabular-nums text-[var(--text-core)]" aria-label={`${name} chance`}>{on && row ? shareLabel(row.exact) : '–'}</Typography>
                    <Button variant="ghost" className="w-11 min-w-11 h-11 p-0 shrink-0" aria-label={`Overrides for ${name}`} aria-expanded={open === e.speciesId}
                      onClick={() => setOpen(open === e.speciesId ? null : e.speciesId)}>
                      {open === e.speciesId ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </Button>
                  </div>
                  {open === e.speciesId && (
                    <div className="grid gap-2 sm:grid-cols-4 mt-2">
                      <div>
                        <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">Rarity</Typography>
                        <Select aria-label={`Rarity for ${name}`} value={e.weight !== undefined ? 'weight' : (e.rarity || '')}
                          onChange={ev => {
                            const v = ev.target.value;
                            if (v === 'weight') patch(e.speciesId, { rarity: undefined, weight: row?.weight ?? 1 });
                            else patch(e.speciesId, { weight: undefined, rarity: (v || undefined) as Rarity | undefined });
                          }}>
                          <option value="">Campaign default ({RARITIES.find(r => r.id === defaultRarityOf(e.speciesId, campaign, customDocs))?.label})</option>
                          {RARITIES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                          <option value="weight">Custom weight</option>
                        </Select>
                      </div>
                      {e.weight !== undefined && (
                        <div>
                          <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">Weight</Typography>
                          <NumberInput aria-label={`Weight for ${name}`} min={0} max={1000} value={e.weight} onChange={v => patch(e.speciesId, { weight: v })} className="tabular-nums" />
                        </div>
                      )}
                      <div className="flex items-end gap-2 sm:col-span-2">
                        <Checkbox checked={e.levelMin !== undefined} inputProps={{ 'aria-label': `Own level range for ${name}` }}
                          onChange={ev => patch(e.speciesId, ev.target.checked ? { levelMin: levels.min, levelMax: levels.max } : { levelMin: undefined, levelMax: undefined })} />
                        {e.levelMin !== undefined ? (
                          <>
                            <NumberInput aria-label={`Lowest level for ${name}`} min={offset ? -99 : 1} max={100} value={e.levelMin} onChange={v => patch(e.speciesId, { levelMin: v })} className="tabular-nums" />
                            <NumberInput aria-label={`Highest level for ${name}`} min={offset ? -99 : 1} max={100} value={e.levelMax ?? e.levelMin} onChange={v => patch(e.speciesId, { levelMax: v })} className="tabular-nums" />
                          </>
                        ) : <Typography component="span" className="text-meta text-[var(--text-subtle)] pb-3">Own level range (else the section’s)</Typography>}
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
            {visible.length > shown && <Button variant="ghost" onClick={() => setShown(shown + PAGE)}>Show more ({visible.length - shown} left)</Button>}
            {!entries.length && <Card variant="dashed" padding="md"><Typography component="p" className="text-body text-[var(--text-subtle)]">Pick a habitat to fill the list, or add Pokémon below.</Typography></Card>}
          </div>
        </div>

        <div>
          <SectionHeader as="h3" title="Add Pokémon outside this habitat" className="!min-h-0" />
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-48">
              <Input aria-label="Search all Pokémon" placeholder="Search all Pokémon" value={query} onChange={e => setQuery(e.target.value)} fullWidth />
            </div>
            <div className="flex items-center">
              <Checkbox checked={showHidden} onChange={e => setShowHidden(e.target.checked)} inputProps={{ 'aria-label': 'Show hidden' }} />
              <Typography component="span" className="text-body text-[var(--text-core)]">Show hidden</Typography>
              <Typography component="span" className="text-meta text-[var(--text-subtle)] ml-1">(Wild-banned)</Typography>
            </div>
          </div>
          {results.length > 0 && (
            <div className="flex flex-col gap-1 mt-2">
              {results.map(id => (
                <Button key={id} variant="ghost" className="!justify-start" onClick={() => addOutside(id)} aria-label={`Add ${label(id)}`}>
                  <Plus size={16} /><Sprite slot="icon" url={spriteUrlOf(id, customDocs) || ''} name={label(id)} />{label(id)}
                  {wildBanned(id) && <Tag>Hidden</Tag>}
                </Button>
              ))}
            </div>
          )}
        </div>

        <BulbapediaCredit />
        <div className="flex justify-end gap-2">
          <Button variant="action" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={saving}>Save section</Button>
        </div>
      </div>
    </Modal>
  );
};
