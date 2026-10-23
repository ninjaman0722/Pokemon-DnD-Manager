// The names -> ids migration (IDS_PLAN phase 3): a legacy campaign as the old code wrote it goes through the
// migration, then through a battle on the production chain, and must behave exactly as it did before.
import { describe, it, expect, afterEach } from 'vitest';
import { migrateCampaignIds, DATA_VERSION, type CampaignSnapshot, type MigrationIO, type WriteOp } from '../idsMigration';
import { openCampaign, instance, runBattle, type Campaign, type HomebrewKind } from '../../../engine/__tests__/helpers/homebrewE2E';

const tick = (amount: string) => ({ event: { id: 'on_turn_end' }, conditions: [], actions: [{ id: 'deal_damage', parameters: { target: 'self', damage_type: 'Flat HP', amount } }] });
// The old saveCustom: doc id and `id` = the name lowercased with spaces as '-'
const legacy = (data: Record<string, any>) => ({ ...data, id: String(data.name).toLowerCase().replace(/\s+/g, '-') });

const CAMPAIGN = 'camp1';
function legacyStore() {
  const store = new Map<string, Record<string, any>>();
  const put = (path: string[], data: Record<string, any>) => store.set(path.join('/'), data);
  put(['campaigns', CAMPAIGN], { id: CAMPAIGN, name: 'Legacy', dm_id: 'dm' });
  const custom: Record<string, Record<string, any>[]> = {
    items: [
      legacy({ name: 'Thorn Orb', category: 'held', triggers: [tick('10')] }),
      // a rename under the old code: the old doc stayed (and Pokémon still pointed at it), the new name forked
      legacy({ name: 'Fire Orb', category: 'held', triggers: [tick('5')] }),
      legacy({ name: 'Blaze Orb', category: 'held', triggers: [tick('8')] }),
    ],
    conditions: [legacy({ name: 'Deep Bleed', triggers: [tick('12')] })],
    abilities: [legacy({ name: 'Cursed Touch', description: '', triggers: [{
      event: { id: 'on_turn_end' }, conditions: [{ id: 'check_status', parameters: { target: 'self', operator: 'No Status' } }],
      actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Deep Bleed' } }],
    }] })],
    // an override of official Rain, keyed by its name like every legacy doc
    environments: [legacy({ name: 'Rain', type: 'weather', triggers: [tick('6')] })],
    moves: [legacy({ name: 'Gale Slash', type: 'Flying', category: 'physical', power: 80, accuracy: 100, pp: 10, flags: ['protect'], triggers: [] })],
  };
  for (const [kind, docs] of Object.entries(custom)) for (const d of docs) put(['campaigns', CAMPAIGN, `custom_${kind}`, d.id], d);
  put(['trainers', 't1'], { id: 't1', name: 'Red', campaign_id: CAMPAIGN, inventory: { 'thorn-orb': { id: 'thorn-orb', name: 'Thorn Orb', quantity: 2 } }, active_perks: [] });
  put(['pokemon_instances', 'a'], instance('a', 't1', { campaign_id: CAMPAIGN, types: ['water'], held_item_id: 'thorn-orb', ability_id: 'Cursed Touch', moveset: ['Gale Slash'] }));
  put(['pokemon_instances', 'b'], instance('b', 'wild', { campaign_id: CAMPAIGN, held_item_id: 'fire-orb' }));
  put(['sessions', CAMPAIGN], { campaign_id: CAMPAIGN, dm_id: 'dm', field_effects: { weather: 'Rain' } });
  return store;
}

/** The Firestore the migration sees: reads the store, applies batches; `failOn` = the commit number that crashes. */
function memoryIO(store: Map<string, Record<string, any>>, opts: { failOn?: number; ids?: () => string } = {}): MigrationIO & { commits: number } {
  let n = 0;
  const io = {
    commits: 0,
    async read(): Promise<CampaignSnapshot> {
      const custom: CampaignSnapshot['custom'] = {};
      for (const [path, data] of store) {
        const [c, id, sub, docId] = path.split('/');
        if (c === 'campaigns' && id === CAMPAIGN && sub?.startsWith('custom_')) (custom[sub.slice(7) as keyof typeof custom] ??= []).push({ docId, data: structuredClone(data) });
      }
      const all = (prefix: string) => [...store].filter(([p]) => p.startsWith(prefix)).map(([, d]) => structuredClone(d));
      return {
        campaignId: CAMPAIGN, campaign: structuredClone(store.get(`campaigns/${CAMPAIGN}`)!), custom,
        trainers: all('trainers/'), pokemon: all('pokemon_instances/'), session: structuredClone(store.get(`sessions/${CAMPAIGN}`)) ?? null,
      };
    },
    async commit(ops: WriteOp[]) {
      io.commits++;
      if (io.commits === opts.failOn) throw new Error('network lost');
      for (const op of ops) {
        const key = op.path.join('/');
        if (op.op === 'delete') store.delete(key);
        else if (op.op === 'set') store.set(key, structuredClone(op.data));
        else {
          const next = { ...store.get(key), ...structuredClone(op.data) };
          for (const [k, v] of Object.entries(next)) if (v === null) delete next[k];
          store.set(key, next);
        }
      }
    },
    newId: opts.ids ?? (() => `AutoID${++n}`),
  };
  return io;
}

/** The campaign as the battle page loads it from a store: custom docs -> sync, instances, session weather. */
function battleFrom(store: Map<string, Record<string, any>>) {
  const docs: Partial<Record<HomebrewKind, Record<string, any>[]>> = {};
  for (const [path, data] of store) {
    const [, , sub] = path.split('/');
    if (path.startsWith(`campaigns/${CAMPAIGN}/custom_`)) (docs[sub.slice(7) as HomebrewKind] ??= []).push(data);
  }
  const campaign = openCampaign(docs);
  const session = store.get(`sessions/${CAMPAIGN}`)!;
  const mons = ['a', 'b'].map(id => store.get(`pokemon_instances/${id}`)!);
  const res = runBattle(campaign, {
    player: [mons[0]], opponent: [mons[1]], field_effects: session.field_effects,
    actions: { a: mons[0].moveset[0] },
  });
  return { campaign, res };
}

let open: Campaign[] = [];
afterEach(() => { open.forEach(c => c.close()); open = []; });
const fight = (store: Map<string, Record<string, any>>) => {
  const { campaign, res } = battleFrom(store);
  open.push(campaign);
  return res;
};
// What the table sees after one turn: HP, statuses (by their label), and the log length
const outcome = (res: ReturnType<typeof runBattle>, label: (status: string) => string) =>
  ['a', 'b'].map(id => ({ hp: res.hp(id), statuses: (res.after(id)?.status_conditions || []).map((s: any) => label(s.type)) }));

describe('names -> ids migration (IDS_PLAN phase 3)', () => {
  it('a legacy campaign migrates to ids and battles exactly as before', async () => {
    const store = legacyStore();
    const before = fight(store);
    open.forEach(c => c.close()); open = [];

    const summary = await migrateCampaignIds(memoryIO(store));
    expect(summary).toMatchObject({ alreadyCurrent: false, renamedDocs: 6, unresolved: [], skipped: [] });

    // ids: homebrew docs are 'hb-…' (both halves of the fork), the Rain override keeps the official id
    const docIds = [...store.keys()].filter(k => k.includes('/custom_')).map(k => k.split('/').slice(2).join('/')).sort();
    expect(docIds).toEqual(['custom_abilities/hb-autoid5', 'custom_conditions/hb-autoid6', 'custom_environments/rain',
      'custom_items/hb-autoid1', 'custom_items/hb-autoid2', 'custom_items/hb-autoid3', 'custom_moves/hb-autoid4']);
    const a = store.get('pokemon_instances/a')!;
    expect(a).toMatchObject({ held_item_id: 'hb-autoid1', ability_id: 'hb-autoid5', moveset: ['hb-autoid4'] });
    expect(store.get('pokemon_instances/b')!.held_item_id).toBe('hb-autoid2'); // the old half of the fork
    expect(store.get(`campaigns/${CAMPAIGN}/custom_abilities/hb-autoid5`)!.triggers[0].actions[0].parameters.status_name).toBe('hb-autoid6');
    expect(store.get('trainers/t1')!.inventory).toEqual({ 'hb-autoid1': { id: 'hb-autoid1', name: 'Thorn Orb', quantity: 2 } });
    // a reference to the Rain override keeps its stored spelling (the official id is 'rain'; the weather picker lists 'Rain')
    expect(store.get(`sessions/${CAMPAIGN}`)!.field_effects.weather).toBe('Rain');
    expect(store.get(`campaigns/${CAMPAIGN}`)).toMatchObject({ data_version: DATA_VERSION });
    expect(store.get(`campaigns/${CAMPAIGN}`)!.migration_ids).toBeUndefined();

    const after = fight(store);
    const names: Record<string, string> = { 'hb-autoid6': 'Deep Bleed' };
    expect(outcome(after, s => names[s] ?? s)).toEqual(outcome(before, s => s));
    // and the numbers are the expected ones: a takes Thorn Orb 10 + Rain 6, then the status lands; b Fire Orb 5 + Rain 6 + Gale Slash 37
    expect(before.hp('a')).toBe(200 - 10 - 6);
    expect(outcome(before, s => s)[0].statuses).toEqual(['Deep Bleed']);
    expect(before.hp('b')).toBe(200 - 37 - 5 - 6);
  });

  it('is idempotent: a second run changes nothing, and so does a forced re-run of every rewrite', async () => {
    const store = legacyStore();
    await migrateCampaignIds(memoryIO(store));
    const once = JSON.stringify([...store].sort());
    expect(await migrateCampaignIds(memoryIO(store))).toMatchObject({ alreadyCurrent: true });
    expect(JSON.stringify([...store].sort())).toBe(once);
    // as if the version write had been lost: every id maps to itself, no new docs, nothing deleted
    store.set(`campaigns/${CAMPAIGN}`, { ...store.get(`campaigns/${CAMPAIGN}`), data_version: 1 });
    const rerun = await migrateCampaignIds(memoryIO(store, { ids: () => { throw new Error('no new ids on a re-run'); } }));
    expect(rerun).toMatchObject({ renamedDocs: 0, unresolved: [] });
    expect(JSON.stringify([...store].sort())).toBe(once);
  });

  it.each([2, 3, 4])('survives a crash at commit %i: re-running finishes with the same ids as an uninterrupted run', async (failOn) => {
    const clean = legacyStore();
    await migrateCampaignIds(memoryIO(clean));

    const store = legacyStore();
    await expect(migrateCampaignIds(memoryIO(store, { failOn }))).rejects.toThrow('network lost');
    expect(store.get(`campaigns/${CAMPAIGN}`)!.data_version).toBeUndefined(); // not marked done
    expect(store.get(`campaigns/${CAMPAIGN}`)!.migration_ids).toBeDefined(); // the id map was saved first
    // the retry may not invent new ids: the saved map gives every legacy doc the id it got before the crash
    await migrateCampaignIds(memoryIO(store, { ids: () => { throw new Error('no new ids on a retry'); } }));
    expect(JSON.stringify([...store].sort())).toBe(JSON.stringify([...clean].sort()));
  });

  it('reports references it cannot resolve and Pokémon the DM may not write, and leaves them as they were', async () => {
    const store = legacyStore();
    store.set('pokemon_instances/c', instance('c', 'gone-trainer', { campaign_id: CAMPAIGN, ability_id: 'Cursed Touch' }));
    store.set(`campaigns/${CAMPAIGN}/custom_abilities/typo`, legacy({ name: 'Typo', triggers: [{ event: { id: 'on_turn_end' }, conditions: [],
      actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Deep Bleeed' } }] }] }));
    const summary = await migrateCampaignIds(memoryIO(store));
    expect(summary.unresolved).toEqual(['conditions: Deep Bleeed (abilities Typo)']);
    expect(summary.skipped).toEqual(['c (owner gone-trainer is not in this campaign)']);
    expect(store.get('pokemon_instances/c')!.ability_id).toBe('Cursed Touch');
  });
});
