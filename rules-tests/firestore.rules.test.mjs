// Firestore rules tests. Run: npm run test:rules  (needs Java; starts the Firestore emulator)
// Each block checks one legit app flow still works and the matching audit lead is closed.
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, getDoc, deleteDoc, arrayUnion, arrayRemove, writeBatch } from 'firebase/firestore';

let env;
const db = (uid) => env.authenticatedContext(uid).firestore();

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
    await setDoc(doc(s, 'campaigns/c1'), { name: 'Main', dm_id: 'dm', player_ids: ['alice'], permissions: { canOrganizeBox: true } });
    await setDoc(doc(s, 'campaigns/evil'), { name: 'Evil', dm_id: 'mallory', player_ids: [] });
    await setDoc(doc(s, 'trainers/tAlice'), { campaign_id: 'c1', user_id: 'alice', money: 0, inventory: {}, pc_boxes: [], active_party: ['p1'] });
    await setDoc(doc(s, 'trainers/tMal'), { campaign_id: 'evil', user_id: 'mallory', money: 0 });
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
  await assertSucceeds(updateDoc(doc(db('alice'), 'trainers/tAlice'), { inventory: { potion: 1 } }));
  await assertSucceeds(updateDoc(doc(db('alice'), 'trainers/tAlice'), { pc_boxes: [{ boxID: 'b1' }], active_party: [] }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { money: 999999 }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { campaign_id: 'evil' }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { user_id: 'mallory' }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'trainers/tAlice'), { money: 500 }));
  await assertFails(updateDoc(doc(db('dm'), 'trainers/tAlice'), { campaign_id: 'evil' }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { user_id: 'alice', money: 1 }));
});

test('trainers: PC box lock is enforced server-side', async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'campaigns/c1'), { 'permissions.canOrganizeBox': false }));
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { pc_boxes: [{ boxID: 'moved' }] }));
  await assertSucceeds(updateDoc(doc(db('alice'), 'trainers/tAlice'), { inventory: { potion: 2 } }));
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
  await assertSucceeds(updateDoc(doc(db('alice'), 'trainers/tAlice'), { inventory: { potion: 3 } }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'trainers/tAlice'), { ability_scores: { ...arr, str: 20 } }));
  // A player still writes the bag when the DM's scores are already stored (scores unchanged).
  await assertSucceeds(updateDoc(doc(db('alice'), 'trainers/tAlice'), { inventory: { potion: 4 } }));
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
  await assertSucceeds(updateDoc(doc(db('alice'), 'pokemon_instances/p1'), { level: 11, current_hp: 20 }));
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
  await assertFails(updateDoc(doc(db('alice'), 'trainers/tAlice'), { inventory: { potion: 1 }, 'discovered.hb-secret': true }));
  await assertSucceeds(updateDoc(doc(db('dm'), 'campaigns/c1'), { 'homebrew_visibility.hb-comet': 'listed' }));
  await assertFails(updateDoc(doc(db('alice'), 'campaigns/c1'), { 'homebrew_visibility.hb-secret': 'listed' }));
});
