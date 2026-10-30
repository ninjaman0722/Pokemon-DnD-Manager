// The section editor (DOCS/encounters/DESIGN.md §3 "Building a section"), in two parts:
// - 'Find Pokémon': filters (habitats, generation, regional Pokédex, type, rarity, name; Show hidden for Wild-banned
//   species) narrow a candidate list. They never fill the pool: each candidate has Add, plus 'Add all shown'.
// - 'This section's Pokémon': only what the DM added, with rarity / weight / level overrides, Remove and each entry's %.
// The section stores its entries; the habitat ticks are saved too, only so reopening shows the same filter.
import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, X } from 'lucide-react';
import type { Habitat } from '../../../engine/habitats';
import { HABITATS } from '../../../engine/habitats';
import { banOf } from '../../../utils/policy';
import { displayName } from '../../../utils/slug';
import { buildRoster, GENERATIONS, REGIONAL_DEXES, type RosterSpecies } from '../../../utils/roster';
import {
  METHODS, RARITIES, SEASONS, TIMES_OF_DAY, campaignHabitatsOf, conditionsLabel, defaultRarityOf, encounterTable, findCandidates, savedEntries, shareLabel, spriteUrlOf,
  type EncounterCustomDoc, type EncounterEntry, type EncounterSection, type EntryConditions, type LevelMode, type Rarity,
} from '../../../utils/encounters';
import { showConfirm } from '../../../store/zustand/useDialogStore';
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
  /** The weather list for entry conditions (useWeatherOptions) */
  weatherOptions?: { value: string; label: string }[];
}

/** One condition's toggles (none ticked = any). */
const ConditionToggles: React.FC<{ title: string; name: string; options: { id: string; label: string }[]; value: string[] | undefined; onChange: (next: string[]) => void }> = ({ title, name, options, value = [], onChange }) => (
  <div>
    <Typography component="span" className={fieldLabel}>{title} {value.length ? '' : '(any)'}</Typography>
    <div className="flex flex-wrap gap-1" role="group" aria-label={`${title} for ${name}`}>
      {options.map(o => {
        const on = value.includes(o.id);
        return <Button key={o.id} variant="action" size="sm" selected={on} aria-pressed={on} onClick={() => onChange(on ? value.filter(v => v !== o.id) : [...value, o.id])}>{o.label}</Button>;
      })}
    </div>
  </div>
);

const PAGE = 40;
/** 'Add all shown' asks first above this many */
const ADD_ALL_CONFIRM = 20;
const label = (id: string) => displayName(id);
const rarityLabel = (r: Rarity) => RARITIES.find(x => x.id === r)?.label;
const fieldLabel = 'text-meta text-[var(--text-subtle)] mb-1 block';

export const SectionEditor: React.FC<Props> = ({ section, campaign, customDocs, onSave, onClose, weatherOptions = [] }) => {
  const weatherLabel = (id: string) => weatherOptions.find(w => w.value === id)?.label || displayName(id);
  const weatherChoices = weatherOptions.map(w => ({ id: w.value, label: w.label }));
  const [habitats, setHabitats] = useState<Habitat[]>(section.habitats || []);
  const [gen, setGen] = useState('');
  const [dex, setDex] = useState('');
  const [type, setType] = useState('');
  const [rarity, setRarity] = useState('');
  const [query, setQuery] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [method, setMethod] = useState(section.method || '');
  const [levels, setLevels] = useState(section.levels);
  const [entries, setEntries] = useState<EncounterEntry[]>(section.entries || []);
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const lines = useMemo(() => buildRoster(customDocs), [customDocs]);
  const types = useMemo(() => [...new Set(lines.flatMap(l => l.species.flatMap(s => s.types.map(t => t.toLowerCase()))))].sort(), [lines]);
  const inPool = useMemo(() => new Set(entries.map(e => e.speciesId)), [entries]);
  const candidates = useMemo(() => findCandidates(lines, {
    habitats, gen: Number(gen) || undefined, dex: dex || undefined, type: type || undefined, rarity: (rarity || undefined) as Rarity | undefined, query, showHidden,
  }, campaign, customDocs, inPool), [lines, habitats, gen, dex, type, rarity, query, showHidden, campaign, customDocs, inPool]);
  // A name search also offers matches the other filters leave out, so one can be added without clearing them
  const outside = useMemo(() => {
    if (!query.trim()) return [];
    const have = new Set(candidates.map(s => s.id));
    return findCandidates(lines, { query, showHidden }, campaign, customDocs, inPool).filter(s => !have.has(s.id)).slice(0, 8);
  }, [lines, query, showHidden, campaign, customDocs, inPool, candidates]);
  const narrow = <T,>(set: (v: T) => void) => (v: T) => { set(v); setShown(PAGE); };
  const toggleHabitat = (h: Habitat) => narrow(setHabitats)(habitats.includes(h) ? habitats.filter(x => x !== h) : [...habitats, h]);

  const wildBanned = (id: string) => banOf(campaign?.blacklist, 'pokemon', id).wildBlocked;
  // Newest first, so what was just added is visible at once
  const add = (ids: string[]) => setEntries(prev => [...ids.filter(id => !prev.some(e => e.speciesId === id)).map(speciesId => ({ speciesId })), ...prev]);
  const addAll = async () => {
    if (candidates.length > ADD_ALL_CONFIRM
      && !(await showConfirm(`Add all ${candidates.length} Pokémon these filters show to this section?`, { title: 'Add all shown', confirmText: 'Add all' }))) return;
    add(candidates.map(s => s.id));
  };
  const remove = (id: string) => setEntries(prev => prev.filter(e => e.speciesId !== id));
  const patch = (id: string, change: Partial<EncounterEntry>) =>
    setEntries(prev => prev.map(e => (e.speciesId === id ? JSON.parse(JSON.stringify({ ...e, ...change })) : e)));
  const table = useMemo(() => new Map(encounterTable(entries, campaign, customDocs).map(r => [r.entry.speciesId, r])), [entries, campaign, customDocs]);

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ ...section, habitats, method: method || undefined, levels, entries: savedEntries(entries) });
      onClose();
    } finally { setSaving(false); }
  };

  const candidateRow = (s: RosterSpecies) => {
    const name = s.label;
    const where = campaignHabitatsOf(s.id, campaign, customDocs);
    return (
      <Card key={s.id} variant="well" padding="sm" role="listitem">
        <div className="flex items-center gap-2">
          <Sprite slot="icon" url={spriteUrlOf(s.id, customDocs) || ''} name={name} />
          <div className="flex-1 min-w-0">
            <Typography component="span" className="block truncate text-body font-semibold text-[var(--text-core)]">{name}</Typography>
            <Typography component="span" className="block text-meta text-[var(--text-subtle)]">
              {rarityLabel(defaultRarityOf(s.id, campaign, customDocs))} · {where.length ? where.join(', ') : 'No habitat'}
            </Typography>
            {wildBanned(s.id) && <div className="flex flex-wrap gap-1 mt-1"><Tag title="Wild-banned in this campaign">Hidden</Tag></div>}
          </div>
          <Button variant="action" size="sm" className="shrink-0" onClick={() => add([s.id])} aria-label={`Add ${name}`}><Plus size={16} /> Add</Button>
        </div>
      </Card>
    );
  };

  const offset = levels.mode === 'relative';
  return (
    <Modal isOpen onClose={onClose} title={`Edit ${section.name}`} maxWidth="4xl">
      <div className="flex flex-col gap-4" data-testid="section-editor">
        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <Typography component="span" className={fieldLabel}>Method</Typography>
            <Select aria-label="Method" value={method} onChange={e => setMethod(e.target.value)}>
              <option value="">Any</option>
              {METHODS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </Select>
          </div>
          <div>
            <Typography component="span" className={fieldLabel}>Levels</Typography>
            <Select aria-label="Level mode" value={levels.mode} onChange={e => setLevels({ ...levels, mode: e.target.value as LevelMode })}>
              <option value="relative">Party level + offset</option>
              <option value="fixed">Fixed range</option>
            </Select>
          </div>
          <div>
            <Typography component="span" className={fieldLabel}>{offset ? 'From offset' : 'From level'}</Typography>
            <NumberInput aria-label="Lowest level" min={offset ? -99 : 1} max={100} value={levels.min} onChange={v => setLevels({ ...levels, min: v })} className="tabular-nums" />
          </div>
          <div>
            <Typography component="span" className={fieldLabel}>{offset ? 'To offset' : 'To level'}</Typography>
            <NumberInput aria-label="Highest level" min={offset ? -99 : 1} max={100} value={levels.max} onChange={v => setLevels({ ...levels, max: v })} className="tabular-nums" />
          </div>
        </div>

        <Card variant="panel" padding="sm" className="flex flex-col gap-3">
          <SectionHeader as="h3" title="Find Pokémon" count={`${candidates.length} shown`} className="!min-h-0"
            actions={<Button variant="action" size="sm" onClick={addAll} disabled={!candidates.length}><Plus size={16} /> Add all shown</Button>} />
          <Typography component="p" className="text-meta text-[var(--text-subtle)]">Filters only narrow this list. Nothing is in the section until you add it.</Typography>
          <div>
            <Typography component="span" className={fieldLabel}>Habitats {habitats.length ? `(${habitats.length} picked)` : '(any)'}</Typography>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Habitats">
              {HABITATS.map(h => (
                <Button key={h} variant="action" size="sm" selected={habitats.includes(h)} aria-pressed={habitats.includes(h)} onClick={() => toggleHabitat(h)}>{h}</Button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
            <div>
              <Typography component="span" className={fieldLabel}>Generation</Typography>
              <Select aria-label="Generation" value={gen} onChange={e => narrow(setGen)(e.target.value)}>
                <option value="">Any</option>
                {GENERATIONS.map(g => <option key={g} value={String(g)}>Generation {g}</option>)}
              </Select>
            </div>
            <div>
              <Typography component="span" className={fieldLabel}>Regional Pokédex</Typography>
              <Select aria-label="Regional Pokédex" value={dex} onChange={e => narrow(setDex)(e.target.value)}>
                <option value="">Any</option>
                {REGIONAL_DEXES.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
              </Select>
            </div>
            <div>
              <Typography component="span" className={fieldLabel}>Type</Typography>
              <Select aria-label="Type" value={type} onChange={e => narrow(setType)(e.target.value)}>
                <option value="">Any</option>
                {types.map(t => <option key={t} value={t}>{displayName(t)}</option>)}
              </Select>
            </div>
            <div>
              <Typography component="span" className={fieldLabel}>Rarity</Typography>
              <Select aria-label="Rarity" value={rarity} onChange={e => narrow(setRarity)(e.target.value)}>
                <option value="">Any</option>
                {RARITIES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </Select>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-48">
              <Input aria-label="Search by name" placeholder="Search by name" value={query} onChange={e => narrow(setQuery)(e.target.value)} fullWidth />
            </div>
            <div className="flex items-center">
              <Checkbox checked={showHidden} onChange={e => narrow(setShowHidden)(e.target.checked)} inputProps={{ 'aria-label': 'Show hidden' }} />
              <Typography component="span" className="text-body text-[var(--text-core)]">Show hidden</Typography>
              <Typography component="span" className="text-meta text-[var(--text-subtle)] ml-1">(Wild-banned)</Typography>
            </div>
          </div>
          <div className="flex flex-col gap-1 max-h-96 overflow-y-auto" role="list" aria-label="Candidates">
            {candidates.slice(0, shown).map(candidateRow)}
            {candidates.length > shown && <Button variant="ghost" onClick={() => setShown(shown + PAGE)}>Show more ({candidates.length - shown} left)</Button>}
            {!candidates.length && <Typography component="p" className="text-body text-[var(--text-subtle)]">No Pokémon match these filters.</Typography>}
          </div>
          {outside.length > 0 && (
            <div>
              <Typography component="span" className={fieldLabel}>Outside these filters</Typography>
              <div className="flex flex-col gap-1" role="list" aria-label="Outside these filters">{outside.map(candidateRow)}</div>
            </div>
          )}
        </Card>

        <div>
          <SectionHeader as="h3" title="This section’s Pokémon" count={`${entries.length}`} className="!min-h-0" />
          {entries.length > 100 && (
            <Typography component="p" className="text-meta text-[var(--text-subtle)] mb-2">
              More than 100 Pokémon: a d100 table can’t give every one its own row. Consider removing some.
            </Typography>
          )}
          <div className="flex flex-col gap-1" role="list" aria-label="Section Pokémon">
            {entries.map(e => {
              const row = table.get(e.speciesId);
              const own = e.rarity || defaultRarityOf(e.speciesId, campaign, customDocs);
              const name = label(e.speciesId);
              return (
                <Card key={e.speciesId} variant="well" padding="sm" role="listitem">
                  <div className="flex items-center gap-2">
                    <Sprite slot="icon" url={spriteUrlOf(e.speciesId, customDocs) || ''} name={name} />
                    <div className="flex-1 min-w-0">
                      <Typography component="span" className="block truncate text-body font-semibold text-[var(--text-core)]">{name}</Typography>
                      <Typography component="span" className="block text-meta text-[var(--text-subtle)]">
                        {e.weight !== undefined ? `Weight ${e.weight}` : rarityLabel(own)}
                        {e.timeWeights ? ` (${Object.entries(e.timeWeights).map(([t, w]) => `${t} ${w}`).join(', ')})` : ''}
                        {e.rarity || e.weight !== undefined ? ' (override)' : ''}
                        {e.levelMin !== undefined ? ` · ${offset ? 'offset' : 'Lv'} ${e.levelMin}..${e.levelMax ?? e.levelMin}` : ''}
                        {conditionsLabel(e.conditions, weatherLabel) ? ` · ${conditionsLabel(e.conditions, weatherLabel)}` : ''}
                      </Typography>
                      {wildBanned(e.speciesId) && <div className="flex flex-wrap gap-1 mt-1"><Tag title="Wild-banned in this campaign's roster: it stays in the pool but the encounter table leaves it out">Hidden in this campaign</Tag></div>}
                    </div>
                    <Typography component="span" className="w-12 text-right text-body tabular-nums text-[var(--text-core)]" aria-label={`${name} chance`}>{row ? shareLabel(row.exact) : '–'}</Typography>
                    <Button variant="ghost" className="w-11 min-w-11 h-11 p-0 shrink-0" aria-label={`Overrides for ${name}`} aria-expanded={open === e.speciesId}
                      onClick={() => setOpen(open === e.speciesId ? null : e.speciesId)}>
                      {open === e.speciesId ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </Button>
                    <Button variant="ghost" className="w-11 min-w-11 h-11 p-0 shrink-0 hover:!text-[var(--color-danger)]" aria-label={`Remove ${name}`} onClick={() => remove(e.speciesId)}>
                      <X size={16} />
                    </Button>
                  </div>
                  {open === e.speciesId && (
                    <div className="grid gap-2 sm:grid-cols-4 mt-2">
                      <div>
                        <Typography component="span" className={fieldLabel}>Rarity</Typography>
                        <Select aria-label={`Rarity for ${name}`} value={e.weight !== undefined ? 'weight' : (e.rarity || '')}
                          onChange={ev => {
                            const v = ev.target.value;
                            if (v === 'weight') patch(e.speciesId, { rarity: undefined, weight: row?.weight ?? 1 });
                            else patch(e.speciesId, { weight: undefined, rarity: (v || undefined) as Rarity | undefined });
                          }}>
                          <option value="">Campaign default ({rarityLabel(defaultRarityOf(e.speciesId, campaign, customDocs))})</option>
                          {RARITIES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                          <option value="weight">Custom weight</option>
                        </Select>
                      </div>
                      {e.weight !== undefined && (
                        <div>
                          <Typography component="span" className={fieldLabel}>Weight</Typography>
                          <NumberInput aria-label={`Weight for ${name}`} min={0} max={1000} value={e.weight} onChange={v => patch(e.speciesId, { weight: v, timeWeights: undefined })} className="tabular-nums" />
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
                      <div className="sm:col-span-4 grid gap-2 sm:grid-cols-3">
                        {([['time', 'Time of day', TIMES_OF_DAY], ['weather', 'Weather', weatherChoices], ['season', 'Season', SEASONS]] as const).map(([key, title, options]) => (
                          <ConditionToggles key={key} title={title} name={name} options={options as { id: string; label: string }[]} value={e.conditions?.[key] as string[] | undefined}
                            onChange={next => patch(e.speciesId, { conditions: { ...e.conditions, [key]: next } as EntryConditions })} />
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
            {!entries.length && <Card variant="dashed" padding="md"><Typography component="p" className="text-body text-[var(--text-subtle)]">No Pokémon yet. Use Find Pokémon above and add the ones this section should have.</Typography></Card>}
          </div>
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
