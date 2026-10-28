// Production-chain homebrew tests (helpers/homebrewE2E.ts): campaign doc -> sync -> buildCombatants -> resolveTurn.
import { describe, it, expect, afterEach } from 'vitest';
import { openCampaign, instance, runBattle, officialMove, type Campaign } from './helpers/homebrewE2E';
import { ItemMechanics } from '../data/items';
import { WeatherMechanics } from '../data/fields';
import { TypeEffectiveness } from '../TypeDictionary';
import { officialEntry } from '../data/registry';
import { EVENTS, eventsFor } from '../rules/RuleDictionary';
import { getPsItem, isBerryItem } from '../psMoves';
import { applyPokemonItemEffect } from '../../utils/pokemonUtils';
import { formChangeTargets, statusesInPlay } from '../formTargets';

const tick = (amount: string, event = 'on_turn_end') => ({
  event: { id: event }, conditions: [],
  actions: [{ id: 'deal_damage', parameters: { target: 'self', damage_type: 'Flat HP', amount } }]
});

let campaign: Campaign | undefined;
afterEach(() => { campaign?.close(); campaign = undefined; });

describe('ids, not names (IDS_PLAN phase 1): a rename keeps every reference working', () => {
  it('a renamed homebrew held item, ability and move keep working for the Pokémon that have them, and no second doc appears', () => {
    campaign = openCampaign({
      items: [{ id: 'hb-item1', name: 'Thorn Orb', category: 'held', triggers: [tick('10')] }],
      abilities: [{ id: 'hb-abil1', name: 'Fraying', triggers: [tick('7')] }],
      moves: [{ id: 'hb-move1', name: 'Gale Slash', type: 'Flying', category: 'physical', power: 80, accuracy: 100, pp: 10, flags: ['protect'], triggers: [] }],
    });
    const mon = instance('a', 'p1', { types: ['water'], held_item_id: 'hb-item1', ability_id: 'hb-abil1', moveset: ['hb-move1'] });
    const before = runBattle(campaign, { player: [mon], opponent: [instance('f', 'p2')], actions: { a: 'hb-move1' } });
    campaign.save('items', { ...campaign.docs('items')[0], name: 'Spike Orb' });
    campaign.save('abilities', { ...campaign.docs('abilities')[0], name: 'Unravelling' });
    campaign.save('moves', { ...campaign.docs('moves')[0], name: 'Gust Cutter' });
    expect([campaign.docs('items').length, campaign.docs('abilities').length, campaign.docs('moves').length]).toEqual([1, 1, 1]);
    const after = runBattle(campaign, { player: [mon], opponent: [instance('f', 'p2')], actions: { a: 'hb-move1' } });
    expect(before.hp('a')).toBe(200 - 10 - 7);
    expect(after.hp('a')).toBe(before.hp('a'));
    expect(after.hp('f')).toBe(before.hp('f'));
    expect(after.hp('f')).toBe(200 - 37);
  });

  it('a rule naming a homebrew status by id keeps working after the status is renamed (ref params, IDS_PLAN phase 2)', () => {
    const inflict = { event: { id: 'on_turn_end' }, conditions: [{ id: 'check_status', parameters: { target: 'self', operator: 'No Status' } }],
      actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'hb-bleed' } }] };
    campaign = openCampaign({
      conditions: [{ id: 'hb-bleed', name: 'Bleeding', triggers: [tick('12')] }],
      abilities: [{ id: 'hb-cursed', name: 'Cursed Body Two', triggers: [inflict] }],
    });
    const mon = instance('a', 'p1', { ability_id: 'hb-cursed' });
    const first = runBattle(campaign, { player: [mon], opponent: [instance('f', 'p2')] });
    expect(first.after('a').status_conditions.map((s: any) => s.type)).toEqual(['hb-bleed']);
    campaign.save('conditions', { ...campaign.docs('conditions')[0], name: 'Haemorrhage' });
    const second = runBattle(campaign, { player: [first.after('a')], opponent: [instance('f', 'p2')] });
    expect(second.hp('a')).toBe(first.hp('a') - 12);
  });

  it('a homebrew entry is found by its id only, never by its name', () => {
    campaign = openCampaign({ items: [{ id: 'hb-item2', name: 'Thorn Orb', category: 'held', triggers: [tick('10')] }] });
    expect(runBattle(campaign, { player: [instance('a', 'p1', { held_item_id: 'thorn-orb' })], opponent: [instance('f', 'p2')] }).hp('a')).toBe(200);
  });
});

describe('the end-to-end harness', () => {
  it('a one-word homebrew held item fires at end of turn, and stops once the campaign closes', () => {
    campaign = openCampaign({ items: [{ name: 'Thornorb', category: 'held', triggers: [tick('10')] }] });
    const holder = instance('a', 'p1', { held_item_id: 'thornorb' });
    expect(runBattle(campaign, { player: [holder], opponent: [instance('f', 'p2')] }).hp('a')).toBe(190);
    campaign.close();
    expect(ItemMechanics['thornorb']).toBeUndefined();
    expect(runBattle(openCampaign(), { player: [holder], opponent: [instance('f', 'p2')] }).hp('a')).toBe(200);
  });

  it('a homebrew ability doc reaches the Pokémon through buildCombatants', () => {
    campaign = openCampaign({ abilities: [{ name: 'Fraying', triggers: [tick('7')] }] });
    const res = runBattle(campaign, { player: [instance('a', 'p1', { ability_id: 'fraying' })], opponent: [instance('f', 'p2')] });
    expect(res.hp('a')).toBe(193);
  });

  it('a homebrew move doc loads like fetchMoveData and deals formula damage (L50 base 100: floor(22*80/50)+2 = 37)', () => {
    campaign = openCampaign({ moves: [{ name: 'Gale Slash', type: 'Flying', category: 'physical', power: 80, accuracy: 100, pp: 10, flags: ['protect', 'contact'], triggers: [] }] });
    const res = runBattle(campaign, {
      player: [instance('a', 'p1', { types: ['water'], moveset: ['Gale Slash'] })], opponent: [instance('f', 'p2')],
      actions: { a: 'Gale Slash' }, overrides: { damageRoll_a_with_Gale_Slash_on_f: 100 }
    });
    expect(200 - res.hp('f')).toBe(37);
  });

  it('official moves load with Showdown data too', () => {
    campaign = openCampaign();
    const res = runBattle(campaign, {
      player: [instance('a', 'p1', { types: ['water'], moveset: ['tackle'] })], opponent: [instance('f', 'p2')],
      actions: { a: 'tackle' }, official: { tackle: officialMove('Tackle', 'normal', 'physical', 40) }
    });
    expect(200 - res.hp('f')).toBe(19);
  });
});

// GAPS A1: the registry was keyed by the lowercased name ("thorn orb") while Pokémon store the slug ("thorn-orb").
describe('A1: multi-word homebrew names work whatever shape the reference has', () => {
  const foe = () => instance('f', 'p2');
  it('a held item named "Thorn Orb" fires for held_item_id "thorn-orb" (the slug AddPokemonModal and Give store)', () => {
    campaign = openCampaign({ items: [{ name: 'Thorn Orb', category: 'held', triggers: [tick('10')] }] });
    expect(runBattle(campaign, { player: [instance('a', 'p1', { held_item_id: 'thorn-orb' })], opponent: [foe()] }).hp('a')).toBe(190);
  });
  it('every spelling finds the synced entry: slug, display name, lowercased name, underscore id', () => {
    campaign = openCampaign({ items: [{ name: "King's Thorn Orb", category: 'held', triggers: [tick('10')] }] });
    for (const k of ['kings-thorn-orb', "King's Thorn Orb", "king's thorn orb", 'kings_thorn_orb']) {
      expect(ItemMechanics[k]).toHaveLength(1);
      expect(Object.hasOwn(ItemMechanics, k)).toBe(true);
    }
    expect(Object.hasOwn(ItemMechanics, 'constructor')).toBe(false);
  });
  it('a multi-word status, weather, side condition and trainer skill fire too', () => {
    campaign = openCampaign({
      conditions: [{ name: 'Frightened Up', triggers: [tick('3')] }],
      environments: [{ name: 'Acid Rain', type: 'weather', triggers: [tick('5')] }],
      side_conditions: [{ name: 'Spiky Floor', triggers: [tick('7')] }],
      skills: [{ name: 'Rallying Cry', triggers: [tick('11')] }]
    });
    const res = runBattle(campaign, {
      player: [instance('a', 'p1', { status_conditions: [{ type: 'Frightened Up' }] })], opponent: [foe()],
      trainers: [{ id: 'p2', name: 'Rival', active_perks: ['rallying-cry'] }],
      field_effects: { weather: 'Acid Rain', opponentSideConditions: { 'Spiky Floor': 3 } }
    });
    expect(res.hp('a')).toBe(200 - 3 - 5);
    expect(res.hp('f')).toBe(200 - 5 - 7 - 11);
  });
});

// GAPS A2: custom moves were synced into MoveMechanics AND loaded with their own triggers, and several readers added
// both lists, so a one-word homebrew move (or an edited official one) applied its passives twice.
describe('A2: a homebrew move applies its passives once', () => {
  const double = { event: { id: 'passive' }, conditions: [], actions: [{ id: 'multiply_base_power', parameters: { multiplier: '2' } }] };
  const blast = (name: string) => ({ name, type: 'normal', category: 'physical', power: 40, accuracy: 100, pp: 10, flags: ['protect'], triggers: [double] });
  const hit = (c: Campaign, move: string) => 200 - runBattle(c, {
    player: [instance('a', 'p1', { types: ['water'], moveset: [move] })], opponent: [instance('f', 'p2')], actions: { a: move }
  }).hp('f');
  // 40 BP x2 = 80: floor(22*80/50)+2 = 37 (x4 would be 160 BP = 72)
  it('a one-word homebrew move "Blast" (40 BP, passive x2 power) deals 80-BP damage, not 160', () => {
    campaign = openCampaign({ moves: [blast('Blast')] });
    expect(hit(campaign, 'Blast')).toBe(37);
  });
  it('a campaign edit of official Tackle with the same x2 rule deals 80-BP damage too', () => {
    campaign = openCampaign({ moves: [blast('Tackle')] });
    expect(hit(campaign, 'Tackle')).toBe(37);
  });
});

// GAPS A3: the environments listener overwrote official entries in place and deleted them on removal or unmount, so
// cloning official Rain and then deleting the copy (or just leaving the battle page) erased Rain for the session.
describe('A3: campaign overrides lay over official entries and never change them', () => {
  const waterGun = (c: Campaign, weather?: string) => 200 - runBattle(c, {
    player: [instance('a', 'p1', { types: ['water'], moveset: ['water gun'] })], opponent: [instance('f', 'p2')],
    actions: { a: 'water gun' }, official: { 'water gun': officialMove('Water Gun', 'water', 'special', 40) },
    field_effects: weather ? { weather } : {}
  }).hp('f');

  it('an edited Rain applies while the campaign is open; deleting it or leaving the page brings official Rain back', () => {
    const officialRain = WeatherMechanics['rain'];
    const dry = waterGun(openCampaign()), rainy = waterGun(openCampaign(), 'Rain');
    expect(rainy).toBeGreaterThan(dry);

    campaign = openCampaign({ environments: [{ name: 'Rain', type: 'weather', triggers: [] }] });
    expect(waterGun(campaign, 'Rain')).toBe(dry); // the campaign's Rain has no rules
    campaign.remove('environments', 'rain');
    expect(WeatherMechanics['rain']).toBe(officialRain);
    expect(waterGun(campaign, 'Rain')).toBe(rainy);

    campaign.save('environments', { name: 'Rain', type: 'weather', triggers: [] });
    expect(waterGun(campaign, 'Rain')).toBe(dry);
    campaign.close();
    expect(waterGun(openCampaign(), 'Rain')).toBe(rainy);
  });

  it('moving an edited weather to terrain uncovers the official weather', () => {
    campaign = openCampaign({ environments: [{ name: 'Rain', type: 'weather', triggers: [] }] });
    campaign.save('environments', { name: 'Rain', type: 'terrain', triggers: [] });
    expect(WeatherMechanics['rain']).toBe(officialEntry(WeatherMechanics, 'rain'));
    expect(campaign.envNames()).toEqual({ weather: [], terrain: ['rain'], room: [] }); // ids
  });

  it('an override is partial: a Fire type doc that only sets a colour keeps the official matchups', () => {
    campaign = openCampaign({ types: [{ name: 'Fire', color_hex: '#ff0000' }] });
    expect(TypeEffectiveness['fire'].color_hex).toBe('#ff0000');
    expect(TypeEffectiveness['fire'].weak_to).toEqual(['water', 'ground', 'rock']);
    expect(TypeEffectiveness['fire'].status_immunities).toEqual(['burn']);
  });

  it('an item doc without rules keeps the official rules; with rules it replaces them until removed', () => {
    const official = officialEntry(ItemMechanics, 'leftovers');
    campaign = openCampaign({ items: [{ name: 'Leftovers', description: 'Edited text only' }] });
    expect(ItemMechanics['leftovers']).toBe(official);
    campaign.save('items', { name: 'Leftovers', triggers: [tick('1')] });
    expect(ItemMechanics['leftovers']).toHaveLength(1);
    campaign.remove('items', 'leftovers');
    expect(ItemMechanics['leftovers']).toBe(official);
  });
});

// GAPS A4: the Status editor's Volatile box was never read, so a homebrew volatile counted as the major status and
// survived switching out.
describe('A4: a homebrew condition marked Volatile acts as a volatile', () => {
  const applies = (status: string) => ({ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: status } }] });
  const statusMove = (name: string, status: string) => ({ name, type: 'normal', category: 'status', power: 0, accuracy: null, pp: 10, flags: [], triggers: [applies(status)] });
  const open = () => openCampaign({
    conditions: [{ name: 'Frightened Up', is_volatile: true, triggers: [] }, { name: 'Hexed', is_volatile: false, triggers: [] }],
    moves: [statusMove('Spook', 'Frightened Up'), statusMove('Scorch', 'burn'), statusMove('Hex Mark', 'Hexed')]
  });
  const user = () => instance('a', 'p1', { moveset: ['spook', 'scorch', 'hex-mark'] });
  const types = (c: any) => (c.status_conditions || []).map((s: any) => s.type);

  it('it lands as a volatile, then a burn still lands beside it', () => {
    campaign = open();
    const t1 = runBattle(campaign, { player: [user()], opponent: [instance('f', 'p2')], actions: { a: 'spook' } });
    expect(t1.after('f').status_conditions).toEqual([expect.objectContaining({ type: 'Frightened Up', is_volatile: true })]);
    const t2 = runBattle(campaign, { player: [user()], opponent: [instance('f', 'p2', { status_conditions: t1.after('f').status_conditions })], actions: { a: 'scorch' } });
    expect(types(t2.after('f'))).toEqual(['Frightened Up', 'Burned']);
  });

  it('it is cleared when the Pokémon switches out', () => {
    campaign = open();
    const t1 = runBattle(campaign, { player: [user()], opponent: [instance('f', 'p2')], actions: { a: 'spook' } });
    const frightened = t1.after('f').status_conditions; // as the turn saved it
    const res = runBattle(campaign, {
      player: [user()], opponent: [instance('f', 'p2', { status_conditions: frightened }), instance('g', 'p2')],
      actions: { f: { type: 'SWITCH', newPokemonId: 'g' } }
    });
    expect(types(res.after('f'))).toEqual([]);
  });

  it('an unticked homebrew condition is the one major status: a burn fails on it, and it fails on a burned Pokémon', () => {
    campaign = open();
    const t1 = runBattle(campaign, { player: [user()], opponent: [instance('f', 'p2', { status_conditions: [{ type: 'Hexed', turns_active: 1 }] })], actions: { a: 'scorch' } });
    expect(types(t1.after('f'))).toEqual(['Hexed']);
    const t2 = runBattle(campaign, { player: [user()], opponent: [instance('f', 'p2', { status_conditions: [{ type: 'Burned', turns_active: 1 }] })], actions: { a: 'hex-mark' } });
    expect(types(t2.after('f'))).toEqual(['Burned']);
  });
});

// GAPS B2: custom types match against other custom types, in either direction, multi-word names included.
describe('B2: custom type vs custom type', () => {
  it('a Void move hits a Cosmic Dust Pokémon for 2x (Cosmic Dust weak to Void), and 0.5x the other way', () => {
    campaign = openCampaign({
      types: [{ name: 'Cosmic Dust', weak_to: ['Void'], weak_against: ['Void'] }, { name: 'Void' }],
      moves: [
        { name: 'Void Ray', type: 'Void', category: 'special', power: 40, accuracy: 100, pp: 10, flags: ['protect'], triggers: [] },
        { name: 'Star Shot', type: 'Cosmic Dust', category: 'special', power: 40, accuracy: 100, pp: 10, flags: ['protect'], triggers: [] }
      ]
    });
    const hit = (move: string, foeType: string) => 200 - runBattle(campaign!, {
      player: [instance('a', 'p1', { types: ['water'], moveset: [move] })], opponent: [instance('f', 'p2', { types: [foeType] })], actions: { a: move }
    }).hp('f');
    // 40 BP: floor(22*40/50)+2 = 19; x2 = 38
    expect(hit('void-ray', 'Cosmic Dust')).toBe(38);
    expect(hit('void-ray', 'normal')).toBe(19);
    expect(hit('star-shot', 'Void')).toBe(9);
  });
});

// GAPS B3: a homebrew move's target (Move editor's Target field) decides who it hits, spread moves included.
describe('B3: homebrew move targets', () => {
  const quake = (target: string) => ({ name: 'Quake', type: 'ground', category: 'physical', power: 100, accuracy: 100, pp: 10, flags: ['protect'], target, triggers: [] });
  const doubles = (c: Campaign) => runBattle(c, {
    player: [instance('a', 'p1', { types: ['water'], moveset: ['quake'] }), instance('b', 'p1')],
    opponent: [instance('f', 'p2'), instance('g', 'p2')], active: ['a', 'b', 'f', 'g'], actions: { a: 'quake' }
  });
  it('"all-other-pokemon" hits both foes and the ally at 0.75 like Earthquake (PS spreadModifier): 46 -> 34', () => {
    campaign = openCampaign({ moves: [quake('all-other-pokemon')] });
    const res = doubles(campaign);
    expect(['b', 'f', 'g'].map(id => 200 - res.hp(id))).toEqual([34, 34, 34]);
  });
  it('"selected-pokemon" hits one foe for full damage (floor(22*100/50)+2 = 46)', () => {
    campaign = openCampaign({ moves: [quake('selected-pokemon')] });
    const res = doubles(campaign);
    expect(['b', 'f', 'g'].map(id => 200 - res.hp(id))).toEqual([0, 46, 0]);
  });
});

// GAPS B4: the rule builder offers each editor only the events the engine reads for that kind, and the cheap ones
// (on_foe_ko, on_using_move, on_weather_change) now run for held items and trainer skills too, not just abilities.
describe('B4: events per entity kind', () => {
  const boost = (event: string) => ({ event: { id: event }, conditions: [], actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Attack', stages: 1 } }] });
  const tackle = { tackle: officialMove('Tackle', 'normal', 'physical', 40) };

  it('the builder offers rooms only passive, hazards only on_enter_field, and nobody on_healing (it had no reader)', () => {
    expect(eventsFor('room').map(e => e.id)).toEqual(['passive']);
    expect(eventsFor('hazard').map(e => e.id)).toEqual(['on_enter_field']);
    expect(eventsFor('item').map(e => e.id)).not.toContain('on_flinch');
    expect(EVENTS.every(e => (e.owners || []).length > 0)).toBe(true);
    expect(EVENTS.map(e => e.id)).not.toContain('on_healing');
  });

  it('on_using_move: a homebrew held item and a trainer skill fire when the holder moves', () => {
    campaign = openCampaign({ items: [{ name: 'Battle Drum', triggers: [boost('on_using_move')] }], skills: [{ name: 'War Cry', triggers: [boost('on_using_move')] }] });
    const res = runBattle(campaign, {
      player: [instance('a', 'p1', { held_item_id: 'battle-drum', moveset: ['tackle'] })], opponent: [instance('f', 'p2')],
      trainers: [{ id: 'p1', name: 'Ash', active_perks: ['war-cry'] }], actions: { a: 'tackle' }, official: tackle
    });
    expect(res.after('a').stat_stages.attack).toBe(2);
  });

  it('on_foe_ko: a homebrew held item fires when its holder KOs a foe (Moxie-style)', () => {
    campaign = openCampaign({ items: [{ name: 'Trophy Belt', triggers: [boost('on_foe_ko')] }] });
    const res = runBattle(campaign, {
      player: [instance('a', 'p1', { held_item_id: 'trophy-belt', moveset: ['tackle'] })],
      opponent: [instance('f', 'p2', { current_hp: 5 }), instance('g', 'p2')], actions: { a: 'tackle' }, official: tackle
    });
    expect(res.hp('f')).toBe(0);
    expect(res.after('a').stat_stages.attack).toBe(1);
  });

  it('on_weather_change: a homebrew held item fires when a move starts the rain', () => {
    const rainCall = { name: 'Rain Call', type: 'water', category: 'status', power: 0, accuracy: null, pp: 5, flags: [], target: 'entire-field',
      triggers: [{ event: { id: 'on_after_move' }, conditions: [], actions: [{ id: 'set_weather', parameters: { weather_name: 'Rain', duration: 5 } }] }] };
    campaign = openCampaign({ items: [{ name: 'Storm Charm', triggers: [boost('on_weather_change')] }], moves: [rainCall] });
    const res = runBattle(campaign, {
      player: [instance('a', 'p1', { moveset: ['rain-call'] })], opponent: [instance('f', 'p2', { held_item_id: 'storm-charm' })], actions: { a: 'rain-call' }
    });
    expect(String(res.sessionUpdates?.field_effects?.weather ?? '')).toMatch(/rain/i);
    expect(res.after('f').stat_stages.attack).toBe(1);
  });
});

// GAPS C1: Item editor's static modifier panel was saved and never read.
describe('C1: a held item\'s static stat modifier applies', () => {
  it('a homebrew "Power Band" with Attack x1.5 hits like Choice Band: 40 BP Tackle 19 -> 28', () => {
    campaign = openCampaign({ items: [{ name: 'Power Band', triggers: [], modifiers: { stat_target: 'attack', multiplier: 1.5 } }] });
    const hit = (item: string | null) => 200 - runBattle(campaign!, {
      player: [instance('a', 'p1', { types: ['water'], held_item_id: item, moveset: ['tackle'] })], opponent: [instance('f', 'p2')],
      actions: { a: 'tackle' }, official: { tackle: officialMove('Tackle', 'normal', 'physical', 40) }
    }).hp('f');
    expect(hit(null)).toBe(19);
    expect(hit('power-band')).toBe(hit('choice-band'));
    expect(hit('power-band')).toBeGreaterThan(19);
  });
});

// GAPS D: ids no test named. Official entry and a homebrew copy built only from the same id, through the real chain.
describe('D: swap_side_conditions and bulletproof_immunity, official and homebrew', () => {
  it('swap_side_conditions: official Court Change and a homebrew move with only that action both swap the hazards', () => {
    campaign = openCampaign({ moves: [{ name: 'Field Flip', type: 'normal', category: 'status', power: 0, accuracy: null, pp: 10, flags: [], target: 'entire-field',
      triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'swap_side_conditions', parameters: {} }] }] }] });
    const swapWith = (move: string) => runBattle(campaign!, {
      player: [instance('a', 'p1', { moveset: [move] })], opponent: [instance('f', 'p2')], actions: { a: move },
      official: { 'court change': officialMove('Court Change', 'normal', 'status', null, 100, { target: 'entire-field' }) },
      field_effects: { playerHazards: { 'Stealth Rock': 1 }, opponentHazards: {} }
    }).sessionUpdates?.field_effects;
    for (const move of ['court change', 'field-flip']) {
      const fe = swapWith(move);
      expect(fe?.opponentHazards?.['Stealth Rock']).toBeTruthy();
      expect(fe?.playerHazards?.['Stealth Rock']).toBeFalsy();
    }
  });

  it('bulletproof_immunity: official Bulletproof and a homebrew ability with only that property block Seed Bomb', () => {
    campaign = openCampaign({ abilities: [{ name: 'Ball Guard', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'bulletproof_immunity', parameters: {} }] }] }] });
    const taken = (ability_id: string) => 200 - runBattle(campaign!, {
      player: [instance('a', 'p1', { types: ['water'], moveset: ['seed bomb'] })], opponent: [instance('f', 'p2', { ability_id })],
      actions: { a: 'seed bomb' }, official: { 'seed bomb': officialMove('Seed Bomb', 'grass', 'physical', 80) }
    }).hp('f');
    expect(taken('none')).toBe(37);
    expect(taken('bulletproof')).toBe(0);
    expect(taken('ball-guard')).toBe(0);
  });
});

describe('B5: a homebrew status built from the More fields works like the official one', () => {
  // PS data/moves.ts yawn: onTryHit fails if target.status or !runStatusImmunity('slp'); condition duration 2 (counted
  // down at each end of turn, sim/battle.ts Residual duration--), onEnd trySetStatus('slp'). So: applied on turn 1,
  // 2 -> 1 at the end of turn 1, 1 -> 0 at the end of turn 2 -> asleep then.
  const drowsy = { name: 'Drowsy', is_volatile: true, duration: { turns: 2, needs_status: 'Asleep', end_status: 'Asleep' }, triggers: [] };
  const drowse = {
    name: 'Drowse', type: 'Normal', category: 'status', power: null, accuracy: null, pp: 10, flags: ['protect'],
    triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'Drowsy' } }] }]
  };
  const yawn = { Yawn: officialMove('Yawn', 'normal', 'status', null, null) };
  const entry = (c: any, re: RegExp) => (c.status_conditions || []).find((s: any) => re.test(s.type));
  const twoTurns = (move: string, statusRe: RegExp, target: any = instance('f', 'p2')) => {
    const first = runBattle(campaign!, { player: [instance('a', 'p1', { moveset: [move] })], opponent: [target], actions: { a: move }, official: yawn });
    const afterOne = first.after('f');
    const second = runBattle(campaign!, { player: [instance('a', 'p1')], opponent: [{ ...afterOne }], official: yawn, overrides: { statusTurns_slp_f: 2 } });
    return { afterOne, afterTwo: second.after('f'), statusRe };
  };

  it('"Drowsy" with end_status Sleep: 1 turn left after the turn it lands, asleep at the end of the next, as Yawn', () => {
    campaign = openCampaign({ conditions: [drowsy], moves: [drowse] });
    const hb = twoTurns('drowse', /drowsy/i);
    const official = twoTurns('Yawn', /yawn/i);
    for (const { afterOne, afterTwo, statusRe } of [hb, official]) {
      expect(entry(afterOne, statusRe)?.turns_left).toBe(1);
      expect(entry(afterOne, /asleep/i)).toBeUndefined();
      expect(entry(afterTwo, statusRe)).toBeUndefined();
      // statusTurns_slp_f = 2 -> PS slp time 2 + 1 (StatusDurations slp add 1)
      expect(entry(afterTwo, /asleep/i)?.turns_left).toBe(entry(official.afterTwo, /asleep/i)?.turns_left);
    }
    expect(entry(hb.afterTwo, /asleep/i)).toBeDefined();
  });

  it('needs_status: like Yawn it fails on a Pokémon that already has a status or cannot sleep (Insomnia)', () => {
    campaign = openCampaign({ conditions: [drowsy], moves: [drowse] });
    for (const target of [instance('f', 'p2', { status_conditions: [{ type: 'Paralyzed' }] }), instance('f', 'p2', { ability_id: 'insomnia' })]) {
      const res = runBattle(campaign, { player: [instance('a', 'p1', { moveset: ['drowse'] })], opponent: [target], actions: { a: 'drowse' } });
      expect(entry(res.after('f'), /drowsy/i)).toBeUndefined();
    }
  });
});

describe('B5: the Item editor\'s battle data (Fling, berry, can\'t be removed, evolution item)', () => {
  // PS data/moves.ts fling: Dark, physical, onPrepareHit basePower = item.fling.basePower, the target gets
  // item.fling.status, the item is lost. L50 base 100 (Atk = Def = 120), no STAB (Normal user):
  // floor(floor(22 * 90 * 120 / 120) / 50) + 2 = floor(1980 / 50) + 2 = 41 at the max roll.
  const fling = { Fling: officialMove('Fling', 'dark', 'physical', null, 100) };
  const flingWith = (held: string, extra: Record<string, any> = {}) => runBattle(campaign!, {
    player: [instance('a', 'p1', { moveset: ['Fling'], held_item_id: held })], opponent: [instance('f', 'p2', extra)],
    actions: { a: 'Fling' }, official: fling, overrides: { damageRoll_a_with_Fling_on_f: 100 }
  });

  it('a homebrew item flung for 90 deals 41 like an official 90-power item (Grip Claw), paralyzes, and is gone', () => {
    campaign = openCampaign({ items: [{ name: 'Iron Plum', category: 'held_item', fling_power: 90, fling_effect: 'par', triggers: [] }] });
    const hb = flingWith('iron-plum');
    expect(200 - hb.hp('f')).toBe(41);
    expect(hb.after('f').status_conditions.map((s: any) => s.type)).toContain('Paralyzed');
    expect(hb.after('a').held_item_id).toBeNull();
    expect(getPsItem('grip-claw')?.fling?.basePower).toBe(90);
    expect(200 - flingWith('grip-claw').hp('f')).toBe(41);
  });

  it('without a fling power the homebrew item deals nothing; closing the campaign drops the data', () => {
    campaign = openCampaign({ items: [{ name: 'Iron Plum', category: 'held_item', triggers: [] }] });
    expect(flingWith('iron-plum').hp('f')).toBe(200);
    campaign.close();
    campaign = openCampaign({ items: [{ name: 'Iron Plum', category: 'held_item', fling_power: 90, triggers: [] }] });
    expect(getPsItem('Iron Plum')?.fling?.basePower).toBe(90);
    campaign.close();
    expect(getPsItem('iron-plum')).toBeUndefined();
    campaign = undefined;
  });

  it('the berry flag makes isBerryItem true (Bug Bite, Fling, Harvest read it); a non-berry name stays false', () => {
    campaign = openCampaign({ items: [{ name: 'Sweet Plum', category: 'berries', is_berry: true, triggers: [] }, { name: 'Iron Plum', category: 'held_item', triggers: [] }] });
    expect(isBerryItem('sweet-plum')).toBe(true);
    expect(isBerryItem('iron-plum')).toBe(false);
  });

  it("can't be removed: Knock Off leaves it on the target (PS knockoff.onAfterHit target.takeItem fails on onTakeItem false)", () => {
    const knock = { 'Knock Off': officialMove('Knock Off', 'dark', 'physical', 65) };
    const knockOff = () => runBattle(campaign!, {
      player: [instance('a', 'p1', { moveset: ['Knock Off'] })], opponent: [instance('f', 'p2', { held_item_id: 'iron-plum' })],
      actions: { a: 'Knock Off' }, official: knock
    }).after('f');
    campaign = openCampaign({ items: [{ name: 'Iron Plum', category: 'held_item', triggers: [] }] });
    expect(knockOff().held_item_id).toBeFalsy();
    campaign.close();
    campaign = openCampaign({ items: [{ name: 'Iron Plum', category: 'held_item', cannot_be_removed: true, triggers: [] }] });
    expect(knockOff().held_item_id).toBe('iron-plum');
  });

  it("an evolution item stays in the bag until the Pokémon evolves (the 'item' evolution condition reads the bag; OUTSIDE.md 4.5)", () => {
    const pokemon: any = { id: 'p', name: 'eevee', current_hp: 50, max_hp: 50, used_items: [] };
    const stone = { id: 'dusk-gem', name: 'Dusk Gem', category: 'key-items', effect_text: 'A dark gem.', evolution_item: true };
    const res = applyPokemonItemEffect(pokemon, { 'dusk-gem': { ...stone, quantity: 1 } as any }, 'dusk-gem', stone);
    expect(res.error?.title).toBe('Evolve from the summary');
    expect(res.inventoryUpdates).toBeUndefined();
    expect(applyPokemonItemEffect(pokemon, { 'dusk-gem': { ...stone, quantity: 1 } as any }, 'dusk-gem', stone, undefined, { evolvesWith: () => false }).error?.title).toBe('No Effect');
    expect(applyPokemonItemEffect(pokemon, { 'dusk-gem': { ...stone, quantity: 1 } as any }, 'dusk-gem', { ...stone, evolution_item: false }).error).toBeDefined();
  });
});

describe('B5: form-change prefetch walks items, moves and statuses, not only abilities', () => {
  const changeForm = (event: string, parameters: Record<string, any>) => ({ event: { id: event }, conditions: [], actions: [{ id: 'change_form', parameters }] });
  const docs = () => ({
    items: [{ name: 'Shadow Orb', category: 'held_item', triggers: [changeForm('on_turn_end', { species_id: 'shadowmon-origin' })] }],
    moves: [
      { name: 'Shift Dance', type: 'Normal', category: 'status', power: null, accuracy: null, pp: 10, flags: [], target: 'user', triggers: [changeForm('on_attack_hit', { form_suffix: '-pirouette' })] },
      { name: 'Moonbeam', type: 'Normal', category: 'status', power: null, accuracy: null, pp: 10, flags: ['protect'],
        triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'Moonlit' } }] }] }
    ],
    conditions: [{ name: 'Moonlit', is_volatile: true, triggers: [changeForm('on_turn_end', { form_suffix: '-midnight' })] }]
  });

  it('an item change_form target is prefetched (DMBattlePage), with move and status ones; ability-only missed them all', () => {
    campaign = openCampaign(docs());
    const { combatants } = runBattle(campaign, {
      player: [instance('a', 'p1', { species_id: 'shadowmon', held_item_id: 'shadow-orb', moveset: ['shift-dance'] })],
      opponent: [instance('f', 'p2', { species_id: 'foe', moveset: ['moonbeam'] })]
    });
    const statuses = statusesInPlay(combatants);
    expect(statuses).toContain('Moonlit');
    const a = combatants.find((c: any) => c.id === 'a');
    expect(formChangeTargets(a, statuses).sort()).toEqual(['shadowmon-midnight', 'shadowmon-origin', 'shadowmon-pirouette']);
    expect(formChangeTargets(combatants.find((c: any) => c.id === 'f'), statuses)).toEqual(['foe-midnight']);
  });

  it('with the prefetched form_stats the item\'s change_form switches the form at the end of the turn', () => {
    campaign = openCampaign(docs());
    const origin = { name: 'shadowmon-origin', types: ['ghost', 'dragon'], base_stats: { hp: 100, attack: 150, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 } };
    const res = runBattle(campaign, {
      player: [instance('a', 'p1', { species_id: 'shadowmon', held_item_id: 'shadow-orb', form_stats: { 'shadowmon-origin': origin } })],
      opponent: [instance('f', 'p2')]
    });
    expect(res.after('a').species_id).toBe('shadowmon-origin');
    expect(res.after('a').types).toEqual(['ghost', 'dragon']);
  });
});
