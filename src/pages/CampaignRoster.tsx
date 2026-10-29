// Campaign Pokémon (DOCS/encounters/DESIGN.md §1): every species by evolution line, with Team and Wild toggles and
// bulk actions. It writes the campaign's existing bans (`blacklist.pokemon.<id>`), so the Compendium drawer toggles
// and this screen always agree. Route: /dm/roster?campaignId=…; `&new=1` right after creating a campaign (skippable).
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, ChevronDown, ChevronRight, EyeOff, Minus, Search } from 'lucide-react';
import type { Campaign } from '../schema';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { getCustomList, updateCampaignBans } from '../firebase/db';
import { useTypeOptions } from '../hooks/useTypeOptions';
import { PageHeader } from '../components/molecules/PageHeader';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { Input } from '../components/atoms/Input';
import { Select } from '../components/atoms/Select';
import { Tag } from '../components/atoms/Tag';
import { Sprite } from '../components/atoms/PokemonSprite';
import { displayName } from '../utils/slug';
import {
  allowedState, banWrites, buildRoster, GENERATIONS, groupMembers, REGIONAL_DEXES, searchRoster,
  type RosterChange, type RosterCustomDoc, type RosterGroup, type RosterLine, type RosterSpecies,
} from '../utils/roster';

const PAGE = 40;
type GroupKind = 'all' | 'gen' | 'dex' | 'type';
const GROUP_KINDS: { id: GroupKind; label: string }[] = [
  { id: 'all', label: 'Every Pokémon' },
  { id: 'gen', label: 'Generation' },
  { id: 'dex', label: 'Regional Pokédex' },
  { id: 'type', label: 'Type' },
];
type OnlyKind = 'any' | 'legendary' | 'battle';
const ONLY_KINDS: { id: OnlyKind; label: string }[] = [
  { id: 'any', label: 'All of them' },
  { id: 'legendary', label: 'Only legendaries and mythicals' },
  { id: 'battle', label: 'Only Megas and battle forms' },
];
const spriteUrl = (s: RosterSpecies) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${s.pokemonId}.png`;

const Toggle: React.FC<{ side: 'team' | 'wild'; state: 'on' | 'off' | 'some'; name: string; onClick: () => void }> = ({ side, state, name, onClick }) => (
  <Button
    variant="action" size="sm" selected={state !== 'off'} className="min-w-24 shrink-0"
    aria-pressed={state === 'on' ? true : state === 'some' ? 'mixed' : false}
    aria-label={`${side === 'team' ? 'Team' : 'Wild'}: ${name}`}
    onClick={onClick}
  >
    {state === 'on' ? <Check size={16} /> : state === 'off' ? <EyeOff size={16} /> : <Minus size={16} />}
    {side === 'team' ? 'Team' : 'Wild'}
    <Typography component="span" className="text-meta text-[var(--text-subtle)]">{state === 'on' ? 'on' : state === 'off' ? 'off' : 'some'}</Typography>
  </Button>
);

const SpeciesIcon: React.FC<{ s: RosterSpecies }> = ({ s }) =>
  s.pokemonId ? <Sprite slot="icon" url={spriteUrl(s)} speciesId={s.pokemonId} name={s.label} /> : <div className="w-10 shrink-0" />;

const CampaignRoster: React.FC = () => {
  const [params] = useSearchParams();
  const campaignId = params.get('campaignId') || '';
  const isNew = params.get('new') === '1';
  const navigate = useNavigate();
  const user = useAuthStore(s => s.user);
  const { data: campaign } = useFirebaseSync<Campaign>('campaigns', campaignId);
  const isDM = !!(user && campaign && campaign.dm_id === user.uid);
  const blacklist = campaign?.blacklist || {};
  const types = useTypeOptions(campaignId || undefined).all;

  const [custom, setCustom] = useState<RosterCustomDoc[]>([]);
  useEffect(() => {
    if (campaignId) getCustomList(campaignId, 'pokemon').then(l => setCustom((l || []) as RosterCustomDoc[])).catch(() => setCustom([]));
  }, [campaignId]);
  const lines = useMemo(() => buildRoster(custom), [custom]);

  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [groupKind, setGroupKind] = useState<GroupKind>('all');
  const [groupValue, setGroupValue] = useState('1');
  const [only, setOnly] = useState<OnlyKind>('any');
  const [busy, setBusy] = useState(false);
  useEffect(() => setShown(PAGE), [query]);

  const visible = useMemo(() => searchRoster(lines, query), [lines, query]);
  const group: RosterGroup = groupKind === 'gen' ? { kind: 'gen', gen: Number(groupValue) || 1 }
    : groupKind === 'dex' ? { kind: 'dex', dex: groupValue } : groupKind === 'type' ? { kind: 'type', type: groupValue } : { kind: 'all' };
  const members = useMemo(() => groupMembers(lines, group, ...(only === 'any' ? [] : [{ kind: only } as RosterGroup])),
    [lines, groupKind, groupValue, only]); // eslint-disable-line react-hooks/exhaustive-deps

  const write = async (ids: string[], change: RosterChange) => {
    if (!campaignId || !isDM) return;
    setBusy(true);
    try { await updateCampaignBans(campaignId, 'pokemon', banWrites(blacklist, ids, change)); }
    catch (err) { console.error('Failed to update the roster', err); }
    finally { setBusy(false); }
  };
  const flip = (ids: string[], side: 'team' | 'wild') => write(ids, { [side]: allowedState(blacklist, ids, side) !== 'on' });

  const pickKind = (k: GroupKind) => {
    setGroupKind(k);
    setGroupValue(k === 'gen' ? '1' : k === 'dex' ? REGIONAL_DEXES[0].id : k === 'type' ? (types[0] || 'normal') : '');
  };

  if (campaign && !isDM) {
    return <div className="max-w-5xl mx-auto px-4 pt-6"><Typography component="p" className="text-body text-[var(--text-subtle)]">Only the campaign's DM can edit its Pokémon.</Typography></div>;
  }

  const finish = () => navigate('/');
  const row = (line: RosterLine) => {
    const ids = line.species.map(s => s.id);
    const expanded = open.has(line.id) || (!!query && line.species.length > 1);
    return (
      <li key={line.id} className="py-1">
        <div className="flex flex-wrap items-center gap-2 min-h-11">
          <Button
            variant="ghost" className="w-11 min-w-11 h-11 p-0 shrink-0" aria-expanded={expanded}
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${line.label}`}
            onClick={() => setOpen(prev => { const next = new Set(prev); if (next.has(line.id)) next.delete(line.id); else next.add(line.id); return next; })}
          >
            {expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
          </Button>
          <SpeciesIcon s={line.species[0]} />
          <div className="min-w-0 flex-1">
            <Typography component="div" className="text-body font-semibold text-[var(--text-core)] truncate">{line.label}</Typography>
            <Typography component="div" className="text-meta tabular-nums text-[var(--text-subtle)]">{ids.length} {ids.length === 1 ? 'species' : 'species and forms'}</Typography>
          </div>
          <div className="flex gap-2 ml-auto max-sm:basis-full max-sm:justify-end">
            <Toggle side="team" name={line.label} state={allowedState(blacklist, ids, 'team')} onClick={() => flip(ids, 'team')} />
            <Toggle side="wild" name={line.label} state={allowedState(blacklist, ids, 'wild')} onClick={() => flip(ids, 'wild')} />
          </div>
        </div>
        {expanded && (
          <ul className="ml-6 sm:ml-12 border-l border-[var(--border-subtle)] pl-2 sm:pl-3">
            {line.species.map(s => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 min-h-11 py-0.5">
                <SpeciesIcon s={s} />
                <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <Typography component="span" className="text-body text-[var(--text-core)] truncate">{s.label}</Typography>
                  {s.battleForm ? <Tag>Battle form</Tag> : s.form && <Tag>Form</Tag>}
                  {(s.legendary || s.mythical) && <Tag>{s.mythical ? 'Mythical' : 'Legendary'}</Tag>}
                  {s.custom && <Tag>Homebrew</Tag>}
                </div>
                <div className="flex gap-2 ml-auto max-sm:basis-full max-sm:justify-end">
                  <Toggle side="team" name={s.label} state={allowedState(blacklist, [s.id], 'team')} onClick={() => flip([s.id], 'team')} />
                  <Toggle side="wild" name={s.label} state={allowedState(blacklist, [s.id], 'wild')} onClick={() => flip([s.id], 'wild')} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-surface)] text-[var(--text-core)] pb-12">
      <div className="max-w-5xl mx-auto px-4 md:px-6 pt-6">
        <PageHeader
          title="Campaign Pokémon"
          description={<>Which Pokémon appear in <strong className="font-semibold text-[var(--text-core)]">{campaign?.name || 'your campaign'}</strong>. Team off: not offered when adding to a trainer. Wild off: not offered as a wild Pokémon. Hidden Pokémon still exist; your pickers have "Show hidden".</>}
          onBack={finish}
        />
        {isNew && (
          <Card variant="well" padding="md" className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Typography component="p" className="text-body text-[var(--text-core)]">New campaign: every Pokémon is on. Hide any you don't want, or skip this; it's always in Campaign Settings.</Typography>
            <div className="flex gap-2 max-sm:w-full">
              <Button variant="action" className="max-sm:flex-1" onClick={finish}>Skip for now</Button>
              <Button variant="primary" className="max-sm:flex-1" onClick={finish}>Done</Button>
            </div>
          </Card>
        )}

        <Card variant="panel" padding="md" className="mb-4 flex flex-col gap-3">
          <Typography component="h2" className="text-section text-[var(--text-core)]">Bulk actions</Typography>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-48">
              <Select aria-label="Bulk group" value={groupKind} onChange={e => pickKind(e.target.value as GroupKind)}>
                {GROUP_KINDS.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
              </Select>
            </div>
            {(groupKind === 'gen' || groupKind === 'dex' || groupKind === 'type') && (
              <div className="flex-1 min-w-40">
                <Select aria-label="Bulk group value" value={groupValue} onChange={e => setGroupValue(e.target.value)}>
                  {groupKind === 'gen' && GENERATIONS.map(g => <option key={g} value={String(g)}>Generation {g}</option>)}
                  {groupKind === 'dex' && REGIONAL_DEXES.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
                  {groupKind === 'type' && types.map(t => <option key={t} value={t}>{displayName(t)}</option>)}
                </Select>
              </div>
            )}
            <div className="flex-1 min-w-48">
              <Select aria-label="Bulk only" value={only} onChange={e => setOnly(e.target.value as OnlyKind)}>
                {ONLY_KINDS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
              </Select>
            </div>
            <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)] min-h-11 flex items-center">{members.length} species and forms</Typography>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="action" disabled={busy || !members.length} onClick={() => write(members, { team: true, wild: true })}>All on</Button>
            <Button variant="action" disabled={busy || !members.length} onClick={() => write(members, { team: false, wild: false })}>All off</Button>
            <Button variant="action" disabled={busy || !members.length} onClick={() => write(members, { team: false })}>Team off</Button>
            <Button variant="action" disabled={busy || !members.length} onClick={() => write(members, { wild: false })}>Wild off</Button>
            <Button variant="action" disabled={busy || !members.length} onClick={() => write(members, { team: true })}>Team on</Button>
            <Button variant="action" disabled={busy || !members.length} onClick={() => write(members, { wild: true })}>Wild on</Button>
          </div>
        </Card>

        <Card variant="panel" padding="md">
          <div className="flex items-center gap-2 mb-2">
            <Search size={18} className="text-[var(--text-subtle)] shrink-0" />
            <Input fullWidth placeholder="Search by name" value={query} onChange={e => setQuery(e.target.value)} slotProps={{ htmlInput: { 'aria-label': 'Search Pokémon' } }} />
          </div>
          <Typography component="p" className="text-meta tabular-nums text-[var(--text-subtle)] mb-2">{visible.length} evolution lines</Typography>
          <ul className="divide-y divide-[var(--border-subtle)]" aria-label="Evolution lines">
            {visible.slice(0, shown).map(row)}
          </ul>
          {shown < visible.length && (
            <Button variant="action" fullWidth className="mt-3" onClick={() => setShown(n => n + PAGE * 2)}>
              Show more ({visible.length - shown} left)
            </Button>
          )}
        </Card>
      </div>
    </div>
  );
};

export default CampaignRoster;
