// Wave 6 move handlers (PS data/moves.ts onTry / onTryImmunity / beforeMoveCallback / onHit ...), from the inventory
// in DOCS/ps-audit/FIX_PLAN.md. L50, base 100 everywhere (120): a Water user vs a Normal target, damage =
// floor(22 * BP / 50) + 2 (no STAB, neutral; unanswered rolls take the max / no secondary).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { launchResetUpdates } from '../battleSetup';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100, pp = 10) => ({ name, type, category, power, accuracy, pp });
export const moves: Record<string, any> = {
  Tackle: mv('Tackle', 'normal', 'physical', 40),
  'Quick Attack': mv('Quick Attack', 'normal', 'physical', 40),
  Splash: mv('Splash', 'normal', 'status', 0, null),
  Snore: mv('Snore', 'normal', 'special', 50),
  'Dream Eater': mv('Dream Eater', 'psychic', 'special', 100),
  'Sucker Punch': mv('Sucker Punch', 'dark', 'physical', 70),
  'Upper Hand': mv('Upper Hand', 'fighting', 'physical', 65),
  Poltergeist: mv('Poltergeist', 'ghost', 'physical', 110),
  'Steel Roller': mv('Steel Roller', 'steel', 'physical', 130),
  'Focus Punch': mv('Focus Punch', 'fighting', 'physical', 150),
  'Dark Void': mv('Dark Void', 'dark', 'status', 0, 50),
  'Ice Spinner': mv('Ice Spinner', 'ice', 'physical', 80),
  Haze: mv('Haze', 'ice', 'status', 0, null),
  'Clear Smog': mv('Clear Smog', 'poison', 'special', 50, null),
  'Psych Up': mv('Psych Up', 'normal', 'status', 0, null),
  'Topsy-Turvy': mv('Topsy-Turvy', 'dark', 'status', 0, null),
  Growth: mv('Growth', 'normal', 'status', 0, null),
  'Belly Drum': mv('Belly Drum', 'normal', 'status', 0, null),
  'Clangorous Soul': mv('Clangorous Soul', 'dragon', 'status', 0, 100),
  'Fell Stinger': mv('Fell Stinger', 'bug', 'physical', 50),
  'Pain Split': mv('Pain Split', 'normal', 'status', 0, null),
  'False Swipe': mv('False Swipe', 'normal', 'physical', 40),
  'Heal Pulse': mv('Heal Pulse', 'psychic', 'status', 0, null),
  'Take Heart': mv('Take Heart', 'psychic', 'status', 0, null),
  'Sparkling Aria': mv('Sparkling Aria', 'water', 'special', 90),
  'Tri Attack': mv('Tri Attack', 'normal', 'special', 80),
  'Burning Jealousy': mv('Burning Jealousy', 'fire', 'special', 70),
  'Swords Dance': mv('Swords Dance', 'normal', 'status', 0, null),
  'Wildbolt Storm': mv('Wildbolt Storm', 'electric', 'special', 100, 80),
  Incinerate: mv('Incinerate', 'fire', 'special', 60),
  'Bug Bite': mv('Bug Bite', 'bug', 'physical', 60),
  Pluck: mv('Pluck', 'flying', 'physical', 60),
  Recycle: mv('Recycle', 'normal', 'status', 0, null)
};
export const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: JSON.parse(JSON.stringify(moves)), ...extra
});
/** a (fast, Water) uses `move` on f (Normal); f uses `foeMove` on a. */
export const turn = (move: string, user: Record<string, any> = {}, foe: Record<string, any> = {}, opts: { foeMove?: string; session?: any; dm?: Record<string, any> } = {}) => {
  const a = mon('a', 'player', user), f = mon('f', 'opponent', foe);
  const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], ...opts.session,
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: opts.foeMove || 'Splash', targetIds: [opts.foeMove && opts.foeMove !== 'Splash' ? 'a' : 'f'] } }
  }, opts.dm || {});
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { res, a: get('a'), f: get('f'), dealt: 200 - get('f').current_hp, taken: 200 - get('a').current_hp, logs: res.logs as string[] };
};
const asleep = { status_conditions: [{ type: 'Asleep', turns_left: 3 }] };
const hb = (name: string, type: string, power: number, rules: any[], category = 'physical') =>
  ({ ...mv(name, type, category, power), id: name.toLowerCase(), custom: true, priority: 0, flags: ['protect'], triggers: rules });
const fails = (conditions: any[], extra: Record<string, any> = {}) => ({ event: { id: 'passive', parameters: {} }, conditions, actions: [{ id: 'move_fails', parameters: extra }] });

describe('Fail checks (PS onTry / onTryImmunity / beforeMoveCallback)', () => {
  it('official: Snore only while asleep (snore.onTry): 0 awake, 24 asleep', () => {
    expect(turn('Snore').dealt).toBe(0);
    expect(turn('Snore', asleep).dealt).toBe(24);
  });
  it('official: Dream Eater only on a sleeping target (dreameater.onTryImmunity): 0, then 46', () => {
    expect(turn('Dream Eater').dealt).toBe(0);
    expect(turn('Dream Eater', {}, asleep).dealt).toBe(46);
  });
  it('official: Sucker Punch needs the target to be about to attack (suckerpunch.onTry queue.willMove): 32 vs Tackle, 0 vs Splash', () => {
    expect(turn('Sucker Punch', {}, {}, { foeMove: 'Tackle' }).dealt).toBe(32);
    expect(turn('Sucker Punch', {}, {}, { foeMove: 'Splash' }).dealt).toBe(0);
  });
  it('official: Upper Hand needs a priority attack (upperhand.onTry move.priority > 0.1): 30 x2 (Fighting on Normal) = 60 vs Quick Attack, 0 vs Tackle', () => {
    expect(turn('Upper Hand', {}, {}, { foeMove: 'Quick Attack' }).dealt).toBe(60);
    expect(turn('Upper Hand', {}, {}, { foeMove: 'Tackle' }).dealt).toBe(0);
  });
  it('official: Poltergeist fails on a target without an item, or whose item is used up (poltergeist.onTry !!target.item)', () => {
    expect(turn('Poltergeist', {}, { types: ['psychic'] }).dealt).toBe(0);
    expect(turn('Poltergeist', {}, { types: ['psychic'], held_item_id: 'sitrus-berry', held_item_consumed: true }).dealt).toBe(0);
    expect(turn('Poltergeist', {}, { types: ['psychic'], held_item_id: 'leftovers' }).dealt).toBeGreaterThan(0);
  });
  it('official: Steel Roller fails with no terrain and clears the terrain it hits in (steelroller onTry / onHit clearTerrain)', () => {
    expect(turn('Steel Roller').dealt).toBe(0);
    const t = turn('Steel Roller', {}, {}, { session: { field_effects: { terrain: 'Electric', terrain_turns: 5 } } });
    expect(t.dealt).toBe(59); // floor(22*130/50)+2
    expect(String(t.res.sessionUpdates.field_effects.terrain || 'none').toLowerCase()).toMatch(/none|^$/);
    // PS icespinner.onAfterHit: hits normally (37) and clears the terrain too
    const spin = turn('Ice Spinner', {}, {}, { session: { field_effects: { terrain: 'Psychic', terrain_turns: 5 } } });
    expect(spin.dealt).toBe(37);
    expect(String(spin.res.sessionUpdates.field_effects.terrain || 'none').toLowerCase()).toMatch(/none|^$/);
  });
  it('official: Focus Punch fails without spending PP after a damaging hit this turn (focuspunch beforeMoveCallback lostFocus)', () => {
    // the foe is faster here, so its Tackle lands first
    const hit = turn('Focus Punch', { base_stats: { ...stats, speed: 50 } }, {}, { foeMove: 'Tackle' });
    expect(hit.dealt).toBe(0);
    expect(hit.a.moves_details['Focus Punch'].pp).toBe(10);
    expect(turn('Focus Punch', { base_stats: { ...stats, speed: 50 } }).dealt).toBe(136); // (floor(22*150/50)+2) x2 Fighting on Normal
  });
  it('official: only Darkrai can use Dark Void (darkvoid.onTry)', () => {
    const sleeps = (t: any) => t.f.status_conditions.some((s: any) => /sleep|asleep/i.test(s.type));
    expect(sleeps(turn('Dark Void', {}, {}, { dm: { 'willHit_a_with_Dark_Void_on_f': true } }))).toBe(false);
    expect(sleeps(turn('Dark Void', { species_id: 'darkrai' }, {}, { dm: { 'willHit_a_with_Dark_Void_on_f': true } }))).toBe(true);
  });
  it('homebrew: a custom move gated by check_pending_move, and a custom before_pp failure', () => {
    const Ambush = hb('Ambush', 'dark', 70, [fails([{ id: 'check_pending_move', parameters: { target: 'target', operator: 'Not Equal To', category: 'Attacking' } }])]);
    const Brace = hb('Brace', 'fighting', 150, [fails([{ id: 'check_combatant_field', parameters: { target: 'self', field: 'hit_this_turn', operator: 'Not Null' } }], { before_pp: true })]);
    const md = { moves_details: { ...JSON.parse(JSON.stringify(moves)), Ambush, Brace } };
    expect(turn('Ambush', md, {}, { foeMove: 'Splash' }).dealt).toBe(0);
    expect(turn('Ambush', md, {}, { foeMove: 'Tackle' }).dealt).toBeGreaterThan(0);
    expect(turn('Brace', { ...md, base_stats: { ...stats, speed: 50 } }, {}, { foeMove: 'Tackle' }).a.moves_details.Brace.pp).toBe(10);
  });
});

describe('Stat stage moves (PS data/moves.ts haze, clearsmog, psychup, topsyturvy, growth, bellydrum, clangoroussoul, fellstinger)', () => {
  const st = (c: any, s: string) => c.stat_stages?.[s] ?? 0;
  it('official: Haze clears everyone; Clear Smog clears the target and hits for 24; Psych Up copies; Topsy-Turvy inverts', () => {
    const haze = turn('Haze', { stat_stages: { attack: 2 } }, { stat_stages: { defense: -1 } });
    expect([st(haze.a, 'attack'), st(haze.f, 'defense')]).toEqual([0, 0]);
    const smog = turn('Clear Smog', {}, { stat_stages: { attack: 2 } });
    expect([smog.dealt, st(smog.f, 'attack')]).toEqual([24, 0]);
    expect(st(turn('Psych Up', {}, { stat_stages: { attack: 2 } }).a, 'attack')).toBe(2);
    expect(st(turn('Topsy-Turvy', {}, { stat_stages: { attack: 2, speed: -1 } }).f, 'attack')).toBe(-2);
  });
  it('official: Growth +1 / +1, +2 / +2 in sun', () => {
    expect(st(turn('Growth').a, 'attack')).toBe(1);
    const sun = turn('Growth', {}, {}, { session: { field_effects: { weather: 'Sunshine' } } });
    expect([st(sun.a, 'attack'), st(sun.a, 'special-attack')]).toEqual([2, 2]);
  });
  it('official: Belly Drum costs 100 of 200 HP for +6 Attack and fails at half HP; Clangorous Soul costs floor(200 * 33 / 100) = 66 for +1 all', () => {
    const drum = turn('Belly Drum');
    expect([drum.taken, st(drum.a, 'attack')]).toEqual([100, 6]);
    const low = turn('Belly Drum', { current_hp: 100 });
    expect([low.a.current_hp, st(low.a, 'attack')]).toEqual([100, 0]);
    const soul = turn('Clangorous Soul');
    expect([soul.taken, st(soul.a, 'speed')]).toEqual([66, 1]);
  });
  it('official: Fell Stinger +3 Attack when it KOs (fellstinger.onAfterMoveSecondarySelf)', () => {
    expect(st(turn('Fell Stinger', {}, { current_hp: 5 }).a, 'attack')).toBe(3);
    expect(st(turn('Fell Stinger').a, 'attack')).toBe(0);
  });
  it('homebrew: custom moves with copy_stat_stages and invert_stat_stages', () => {
    const Mirror = hb('Mirror Mind', 'psychic', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'copy_stat_stages', parameters: {} }] }], 'status');
    const Flip = hb('Flip', 'dark', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'invert_stat_stages', parameters: { target: 'target' } }] }], 'status');
    const md = { moves_details: { ...JSON.parse(JSON.stringify(moves)), 'Mirror Mind': { ...Mirror, accuracy: null }, Flip: { ...Flip, accuracy: null } } };
    expect(st(turn('Mirror Mind', md, { stat_stages: { speed: 3 } }).a, 'speed')).toBe(3);
    expect(st(turn('Flip', md, { stat_stages: { speed: 3 } }).f, 'speed')).toBe(-3);
  });
});

describe('HP moves (PS data/moves.ts painsplit, falseswipe.onDamage, healpulse, takeheart, sparklingaria)', () => {
  it('official: Pain Split 50 + 150 -> both 100; False Swipe leaves 1 HP; Heal Pulse heals ceil(201 / 2) = 101', () => {
    const split = turn('Pain Split', { current_hp: 50 }, { current_hp: 150 });
    expect([split.a.current_hp, split.f.current_hp]).toEqual([100, 100]);
    expect(turn('False Swipe', {}, { current_hp: 5 }).f.current_hp).toBe(1);
    const a = mon('a', 'player'), b = mon('b', 'player', { max_hp: 201, current_hp: 50 }), f = mon('f', 'opponent');
    const res = resolveTurn([a, b, f], [a, b, f], { active_pokemon_ids: ['a', 'b', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Heal Pulse', targetIds: ['b'] } } }, {});
    expect(res.updatedCombatants!.find((c: any) => c.id === 'b').current_hp).toBe(151);
  });
  it('official: Mega Launcher Heal Pulse heals modify(201, 0.75) = floor((201 * 3072 + 2047) / 4096) = 151 (healpulse.onHit)', () => {
    const a = mon('a', 'player', { ability_id: 'mega-launcher' }), b = mon('b', 'player', { max_hp: 201, current_hp: 10 }), f = mon('f', 'opponent');
    const res = resolveTurn([a, b, f], [a, b, f], { active_pokemon_ids: ['a', 'b', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Heal Pulse', targetIds: ['b'] } } }, {});
    expect(res.updatedCombatants!.find((c: any) => c.id === 'b').current_hp).toBe(161);
  });
  it('homebrew: a custom ability id read by check_ability changes a custom heal move the same way', () => {
    const Pulse = { ...hb('Pulse', 'psychic', 0, [
      { event: { id: 'on_attack_hit', parameters: {} }, conditions: [{ id: 'check_ability', parameters: { target: 'self', operator: 'Equal To', value: 'big-heart' } }], actions: [{ id: 'restore_hp', parameters: { target: 'target', amount: '100' } }] },
      { event: { id: 'on_attack_hit', parameters: {} }, conditions: [{ id: 'check_ability', parameters: { target: 'self', operator: 'Not Equal To', value: 'big-heart' } }], actions: [{ id: 'restore_hp', parameters: { target: 'target', amount: '10' } }] }], 'status'), accuracy: null };
    const heal = (ability: string) => {
      const a = mon('a', 'player', { ability_id: ability, moves_details: { Pulse } }), b = mon('b', 'player', { current_hp: 50 }), f = mon('f', 'opponent');
      const res = resolveTurn([a, b, f], [a, b, f], { active_pokemon_ids: ['a', 'b', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Pulse', targetIds: ['b'] } } }, {});
      return res.updatedCombatants!.find((c: any) => c.id === 'b').current_hp;
    };
    expect([heal('big-heart'), heal('none')]).toEqual([150, 60]);
  });
  it('official: Take Heart +1 SpA / SpD and cures; Sparkling Aria cures the burn of the target it hits', () => {
    const heart = turn('Take Heart', { status_conditions: [{ type: 'Paralyzed' }] });
    expect([heart.a.stat_stages['special-attack'], heart.a.status_conditions.length]).toEqual([1, 0]);
    expect(turn('Sparkling Aria', {}, { status_conditions: [{ type: 'Burned' }] }).f.status_conditions.some((s: any) => /burn/i.test(s.type))).toBe(false);
  });
  it('homebrew: custom moves with split_hp and leave_one_hp', () => {
    const Share = hb('Share', 'normal', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'split_hp', parameters: { target: 'target' } }] }], 'status');
    const Tap = hb('Tap', 'normal', 40, [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'leave_one_hp', parameters: {} }] }]);
    const md = { moves_details: { ...JSON.parse(JSON.stringify(moves)), Share: { ...Share, accuracy: null }, Tap } };
    expect(turn('Share', { ...md, current_hp: 20 }, { current_hp: 180 }).f.current_hp).toBe(100);
    expect(turn('Tap', md, { current_hp: 3 }).f.current_hp).toBe(1);
  });
});

describe('Special secondaries (PS data/moves.ts triattack / direclaw / burningjealousy / alluringvoice secondary.onHit)', () => {
  const has = (c: any, re: RegExp) => c.status_conditions.some((s: any) => re.test(s.type));
  it('official: Tri Attack 20%: the table picks burn / paralysis / freeze', () => {
    // answer every roll: chances yes, numbers max, the status pick Frozen (re-run until nothing is left unanswered)
    const answers: Record<string, any> = {};
    let res: any;
    for (let n = 0; n < 4; n++) {
      res = resolveTurn([mon('a', 'player'), mon('f', 'opponent')], [mon('a', 'player'), mon('f', 'opponent')], { active_pokemon_ids: ['a', 'f'],
        queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Tri Attack', targetIds: ['f'] } } }, { ...answers });
      for (const r of res.rolls) if (!(r.key in answers)) answers[r.key] = r.choices ? (r.choices.find((c: any) => c.value === 'Frozen')?.value ?? r.choices[0].value) : r.max !== undefined ? r.max : !r.key.startsWith('isCrit');
    }
    expect(Object.keys(answers).some(k => k.startsWith('statusPick_a_on_f'))).toBe(true);
    expect(has(res.updatedCombatants.find((c: any) => c.id === 'f'), /froz/i)).toBe(true);
  });
  it('official: Burning Jealousy burns only a target whose stats rose this turn', () => {
    const a = mon('a', 'player', { base_stats: { ...stats, speed: 50 } }), f = mon('f', 'opponent');
    const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], queued_actions: {
      a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Burning Jealousy', targetIds: ['f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Swords Dance', targetIds: ['f'] } } }, {});
    expect(has(res.updatedCombatants!.find((c: any) => c.id === 'f'), /burn/i)).toBe(true);
    expect(has(turn('Burning Jealousy').f, /burn/i)).toBe(false);
  });
  it('homebrew: a custom move with status_choices', () => {
    const Hex = hb('Hexbolt', 'ghost', 40, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_choices: ['Paralyzed', 'Asleep'] } }] }], 'special');
    const md = { moves_details: { ...JSON.parse(JSON.stringify(moves)), Hexbolt: Hex } };
    const t = turn('Hexbolt', md, { types: ['psychic'] }, { dm: { statusPick_a_on_f: 'Asleep' } });
    expect(has(t.f, /sleep|asleep/i)).toBe(true);
  });
});

describe('Rain storms (PS data/moves.ts bleakwindstorm / sandsearstorm / wildboltstorm onModifyMove)', () => {
  const needsHitRoll = (session: any, foe: Record<string, any> = {}, user: Record<string, any> = {}) =>
    turn('Wildbolt Storm', user, foe, { session }).res.rolls.some((r: any) => r.key.startsWith('willHit_a_with_Wildbolt_Storm'));
  it("official: Wildbolt Storm can't miss in rain (no hit roll), unless the target holds a Utility Umbrella", () => {
    expect(needsHitRoll({})).toBe(true);
    expect(needsHitRoll({ field_effects: { weather: 'Rain' } })).toBe(false);
    expect(needsHitRoll({ field_effects: { weather: 'Rain' } }, { held_item_id: 'utility-umbrella' })).toBe(true);
  });
  it('homebrew: a custom move with a rain-gated set_accuracy on the target', () => {
    const Gale = { ...hb('Gale', 'flying', 60, [{ event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_weather', parameters: { target: 'target', operator: 'Equal To', value: 'Rain' } }], actions: [{ id: 'set_accuracy', parameters: { accuracy: 'always' } }] }], 'special'), accuracy: 70 };
    const md = { moves_details: { ...JSON.parse(JSON.stringify(moves)), Gale } };
    const t = turn('Gale', md, {}, { session: { field_effects: { weather: 'Rain' } } });
    expect(t.res.rolls.some((r: any) => r.key.startsWith('willHit_a_with_Gale'))).toBe(false);
  });
});

describe('Item moves (PS data/moves.ts incinerate / bugbite / pluck / recycle onHit)', () => {
  it('official: Incinerate (28) burns up a Berry but not Leftovers (incinerate.onHit item.isBerry || item.isGem)', () => {
    const berry = turn('Incinerate', {}, { held_item_id: 'sitrus-berry' });
    expect([berry.dealt, berry.f.held_item_id ?? null]).toEqual([28, null]);
    expect(turn('Incinerate', {}, { held_item_id: 'leftovers' }).f.held_item_id).toBe('leftovers');
    expect(turn('Incinerate', {}, { held_item_id: 'normal-gem' }).f.held_item_id ?? null).toBe(null);
  });
  it('official: Bug Bite / Pluck (28) steal and eat the Berry: Sitrus heals the user 200 / 4 = 50 (bugbite.onHit)', () => {
    const bite = turn('Bug Bite', { current_hp: 100 }, { held_item_id: 'sitrus-berry' });
    expect([bite.dealt, bite.a.current_hp, bite.f.held_item_id ?? null, bite.a.ate_berry]).toEqual([28, 150, null, true]);
    expect(turn('Pluck', { current_hp: 100 }, { held_item_id: 'sitrus-berry' }).a.current_hp).toBe(150);
    // not a Berry; and Sticky Hold keeps it (stickyhold.onTakeItem)
    expect(turn('Bug Bite', {}, { held_item_id: 'leftovers' }).f.held_item_id).toBe('leftovers');
    expect(turn('Bug Bite', { current_hp: 100 }, { held_item_id: 'sitrus-berry', ability_id: 'sticky-hold' }).a.current_hp).toBe(100);
  });
  it('official: Recycle gives back the last used-up item and fails while holding one or with none used (recycle.onHit lastItem)', () => {
    expect(turn('Recycle', { held_item_id: null, last_item: 'white-herb' }).a.held_item_id).toBe('white-herb');
    const harvested = turn('Recycle', { held_item_id: 'sitrus-berry', held_item_consumed: true }).a;
    expect([harvested.held_item_id, harvested.held_item_consumed]).toEqual(['sitrus-berry', false]);
    expect(turn('Recycle', { held_item_id: 'leftovers', last_item: 'white-herb' }).a.held_item_id).toBe('leftovers');
    expect(turn('Recycle', { held_item_id: null }).logs.some(l => l.includes('failed'))).toBe(true);
    // an item burnt by Incinerate was taken, not used up: nothing for Recycle (takeItem doesn't set lastItem)
    const herb = turn('Incinerate', {}, { held_item_id: 'sitrus-berry' });
    expect(herb.f.last_item).toBeUndefined();
  });
  it('homebrew: custom moves with pickpocket_steal item_kind / eat and restore_item', () => {
    const Nibble = hb('Nibble', 'bug', 60, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'pickpocket_steal', parameters: { discard: true, item_kind: 'Berry', eat: true } }] }]);
    const Reuse = { ...hb('Reuse', 'normal', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'restore_item', parameters: { target: 'self' } }] }], 'status'), accuracy: null };
    const md = { moves_details: { ...JSON.parse(JSON.stringify(moves)), Nibble, Reuse } };
    expect(turn('Nibble', { ...md, current_hp: 100 }, { held_item_id: 'sitrus-berry' }).a.current_hp).toBe(150);
    expect(turn('Nibble', md, { held_item_id: 'leftovers' }).f.held_item_id).toBe('leftovers');
    expect(turn('Reuse', { ...md, held_item_id: null, last_item: 'white-herb' }).a.held_item_id).toBe('white-herb');
  });
});

describe('Type moves (PS data/moves.ts freezedry / flyingpress onEffectiveness; forestscurse / conversion / conversion2 / doodle onHit)', () => {
  const tm = { moves_details: { ...JSON.parse(JSON.stringify(moves)),
    'Freeze-Dry': mv('Freeze-Dry', 'ice', 'special', 70), 'Flying Press': mv('Flying Press', 'fighting', 'physical', 100, 95),
    "Forest's Curse": mv("Forest's Curse", 'grass', 'status', 0), Conversion: mv('Conversion', 'normal', 'status', 0, null),
    'Conversion 2': mv('Conversion 2', 'normal', 'status', 0, null), Doodle: mv('Doodle', 'normal', 'status', 0) } };
  it('official: Freeze-Dry is super effective on Water: (floor(22*70/50)+2) x2 = 64 (not 16)', () => {
    expect(turn('Freeze-Dry', tm, { types: ['water'] }).dealt).toBe(64);
  });
  it('official: Flying Press adds the Flying matchup: 46 x2 on Normal (Fighting) and on Grass (Flying), 0 on Ghost', () => {
    expect(turn('Flying Press', tm).dealt).toBe(92);
    expect(turn('Flying Press', tm, { types: ['grass'] }).dealt).toBe(92);
    expect(turn('Flying Press', tm, { types: ['ghost'] }).dealt).toBe(0);
  });
  it("official: Forest's Curse adds Grass; Conversion takes the first move's type; Conversion 2 a type resisting the foe's last move", () => {
    expect(turn("Forest's Curse", tm).f.types).toEqual(['normal', 'grass']);
    expect(turn("Forest's Curse", tm, { types: ['grass'] }).f.types).toEqual(['grass']);
    expect(turn('Conversion', tm).a.types).toEqual(['normal']);
    // the foe's Tackle (Normal) lands first: Rock, Steel and Ghost resist it; the table picks Steel
    const c2 = turn('Conversion 2', { ...tm, base_stats: { ...stats, speed: 50 } }, {}, { foeMove: 'Tackle', dm: { conversion2_a: 'steel' } });
    expect((c2.res.rolls || []).find((r: any) => r.key === 'conversion2_a')?.choices?.map((c: any) => c.value).sort()).toEqual(['ghost', 'rock', 'steel']);
    expect(c2.a.types).toEqual(['steel']);
    expect(turn('Conversion 2', tm).a.types).toEqual(['water']); // no last move: fails
  });
  it("official: Doodle gives the user the target's ability", () => {
    expect(turn('Doodle', tm, { ability_id: 'blaze' }).a.ability_id).toBe('blaze');
  });
  it('homebrew: custom moves with modify_type_effectiveness and set_type First Move', () => {
    const Frost = hb('Frost', 'ice', 70, [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'modify_type_effectiveness', parameters: { defender_type: 'water', multiplier: 2 } }] }], 'special');
    const Shift = { ...hb('Shift', 'normal', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'set_type', parameters: { target: 'self', mode: 'First Move' } }] }], 'status'), accuracy: null };
    const md = { moves_details: { Tackle: mv('Tackle', 'normal', 'physical', 40), ...JSON.parse(JSON.stringify(moves)), Frost, Shift, 'Bug Bite': mv('Bug Bite', 'bug', 'physical', 60) } };
    expect(turn('Frost', md, { types: ['water'] }).dealt).toBe(64);
    expect(turn('Shift', md).a.types).toEqual(['normal']);
  });
});

describe('HP moves 2 (PS data/moves.ts pollenpuff / strengthsap / lunarblessing / healbell onHit, saltcure.condition)', () => {
  const hm = { moves_details: { ...JSON.parse(JSON.stringify(moves)),
    'Pollen Puff': mv('Pollen Puff', 'bug', 'special', 90), 'Strength Sap': mv('Strength Sap', 'grass', 'status', 0),
    'Lunar Blessing': mv('Lunar Blessing', 'psychic', 'status', 0, null), 'Heal Bell': mv('Heal Bell', 'normal', 'status', 0, null),
    'Salt Cure': mv('Salt Cure', 'rock', 'physical', 40) } };
  const doubles = (move: string, targetIds: string[], a: Record<string, any> = {}, b: Record<string, any> = {}, bench: any[] = []) => {
    const A = mon('a', 'player', { ...hm, ...a }), B = mon('b', 'player', b), F = mon('f', 'opponent');
    const res = resolveTurn([A, B, F], [A, B, F, ...bench], { active_pokemon_ids: ['a', 'b', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds } } }, {});
    return { res, get: (id: string) => res.updatedCombatants!.find((c: any) => c.id === id) };
  };
  it('official: Pollen Puff heals an ally floor(200 / 2) = 100 and deals no damage; on a foe it hits for 41', () => {
    expect(doubles('Pollen Puff', ['b'], {}, { current_hp: 50 }).get('b').current_hp).toBe(150);
    expect(doubles('Pollen Puff', ['b'], {}, { current_hp: 180 }).get('b').current_hp).toBe(200);
    expect(turn('Pollen Puff', hm).dealt).toBe(41);
  });
  it("official: Strength Sap heals the target's Attack (120; +1: 180) and lowers it; fails at -6", () => {
    const sap = turn('Strength Sap', { ...hm, current_hp: 50 });
    expect([sap.a.current_hp, sap.f.stat_stages.attack]).toEqual([170, -1]);
    expect(turn('Strength Sap', { ...hm, current_hp: 10 }, { stat_stages: { attack: 1 } }).a.current_hp).toBe(190);
    expect(turn('Strength Sap', { ...hm, current_hp: 50 }, { stat_stages: { attack: -6 } }).a.current_hp).toBe(50);
  });
  it('official: Liquid Ooze turns Strength Sap\'s heal into 120 damage (liquidooze.onSourceTryHeal canOoze strengthsap); Big Root first: modify(120, 5324/4096) = 156', () => {
    const ooze = turn('Strength Sap', { ...hm, current_hp: 150 }, { ability_id: 'liquid-ooze' });
    expect([ooze.a.current_hp, ooze.f.stat_stages.attack]).toEqual([30, -1]);
    expect(turn('Strength Sap', { ...hm, current_hp: 190, held_item_id: 'big-root' }, { ability_id: 'liquid-ooze' }).a.current_hp).toBe(34);
  });
  it('homebrew: a custom [move_target.attack] drain_heal is oozed too', () => {
    const Sip = { ...hb('Sip', 'grass', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'restore_hp', parameters: { target: 'self', heal_type: 'Flat HP', amount: '[move_target.attack]', drain_heal: true } }] }], 'status'), accuracy: null };
    expect(turn('Sip', { moves_details: { ...hm.moves_details, Sip }, current_hp: 150 }, { ability_id: 'liquid-ooze' }).a.current_hp).toBe(30);
  });
  it('official: Lunar Blessing heals both allies modify(202, 0.25) = 50 (round half down) and cures', () => {
    const lb = doubles('Lunar Blessing', ['a'], { max_hp: 202, current_hp: 100, status_conditions: [{ type: 'Paralyzed' }] }, { current_hp: 100 });
    expect([lb.get('a').current_hp, lb.get('a').status_conditions.length, lb.get('b').current_hp]).toEqual([150, 0, 150]);
  });
  it('official: Heal Bell cures the benched party too, but not a Soundproof ally (healbell.onHit side.pokemon)', () => {
    const c = mon('c', 'player', { status_conditions: [{ type: 'Poisoned' }] });
    const d = mon('d', 'player', { ability_id: 'soundproof', status_conditions: [{ type: 'Asleep', turns_left: 2 }] });
    const hb2 = doubles('Heal Bell', ['a'], { status_conditions: [{ type: 'Burned' }] }, {}, [c, d]);
    expect(hb2.get('a').status_conditions.length).toBe(0);
    expect(hb2.res.statusUpdates.c).toEqual([]);
    expect(hb2.res.statusUpdates.d).toBeUndefined();
  });
  it('official: Salt Cure (19) then 200 / 8 = 25 a turn, 200 / 4 = 50 on a Water type (saltcure.condition.onResidual)', () => {
    expect(turn('Salt Cure', hm).dealt).toBe(44);
    expect(turn('Salt Cure', hm, { types: ['water'] }).dealt).toBe(69);
  });
  it('homebrew: custom moves with cure_status ally_party and a [move_target.attack] heal', () => {
    const Chime = { ...hb('Chime', 'normal', 0, [{ event: { id: 'on_after_move', parameters: {} }, conditions: [], actions: [{ id: 'cure_status', parameters: { target: 'ally_party', status_name: 'major' } }] }], 'status'), accuracy: null };
    const Leech = { ...hb('Leech', 'grass', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'restore_hp', parameters: { target: 'self', heal_type: 'Flat HP', amount: '[move_target.attack]' } }] }], 'status'), accuracy: null };
    const md = { moves_details: { ...JSON.parse(JSON.stringify(moves)), Chime, Leech } };
    const c = mon('c', 'player', { status_conditions: [{ type: 'Poisoned' }] });
    expect(doubles('Chime', ['a'], md, {}, [c]).res.statusUpdates.c).toEqual([]);
    expect(turn('Leech', { ...md, current_hp: 50 }).a.current_hp).toBe(170);
    // move_override base_power '0' on an ally: no damage at all, only the heal
    const ally = { event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_target_is_ally', parameters: { operator: 'Equal To' } }], actions: [{ id: 'move_override', parameters: { base_power: '0' } }] };
    const Puff = hb('Puff', 'bug', 90, [ally, { event: { id: 'on_attack_hit', parameters: {} }, conditions: [{ id: 'check_target_is_ally', parameters: { operator: 'Equal To' } }], actions: [{ id: 'restore_hp', parameters: { target: 'target', heal_type: 'Flat HP', amount: '10' } }] }], 'special');
    expect(doubles('Puff', ['b'], { moves_details: { Puff } }, { current_hp: 50 }).get('b').current_hp).toBe(60);
  });
});

describe('Stat moves 2 (PS data/moves.ts guardsplit / powersplit / magneticflux / syrupbomb / photongeyser / shellsidearm; moongeistbeam / sunsteelstrike ignoreAbility)', () => {
  const sm = { moves_details: { ...JSON.parse(JSON.stringify(moves)),
    'Guard Split': mv('Guard Split', 'psychic', 'status', 0, null), 'Power Split': mv('Power Split', 'psychic', 'status', 0, null),
    'Magnetic Flux': mv('Magnetic Flux', 'electric', 'status', 0, null), 'Syrup Bomb': mv('Syrup Bomb', 'grass', 'special', 60, 85),
    'Photon Geyser': mv('Photon Geyser', 'psychic', 'special', 100), 'Moongeist Beam': mv('Moongeist Beam', 'ghost', 'special', 100),
    'Sunsteel Strike': mv('Sunsteel Strike', 'steel', 'physical', 100), 'Shell Side Arm': mv('Shell Side Arm', 'poison', 'special', 90) } };
  const st = (c: any, s: string) => c.stat_stages?.[s] ?? 0;
  it('official: Power Split averages Attack 120 / 70 -> 95, so the foe Tackle does 15 -> 22 with STAB (18 before)', () => {
    const t = turn('Power Split', sm, { base_stats: { ...stats, attack: 50 }, moves_details: sm.moves_details }, { foeMove: 'Tackle' });
    expect([t.a.stored_stats.attack, t.f.stored_stats.attack, t.taken]).toEqual([95, 95, 22]);
  });
  it('official: Guard Split averages Defense 120 / 170 -> 145: the foe Tackle does 16 -> 24 (28 before)', () => {
    const t = turn('Guard Split', sm, { base_stats: { ...stats, defense: 150 }, moves_details: sm.moves_details }, { foeMove: 'Tackle' });
    expect([t.a.stored_stats.defense, t.f.stored_stats.defense, t.taken]).toEqual([145, 145, 24]);
  });
  it('official: Magnetic Flux +1 Def / SpD with Plus, fails without; Syrup Bomb (28) -1 Speed at the end of the turn', () => {
    const flux = turn('Magnetic Flux', { ...sm, ability_id: 'plus' }).a;
    expect([st(flux, 'defense'), st(flux, 'special-defense')]).toEqual([1, 1]);
    expect(st(turn('Magnetic Flux', sm).a, 'defense')).toBe(0);
    const syrup = turn('Syrup Bomb', sm);
    expect([syrup.dealt, st(syrup.f, 'speed')]).toEqual([28, -1]);
  });
  it("official: Moongeist Beam / Sunsteel Strike / Photon Geyser ignore Multiscale (92 / 46 / 64, not halved)", () => {
    expect(turn('Moongeist Beam', sm, { types: ['psychic'], ability_id: 'multiscale' }).dealt).toBe(92);
    expect(turn('Sunsteel Strike', sm, { ability_id: 'multiscale' }).dealt).toBe(46);
    // Attack 170 beats Sp. Atk 120: physical, floor(floor(floor(22 * 100 * 170) / 120) / 50) + 2 = 64
    expect(turn('Photon Geyser', { ...sm, base_stats: { ...stats, attack: 150, speed: 150 } }, { ability_id: 'multiscale' }).dealt).toBe(64);
  });
  it('official: Shell Side Arm goes physical on the lower Defense (69, not 41); a tie is the table\'s call', () => {
    expect(turn('Shell Side Arm', sm, { base_stats: { ...stats, defense: 50 } }).dealt).toBe(69);
    expect(turn('Shell Side Arm', sm).res.rolls.some((r: any) => r.key === 'physicalTie_a_on_f')).toBe(true);
  });
  it('homebrew: custom moves with average_stats, category_by_stat Damage and a bypass_abilities passive', () => {
    const p = (actions: any[]) => ({ event: { id: 'passive', parameters: {} }, conditions: [], actions });
    const Share = { ...hb('Share', 'psychic', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'average_stats', parameters: { target: 'target', stats: 'attack' } }] }], 'status'), accuracy: null };
    const Arm = hb('Arm', 'poison', 90, [p([{ id: 'category_by_stat', parameters: { mode: 'Damage' } }])], 'special');
    const Beam = hb('Beam', 'steel', 100, [p([{ id: 'bypass_abilities', parameters: {} }])]);
    const md = { moves_details: { ...JSON.parse(JSON.stringify(moves)), Share, Arm, Beam } };
    expect(turn('Share', md, { base_stats: { ...stats, attack: 50 } }).a.stored_stats.attack).toBe(95);
    expect(turn('Arm', md, { base_stats: { ...stats, defense: 50 } }).dealt).toBe(69);
    expect(turn('Beam', md, { ability_id: 'multiscale' }).dealt).toBe(46);
  });
});

describe('Special secondaries 2 (PS data/moves.ts throatchop / eeriespell / spite / relicsong)', () => {
  const ss = { moves_details: { ...JSON.parse(JSON.stringify(moves)),
    'Throat Chop': mv('Throat Chop', 'dark', 'physical', 80), 'Hyper Voice': mv('Hyper Voice', 'normal', 'special', 90),
    'Eerie Spell': mv('Eerie Spell', 'psychic', 'special', 80), Spite: mv('Spite', 'ghost', 'status', 0),
    'Relic Song': mv('Relic Song', 'normal', 'special', 75) } };
  const slow = { ...ss, base_stats: { ...stats, speed: 50 } };
  it("official: Throat Chop (37) stops the target's sound moves (throatchop.condition.onBeforeMove)", () => {
    const t = turn('Throat Chop', ss, ss, { foeMove: 'Hyper Voice' });
    expect([t.dealt, t.taken]).toEqual([37, 0]);
    expect(turn('Tackle', ss, ss, { foeMove: 'Hyper Voice' }).taken).toBeGreaterThan(0);
  });
  it("official: Eerie Spell cuts 3 PP and Spite 4 from the target's last move (10 - 1 used -> 6 / 5)", () => {
    expect(turn('Eerie Spell', slow, ss, { foeMove: 'Tackle' }).f.moves_details.Tackle.pp).toBe(6);
    expect(turn('Spite', slow, ss, { foeMove: 'Tackle' }).f.moves_details.Tackle.pp).toBe(5);
    expect(turn('Spite', ss).logs.some(l => l.includes('failed'))).toBe(true);
  });
  it('official: Relic Song turns Meloetta into Pirouette Forme (Normal / Fighting, Speed 128)', () => {
    const a = turn('Relic Song', { ...ss, species_id: 'meloetta', name: 'Meloetta', types: ['normal', 'psychic'] }).a;
    expect([a.species_id, a.types]).toEqual(['meloetta-pirouette', ['normal', 'fighting']]);
  });
  it('homebrew: custom moves with deduct_pp and a Throat Chop status', () => {
    const Drain = hb('Drain', 'ghost', 40, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'deduct_pp', parameters: { target: 'target', amount: 2 } }] }], 'special');
    const Gag = hb('Gag', 'dark', 40, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'Throat Chop' } }] }]);
    const md = { moves_details: { ...JSON.parse(JSON.stringify(ss.moves_details)), Drain, Gag } };
    expect(turn('Drain', { ...md, base_stats: { ...stats, speed: 50 } }, ss, { foeMove: 'Tackle' }).f.moves_details.Tackle.pp).toBe(7);
    expect(turn('Gag', md, ss, { foeMove: 'Hyper Voice' }).taken).toBe(0);
  });
});

describe('Move copying and Last Resort (PS data/moves.ts mimic / sketch onHit, lastresort.onTry)', () => {
  const kit = (names: string[], extra: Record<string, any> = {}) => ({ moves_details: Object.fromEntries(names.map(n => [n, extra[n] || ({
    Mimic: mv('Mimic', 'normal', 'status', 0, null), Sketch: mv('Sketch', 'normal', 'status', 0, null), Splash: moves.Splash,
    Tackle: moves.Tackle, 'Last Resort': mv('Last Resort', 'normal', 'physical', 140) } as any)[n]])) });
  const slow = { base_stats: { ...stats, speed: 50 } };
  it("official: Mimic takes the foe's Tackle at its full 35 PP until switch-out; Sketch keeps it", () => {
    const m = turn('Mimic', { ...kit(['Mimic', 'Sketch', 'Splash']), ...slow }, {}, { foeMove: 'Tackle' }).a;
    expect([Object.keys(m.moves_details), m.moves_details.Tackle.pp, m.mimicked?.slot]).toEqual([['Tackle', 'Sketch', 'Splash'], 35, 'Mimic']);
    const s = turn('Sketch', { ...kit(['Mimic', 'Sketch', 'Splash']), ...slow }, {}, { foeMove: 'Tackle' }).a;
    expect([Object.keys(s.moves_details), s.mimicked]).toEqual([['Mimic', 'Tackle', 'Splash'], undefined]);
    // nothing to copy yet: it fails
    expect(Object.keys(turn('Mimic', kit(['Mimic', 'Splash'])).a.moves_details)).toEqual(['Mimic', 'Splash']);
    // the next battle starts with Mimic back (launchResetUpdates reads battle_state.mimicked)
    const reset = launchResetUpdates({ moves_details: { Tackle: moves.Tackle, Splash: moves.Splash }, battle_state: { mimicked: { move: 'Tackle', slot: 'Mimic', details: { name: 'Mimic' } } } });
    expect(Object.keys(reset!.moves_details)).toEqual(['Mimic', 'Splash']);
  });
  it("data source rule: Mimic copies Take Heart at PokéAPI's 10 PP (max_pp) over PS's 15; PS's 15 fills a move without max_pp", () => {
    const copied = (foeMoves: Record<string, any>) => turn('Mimic', { ...kit(['Mimic', 'Splash']), ...slow }, { moves_details: { ...JSON.parse(JSON.stringify(moves)), ...foeMoves } }, { foeMove: 'Take Heart' }).a.moves_details['Take Heart'];
    expect(copied({ 'Take Heart': { ...moves['Take Heart'], pp: 3, max_pp: 10 } })).toMatchObject({ pp: 10, max_pp: 10 });
    expect(copied({ 'Take Heart': { ...moves['Take Heart'], pp: 3 } })).toMatchObject({ pp: 15, max_pp: 15 });
  });
  it('official: Last Resort (floor(22 * 140 / 50) + 2 = 63) only after every other move was used since entry', () => {
    expect(turn('Last Resort', kit(['Last Resort', 'Tackle'])).dealt).toBe(0);
    expect(turn('Last Resort', { ...kit(['Last Resort', 'Tackle']), moves_used: ['Tackle'] }).dealt).toBe(63);
    expect(turn('Last Resort', kit(['Last Resort'])).dealt).toBe(0);
  });
  it('homebrew: custom moves with copy_last_move and a check_moves_used failure', () => {
    const Copy = { ...hb('Copy', 'normal', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'copy_last_move', parameters: { permanent: true } }] }], 'status'), accuracy: null };
    const Finale = hb('Finale', 'normal', 140, [fails([{ id: 'check_moves_used', parameters: { target: 'self', operator: 'Not Equal To' } }])]);
    expect(Object.keys(turn('Copy', { ...kit(['Copy', 'Splash'], { Copy }), ...slow }, {}, { foeMove: 'Tackle' }).a.moves_details)).toEqual(['Tackle', 'Splash']);
    expect(turn('Finale', kit(['Finale', 'Tackle'], { Finale })).dealt).toBe(0);
    expect(turn('Finale', { ...kit(['Finale', 'Tackle'], { Finale }), moves_used: ['Tackle'] }).dealt).toBe(63);
  });
});

describe('Turn order moves (PS data/moves.ts afteryou / quash onHit, beakblast priorityChargeCallback)', () => {
  const tm = { ...JSON.parse(JSON.stringify(moves)), 'After You': mv('After You', 'normal', 'status', 0, null), Quash: mv('Quash', 'dark', 'status', 0, 100),
    'Beak Blast': mv('Beak Blast', 'flying', 'physical', 100), 'Hyper Voice': mv('Hyper Voice', 'normal', 'special', 90) };
  const four = (acts: Record<string, [string, string]>, extraA: Record<string, any> = {}) => {
    const sp = (s: number) => ({ base_stats: { ...stats, speed: s }, moves_details: tm });
    const A = mon('a', 'player', { ...sp(150), ...extraA }), B = mon('b', 'player', sp(50)), F = mon('f', 'opponent', sp(100)), G = mon('g', 'opponent', sp(80));
    const queued = Object.fromEntries(Object.entries(acts).map(([id, [m, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName: m, targetIds: [t] }]));
    return resolveTurn([A, B, F, G], [A, B, F, G], { active_pokemon_ids: ['a', 'b', 'f', 'g'], queued_actions: queued }, {});
  };
  const first = (logs: string[], a: string, b: string) => logs.findIndex(l => l.includes(a)) < logs.findIndex(l => l.includes(b));
  it('official: After You makes the slow ally move next (b hits f before f hits g)', () => {
    const acts: Record<string, [string, string]> = { a: ['After You', 'b'], b: ['Tackle', 'f'], f: ['Tackle', 'g'], g: ['Splash', 'g'] };
    expect(first(four(acts).logs, 'f took', 'g took')).toBe(true);
    expect(first(four({ ...acts, a: ['Splash', 'a'] }).logs, 'g took', 'f took')).toBe(true);
    expect(turn('After You', { moves_details: tm }).logs.some(l => l.includes('failed'))).toBe(true); // singles
  });
  it('official: Quash sends the target to the end of the turn (b hits g before f hits b)', () => {
    const acts: Record<string, [string, string]> = { a: ['Quash', 'f'], b: ['Tackle', 'g'], f: ['Tackle', 'b'], g: ['Splash', 'g'] };
    expect(first(four(acts).logs, 'g took', 'b took')).toBe(true);
    expect(first(four({ ...acts, a: ['Splash', 'a'] }).logs, 'b took', 'g took')).toBe(true);
  });
  it('official: Beak Blast burns a foe that makes contact with the user before it moves (46 + 200 / 16 burn = 58), not a Hyper Voice user', () => {
    const slow = { moves_details: tm, base_stats: { ...stats, speed: 50 } };
    const burnt = (c: any) => c.status_conditions.some((s: any) => /burn/i.test(s.type));
    const t = turn('Beak Blast', slow, { moves_details: tm }, { foeMove: 'Tackle' });
    expect([t.dealt, burnt(t.f), t.a.status_conditions.some((s: any) => /beak/i.test(s.type))]).toEqual([58, true, false]);
    expect(burnt(turn('Beak Blast', slow, { moves_details: tm }, { foeMove: 'Hyper Voice' }).f)).toBe(false);
  });
  it('homebrew: custom moves with reorder_target Last and charge_status', () => {
    const Hush = { ...hb('Hush', 'dark', 0, [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'reorder_target', parameters: { position: 'Last' } }] }], 'status'), accuracy: null };
    const Spines = hb('Spines', 'bug', 40, [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'charge_status', parameters: { status_name: 'Beak Blast' } }] }]);
    Object.assign(tm, { Hush, Spines });
    expect(first(four({ a: ['Hush', 'f'], b: ['Tackle', 'g'], f: ['Tackle', 'b'], g: ['Splash', 'g'] }).logs, 'g took', 'b took')).toBe(true);
    const t = turn('Spines', { moves_details: tm, base_stats: { ...stats, speed: 50 } }, { moves_details: tm }, { foeMove: 'Tackle' });
    expect(t.f.status_conditions.some((s: any) => /burn/i.test(s.type))).toBe(true);
  });
});

describe('Lock-On and Present (PS data/moves.ts lockon.onHit + condition.onSourceAccuracy, present.onModifyMove)', () => {
  const lm = { ...JSON.parse(JSON.stringify(moves)), 'Lock-On': mv('Lock-On', 'normal', 'status', 0, null), 'Zap Cannon': mv('Zap Cannon', 'electric', 'special', 120, 50),
    Present: mv('Present', 'normal', 'physical', 0) };
  const locked = { moves_details: lm, status_conditions: [{ type: 'Lock-On', turns_left: 2, turns_active: 0, is_volatile: true, target_id: 'f' }] };
  it('official: Lock-On marks the foe; a locked 50% Zap Cannon needs no accuracy roll (floor(22 * 120 / 50) + 2 = 54)', () => {
    const t = turn('Lock-On', { moves_details: lm });
    expect(t.a.status_conditions.find((s: any) => s.type === 'Lock-On')?.target_id).toBe('f');
    expect((turn('Zap Cannon', { moves_details: lm }).res.rolls || []).some((r: any) => r.key.startsWith('willHit_a'))).toBe(true);
    const z = turn('Zap Cannon', locked);
    expect([z.dealt, (z.res.rolls || []).some((r: any) => r.key.startsWith('willHit_a'))]).toEqual([54, false]);
  });
  it('official: Present rolls 40 / 80 / 120 / heal (heal: round(200 / 4) = 50, no damage)', () => {
    const p = (pick: string, foe: Record<string, any> = {}) => turn('Present', { moves_details: lm }, foe, { dm: { rolledPower_a_on_f: pick } });
    expect(p('40').dealt).toBe(turn('Tackle', { moves_details: lm }).dealt);
    expect(p('120').dealt).toBe(54);
    expect(p('heal', { current_hp: 100 }).f.current_hp).toBe(150);
    expect((p('80').res.rolls || []).find((r: any) => r.key === 'rolledPower_a_on_f')?.choices?.map((c: any) => c.value)).toEqual(['40', '80', '120', 'heal']);
  });
  it('official: Present\'s heal fails on a full-HP target (sim/battle-actions.ts runMoveEffects target.hp >= maxhp: -fail heal)', () => {
    const full = turn('Present', { moves_details: lm }, {}, { dm: { rolledPower_a_on_f: 'heal' } });
    expect(full.f.current_hp).toBe(200);
    expect(full.logs.some(l => /But it failed/.test(l))).toBe(true);
    expect(full.logs.some(l => /restored/.test(l))).toBe(false);
  });
  it('homebrew: a rolled heal gated on check_hp_percent < 100 does nothing on a full-HP target', () => {
    const Treat = hb('Treat', 'normal', 0, [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'roll_power', parameters: { choices: '120:50, heal:50' } }] },
      { event: { id: 'on_attack_hit', parameters: {} }, conditions: [{ id: 'check_rolled_power', parameters: { operator: 'Equal To', value: 'heal' } },
        { id: 'check_hp_percent', parameters: { target: 'target', operator: 'Less Than', threshold: 100 } }],
      actions: [{ id: 'restore_hp', parameters: { target: 'target', heal_type: 'Flat HP', amount: '50' } }] }]);
    const t2 = turn('Treat', { moves_details: { ...lm, Treat } }, {}, { dm: { rolledPower_a_on_f: 'heal' } });
    expect([t2.f.current_hp, t2.logs.some(l => /restored/.test(l))]).toEqual([200, false]);
  });
  it('homebrew: custom moves with lock_on and roll_power + check_rolled_power', () => {
    const Aim = { ...hb('Aim', 'normal', 0, [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'lock_on', parameters: {} }] }], 'status'), accuracy: null };
    const Gift = hb('Gift', 'normal', 0, [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'roll_power', parameters: { choices: '120:50, heal:50' } }] },
      { event: { id: 'on_attack_hit', parameters: {} }, conditions: [{ id: 'check_rolled_power', parameters: { operator: 'Equal To', value: 'heal' } }],
        actions: [{ id: 'restore_hp', parameters: { target: 'target', heal_type: 'Flat HP', amount: 'floor([target.max_hp] / 4 + 0.5)' } }] }]);
    Object.assign(lm, { Aim, Gift });
    expect(turn('Aim', { moves_details: lm }).a.status_conditions.some((s: any) => s.target_id === 'f')).toBe(true);
    expect(turn('Gift', { moves_details: lm }, {}, { dm: { rolledPower_a_on_f: '120' } }).dealt).toBe(54);
    expect(turn('Gift', { moves_details: lm }, { current_hp: 100 }, { dm: { rolledPower_a_on_f: 'heal' } }).f.current_hp).toBe(150);
  });
});

describe('Order Up (PS data/moves.ts orderup.onAfterMoveSecondarySelf: the commanding Tatsugiri\'s form)', () => {
  const om = { ...JSON.parse(JSON.stringify(moves)), 'Order Up': mv('Order Up', 'dragon', 'physical', 80) };
  const commanded = (tatsu: Record<string, any>, moveName = 'Order Up', extraMoves: Record<string, any> = {}) => {
    const d = mon('d', 'player', { name: 'Dondozo', species_id: 'dondozo', moves_details: { ...om, ...extraMoves },
      status_conditions: [{ type: 'Commanded', is_volatile: true, turns_active: 0, source_id: 't', source_side: 'player' }] });
    const t = mon('t', 'player', { species_id: 'tatsugiri-curly', ...tatsu, status_conditions: [{ type: 'Commanding', is_volatile: true, turns_active: 0 }] });
    const f = mon('f', 'opponent');
    const res = resolveTurn([d, t, f], [d, t, f], { active_pokemon_ids: ['d', 't', 'f'],
      queued_actions: { d: { pokemonId: 'd', type: 'FIGHT', moveName, targetIds: ['f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
    const stages = res.updatedCombatants!.find((c: any) => c.id === 'd').stat_stages || {};
    return [stages.attack || 0, stages.defense || 0, stages.speed || 0];
  };
  it('official: Curly (tatsugiri) +1 Atk, Droopy +1 Def, Stretchy +1 Spe; nothing without a commander', () => {
    expect(commanded({ name: 'tatsugiri' })).toEqual([1, 0, 0]);
    expect(commanded({ name: 'tatsugiri-droopy', species_id: 'tatsugiri-droopy' })).toEqual([0, 1, 0]);
    expect(commanded({ name: 'tatsugiri-stretchy', species_id: 'tatsugiri-stretchy' })).toEqual([0, 0, 1]);
    const lone = mon('d', 'player', { moves_details: om });
    const f = mon('f', 'opponent');
    const res = resolveTurn([lone, f], [lone, f], { active_pokemon_ids: ['d', 'f'], queued_actions: { d: { pokemonId: 'd', type: 'FIGHT', moveName: 'Order Up', targetIds: ['f'] } } }, {});
    expect(res.updatedCombatants!.find((c: any) => c.id === 'd').stat_stages?.attack || 0).toBe(0);
  });
  it('homebrew: a custom move reading the status source\'s form (check_form via_status)', () => {
    const Rally = hb('Rally', 'normal', 40, [{ event: { id: 'on_after_move', parameters: {} }, conditions: [
      { id: 'check_form', parameters: { target: 'self', via_status: 'Commanded', operator: 'Equal To', form_suffix: 'stretchy' } }],
    actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Speed', stages: 2 } }] }]);
    expect(commanded({ name: 'tatsugiri-stretchy', species_id: 'tatsugiri-stretchy' }, 'Rally', { Rally })).toEqual([0, 0, 2]);
    expect(commanded({ name: 'tatsugiri-droopy', species_id: 'tatsugiri-droopy' }, 'Rally', { Rally })).toEqual([0, 0, 0]);
  });
});
