// Firestore rules tests. Run: npm run test:rules  (needs Java; starts the Firestore emulator)
// Each block checks one legit app flow still works and the matching audit lead is closed.
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, getDoc, getDocs, query, where, deleteDoc, arrayUnion, arrayRemove, writeBatch, collection, serverTimestamp } from 'firebase/firestore';

let env;
const db = (uid) => env.authenticatedContext(uid).firestore();

// A player's money/bag write as the app makes it (src/firebase/bagLog.ts): the trainer update plus its activity-log
// entry in one batch, the trainer pointing at the entry. `entry` overrides log fields, `campaign` the log's campaign.
const logged = (uid, trainerId, data, entry = {}, campaign = 'c1') => {
  const d = db(uid);
  const b = writeBatch(d);
  const ref = doc(collection(d, `campaigns/${campaign}/bag_log`));
  b.set(ref, { campaign_id: campaign, actor_uid: uid, actor_role: 'player', status: 'applied', at: serverTimestamp(), trainer_ids: [trainerId], kind: 'edit', ...entry });
  b.update(doc(d, `trainers/${trainerId}`), { ...data, bag_log_id: ref.id });
  return b.commit();
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-rules-test',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const s = ctx.firestore();
    await setDoc(doc(s, 'campaigns/c1'), { name: 'Main', dm_id: 'dm', player_ids: ['alice', 'bob'], permissions: { canOrganizeBox: true } });
    await setDoc(doc(s, 'campaigns/evil'), { name: 'Evil', dm_id: 'mallory', player_ids: [] });
    await setDoc(doc(s, 'trainers/tAlice'), { campaign_id: 'c1', user_id: 'alice', money: 0, inventory: {}, pc_boxes: [], active_party: ['p1'] });
    await setDoc(doc(s, 'trainers/tMal'), { campaign_id: 'evil', user_id: 'mallory', money: 0 });
    await setDoc(doc(s, 'trainers/tBob'), { campaign_id: 'c1', user_id: 'bob', money: 100, inventory: {} });
    await setDoc(doc(s, 'trainers/tNpc'), { campaign_id: 'c1', money: 0, inventory: {} });
    await setDoc(doc(s, 'pokemon_instances/p1'), { id: 'p1', campaign_id: 'c1', owner_id: 'tAlice', level: 10 });
    await setDoc(doc(s, 'pokemon_instances/w1'), { id: 'w1', campaign_id: 'c1', owner_id: 'wild', level: 5 });
    await setDoc(doc(s, 'sessions/c1'), { id: 'c1', dm_id: 'dm', queued_actions: {}, active_players: [] });
    await setDoc(doc(s, 'trainer_categories/kEvil'), { campaign_id: 'evil', name: 'x', isDefault: true });
    await setDoc(doc(s, 'trainer_categories/k1'), { campaign_id: 'c1', name: 'Rivals' });
    await setDoc(doc(s, 'users/alice'), { uid: 'alice', email: 'alice@example.test', username: 'alice' });
  });
});

test('campaigns: join/leave own uid only', async () => {
  await assertSucceeds(updateDoc(doc(db('bob'), 'campaigns/c1'), { player_ids: arrayUnion('bob') }));
  await assertSucceeds(updateDoc(doc(db('alice'), 'campaigns/c1'), { player_ids: arrayRemove('alice') }));
  await assertFails(updateDoc(doc(db('mallory'), 'campaigns/c1'), { player_ids: [] }));
  await assertFails(updateDoc(doc(db('mallory'), 'campaigns/c1'), { player_ids: ['alice', 'bob'] }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'campaigns/c1'), { name: 'Renamed' }));
});

test('sessions: only the campaign DM opens it; only members queue', async () => {
  await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'sessions/c1')));
  await assertFails(setDoc(doc(db('mallory'), 'sessions/c1'), { id: 'c1', dm_id: 'mallory' }));
  await assertSucceeds(setDoc(doc(db('dm'), 'sessions/c1'), { id: 'c1', dm_id: 'dm', queued_actions: {} }));
  await assertSucceeds(setDoc(doc(db('dm'), 'sessions/c1'), { id: 'c1', dm_id: 'dm', queued_actions: {}, round: 1 }));
  await assertFails(updateDoc(doc(db('dm'), 'sessions/c1'), { dm_id: 'someone' }));
  await assertSucceeds(setDoc(doc(db('dm'), 'sessions/demo'), { id: 'demo', dm_id: 'dm' }));
  await assertSucceeds(updateDoc(doc(db('alice'), 'sessions/c1'), { queued_actions: { p1: { type: 'FIGHT' } } }));
  await assertFails(updateDoc(doc(db('mallory'), 'sessions/c1'), { queued_actions: { p1: { type: 'RUN' } } }));
});

test('trainers: DM creates; player edits bag/PC/party only', async () => {
  await assertFails(setDoc(doc(db('mallory'), 'trainers/tX'), { campaign_id: 'c1', user_id: 'mallory' }));
  await assertSucceeds(setDoc(doc(db('dm'), 'trainers/tNew'), { campaign_id: 'c1', name: 'Rival' }));
  await assertSucceeds(logged('alice', 'tAlice', { inventory: { potion: 1 } }));
  await assertSucceeds(updateDoc(doc(db('alice'), 'trainers/tAlice'), { pc_boxes: [{ boxID: 'b1' }], active_party: [] }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { money: 999999 }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { campaign_id: 'evil' }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { user_id: 'mallory' }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'trainers/tAlice'), { money: 500 }));
  await assertFails(updateDoc(doc(db('dm'), 'trainers/tAlice'), { campaign_id: 'evil' }));
  await assertFails(logged('alice', 'tAlice', { user_id: 'bob', money: 1 }));
});

test('trainers: PC box lock is enforced server-side', async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'campaigns/c1'), { 'permissions.canOrganizeBox': false }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { pc_boxes: [{ boxID: 'moved' }] }));
  await assertSucceeds(logged('alice', 'tAlice', { inventory: { potion: 2 } }));
});

test('trainers: players edit ability scores only while the campaign allows it', async () => {
  const arr = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };
  // Unset setting = allowed, method unset = manual (1-30).
  await assertSucceeds(updateDoc(doc(db('alice'), 'trainers/tAlice'), { ability_scores: { ...arr, str: 18 } }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { ability_scores: { ...arr, str: 31 } }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { ability_scores: { ...arr, luck: 20 } }));
  // Disallowed: the player is blocked, even with a legal array; bag writes still work; the DM still edits.
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'campaigns/c1'), { players_edit_ability_scores: false }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { ability_scores: arr }));
  await assertSucceeds(logged('alice', 'tAlice', { inventory: { potion: 3 } }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'trainers/tAlice'), { ability_scores: { ...arr, str: 20 } }));
  // A player still writes the bag when the DM's scores are already stored (scores unchanged).
  await assertSucceeds(logged('alice', 'tAlice', { inventory: { potion: 4 } }));
});

test('trainers: player ability scores follow the campaign method (standard array, point buy)', async () => {
  const setMethod = (m) => env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'campaigns/c1'), { ability_score_method: m }));
  await setMethod('standard_array');
  await assertSucceeds(updateDoc(doc(db('alice'), 'trainers/tAlice'), { ability_scores: { str: 8, dex: 10, con: 12, int: 13, wis: 14, cha: 15 } }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { ability_scores: { str: 15, dex: 15, con: 12, int: 13, wis: 14, cha: 8 } }));
  await setMethod('point_buy');
  await assertSucceeds(updateDoc(doc(db('alice'), 'trainers/tAlice'), { ability_scores: { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 } }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { ability_scores: { str: 15, dex: 15, con: 15, int: 9, wis: 8, cha: 8 } }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { ability_scores: { str: 16, dex: 8, con: 8, int: 8, wis: 8, cha: 8 } }));
});

test('pokemon: no cross-campaign placement, no re-parenting, no id shadowing', async () => {
  await assertSucceeds(setDoc(doc(db('dm'), 'pokemon_instances/p2'), { id: 'p2', campaign_id: 'c1', owner_id: 'tAlice' }));
  await assertFails(setDoc(doc(db('mallory'), 'pokemon_instances/x1'), { id: 'x1', campaign_id: 'evil', owner_id: 'tAlice' }));
  await assertFails(setDoc(doc(db('mallory'), 'pokemon_instances/x2'), { id: 'x2', campaign_id: 'c1', owner_id: 'tMal' }));
  await assertFails(setDoc(doc(db('dm'), 'pokemon_instances/0a'), { id: 'p1', campaign_id: 'c1', owner_id: 'tAlice' }));
  await assertSucceeds(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { current_hp: 20 }));
  await assertFails(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { campaign_id: 'evil' }));
  await assertFails(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { owner_id: 'tMal' }));
  await assertFails(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { id: 'other' }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'pokemon_instances/w1'), { owner_id: 'tAlice' })); // capture
  await assertFails(updateDoc(doc(db('dm'), 'pokemon_instances/p1'), { owner_id: 'tMal' }));
  await assertFails(updateDoc(doc(db('mallory'), 'pokemon_instances/p1'), { level: 99 }));
  // DMBattlePage saves the engine's per-battle state on each Pokémon after a turn; BattleSetup clears it
  await assertSucceeds(updateDoc(doc(db('dm'), 'pokemon_instances/p1'), { battle_state: { disguise_busted: true, truant_turn: true } }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'pokemon_instances/p1'), { battle_state: null }));
  await assertFails(updateDoc(doc(db('mallory'), 'pokemon_instances/p1'), { battle_state: { disguise_busted: true } }));
});

test('trainer_categories: cannot be moved into another campaign', async () => {
  await assertFails(updateDoc(doc(db('mallory'), 'trainer_categories/kEvil'), { campaign_id: 'c1' }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'trainer_categories/k1'), { name: 'Bosses' }));
});

test('custom_side_conditions: only the campaign DM writes homebrew side conditions (CLEANUP_PLAN 3.11)', async () => {
  const sc = { id: 'gale-front', name: 'Gale Front', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [] }] };
  await assertSucceeds(setDoc(doc(db('dm'), 'campaigns/c1/custom_side_conditions/gale-front'), sc));
  await assertSucceeds(getDoc(doc(db('alice'), 'campaigns/c1/custom_side_conditions/gale-front')));
  await assertFails(setDoc(doc(db('alice'), 'campaigns/c1/custom_side_conditions/gale-front'), { ...sc, triggers: [] }));
  await assertFails(deleteDoc(doc(db('alice'), 'campaigns/c1/custom_side_conditions/gale-front')));
  await assertFails(setDoc(doc(db('mallory'), 'campaigns/c1/custom_side_conditions/evil'), sc));
});

test('names -> ids migration (IDS_PLAN): the DM can write every doc it touches; nobody else can mark a campaign migrated', async () => {
  // One batch as the migration writes it: a homebrew doc under its new id, the legacy doc deleted, a player-owned
  // Pokémon, the player's trainer and the session rewritten, then the version. All are existing DM writes.
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'campaigns/c1/custom_items/thorn-orb'), { id: 'thorn-orb', name: 'Thorn Orb' }));
  const dm = db('dm');
  const batch = writeBatch(dm);
  batch.update(doc(dm, 'campaigns/c1'), { migration_ids: { items: { 'thorn-orb': 'hb-x1' } } });
  batch.set(doc(dm, 'campaigns/c1/custom_items/hb-x1'), { id: 'hb-x1', name: 'Thorn Orb' });
  batch.delete(doc(dm, 'campaigns/c1/custom_items/thorn-orb'));
  batch.set(doc(dm, 'pokemon_instances/p1'), { id: 'p1', campaign_id: 'c1', owner_id: 'tAlice', level: 10, held_item_id: 'hb-x1' });
  batch.set(doc(dm, 'trainers/tAlice'), { campaign_id: 'c1', user_id: 'alice', money: 0, inventory: { 'hb-x1': { id: 'hb-x1', quantity: 1 } }, pc_boxes: [], active_party: ['p1'] });
  batch.set(doc(dm, 'sessions/c1'), { id: 'c1', dm_id: 'dm', queued_actions: {}, active_players: [], field_effects: { weather: 'hb-x2' } });
  await assertSucceeds(batch.commit());
  await assertSucceeds(updateDoc(doc(dm, 'campaigns/c1'), { data_version: 2, migration_ids: null }));
  // a player can't mark the campaign migrated (or un-migrate it), nor rewrite another doc the migration touches
  await assertFails(updateDoc(doc(db('alice'), 'campaigns/c1'), { data_version: 1 }));
  await assertFails(setDoc(doc(db('alice'), 'campaigns/c1/custom_items/hb-x1'), { id: 'hb-x1', name: 'Mine now' }));
  await assertFails(updateDoc(doc(db('alice'), 'sessions/c1'), { field_effects: {} }));
});

test('users: profiles are owner-only', async () => {
  await assertSucceeds(getDoc(doc(db('alice'), 'users/alice')));
  await assertFails(getDoc(doc(db('mallory'), 'users/alice')));
});

// Homebrew discovery (UI_AUDIT #17, utils/discovery.ts): the DM's battle page records what a player has seen on their
// trainer (`discovered`), and the DM's per-entry overrides live on the campaign (`homebrew_visibility`). Players may
// write neither, so they can't reveal homebrew the DM hasn't shown them. No rules change: both fall under the
// existing "DM edits anything / player edits bag, PC and party only" rules; these cases pin that.
test('homebrew discovery: only the DM records discoveries and visibility', async () => {
  await assertSucceeds(updateDoc(doc(db('dm'), 'trainers/tAlice'), { 'discovered.hb-comet': true }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { 'discovered.hb-secret': true }));
  await assertFails(logged('alice', 'tAlice', { inventory: { potion: 1 }, 'discovered.hb-secret': true }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'campaigns/c1'), { 'homebrew_visibility.hb-comet': 'listed' }));
  await assertFails(updateDoc(doc(db('alice'), 'campaigns/c1'), { 'homebrew_visibility.hb-secret': 'listed' }));
});

// Bag & money activity log (TARGET Decisions 11, 19; src/firebase/bagLog.ts)
test('bag log: a player changes money or their bag only together with a log entry of their own', async () => {
  // unlogged writes are refused, logged ones go through (Open mode, the default)
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { inventory: { potion: 1 } }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { money: 999999 }));
  await assertSucceeds(logged('alice', 'tAlice', { money: 500, inventory: { potion: 1 } }));
  // the entry must be theirs, server-timestamped, in this campaign, applied or pending
  await assertFails(logged('alice', 'tAlice', { money: 600 }, { actor_uid: 'bob' }));
  await assertFails(logged('alice', 'tAlice', { money: 600 }, { actor_role: 'dm' }));
  await assertFails(logged('alice', 'tAlice', { money: 600 }, { at: new Date(0) }));
  await assertFails(logged('alice', 'tAlice', { money: 600 }, { status: 'reverted' }));
  await assertFails(logged('alice', 'tAlice', { money: 600 }, { campaign_id: 'evil' }));
  // pointing at an old or someone else's entry doesn't count
  let t;
  await env.withSecurityRulesDisabled(async (ctx) => { t = (await getDoc(doc(ctx.firestore(), 'trainers/tAlice'))).data(); });
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { money: 700, bag_log_id: t.bag_log_id }));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'campaigns/c1/bag_log/dmEntry'), { actor_uid: 'dm', actor_role: 'dm', status: 'applied' }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { money: 700, bag_log_id: 'dmEntry' }));
});

test('bag log: entries are append-only for players; non-members can\'t write; the DM decides', async () => {
  const entry = { campaign_id: 'c1', actor_uid: 'alice', actor_role: 'player', status: 'pending', trainer_ids: ['tAlice'], kind: 'edit' };
  await assertSucceeds(setDoc(doc(db('alice'), 'campaigns/c1/bag_log/req1'), { ...entry, at: serverTimestamp() }));
  await assertSucceeds(getDoc(doc(db('alice'), 'campaigns/c1/bag_log/req1')));
  await assertFails(updateDoc(doc(db('alice'), 'campaigns/c1/bag_log/req1'), { status: 'applied' }));
  await assertFails(deleteDoc(doc(db('alice'), 'campaigns/c1/bag_log/req1')));
  await assertFails(setDoc(doc(db('mallory'), 'campaigns/c1/bag_log/req2'), { ...entry, actor_uid: 'mallory', at: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'campaigns/c1/bag_log/req1'), { status: 'rejected', decided_by: 'dm' }));
  // the DM's own writes (undo, approval, edits) need no log by rule; the app logs them
  await assertSucceeds(updateDoc(doc(db('dm'), 'trainers/tAlice'), { money: 1234 }));
});

// Bag & money modes (TARGET Decisions 11, 19): what rules can enforce. Shop prices can't be checked by rules (no
// backend), so Shop mode is enforced by the app and visible in the log; dm_only and the approval queue are enforced here.
const setCampaign = (fields) => env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'campaigns/c1'), fields));

test('bag modes: DM only = players can\'t write money, bag or log entries; the DM still can', async () => {
  await setCampaign({ bag_mode: 'dm_only' });
  await assertFails(logged('alice', 'tAlice', { money: 100 }));
  await assertFails(logged('alice', 'tAlice', { inventory: { potion: 1 } }));
  await assertFails(setDoc(doc(db('alice'), 'campaigns/c1/bag_log/req'), { campaign_id: 'c1', actor_uid: 'alice', actor_role: 'player', status: 'pending', at: serverTimestamp() }));
  // their party and PC still work
  await assertSucceeds(updateDoc(doc(db('alice'), 'trainers/tAlice'), { active_party: [] }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'trainers/tAlice'), { money: 300, inventory: { potion: 5 } }));
});

test('bag modes: approval = no direct player writes, only pending requests the DM applies', async () => {
  await setCampaign({ open_oversight: 'approval' });
  await assertFails(logged('alice', 'tAlice', { money: 100 }));
  await assertFails(logged('alice', 'tAlice', { money: 100 }, { status: 'pending' }));
  await assertFails(setDoc(doc(db('alice'), 'campaigns/c1/bag_log/a1'), { campaign_id: 'c1', actor_uid: 'alice', actor_role: 'player', status: 'applied', at: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(db('alice'), 'campaigns/c1/bag_log/r1'), { campaign_id: 'c1', actor_uid: 'alice', actor_role: 'player', status: 'pending', at: serverTimestamp(), trainer_ids: ['tAlice'], deltas: { tAlice: { money: 100 } } }));
  // the DM approves: applies the change and marks the request
  const dm = db('dm');
  const b = writeBatch(dm);
  b.update(doc(dm, 'trainers/tAlice'), { money: 100, bag_log_id: 'r1' });
  b.update(doc(dm, 'campaigns/c1/bag_log/r1'), { status: 'applied', decided_by: 'dm' });
  await assertSucceeds(b.commit());
});

test('bag modes: Shop mode still lets a player write their own logged bag and money (prices are app-enforced)', async () => {
  await setCampaign({ bag_mode: 'shop', open_oversight: 'approval' }); // approval is Open-mode oversight only
  await assertSucceeds(logged('alice', 'tAlice', { money: 0, inventory: { potion: 1 } }, { kind: 'buy' }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { inventory: { potion: 9 } })); // never unlogged
});

test('shops: the DM stocks; in Shop mode a player buys from an open shop with their own logged purchase', async () => {
  await assertSucceeds(setDoc(doc(db('dm'), 'campaigns/c1/shops/main'), { name: 'Poké Mart', open: false, items: { potion: { price: 300, item: { id: 'potion', name: 'Potion' } } }, stock: { potion: 5 } }));
  await assertFails(setDoc(doc(db('alice'), 'campaigns/c1/shops/mine'), { name: 'Free stuff', open: true, items: {} }));
  const buy = (shopFields, entry = {}) => {
    const d = db('alice');
    const b = writeBatch(d);
    const ref = doc(collection(d, 'campaigns/c1/bag_log'));
    b.set(ref, { campaign_id: 'c1', actor_uid: 'alice', actor_role: 'player', status: 'applied', at: serverTimestamp(), trainer_ids: ['tAlice'], kind: 'buy', shop_id: 'main', ...entry });
    b.update(doc(d, 'trainers/tAlice'), { money: 0, inventory: { potion: { id: 'potion', quantity: 1 } }, bag_log_id: ref.id });
    b.update(doc(d, 'campaigns/c1/shops/main'), { ...shopFields, bag_log_id: ref.id });
    return b.commit();
  };
  await setCampaign({ bag_mode: 'shop' });
  await assertFails(buy({ 'stock.potion': 4 })); // closed
  await assertSucceeds(updateDoc(doc(db('dm'), 'campaigns/c1/shops/main'), { open: true }));
  await assertSucceeds(buy({ 'stock.potion': 4 }));
  await assertFails(buy({ 'items.potion.price': 1 })); // prices are the DM's
  await assertFails(buy({ 'stock.potion': 3 }, { kind: 'edit' })); // the entry must be a purchase from this shop
  await assertFails(buy({ 'stock.potion': 3 }, { shop_id: 'other' }));
  await assertFails(updateDoc(doc(db('alice'), 'campaigns/c1/shops/main'), { 'stock.potion': 99 })); // never unlogged
  await setCampaign({ bag_mode: 'open' });
  await assertFails(buy({ 'stock.potion': 3 })); // shops are for Shop mode
});

test('trading: a player gives money/items to another player with a logged trade; off = no writes to anyone else', async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'trainers/tAlice'), { money: 500, inventory: { potion: { id: 'potion', quantity: 2 } } }));
  const trade = (bobFields, entry = {}, aliceFields = { money: 400, inventory: { potion: { id: 'potion', quantity: 1 } } }) => {
    const d = db('alice');
    const b = writeBatch(d);
    const ref = doc(collection(d, 'campaigns/c1/bag_log'));
    b.set(ref, { campaign_id: 'c1', actor_uid: 'alice', actor_role: 'player', status: 'applied', at: serverTimestamp(), trainer_ids: ['tAlice', 'tBob'], kind: 'trade', ...entry });
    b.update(doc(d, 'trainers/tAlice'), { ...aliceFields, bag_log_id: ref.id });
    b.update(doc(d, 'trainers/tBob'), { ...bobFields, bag_log_id: ref.id });
    return b.commit();
  };
  await assertSucceeds(trade({ money: 200, inventory: { potion: { id: 'potion', quantity: 1 } } }));
  await assertFails(trade({ money: 0 })); // taking money
  await assertFails(trade({ money: 300, user_id: 'alice' })); // anything but money/bag
  await assertFails(trade({ money: 300 }, { kind: 'edit' })); // must be logged as a trade
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tBob'), { money: 999 })); // never unlogged
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tNpc'), { money: 5 })); // NPCs aren't players
  await assertFails(updateDoc(doc(db('mallory'), 'trainers/tBob'), { money: 999 }));
  await setCampaign({ player_trading: false });
  await assertFails(trade({ money: 300 }));
  await setCampaign({ player_trading: true, open_oversight: 'approval' });
  await assertFails(trade({ money: 300 })); // approval: the trade is a pending request the DM applies
});

test('levelling: only the DM raises a level or experience; the owner resolves a DM-given level gain', async () => {
  // Players can't level their own Pokémon (levels come from the DM: milestone, party level, XP)
  await assertFails(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { level: 11 }));
  await assertFails(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { experience: 999999 }));
  await assertFails(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { pending_level_up: { from: 10, to: 50, moves: ['fissure'] } }));
  // The DM's level-up (utils/levelUp.ts levelUpWrite): level, HP, experience and the moves waiting for the dialog
  await assertSucceeds(updateDoc(doc(db('dm'), 'pokemon_instances/p1'), { level: 12, experience: 1728, max_hp: 30, pending_level_up: { from: 10, to: 12, moves: ['quick-attack'] } }));
  // The owner can't move the level again or rewrite the pending moves...
  await assertFails(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { level: 13 }));
  await assertFails(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { pending_level_up: { from: 10, to: 12, moves: ['fissure'] } }));
  // ...but resolves it in the level-up dialog: learns the move and clears the pending gain
  await assertSucceeds(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { moveset: ['quick-attack'], learned_moves: ['quick-attack'], pending_level_up: null }));
  // ...and may evolve it (the Evolve wizard keeps the level)
  await assertSucceeds(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { species_id: 'raichu', max_hp: 40, current_hp: 40 }));
  // Another player can't touch it
  await assertFails(updateDoc(doc(db('bob'), 'pokemon_instances/p1'), { moveset: [] }));
});

test('encounters: only the campaign DM reads and writes regions, locations and sections', async () => {
  const section = { id: 's1', name: 'Tall grass', habitats: ['Grassland'], levels: { mode: 'fixed', min: 3, max: 6 }, entries: [{ speciesId: 'pidgey' }] };
  await assertSucceeds(setDoc(doc(db('dm'), 'campaigns/c1/regions/r1'), { name: 'Test Isles', order: 0 }));
  await assertSucceeds(setDoc(doc(db('dm'), 'campaigns/c1/regions/r1/locations/l1'), { name: 'Route 1', order: 0, sections: [section] }));
  await assertSucceeds(getDoc(doc(db('dm'), 'campaigns/c1/regions/r1/locations/l1')));
  // Players (members) can't read the tables, nor write them
  await assertFails(getDoc(doc(db('alice'), 'campaigns/c1/regions/r1')));
  await assertFails(getDoc(doc(db('alice'), 'campaigns/c1/regions/r1/locations/l1')));
  await assertFails(updateDoc(doc(db('alice'), 'campaigns/c1/regions/r1/locations/l1'), { sections: [] }));
  await assertFails(setDoc(doc(db('alice'), 'campaigns/c1/regions/r2'), { name: 'Mine', order: 1 }));
  // Another campaign's DM neither
  await assertFails(getDoc(doc(db('mallory'), 'campaigns/c1/regions/r1')));
  await assertFails(deleteDoc(doc(db('mallory'), 'campaigns/c1/regions/r1/locations/l1')));
  // Other subcollections stay readable to members (shops)
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'campaigns/c1/shops/x'), { name: 'Mart' }));
  await assertSucceeds(getDoc(doc(db('alice'), 'campaigns/c1/shops/x')));
  await assertSucceeds(deleteDoc(doc(db('dm'), 'campaigns/c1/regions/r1/locations/l1')));
  await assertSucceeds(deleteDoc(doc(db('dm'), 'campaigns/c1/regions/r1')));
});

test('encounter conditions: only the DM sets the campaign\'s current time, weather and season', async () => {
  await assertSucceeds(updateDoc(doc(db('dm'), 'campaigns/c1'), { encounter_conditions: { time: 'night', weather: 'rain', season: 'winter' } }));
  await assertFails(updateDoc(doc(db('alice'), 'campaigns/c1'), { encounter_conditions: { time: 'day' } }));
  await assertFails(updateDoc(doc(db('mallory'), 'campaigns/c1'), { encounter_conditions: { time: 'day' } }));
});

test('region templates: only the owner reads and writes their own templates', async () => {
  const t = { name: 'Isles', locations: [{ name: 'Route 1', order: 0, sections: [] }] };
  await assertSucceeds(setDoc(doc(db('dm'), 'users/dm/region_templates/t1'), t));
  await assertSucceeds(getDoc(doc(db('dm'), 'users/dm/region_templates/t1')));
  await assertFails(getDoc(doc(db('alice'), 'users/dm/region_templates/t1')));
  await assertFails(setDoc(doc(db('alice'), 'users/dm/region_templates/t2'), t));
  await assertFails(updateDoc(doc(db('mallory'), 'users/dm/region_templates/t1'), { name: 'Mine' }));
  await assertFails(deleteDoc(doc(db('mallory'), 'users/dm/region_templates/t1')));
  await assertSucceeds(setDoc(doc(db('alice'), 'users/alice/region_templates/t9'), t));
  await assertSucceeds(deleteDoc(doc(db('dm'), 'users/dm/region_templates/t1')));
});

test('area map: players read visited locations (seen species only) while the toggle is on; only the DM writes', async () => {
  const area = { region_id: 'r1', region_name: 'Kanto', location_name: 'Route 1', order: 0, visited: true, seen: { pidgey: true } };
  await assertSucceeds(setDoc(doc(db('dm'), 'campaigns/c1/area_map/l1'), area));
  await assertSucceeds(setDoc(doc(db('dm'), 'campaigns/c1/area_map/l2'), { ...area, location_name: 'Secret cave', visited: false }));
  await assertSucceeds(setDoc(doc(db('dm'), 'campaigns/c1/regions/r1/locations/l1'), { name: 'Route 1', order: 0, sections: [] }));
  // toggle off (default): no player reads
  await assertFails(getDoc(doc(db('alice'), 'campaigns/c1/area_map/l1')));
  await updateDoc(doc(db('dm'), 'campaigns/c1'), { player_area_map: true });
  await assertSucceeds(getDoc(doc(db('alice'), 'campaigns/c1/area_map/l1')));
  await assertSucceeds(getDocs(query(collection(db('alice'), 'campaigns/c1/area_map'), where('visited', '==', true))));
  await assertFails(getDocs(collection(db('alice'), 'campaigns/c1/area_map')));
  await assertFails(getDoc(doc(db('alice'), 'campaigns/c1/area_map/l2')));
  // never the pools, never a write, never another campaign's player
  await assertFails(getDoc(doc(db('alice'), 'campaigns/c1/regions/r1/locations/l1')));
  await assertFails(updateDoc(doc(db('alice'), 'campaigns/c1/area_map/l1'), { seen: { mew: true } }));
  await assertFails(setDoc(doc(db('alice'), 'campaigns/c1/area_map/l3'), { ...area }));
  await assertFails(getDoc(doc(db('mallory'), 'campaigns/c1/area_map/l1')));
  await assertSucceeds(getDoc(doc(db('dm'), 'campaigns/c1/area_map/l2')));
});
