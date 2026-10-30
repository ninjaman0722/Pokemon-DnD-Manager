// Encounters (DOCS/encounters/DESIGN.md §3-4): the DM's regions → locations → sections, each section a habitat-
// filtered table of species. Route: /dm/encounters?campaignId=…. DM only (firestore.rules); the app never rolls.
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, BookmarkPlus, Copy, Dices, Download, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { areaMapPath, recordAreaSeen, setAreaVisited } from '../firebase/areaMap';
import type { Campaign, Trainer } from '../schema';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { showAlert, showConfirm, showPrompt } from '../store/zustand/useDialogStore';
import {
  createLocation, createRegion, createRegionWithLocations, deleteLocation, deleteRegion, reorder, updateLocation, updateRegion,
} from '../firebase/encounters';
import { type AreaMapDoc, type EncounterArea, encounterDiscoveryWrites, locationSummary, moveInList, newSection, type WildPick, type EncounterCustomDoc, type EncounterLocation, type EncounterRegion, type EncounterSection } from '../utils/encounters';
import { getCustomList, updateCampaign, updateTrainer } from '../firebase/db';
import { useWeatherOptions } from '../hooks/useWeatherOptions';
import { EncounterRunner } from '../components/organisms/encounters/EncounterRunner';
import { SectionEditor } from '../components/organisms/encounters/SectionEditor';
import { ImportRegionDialog } from '../components/organisms/encounters/ImportRegionDialog';
import { importedRegion, loadRegionData } from '../utils/regionImport';
import { RegionTemplatesDialog } from '../components/organisms/encounters/RegionTemplatesDialog';
import { deleteRegionTemplate, saveRegionTemplate, startFromTemplate, templatesPath, type RegionTemplate } from '../firebase/regionTemplates';
import { PageHeader, SectionHeader } from '../components/molecules/PageHeader';
import { BulbapediaCredit } from '../components/molecules/BulbapediaCredit';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';

const byOrder = <T extends { order?: number; name?: string }>(list: T[]) =>
  [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(String(b.name)));

const iconBtn = 'w-11 min-w-11 h-11 p-0 shrink-0';
const newSectionId = () => `s-${Date.now().toString(36)}`;

/** One row of a list: the name (selects it) and the rename / move / delete controls, all 44px. */
const ListRow: React.FC<{
  label: string; meta?: React.ReactNode; selected?: boolean; onSelect?: () => void; selectLabel?: string; first: boolean; last: boolean;
  onRename: () => void; onMove: (dir: -1 | 1) => void; onDelete: () => void; children?: React.ReactNode;
}> = ({ label, meta, selected, onSelect, selectLabel, first, last, onRename, onMove, onDelete, children }) => (
  // With extra actions (sections) the controls get their own line below lg, so a phone row never overflows
  <Card variant="well" padding="sm" className={`flex flex-wrap items-center gap-1 ${selected ? '!border-[var(--color-primary)]' : ''}`}>
    <Button variant="ghost" className={`flex-1 min-w-0 !justify-start text-left px-2 ${children ? 'max-lg:basis-full' : ''}`} onClick={onSelect}
      aria-pressed={onSelect && !selectLabel ? !!selected : undefined} aria-label={selectLabel}>
      <div className="min-w-0 flex flex-col">
        <Typography component="span" className="truncate text-body font-semibold text-[var(--text-core)]">{label}</Typography>
        {meta && <Typography component="span" className="text-meta text-[var(--text-subtle)] truncate">{meta}</Typography>}
      </div>
    </Button>
    <div className={`flex items-center gap-1 ml-auto ${children ? 'max-lg:w-full max-lg:justify-between' : ''}`}>
      {children && <div className="flex items-center gap-1">{children}</div>}
      <div className="flex items-center gap-1">
      <Button variant="ghost" className={iconBtn} aria-label={`Rename ${label}`} onClick={onRename}><Pencil size={16} /></Button>
      <Button variant="ghost" className={iconBtn} aria-label={`Move ${label} up`} disabled={first} onClick={() => onMove(-1)}><ArrowUp size={16} /></Button>
      <Button variant="ghost" className={iconBtn} aria-label={`Move ${label} down`} disabled={last} onClick={() => onMove(1)}><ArrowDown size={16} /></Button>
      <Button variant="ghost" className={`${iconBtn} hover:!text-[var(--color-danger)]`} aria-label={`Delete ${label}`} onClick={onDelete}><Trash2 size={16} /></Button>
      </div>
    </div>
  </Card>
);

const askName = async (title: string, current = '') => {
  const v = await showPrompt(title, current || 'Name');
  const name = (v ?? '').trim();
  return name || null;
};

const Encounters: React.FC = () => {
  const [params] = useSearchParams();
  const campaignId = params.get('campaignId') || '';
  const user = useAuthStore(s => s.user);
  const { data: campaign, loading } = useFirebaseSync<Campaign>('campaigns', campaignId);
  const isDM = !!(user && campaign && campaign.dm_id === user.uid);
  const base = `campaigns/${campaignId || '___none___'}/regions`;
  const { data: regionDocs } = useFirebaseCollection<EncounterRegion>(isDM ? base : `${base}/___skip___/locations`);
  const regions = useMemo(() => (isDM ? byOrder(regionDocs) : []), [regionDocs, isDM]);
  const [regionId, setRegionId] = useState('');
  const region = regions.find(r => r.id === regionId) || regions[0];
  const { data: locationDocs } = useFirebaseCollection<EncounterLocation>(region ? `${base}/${region.id}/locations` : `${base}/___skip___/locations`);
  const locations = useMemo(() => (region ? byOrder(locationDocs) : []), [locationDocs, region]);
  const [locationId, setLocationId] = useState('');
  const location = locations.find(l => l.id === locationId) || locations[0];
  const sections = location?.sections || [];
  const [editing, setEditing] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const navigate = useNavigate();
  const { data: trainers } = useFirebaseCollection<Trainer>('trainers', undefined, { field: 'campaign_id', operator: '==', value: campaignId || '___none___' });
  // Start battle: the party has now seen it (as battles record it), then Battle Setup with the wild opponent added
  const startBattle = async (pick: WildPick) => {
    const area = location && region ? areaOf(location) : undefined;
    // The player area map: this location is now visited and the species seen there (phase 7)
    if (area) await recordAreaSeen(campaignId, area, pick.speciesId).catch(err => console.error('Failed to record the area', err));
    if (area) pick = { ...pick, area };
    for (const { id, update } of encounterDiscoveryWrites(trainers as any[], pick.speciesId)) {
      await updateTrainer(id, update as any).catch(err => console.error('Failed to record the discovery', err));
    }
    navigate(`/dm/setup/${campaignId}`, { state: { wildOpponent: pick } });
  };
  const { data: areaDocs } = useFirebaseCollection<AreaMapDoc>(isDM ? areaMapPath(campaignId) : `${base}/___skip___/locations`);
  const visited = (id: string) => !!areaDocs.find(a => a.id === id)?.visited;
  const areaOf = (l: EncounterLocation): EncounterArea => ({ regionId: region!.id, regionName: region!.name, locationId: l.id, locationName: l.name, order: l.order });
  const [customDocs, setCustomDocs] = useState<EncounterCustomDoc[]>([]);
  useEffect(() => {
    if (campaignId) getCustomList(campaignId, 'pokemon').then(l => setCustomDocs((l || []) as EncounterCustomDoc[])).catch(() => setCustomDocs([]));
  }, [campaignId]);

  const weatherOptions = useWeatherOptions(campaignId);
  const fail = (what: string) => (err: unknown) => { console.error(what, err); showAlert(`Couldn’t ${what}. ${(err as Error)?.message || ''}`, 'Encounters'); };

  // Regions
  const addRegion = async () => {
    const name = await askName('New region'); if (!name) return;
    const id = await createRegion(campaignId, name, regions.length).catch(fail('create the region'));
    if (id) setRegionId(id);
  };
  const [importing, setImporting] = useState(false);
  const importRegion = async (game: string) => {
    const r = importedRegion(await loadRegionData(game), campaign as Record<string, unknown> | null);
    const id = await createRegionWithLocations(campaignId, r.name, regions.length, r.locations, { source: { game } }).catch(fail('import the region'));
    if (id) { setRegionId(id); setLocationId(''); }
  };
  // Templates: the DM's own, under their account
  const { data: templates } = useFirebaseCollection<RegionTemplate>(isDM && user ? templatesPath(user.uid) : `${base}/___skip___/locations`);
  const [pickingTemplate, setPickingTemplate] = useState(false);
  const saveTemplate = async (r: EncounterRegion) => {
    if (!user) return;
    const name = await askName(`Save ${r.name} as template`, r.name); if (!name) return;
    const id = await saveRegionTemplate(user.uid, campaignId, r.id, name).catch(fail('save the template'));
    if (id) showAlert(`Saved “${name}” as a template. Use “Start from template” in any of your campaigns.`, 'Template saved');
  };
  const copyTemplate = async (t: RegionTemplate) => {
    const id = await startFromTemplate(campaignId, t, regions.length).catch(fail('copy the template'));
    if (id) { setRegionId(id); setLocationId(''); }
  };
  const removeTemplate = async (t: RegionTemplate) => {
    if (!user || !await showConfirm(`Delete template “${t.name}”? Regions already copied from it stay.`, { title: 'Delete template', isDangerous: true })) return;
    await deleteRegionTemplate(user.uid, t.id).catch(fail('delete the template'));
  };
  const removeRegion = async (r: EncounterRegion) => {
    const locs = r.id === region?.id ? locations : null;
    const nSections = (locs || []).reduce((n, l) => n + (l.sections?.length || 0), 0);
    const what = locs ? `${locs.length} location${locs.length === 1 ? '' : 's'} (${nSections} section${nSections === 1 ? '' : 's'})` : 'all its locations and sections';
    if (!await showConfirm(`Delete region “${r.name}” and ${what}?`, { title: 'Delete region', isDangerous: true })) return;
    await deleteRegion(campaignId, r.id).catch(fail('delete the region'));
  };
  // Locations
  const addLocation = async () => {
    if (!region) return;
    const name = await askName('New location'); if (!name) return;
    const id = await createLocation(campaignId, region.id, name, locations.length).catch(fail('create the location'));
    if (id) setLocationId(id);
  };
  const removeLocation = async (l: EncounterLocation) => {
    if (!region || !await showConfirm(`Delete location “${l.name}” and its ${locationSummary(l)}?`, { title: 'Delete location', isDangerous: true })) return;
    await deleteLocation(campaignId, region.id, l.id).catch(fail('delete the location'));
  };
  // Sections live in the location doc
  const writeSections = (next: EncounterSection[]) =>
    region && location ? updateLocation(campaignId, region.id, location.id, { sections: next }).catch(fail('save the sections')) : Promise.resolve();
  const addSection = async () => {
    if (!location) return;
    const name = await askName('New section'); if (!name) return;
    const id = newSectionId();
    await writeSections([...sections, newSection(id, name, campaign as Record<string, unknown> | null)]);
    setEditing(id);
  };
  const removeSection = async (s: EncounterSection) => {
    const n = s.entries?.length || 0;
    if (!await showConfirm(`Delete section “${s.name}” and its ${n} Pokémon entr${n === 1 ? 'y' : 'ies'}?`, { title: 'Delete section', isDangerous: true })) return;
    await writeSections(sections.filter(x => x.id !== s.id));
  };

  if (!campaignId) return <main className="max-w-6xl mx-auto p-4"><Typography component="p">No campaign selected.</Typography></main>;
  if (!loading && !isDM) {
    return <main className="max-w-6xl mx-auto p-4"><Typography component="p" className="text-body text-[var(--text-subtle)]">Only this campaign’s DM can see its encounters.</Typography></main>;
  }

  const editingSection = sections.find(s => s.id === editing);
  const runningSection = sections.find(s => s.id === running);

  return (
    <main className="max-w-6xl mx-auto px-4 md:px-6 pt-6 pb-12 flex flex-col gap-4">
      <PageHeader title="Encounters" description={`${campaign?.name || ''}: regions, locations and the sections the table rolls on.`} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card variant="panel" padding="md" className="min-w-0">
          <SectionHeader title="Regions" count={regions.length} divider
            actions={<div className="flex flex-wrap gap-2 justify-end">
              <Button variant="action" size="sm" onClick={() => setImporting(true)}><Download size={16} /> Import region</Button>
              <Button variant="action" size="sm" onClick={() => setPickingTemplate(true)}><Copy size={16} /> Start from template</Button>
              <Button variant="action" size="sm" onClick={addRegion}><Plus size={16} /> Region</Button>
            </div>} />
          <div className="flex flex-col gap-2">
            {regions.map((r, i) => (
              <ListRow key={r.id} label={r.name} selected={r.id === region?.id} onSelect={() => { setRegionId(r.id); setLocationId(''); }}
                first={i === 0} last={i === regions.length - 1}
                onRename={async () => { const n = await askName(`Rename ${r.name}`, r.name); if (n) updateRegion(campaignId, r.id, { name: n }).catch(fail('rename the region')); }}
                onMove={(dir) => reorder(campaignId, moveInList(regions, i, dir).map(x => x.id)).catch(fail('reorder the regions'))}
                onDelete={() => removeRegion(r)}>
                <Button variant="ghost" className={iconBtn} aria-label={`Save ${r.name} as template`} title="Save as template" onClick={() => saveTemplate(r)}><BookmarkPlus size={16} /></Button>
              </ListRow>
            ))}
            {!regions.length && <Card variant="dashed" padding="md"><Typography component="p" className="text-body text-[var(--text-subtle)]">No regions yet. Add one (“Kanto”, or your own).</Typography></Card>}
          </div>
        </Card>

        <Card variant="panel" padding="md" className="min-w-0">
          <SectionHeader title={region ? `Locations in ${region.name}` : 'Locations'} count={locations.length} divider
            actions={<Button variant="action" size="sm" onClick={addLocation} disabled={!region}><Plus size={16} /> Location</Button>} />
          <div className="flex flex-col gap-2">
            {locations.map((l, i) => (
              <ListRow key={l.id} label={l.name} meta={`${l.sections?.length || 0} sections · ${(l.sections || []).reduce((n, x) => n + (x.entries?.length || 0), 0)} Pokémon${visited(l.id) ? ' · Visited' : ''}`} selected={l.id === location?.id} onSelect={() => setLocationId(l.id)}
                first={i === 0} last={i === locations.length - 1}
                onRename={async () => { const n = await askName(`Rename ${l.name}`, l.name); if (n && region) updateLocation(campaignId, region.id, l.id, { name: n }).catch(fail('rename the location')); }}
                onMove={(dir) => region && reorder(campaignId, moveInList(locations, i, dir).map(x => x.id), region.id).catch(fail('reorder the locations'))}
                onDelete={() => removeLocation(l)}>
                <Button variant="ghost" className={iconBtn} selected={visited(l.id)} aria-pressed={visited(l.id)}
                  aria-label={`${l.name} visited by the party`} title={visited(l.id) ? 'Visited: players with the area map see it' : 'Mark visited (players with the area map see it)'}
                  onClick={() => region && setAreaVisited(campaignId, areaOf(l), !visited(l.id)).catch(fail('mark the location'))}><MapPin size={16} /></Button>
              </ListRow>
            ))}
            {region && !locations.length && <Card variant="dashed" padding="md"><Typography component="p" className="text-body text-[var(--text-subtle)]">No locations yet: routes, towns, caves…</Typography></Card>}
          </div>
        </Card>

        <Card variant="panel" padding="md" className="min-w-0 lg:col-span-2">
          <SectionHeader title={location ? `Sections of ${location.name}` : 'Sections'} count={sections.length} divider
            actions={<Button variant="action" size="sm" onClick={addSection} disabled={!location}><Plus size={16} /> Section</Button>} />
          <div className="flex flex-col gap-2">
            {sections.map((s, i) => (
              <ListRow key={s.id} label={s.name}
                meta={<>{s.entries?.length || 0} Pokémon · {s.levels?.mode === 'relative' ? `party level ${s.levels.min >= 0 ? '+' : ''}${s.levels.min} to ${s.levels.max >= 0 ? '+' : ''}${s.levels.max}` : `Lv ${s.levels?.min}–${s.levels?.max}`}</>}
                first={i === 0} last={i === sections.length - 1}
                onRename={async () => { const n = await askName(`Rename ${s.name}`, s.name); if (n) writeSections(sections.map(x => (x.id === s.id ? { ...x, name: n } : x))); }}
                onMove={(dir) => writeSections(moveInList(sections, i, dir))}
                onDelete={() => removeSection(s)}
                onSelect={() => setEditing(s.id)} selectLabel={`Edit ${s.name}`}
              >
                <Button variant="action" size="sm" aria-label={`Encounter in ${s.name}`} onClick={() => setRunning(s.id)} disabled={!s.entries?.length}><Dices size={16} /> Encounter</Button>
              </ListRow>
            ))}
            {location && !sections.length && <Card variant="dashed" padding="md"><Typography component="p" className="text-body text-[var(--text-subtle)]">No sections yet: tall grass, the pond, B2F…</Typography></Card>}
          </div>
        </Card>
      </div>

      <BulbapediaCredit className="mt-4" />

      {editingSection && (
        <SectionEditor key={editingSection.id} section={editingSection} campaign={campaign as Record<string, unknown> | null} customDocs={customDocs} weatherOptions={weatherOptions}
          onSave={(next) => writeSections(sections.map(x => (x.id === next.id ? next : x)))} onClose={() => setEditing(null)} />
      )}
      {pickingTemplate && <RegionTemplatesDialog templates={templates} onStart={copyTemplate} onDelete={removeTemplate} onClose={() => setPickingTemplate(false)} />}
      {importing && <ImportRegionDialog campaign={campaign as Record<string, unknown> | null} onImport={importRegion} onClose={() => setImporting(false)} />}
      {runningSection && (
        <EncounterRunner key={runningSection.id} section={runningSection} campaign={campaign as Record<string, unknown> | null} customDocs={customDocs} weatherOptions={weatherOptions}
          onConditionsChange={c => updateCampaign(campaignId, { encounter_conditions: c } as any).catch(fail('remember the conditions'))}
          onStart={startBattle} onClose={() => setRunning(null)} />
      )}
    </main>
  );
};

export default Encounters;
