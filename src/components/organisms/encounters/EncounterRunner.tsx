// Running an encounter (DOCS/encounters/DESIGN.md §4). The app never rolls: it shows the section's % table with a d100
// range per row; the table rolls and the DM clicks the row (or types the roll), or picks another Pokémon freely. Then
// the level (suggested from the section: party level + offset, or the fixed range), a Shiny tick (off: the DM's call,
// TARGET Decision 17), and Start battle hands the wild opponent to Battle Setup.
import React, { useMemo, useState } from 'react';
import { ArrowLeft, Search, Swords } from 'lucide-react';
import { banOf } from '../../../utils/policy';
import { displayName } from '../../../utils/slug';
import { rankedMatches } from '../../../utils/search';
import {
  SEASONS, TIMES_OF_DAY, currentConditionsOf, encounterTable, entryFits, entryWeight, rangeLabel, rowForRoll, spriteUrlOf, suggestedLevels, wildCandidateIds,
  type CurrentConditions, type EncounterCustomDoc, type EncounterEntry, type EncounterSection, type WildPick,
} from '../../../utils/encounters';
import { levellingOf } from '../../../utils/levelling';
import { Modal } from '../../atoms/Modal';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { Checkbox } from '../../atoms/Checkbox';
import { Input } from '../../atoms/Input';
import { NumberInput } from '../../atoms/NumberInput';
import { Select } from '../../atoms/Select';
import { Typography } from '../../atoms/Typography';
import { Tag } from '../../atoms/Tag';
import { Sprite } from '../../atoms/PokemonSprite';
import { BulbapediaCredit } from '../../molecules/BulbapediaCredit';


interface Props {
  section: EncounterSection;
  campaign: Record<string, any> | null | undefined;
  customDocs: EncounterCustomDoc[];
  onStart: (pick: WildPick) => Promise<void> | void;
  onClose: () => void;
  /** The weather list (useWeatherOptions: the app's weathers + the campaign's homebrew ones) */
  weatherOptions?: { value: string; label: string }[];
  /** Remember the current conditions on the campaign (`encounter_conditions`) */
  onConditionsChange?: (next: CurrentConditions) => void;
}

/** 'Current conditions': time, weather and season. Entries that don't fit are hidden from the table. */
export const ConditionsBar: React.FC<{ value: CurrentConditions; weatherOptions: { value: string; label: string }[]; onChange: (next: CurrentConditions) => void; hidden?: number }> = ({ value, weatherOptions, onChange, hidden }) => (
  <Card variant="well" padding="sm" className="flex flex-col gap-2" aria-label="Current conditions" role="group">
    <Typography component="span" className="text-meta font-semibold text-[var(--text-core)]">Current conditions</Typography>
    <div className="grid gap-2 grid-cols-1 sm:grid-cols-3">
      <Select aria-label="Time of day" value={value.time || ''} onChange={e => onChange({ ...value, time: e.target.value as CurrentConditions['time'] })}>
        <option value="">Any time</option>
        {TIMES_OF_DAY.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
      </Select>
      <Select aria-label="Weather" value={value.weather || ''} onChange={e => onChange({ ...value, weather: e.target.value })}>
        <option value="">Any weather</option>
        {weatherOptions.map(w => <option key={w.value} value={w.value}>{w.label}</option>)}
      </Select>
      <Select aria-label="Season" value={value.season || ''} onChange={e => onChange({ ...value, season: e.target.value as CurrentConditions['season'] })}>
        <option value="">Any season</option>
        {SEASONS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
      </Select>
    </div>
    {!!hidden && <Typography component="span" className="text-meta text-[var(--text-subtle)]">{hidden} Pokémon hidden: they don’t appear in these conditions.</Typography>}
  </Card>
);

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export const EncounterRunner: React.FC<Props> = ({ section, campaign, customDocs, onStart, onClose, weatherOptions = [], onConditionsChange }) => {
  const [now, setNow] = useState<CurrentConditions>(() => currentConditionsOf(campaign));
  const changeConditions = (next: CurrentConditions) => { setNow(next); onConditionsChange?.(next); };
  // The campaign's Wild bans apply (TARGET Decision 21): a banned entry stays in the pool, marked, but not in the table
  const allowed = useMemo(() => (section.entries || []).filter(e => !banOf(campaign?.blacklist, 'pokemon', e.speciesId).wildBlocked), [section, campaign]);
  const banned = (section.entries || []).length - allowed.length;
  const fitting = useMemo(() => allowed.filter(e => entryFits(e, now)), [allowed, now]);
  // Most likely first, so the d100 ranges run from the common end
  const rows = useMemo(() => {
    const sorted = [...fitting].sort((a, b) => entryWeight(b, campaign, customDocs, now) - entryWeight(a, campaign, customDocs, now));
    return encounterTable(sorted, campaign, customDocs, now);
  }, [fitting, campaign, customDocs, now]);
  const [roll, setRoll] = useState(0);
  const rolled = roll ? rowForRoll(rows, roll) : undefined;
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [picked, setPicked] = useState<EncounterEntry | null>(null);
  const [level, setLevel] = useState(1);
  const [shiny, setShiny] = useState(false);
  const [starting, setStarting] = useState(false);

  const range = picked ? suggestedLevels(section, section.entries.find(e => e.speciesId === picked.speciesId), campaign) : null;
  const pick = (entry: EncounterEntry) => {
    const r = suggestedLevels(section, section.entries.find(e => e.speciesId === entry.speciesId), campaign);
    setPicked(entry); setLevel(r.min); setShiny(false);
  };
  const results = useMemo(() => {
    if (!query.trim()) return [];
    const ids = wildCandidateIds(customDocs).filter(id => showHidden || !banOf(campaign?.blacklist, 'pokemon', id).wildBlocked);
    return rankedMatches(ids, norm(query), id => norm(displayName(id))).slice(0, 8);
  }, [query, showHidden, customDocs, campaign]);

  const lv = section.levels;
  const rule = lv?.mode === 'relative'
    ? `party level ${levellingOf(campaign).party_level}, offset ${signed(lv.min)} to ${signed(lv.max)}`
    : `levels ${lv?.min}–${lv?.max}`;
  const start = async () => {
    if (!picked) return;
    setStarting(true);
    try { await onStart({ speciesId: picked.speciesId, level, shiny }); } finally { setStarting(false); }
  };

  return (
    <Modal isOpen onClose={onClose} title={`Encounter: ${section.name}`} maxWidth="2xl">
      {!picked ? (
        <div className="flex flex-col gap-3" data-testid="encounter-table">
          <Typography component="p" className="text-body text-[var(--text-subtle)]">
            Roll a d100 and click the row it lands on. Levels come from the section: {rule}.
          </Typography>
          <ConditionsBar value={now} weatherOptions={weatherOptions} onChange={changeConditions} hidden={allowed.length - fitting.length} />
          {banned > 0 && <Typography component="p" className="text-meta text-[var(--text-subtle)]">{banned} Pokémon hidden in this campaign (Wild-banned in the roster).</Typography>}
          <div className="flex items-center gap-2">
            <Typography component="span" className="text-meta text-[var(--text-subtle)]">Rolled</Typography>
            <div className="w-24"><NumberInput aria-label="d100 roll" min={0} max={100} value={roll} onChange={setRoll} className="tabular-nums" /></div>
            {rolled && <Button variant="primary" size="sm" onClick={() => pick(rolled.entry)}>Use {displayName(rolled.entry.speciesId)}</Button>}
          </div>
          {rows.length > 100 && (
            <Typography component="p" className="text-meta text-[var(--text-subtle)]">
              {rows.length} Pokémon but a d100 has 100 faces: the {rows.length - rows.filter(r => r.from).length} least likely have no range. Pick them with a row click or Pick another.
            </Typography>
          )}
          <div role="table" aria-label="Encounter table" className="flex flex-col gap-1">
            {rows.map(r => {
              const name = displayName(r.entry.speciesId);
              const hit = rolled?.entry.speciesId === r.entry.speciesId;
              return (
                <Button key={r.entry.speciesId} role="row" variant="ghost" selected={hit} onClick={() => pick(r.entry)} aria-label={`${rangeLabel(r)} ${name} ${r.percent}%`}
                  className={`!justify-between w-full border ${hit ? 'border-[var(--color-primary)]' : 'border-[var(--border-subtle)]'}`}>
                  <Typography component="span" className="w-16 text-left font-semibold tabular-nums text-[var(--text-core)]">{rangeLabel(r)}</Typography>
                  <Sprite slot="icon" url={spriteUrlOf(r.entry.speciesId, customDocs) || ''} name={name} />
                  <Typography component="span" className="flex-1 text-left text-body text-[var(--text-core)] truncate">{name}</Typography>
                  <Typography component="span" className="w-12 text-right tabular-nums text-[var(--text-core)]">{r.percent}%</Typography>
                </Button>
              );
            })}
            {!rows.length && <Card variant="dashed" padding="md"><Typography component="p" className="text-body text-[var(--text-subtle)]">{fitting.length ? 'This section has no Pokémon with a weight above 0.' : 'No Pokémon in this section appear in these conditions.'}</Typography></Card>}
          </div>
          {!picking ? (
            <Button variant="action" onClick={() => setPicking(true)}><Search size={16} /> Pick another</Button>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-48"><Input placeholder="Search all Pokémon" aria-label="Search all Pokémon" value={query} onChange={e => setQuery(e.target.value)} fullWidth autoFocus /></div>
                <div className="flex items-center">
                  <Checkbox checked={showHidden} onChange={e => setShowHidden(e.target.checked)} inputProps={{ 'aria-label': 'Show hidden' }} />
                  <Typography component="span" className="text-body text-[var(--text-core)]">Show hidden</Typography>
                </div>
              </div>
              {results.map(id => (
                <Button key={id} variant="ghost" className="!justify-start" aria-label={`Pick ${displayName(id)}`} onClick={() => pick({ speciesId: id })}>
                  <Sprite slot="icon" url={spriteUrlOf(id, customDocs) || ''} name={displayName(id)} />{displayName(id)}
                  {banOf(campaign?.blacklist, 'pokemon', id).wildBlocked && <Tag>Hidden</Tag>}
                </Button>
              ))}
            </div>
          )}
          <BulbapediaCredit />
        </div>
      ) : (
        <div className="flex flex-col gap-4" data-testid="encounter-confirm">
          <div className="flex items-center gap-3">
            <Button variant="ghost" className="w-11 min-w-11 h-11 p-0" aria-label="Back to the table" onClick={() => setPicked(null)}><ArrowLeft size={18} /></Button>
            <Sprite slot="tile" url={spriteUrlOf(picked.speciesId, customDocs) || ''} name={displayName(picked.speciesId)} isShiny={shiny} />
            <Typography component="h3" className="text-section text-[var(--text-core)]">A wild {displayName(picked.speciesId)}</Typography>
          </div>
          {range && (
            <div>
              <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">
                Level: suggested {range.min === range.max ? range.min : `${range.min}–${range.max}`} ({rule})
              </Typography>
              <div className="flex flex-wrap items-center gap-2">
                {range.max - range.min <= 11 && Array.from({ length: range.max - range.min + 1 }, (_, i) => range.min + i).map(l => (
                  <Button key={l} variant="action" size="sm" selected={level === l} aria-pressed={level === l} className="min-w-11 tabular-nums" onClick={() => setLevel(l)}>{l}</Button>
                ))}
                <div className="w-24"><NumberInput aria-label="Level" min={1} max={100} value={level} onChange={setLevel} className="tabular-nums" /></div>
              </div>
            </div>
          )}
          <div className="flex items-center">
            <Checkbox checked={shiny} onChange={e => setShiny(e.target.checked)} inputProps={{ 'aria-label': 'Shiny' }} />
            <Typography component="span" className="text-body text-[var(--text-core)]">Shiny</Typography>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="action" onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={start} disabled={starting}><Swords size={16} /> Start battle</Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
