// The names -> ids migration (IDS_PLAN phase 3): a legacy campaign as the old code wrote it goes through the
// migration, then through a battle on the production chain, and must behave exactly as it did before.
import { describe, it, expect, afterEach } from 'vitest';
import { migrateCampaignData, DATA_VERSION, type CampaignSnapshot, type MigrationIO, type WriteOp } from '../idsMigration';
import { speciesIdOf } from '../../../engine/pokedex';
import { openCampaign, instance, runBattle, officialMove, type Campaign, type HomebrewKind } from '../../../engine/__tests__/helpers/homebrewE2E';

const tick = (amount: string) => ({ event: { id: 'on_turn_end' }, conditions: [], actions: [{ id: 'deal_damage', parameters: { target: 'self', damage_type: 'Flat HP', amount } }] });
// The old saveCustom: doc id and `id` = the name lowercased with spaces as '-'
const legacy = (data: Record<string, any>) => ({ ...data, id: String(data.name).toLowerCase().replace(/\s+/g, '-') });

const CAMPAIGN = 'camp1';
function legacyStore() {
  const store = new Map<string, Record<string, any>>();
  const put = (path: string[], data: Record<string, any>) => store.set(path.join('/'), data);
  // campaign policy keyed by the slugged name (version 4 keys homebrew by id; official slugs already are ids)
  put(['campaigns', CAMPAIGN], { id: CAMPAIGN, name: 'Legacy', dm_id: 'dm',
    blacklist: { 'gale-slash': { teamBlocked: true, wildBlocked: false }, thunderbolt: { teamBlocked: true, wildBlocked: true } },
    itemEconomics: { 'thorn-orb': { cost: 500, availability: 'purchasable' } }, moveRestraints: { 'gale-slash': { restricted: true, specialTraining: false } } });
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
  // the old fetchPokemonData stored PokéAPI's number as species_id (version 3 rewrites it)
  put(['pokemon_instances', 'a'], instance('a', 't1', { campaign_id: CAMPAIGN, species_id: '25', name: 'pikachu', types: ['water'], held_item_id: 'thorn-orb', ability_id: 'Cursed Touch', moveset: ['Gale Slash'] }));
  put(['pokemon_instances', 'b'], instance('b', 'wild', { campaign_id: CAMPAIGN, species_id: '26', name: 'raichu', held_item_id: 'fire-orb' }));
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

    const summary = await migrateCampaignData(memoryIO(store));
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
    // version 3 ran after version 2: dex numbers are species ids, the number stays as a label
    expect(a).toMatchObject({ species_id: 'pikachu', dex_number: 25 });
    // version 4: policy keys are ids; version 5: the blacklist is one map per kind
    expect(store.get(`campaigns/${CAMPAIGN}`)!.blacklist).toEqual({
      moves: { 'hb-autoid4': { teamBlocked: true, wildBlocked: false }, thunderbolt: { teamBlocked: true, wildBlocked: true } } });
    expect(store.get(`campaigns/${CAMPAIGN}`)).toMatchObject({
      itemEconomics: { 'hb-autoid1': { cost: 500, availability: 'purchasable' } }, moveRestraints: { 'hb-autoid4': { restricted: true, specialTraining: false } } });
    expect(summary.speciesRewritten).toBe(2);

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
    await migrateCampaignData(memoryIO(store));
    const once = JSON.stringify([...store].sort());
    expect(await migrateCampaignData(memoryIO(store))).toMatchObject({ alreadyCurrent: true });
    expect(JSON.stringify([...store].sort())).toBe(once);
    // as if the version write had been lost: every id maps to itself, no new docs, nothing deleted
    store.set(`campaigns/${CAMPAIGN}`, { ...store.get(`campaigns/${CAMPAIGN}`), data_version: 1 });
    const rerun = await migrateCampaignData(memoryIO(store, { ids: () => { throw new Error('no new ids on a re-run'); } }));
    expect(rerun).toMatchObject({ renamedDocs: 0, unresolved: [] });
    expect(JSON.stringify([...store].sort())).toBe(once);
  });

  // commits: 1 id map, 2 new docs + references, 3 legacy deletes, 4 version 2, 5 species ids, 6 version 3, 7 policy keys + version 4
  it.each([2, 3, 4, 5, 6, 7])('survives a crash at commit %i: re-running finishes with the same ids as an uninterrupted run', async (failOn) => {
    const clean = legacyStore();
    await migrateCampaignData(memoryIO(clean));

    const store = legacyStore();
    await expect(migrateCampaignData(memoryIO(store, { failOn }))).rejects.toThrow('network lost');
    // not marked done: still version 1 before the version-2 bump, version 2 before the version-3 bump
    expect(store.get(`campaigns/${CAMPAIGN}`)!.data_version).toBe(failOn <= 4 ? undefined : failOn <= 6 ? 2 : 3);
    if (failOn <= 4) expect(store.get(`campaigns/${CAMPAIGN}`)!.migration_ids).toBeDefined(); // the id map was saved first
    // the retry may not invent new ids: the saved map gives every legacy doc the id it got before the crash
    await migrateCampaignData(memoryIO(store, { ids: () => { throw new Error('no new ids on a retry'); } }));
    expect(JSON.stringify([...store].sort())).toBe(JSON.stringify([...clean].sort()));
  });

  it('reports references it cannot resolve and Pokémon the DM may not write, and leaves them as they were', async () => {
    const store = legacyStore();
    store.set('pokemon_instances/c', instance('c', 'gone-trainer', { campaign_id: CAMPAIGN, ability_id: 'Cursed Touch' }));
    store.set(`campaigns/${CAMPAIGN}/custom_abilities/typo`, legacy({ name: 'Typo', triggers: [{ event: { id: 'on_turn_end' }, conditions: [],
      actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Deep Bleeed' } }] }] }));
    const summary = await migrateCampaignData(memoryIO(store));
    // c keeps its legacy homebrew name (version 2 could not write it); later versions find the entry by name, and c
    // is listed as not updated
    expect(summary.unresolved).toEqual(['conditions: Deep Bleeed (abilities Typo)']);
    expect(summary.skipped).toEqual(['c (owner gone-trainer is not in this campaign)']);
    expect(store.get('pokemon_instances/c')!.ability_id).toBe('Cursed Touch');
  });
});

// Version 3 (IDS_PLAN phase 5): a campaign already on ids, whose Pokémon still store PokéAPI's number as species_id
function dexStore() {
  const store = new Map<string, Record<string, any>>();
  const put = (path: string[], data: Record<string, any>) => store.set(path.join('/'), data);
  put(['campaigns', CAMPAIGN], { id: CAMPAIGN, name: 'Dex', dm_id: 'dm', data_version: 2 });
  put(['trainers', 't1'], { id: 't1', name: 'Red', campaign_id: CAMPAIGN, inventory: {} });
  const mon = (id: string, extra: Record<string, any>) => put(['pokemon_instances', id], instance(id, 't1', { campaign_id: CAMPAIGN, ...extra }));
  mon('charmeleon', { species_id: '5', name: 'charmeleon', types: ['fire'] });
  // an Alolan Raichu saved by its form's own number, and one saved by the base number whose name shows the form
  mon('alola1', { species_id: '10100', name: 'raichu-alola', types: ['electric', 'psychic'] });
  mon('alola2', { species_id: '26', name: 'raichu-alola', types: ['electric', 'psychic'] });
  // only the stored types show the form (one form of Raichu is Electric/Psychic)
  mon('alola3', { species_id: '26', name: 'Sparky', types: ['electric', 'psychic'] });
  mon('raichu', { species_id: '26', name: 'raichu', types: ['electric'] });
  // a Charizard that Mega Evolved last battle: the battle state holds the form and the base it reverts to
  mon('zard', { species_id: '6', name: 'charizard', types: ['fire', 'flying'],
    battle_state: { species_id: 'charizard-mega-x', types: ['fire', 'dragon'], form_base: { species_id: '6', types: ['fire', 'flying'] } } });
  mon('homebrew', { species_id: 'hb-abc', name: 'Sparkmon' });
  mon('broken', { species_id: '99999', name: 'glitch' });
  put(['campaigns', CAMPAIGN, 'custom_pokemon', 'hb-abc'], { id: 'hb-abc', name: 'Sparkmon', pre_evolution: '4',
    evolutions: [{ target_species: 'Charmeleon', conditions: [] }], transformations: [{ kind: 'mega', into: 'Charizard-Mega-X', item: 'charizardite-x' }] });
  put(['campaigns', CAMPAIGN, 'custom_abilities', 'hb-ab'], { id: 'hb-ab', name: 'Mouse Sense', triggers: [{ event: { id: 'on_turn_end' },
    conditions: [{ id: 'check_species', parameters: { target: 'self', operator: 'Equal To', species_id: 'Pikachu' } }], actions: [] }] });
  put(['sessions', CAMPAIGN], { campaign_id: CAMPAIGN, dm_id: 'dm', customOpponents: [{ id: 'wild1', species_id: '25', name: 'pikachu', types: ['electric'] }] });
  return store;
}

describe('dex numbers -> species ids migration (data_version 3, IDS_PLAN phase 5)', () => {
  const mon = (store: Map<string, Record<string, any>>, id: string) => store.get(`pokemon_instances/${id}`)!;

  it('rewrites dex numbers to species ids, picks the form the stored Pokémon shows, and keeps the number as a label', async () => {
    const store = dexStore();
    const summary = await migrateCampaignData(memoryIO(store));
    expect(mon(store, 'charmeleon')).toMatchObject({ species_id: 'charmeleon', dex_number: 5 });
    for (const id of ['alola1', 'alola2', 'alola3']) expect(mon(store, id)).toMatchObject({ species_id: 'raichu-alola', dex_number: 26 });
    expect(mon(store, 'raichu')).toMatchObject({ species_id: 'raichu', dex_number: 26 });
    expect(mon(store, 'zard').species_id).toBe('charizard');
    expect(mon(store, 'zard').battle_state).toMatchObject({ species_id: 'charizard-mega-x', form_base: { species_id: 'charizard' } });
    expect(mon(store, 'zard').battle_state.dex_number).toBeUndefined();
    expect(mon(store, 'homebrew').species_id).toBe('hb-abc');
    const hb = store.get(`campaigns/${CAMPAIGN}/custom_pokemon/hb-abc`)!;
    expect(hb).toMatchObject({ pre_evolution: 'charmander', evolutions: [{ target_species: 'charmeleon' }], transformations: [{ into: 'charizard-mega-x' }] });
    expect(store.get(`campaigns/${CAMPAIGN}/custom_abilities/hb-ab`)!.triggers[0].conditions[0].parameters.species_id).toBe('pikachu');
    expect(store.get(`sessions/${CAMPAIGN}`)!.customOpponents[0]).toMatchObject({ species_id: 'pikachu', dex_number: 25 });
    // the engine reads the species from the id now (PS data: Pikachu's weight, Raichu-Alola's species)
    expect(speciesIdOf(mon(store, 'alola2'))).toBe('raichualola');
    expect(summary).toMatchObject({ alreadyCurrent: false, renamedDocs: 0, speciesRewritten: 7, skipped: [] });
    expect(summary.unresolved).toEqual(['species: 99999 (Pokémon glitch)']);
    expect(mon(store, 'broken').species_id).toBe('99999');
    expect(store.get(`campaigns/${CAMPAIGN}`)!.data_version).toBe(DATA_VERSION);
  });

  it('is idempotent and survives a crash before the version bump', async () => {
    const clean = dexStore();
    await migrateCampaignData(memoryIO(clean));
    const done = JSON.stringify([...clean].sort());
    // forced re-run as if the version write was lost: every species id maps to itself
    clean.set(`campaigns/${CAMPAIGN}`, { ...clean.get(`campaigns/${CAMPAIGN}`), data_version: 2 });
    expect(await migrateCampaignData(memoryIO(clean))).toMatchObject({ speciesRewritten: 0 });
    expect(JSON.stringify([...clean].sort())).toBe(done);

    const store = dexStore();
    await expect(migrateCampaignData(memoryIO(store, { failOn: 2 }))).rejects.toThrow('network lost');
    expect(store.get(`campaigns/${CAMPAIGN}`)!.data_version).toBe(2);
    await migrateCampaignData(memoryIO(store));
    expect(JSON.stringify([...store].sort())).toBe(done);
  });
});

// Version 5 (IDS_PLAN 3b): a campaign on version 4 whose official references still use the old spellings
function spellingStore() {
  const store = new Map<string, Record<string, any>>();
  const put = (path: string[], data: Record<string, any>) => store.set(path.join('/'), data);
  put(['campaigns', CAMPAIGN], { id: CAMPAIGN, name: 'Spellings', dm_id: 'dm', data_version: 4 });
  put(['trainers', 't1'], { id: 't1', name: 'Red', campaign_id: CAMPAIGN, inventory: {
    "King's Rock": { id: "King's Rock", name: "King's Rock", quantity: 1 }, 'hb-orb': { id: 'hb-orb', name: 'Thorn Orb', quantity: 2 } } });
  put(['pokemon_instances', 'a'], instance('a', 't1', { campaign_id: CAMPAIGN, types: ['Electric'], current_hp: 100,
    ability_id: 'Static', held_item_id: 'Leftovers', pokeball: 'Poké Ball', moveset: ['Thunderbolt', 'Thunder Shock', 'hb-zap', 'Thunderbolth'],
    learned_moves: ['Thunderbolt', 'thundershock'], available_abilities: [{ name: 'Static', is_hidden: false }, { name: 'Lightning Rod', is_hidden: true }],
    battle_state: { held_item_id: 'Sitrus Berry', moves_details: { Thunderbolt: { pp: 3 } } } }));
  put(['pokemon_instances', 'b'], instance('b', 'wild', { campaign_id: CAMPAIGN, held_item_id: 'hb-orb', ability_id: 'hb-sense' }));
  put(['campaigns', CAMPAIGN, 'custom_abilities', 'hb-sense'], { id: 'hb-sense', name: 'Sense', triggers: [{ event: { id: 'on_turn_end' },
    conditions: [{ id: 'check_held_item', parameters: { target: 'self', item_name: 'Leftovers' } }, { id: 'check_ability', parameters: { target: 'target', value: 'Static' } },
      { id: 'check_move_name', parameters: { value: 'Thunder Shock' } }, { id: 'check_type', parameters: { target: 'self', type_value: 'Electric' } },
      { id: 'check_turn_move', parameters: { move: 'Fusion Flare, hb-zap', which: 'Any Earlier', operator: 'Equal To' } }],
    actions: [{ id: 'apply_status', parameters: { target: 'target', status_choices: 'Burned, Paralyzed, hb-bleed' } },
      { id: 'cure_status', parameters: { target: 'ally_party', status_name: 'major', except_abilities: 'Soundproof,good-as-gold' } },
      { id: 'anticipation_shudder', parameters: { custom_move_names: 'Earthquake, Surf', custom_move_types: 'Fire, hb-plasma' } }] }] });
  put(['campaigns', CAMPAIGN, 'custom_pokemon', 'hb-mon'], { id: 'hb-mon', name: 'Sparkmon', types: ['Electric', 'hb-plasma'], abilities: ['Static', 'hb-sense'],
    learnset: { levelUp: [{ name: 'Thunderbolt', level: 30 }, { name: 'hb-zap', level: 1 }] } });
  // an override of official Thunderbolt keeps the official id as its doc id
  put(['campaigns', CAMPAIGN, 'custom_moves', 'thunderbolt'], { id: 'thunderbolt', name: 'Thunderbolt', power: 95 });
  put(['campaigns', CAMPAIGN, 'custom_moves', 'hb-zap'], { id: 'hb-zap', name: 'Zap', type: 'Electric', power: 40 });
  put(['sessions', CAMPAIGN], { campaign_id: CAMPAIGN, dm_id: 'dm', field_effects: { weather: 'Rain', playerHazards: { 'Stealth Rock': 1 } },
    queued_actions: { a: { pokemonId: 'a', moveName: 'Thunderbolt' }, b: { pokemonId: 'b', type: 'ITEM', itemId: 'Super Potion' } },
    customOpponents: [{ id: 'wild1', held_item_id: 'Choice Scarf', moveset: ['U-turn'], ability_id: 'Run Away' }, { id: 'wild2', species_id: 'pyroar' }] });
  return store;
}

describe('official spellings -> slugs migration (data_version 5, IDS_PLAN 3b)', () => {
  const doc = (store: Map<string, Record<string, any>>, path: string) => store.get(path)!;

  it('rewrites old spellings of official moves, abilities, items and types to their ids, and lists what names nothing', async () => {
    const store = spellingStore();
    const summary = await migrateCampaignData(memoryIO(store));
    expect(doc(store, 'pokemon_instances/a')).toMatchObject({
      types: ['electric'], ability_id: 'static', held_item_id: 'leftovers', pokeball: 'poke-ball',
      moveset: ['thunderbolt', 'thunder-shock', 'hb-zap', 'Thunderbolth'], learned_moves: ['thunderbolt', 'thunder-shock'],
      available_abilities: [{ name: 'static' }, { name: 'lightning-rod' }],
      battle_state: { held_item_id: 'sitrus-berry', moves_details: { thunderbolt: { pp: 3 } } },
    });
    expect(doc(store, 'pokemon_instances/b')).toMatchObject({ held_item_id: 'hb-orb', ability_id: 'hb-sense' });
    expect(doc(store, 'trainers/t1').inventory).toEqual({
      'kings-rock': { id: 'kings-rock', name: "King's Rock", quantity: 1 }, 'hb-orb': { id: 'hb-orb', name: 'Thorn Orb', quantity: 2 } });
    const conds = doc(store, `campaigns/${CAMPAIGN}/custom_abilities/hb-sense`).triggers[0].conditions.map((c: any) => c.parameters);
    expect(conds.slice(0, 4)).toEqual([{ target: 'self', item_name: 'leftovers' }, { target: 'target', value: 'static' }, { value: 'thunder-shock' }, { target: 'self', type_value: 'electric' }]);
    // IDS_PLAN 3c: the comma-list params are id lists
    expect(conds[4].move).toEqual(['fusion-flare', 'hb-zap']);
    expect(doc(store, `campaigns/${CAMPAIGN}/custom_abilities/hb-sense`).triggers[0].actions.map((a: any) => a.parameters)).toEqual([
      { target: 'target', status_choices: ['Burned', 'Paralyzed', 'hb-bleed'] },
      { target: 'ally_party', status_name: 'major', except_abilities: ['soundproof', 'good-as-gold'] },
      { custom_move_names: ['earthquake', 'surf'], custom_move_types: ['fire', 'hb-plasma'] }]);
    expect(doc(store, `campaigns/${CAMPAIGN}/custom_pokemon/hb-mon`)).toMatchObject({ types: ['electric', 'hb-plasma'], abilities: ['static', 'hb-sense'],
      learnset: { levelUp: [{ name: 'thunderbolt', level: 30 }, { name: 'hb-zap', level: 1 }] } });
    expect(doc(store, `campaigns/${CAMPAIGN}/custom_moves/hb-zap`).type).toBe('electric');
    const session = doc(store, `sessions/${CAMPAIGN}`);
    expect(session.queued_actions).toEqual({ a: { pokemonId: 'a', moveName: 'thunderbolt' }, b: { pokemonId: 'b', type: 'ITEM', itemId: 'super-potion' } });
    expect(session.customOpponents[0]).toMatchObject({ held_item_id: 'choice-scarf', moveset: ['u-turn'], ability_id: 'run-away' });
    // PokéAPI renamed Pyroar's default variety (Oct 2026 snapshot): the stored id follows it
    expect(session.customOpponents[1].species_id).toBe('pyroar-male');
    // engine-named kinds keep their names (statuses, weather, hazards: IDS_PLAN "The id rules")
    expect(session.field_effects).toEqual({ weather: 'Rain', playerHazards: { 'Stealth Rock': 1 } });
    expect(summary.unresolved).toEqual(['moves: Thunderbolth (Pokémon a)']);
    expect(summary.spellingsRewritten).toBeGreaterThan(20);
    expect(doc(store, `campaigns/${CAMPAIGN}`).data_version).toBe(6);
  });

  it('is idempotent and survives a crash before the version bump', async () => {
    const clean = spellingStore();
    await migrateCampaignData(memoryIO(clean));
    const done = JSON.stringify([...clean].sort());
    clean.set(`campaigns/${CAMPAIGN}`, { ...clean.get(`campaigns/${CAMPAIGN}`), data_version: 4 });
    expect(await migrateCampaignData(memoryIO(clean))).toMatchObject({ spellingsRewritten: 0, updatedDocs: 0 });
    expect(JSON.stringify([...clean].sort())).toBe(done);

    const store = spellingStore();
    await expect(migrateCampaignData(memoryIO(store, { failOn: 2 }))).rejects.toThrow('network lost');
    expect(store.get(`campaigns/${CAMPAIGN}`)!.data_version).toBe(4);
    await migrateCampaignData(memoryIO(store));
    expect(JSON.stringify([...store].sort())).toBe(done);
  });

  it('battles the same after the rewrite: Leftovers heals and STAB Thunderbolt hits (hand numbers)', async () => {
    const mons = (store: Map<string, Record<string, any>>): any[] => ['a', 'b'].map(id => ({ ...store.get(`pokemon_instances/${id}`)!, ability_id: 'none', battle_state: null }));
    const official = { thunderbolt: officialMove('Thunderbolt', 'electric', 'special', 90) };
    const fightOnce = (store: Map<string, Record<string, any>>) => {
      const campaign = openCampaign({});
      try {
        const [a, b] = mons(store);
        const res = runBattle(campaign, { player: [a], opponent: [{ ...b, held_item_id: null }], official, actions: { a: a.moveset[0] } });
        return [res.hp('a'), res.hp('b')];
      } finally { campaign.close(); }
    };
    const store = spellingStore();
    const before = fightOnce(store);
    await migrateCampaignData(memoryIO(store));
    // 90 BP, L50, 120 SpA vs 120 SpD: floor(22*90/50)+2 = 41, STAB psModify(41, 1.5) = 61; Leftovers floor(200/16) = 12
    expect(before).toEqual([112, 139]);
    expect(fightOnce(store)).toEqual(before);
  });
});

describe('bans per kind (data_version 5): an official move and item sharing an id are banned separately', () => {
  const banStore = (blacklist: Record<string, any>) => {
    const store = new Map<string, Record<string, any>>();
    store.set(`campaigns/${CAMPAIGN}`, { id: CAMPAIGN, name: 'Bans', dm_id: 'dm', data_version: 4, blacklist });
    store.set(`campaigns/${CAMPAIGN}/custom_moves/hb-m1`, { id: 'hb-m1', name: 'Zap' });
    store.set(`campaigns/${CAMPAIGN}/custom_pokemon/hb-p1`, { id: 'hb-p1', name: 'Sparkmon' });
    return store;
  };
  const ban = { teamBlocked: true, wildBlocked: false };

  it('splits the shared map by kind; a shared official id keeps its ban on each kind and is noted; a dead homebrew ban is dropped', async () => {
    const store = banStore({ metronome: ban, pikachu: ban, potion: ban, static: ban, 'hb-m1': ban, 'hb-p1': ban, 'hb-gone': ban, "King's Rock": ban });
    const summary = await migrateCampaignData(memoryIO(store));
    expect(store.get(`campaigns/${CAMPAIGN}`)!.blacklist).toEqual({
      pokemon: { pikachu: ban, 'hb-p1': ban },
      moves: { metronome: ban, 'hb-m1': ban },
      abilities: { static: ban },
      items: { metronome: ban, potion: ban, 'kings-rock': ban },
    });
    expect(summary.notes).toEqual(["Metronome: one ban became a ban on the move and the item (lift the one you don't want)"]);
    expect(summary.unresolved).toEqual(['ban: hb-gone (no such homebrew entry; the ban did nothing and was dropped)']);
    // idempotent: a forced re-run leaves the per-kind maps as they are
    const once = JSON.stringify([...store].sort());
    store.set(`campaigns/${CAMPAIGN}`, { ...store.get(`campaigns/${CAMPAIGN}`), data_version: 4 });
    expect((await migrateCampaignData(memoryIO(store))).notes).toEqual([]);
    expect(JSON.stringify([...store].sort())).toBe(once);
  });

  it('banning the item Metronome does not ban the move Metronome', async () => {
    const { banOf } = await import('../../../utils/policy');
    const blacklist = { items: { metronome: ban } };
    expect(banOf(blacklist, 'items', 'metronome').teamBlocked).toBe(true);
    expect(banOf(blacklist, 'moves', 'metronome').teamBlocked).toBe(false);
  });
});

// Version 6 (IDS_PLAN 3c, second batch): a campaign on version 5 whose last comma-list rule params are still text
function listStore() {
  const store = new Map<string, Record<string, any>>();
  const put = (path: string[], data: Record<string, any>) => store.set(path.join('/'), data);
  put(['campaigns', CAMPAIGN], { id: CAMPAIGN, name: 'Lists', dm_id: 'dm', data_version: 5 });
  const act = (id: string, parameters: Record<string, any>) => ({ id, parameters });
  put(['campaigns', CAMPAIGN, 'custom_items', 'hb-kit'], { id: 'hb-kit', name: 'Kit', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [
    act('call_forward', { move: 'round, Spark Link' }),
    act('combo_move', { partners: 'Grass Pledge, Water Pledge' }),
    act('ignore_weather', { weathers: 'Sun,Acid Rain, Sunn' }),
    act('ignore_type_immunity', { move_types: 'normal,Fighting' }),
    act('eject_on_drop', { except_moves: 'Parting Shot, Thunderbolth' }),
    act('disable_status_moves', { except: 'Me First' }),
    act('remove_hazards', { side: 'Both Sides', hazards: 'all' }),
    act('remove_hazards', { side: 'User Side', hazards: '' }),
    act('remove_side_conditions', { conditions: 'Reflect, Light Screen' }),
    act('extend_field_duration', { field: 'Side Condition', name: 'Reflect, Acid Veil', turns: 8 }),
    act('extend_field_duration', { field: 'Weather', name: 'rain', turns: 8 }),
    act('set_type', { target: 'target', mode: 'Replace', types: 'Water' }),
    act('set_side_condition', { condition: 'hb-veil', requires_weather: 'hail' }),
    act('bypass_status_immunity', { status: 'poison', bypass_type: 'steel, poison' }),
  ] }] });
  put(['campaigns', CAMPAIGN, 'custom_moves', 'hb-spark'], { id: 'hb-spark', name: 'Spark Link', type: 'electric', power: 40 });
  // a homebrew move named like an official id: an id-shaped value keeps naming the official move
  put(['campaigns', CAMPAIGN, 'custom_moves', 'hb-fake'], { id: 'hb-fake', name: 'round', type: 'normal', power: 10 });
  put(['campaigns', CAMPAIGN, 'custom_environments', 'hb-acid'], { id: 'hb-acid', name: 'Acid Rain', type: 'weather' });
  put(['campaigns', CAMPAIGN, 'custom_side_conditions', 'hb-veil'], { id: 'hb-veil', name: 'Acid Veil' });
  return store;
}

describe('the last comma lists -> id lists migration (data_version 6, IDS_PLAN 3c)', () => {
  const params = (store: Map<string, Record<string, any>>) => store.get(`campaigns/${CAMPAIGN}/custom_items/hb-kit`)!.triggers[0].actions.map((a: any) => a.parameters);

  it('splits each list, names become homebrew or official ids, all stays, and what names nothing is kept and listed', async () => {
    const store = listStore();
    const summary = await migrateCampaignData(memoryIO(store));
    expect(params(store)).toEqual([
      { move: ['round', 'hb-spark'] },
      { partners: ['grass-pledge', 'water-pledge'] },
      { weathers: ['Sun', 'hb-acid', 'Sunn'] },
      { move_types: ['normal', 'fighting'] },
      { except_moves: ['parting-shot', 'Thunderbolth'] },
      { except: ['me-first'] },
      { side: 'Both Sides', hazards: ['all'] },
      // an empty string meant all, and so does an empty list
      { side: 'User Side', hazards: [] },
      { conditions: ['Reflect', 'Light Screen'] },
      { field: 'Side Condition', name: ['Reflect', 'hb-veil'], turns: 8 },
      { field: 'Weather', name: ['rain'], turns: 8 },
      { target: 'target', mode: 'Replace', types: ['water'] },
      { condition: 'hb-veil', requires_weather: ['hail'] },
      { status: 'poison', bypass_type: ['steel', 'poison'] },
    ]);
    expect(summary.unresolved).toEqual(['environments: Sunn (items Kit)', 'moves: Thunderbolth (items Kit)']);
    expect(store.get(`campaigns/${CAMPAIGN}`)!.data_version).toBe(6);
    expect(DATA_VERSION).toBe(6);
  });

  it('is idempotent and survives a crash before the version bump', async () => {
    const clean = listStore();
    await migrateCampaignData(memoryIO(clean));
    const done = JSON.stringify([...clean].sort());
    clean.set(`campaigns/${CAMPAIGN}`, { ...clean.get(`campaigns/${CAMPAIGN}`), data_version: 5 });
    expect(await migrateCampaignData(memoryIO(clean))).toMatchObject({ updatedDocs: 0 });
    expect(JSON.stringify([...clean].sort())).toBe(done);

    const store = listStore();
    await expect(migrateCampaignData(memoryIO(store, { failOn: 2 }))).rejects.toThrow('network lost');
    expect(store.get(`campaigns/${CAMPAIGN}`)!.data_version).toBe(5);
    await migrateCampaignData(memoryIO(store));
    expect(JSON.stringify([...store].sort())).toBe(done);
  });
});
