// Wave 6 held items (PS data/items.ts): power boosters, hit reactions, terrain seeds / Room Service, Throat Spray,
// Clear Amulet, Assault Vest. L50, base 100 everywhere (120), Water user vs a Normal target (no STAB, neutral):
// damage = floor(22 * BP / 50) + 2.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { launchResetUpdates } from '../battleSetup';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100) => ({ name, type, category, power, accuracy });
const moves: Record<string, any> = {
  Tackle: mv('Tackle', 'normal', 'physical', 40),
  Moonblast: mv('Moonblast', 'fairy', 'special', 95),
  'Flash Cannon': mv('Flash Cannon', 'steel', 'special', 80),
  'Mega Punch': mv('Mega Punch', 'normal', 'physical', 80, 85),
  'Water Gun': mv('Water Gun', 'water', 'special', 40),
  'Leaf Blade': mv('Leaf Blade', 'grass', 'physical', 90),
  'Earth Power': mv('Earth Power', 'ground', 'special', 90),
  'Hyper Voice': mv('Hyper Voice', 'normal', 'special', 90),
  Growl: mv('Growl', 'normal', 'status', 0),
  'Parting Shot': mv('Parting Shot', 'dark', 'status', 0),
  Splash: mv('Splash', 'normal', 'status', 0, null),
  Flamethrower: mv('Flamethrower', 'fire', 'special', 90),
  'Weather Ball': mv('Weather Ball', 'normal', 'special', 50),
  Thunder: mv('Thunder', 'electric', 'special', 110, 70),
  'Simple Beam': mv('Simple Beam', 'normal', 'status', 0)
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
/** a (fast, Water) uses `move` on f (Normal); f uses `foeMove` on a. */
const turn = (move: string, user: Record<string, any> = {}, foe: Record<string, any> = {}, opts: { foeMove?: string; session?: any } = {}) => {
  const a = mon('a', 'player', user), f = mon('f', 'opponent', foe);
  const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], ...opts.session,
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [move === 'Splash' ? 'a' : 'f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: opts.foeMove || 'Splash', targetIds: [opts.foeMove ? 'a' : 'f'] } }
  }, {});
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { a: get('a'), f: get('f'), dealt: 200 - get('f').current_hp, taken: 200 - get('a').current_hp, logs: res.logs as string[] };
};
const item = (triggers: any[]) => ({ held_item_id: 'homebrew-charm', custom_held_item: { name: 'Charm', triggers } });

describe('Power items (PS onBasePower chainModify)', () => {
  it('official: Pixie Plate / Fairy Feather 95 -> 114 BP = 52 (43 without)', () => {
    expect(turn('Moonblast').dealt).toBe(43);
    expect(turn('Moonblast', { held_item_id: 'pixie-plate' }).dealt).toBe(52);
    expect(turn('Moonblast', { held_item_id: 'fairy-feather' }).dealt).toBe(52);
  });
  it('official: Adamant Crystal on Dialga-Origin (Steel 80 -> 96 BP = 44), nothing on others; an Ogerpon mask boosts Tackle 40 -> 48 BP = 23', () => {
    expect(turn('Flash Cannon', { species_id: 'dialga-origin', held_item_id: 'adamant-crystal' }).dealt).toBe(44);
    expect(turn('Flash Cannon', { species_id: 'lapras', held_item_id: 'adamant-crystal' }).dealt).toBe(37);
    expect(turn('Tackle', { species_id: 'ogerpon-wellspring', held_item_id: 'wellspring-mask' }).dealt).toBe(23);
  });
  it('official: Normal Gem 40 -> 52 BP = 24 and is used up', () => {
    const t = turn('Tackle', { held_item_id: 'normal-gem' });
    expect(t.dealt).toBe(24);
    expect(t.a.held_item_consumed).toBe(true);
  });
  it('official: Punching Glove 80 -> 88 BP = 40, and the punch no longer makes contact (no Rocky Helmet recoil)', () => {
    const t = turn('Mega Punch', { held_item_id: 'punching-glove' }, { held_item_id: 'rocky-helmet' });
    expect(t.dealt).toBe(40);
    expect(t.taken).toBe(0);
  });
});

describe('Hit reactions (PS onDamagingHit)', () => {
  it('official: Absorb Bulb +1 SpA on a Water hit; Weakness Policy +2 / +2 on a super-effective hit; both used up', () => {
    const bulb = turn('Water Gun', {}, { held_item_id: 'absorb-bulb' });
    expect(bulb.f.stat_stages['special-attack']).toBe(1);
    expect(bulb.f.held_item_consumed).toBe(true);
    const policy = turn('Splash', {}, { held_item_id: 'weakness-policy', types: ['normal'] }, { foeMove: 'Tackle' });
    expect(policy.f.stat_stages.attack ?? 0).toBe(0); // not hit
    const wp = turn('Leaf Blade', {}, { held_item_id: 'weakness-policy', types: ['water'] });
    expect(wp.f.stat_stages.attack).toBe(2);
    expect(wp.f.stat_stages['special-attack']).toBe(2);
  });
  it('official: Rocky Helmet costs a contact attacker floor(200 / 6) = 33', () => {
    expect(turn('Tackle', {}, { held_item_id: 'rocky-helmet' }).taken).toBe(33);
  });
  it('official: Air Balloon makes the holder immune to Ground until a hit pops it', () => {
    const t = turn('Earth Power', {}, { held_item_id: 'air-balloon' });
    expect(t.dealt).toBe(0);
    const popped = turn('Tackle', {}, { held_item_id: 'air-balloon' });
    expect(popped.f.held_item_consumed).toBe(true);
  });
  it('homebrew: a custom item with contact_recoil and a type-hit boost', () => {
    const charm = item([
      { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'contact_recoil', parameters: { percent: '1/4' } }] },
      { event: { id: 'on_damage_taken', parameters: { damage_type: 'Any' } }, conditions: [{ id: 'check_move_type', parameters: { operator: 'Equal To', value: 'normal' } }], actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Defense', stages: 1 } }] }
    ]);
    const t = turn('Tackle', {}, charm);
    expect(t.taken).toBe(50);
    expect(t.f.stat_stages.defense).toBe(1);
  });
});

describe('Field reactions: terrain seeds, Room Service (PS onStart / onTerrainChange / onAnyPseudoWeatherChange)', () => {
  it('official: Electric Seed +1 Def in Electric Terrain; Room Service -1 Spe under Trick Room; both used up', () => {
    const seed = turn('Splash', { held_item_id: 'electric-seed' }, {}, { session: { field_effects: { terrain: 'Electric' } } });
    expect(seed.a.stat_stages.defense).toBe(1);
    expect(seed.a.held_item_consumed).toBe(true);
    const room = turn('Splash', { held_item_id: 'room-service' }, {}, { session: { field_effects: { room: 'Trick Room' } } });
    expect(room.a.stat_stages.speed).toBe(-1);
  });
  it('homebrew: a custom item reacting to a room (check_room)', () => {
    const charm = item([{ event: { id: 'on_update', parameters: {} }, conditions: [{ id: 'check_room', parameters: { operator: 'Equal To', value: 'Magic Room' } }], actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Attack', stages: 1 } }, { id: 'consume_held_item', parameters: { target: 'self' } }] }]);
    expect(turn('Splash', charm, {}, { session: { field_effects: { room: 'Magic Room' } } }).a.stat_stages.attack).toBe(1);
  });
});

describe('Eject Button / Red Card (PS ejectbutton / redcard onAfterMoveSecondary)', () => {
  const run = (holderItem: Record<string, any>, move = 'Tackle') => {
    const a = mon('a', 'player'), f = mon('f', 'opponent', holderItem), a2 = mon('a2', 'player'), f2 = mon('f2', 'opponent');
    const res = resolveTurn([a, f], [a, f, a2, f2], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
    return res;
  };
  it('official: Eject Button sends the holder out (a replacement is queued) and is used up', () => {
    const res = run({ held_item_id: 'eject-button' });
    expect(res.sessionUpdates.replacement_queue?.some((r: any) => r.pokemonId === 'f' && r.reason === 'eject-button')).toBe(true);
    expect(res.updatedCombatants!.find((c: any) => c.id === 'f').held_item_consumed).toBe(true);
  });
  it('official: Red Card drags the attacker out for a teammate', () => {
    const res = run({ held_item_id: 'red-card' });
    expect(res.sessionUpdates.active_pokemon_ids).toContain('a2');
    expect(res.sessionUpdates.active_pokemon_ids).not.toContain('a');
  });
  it('homebrew: a custom item with eject_on_hit', () => {
    const res = run(item([{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'eject_on_hit', parameters: { who: 'attacker' } }] }]));
    expect(res.sessionUpdates.active_pokemon_ids).toContain('a2');
  });
});

describe('Eviolite (PS data/items.ts eviolite onModifyDef / onModifySpD, species.nfe from data/pokedex.ts evos)', () => {
  it('official: Tackle on a Chansey holding Eviolite: Def 120 -> 180 = floor(floor(22*40*120/180)/50)+2 = 13 (19 without); a Blissey gets nothing', () => {
    expect(turn('Tackle', {}, { species_id: 'chansey' }).dealt).toBe(19);
    expect(turn('Tackle', {}, { species_id: 'chansey', held_item_id: 'eviolite' }).dealt).toBe(13);
    expect(turn('Tackle', {}, { species_id: 'blissey', held_item_id: 'eviolite' }).dealt).toBe(19);
  });
  it('homebrew: a homebrew species with nfe: true and a custom item gated by check_nfe', () => {
    const charm = item([{ event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_nfe', parameters: { target: 'self', operator: 'Equal To' } }], actions: [{ id: 'multiply_stat', parameters: { stat: 'Defense', multiplier: 1.5 } }] }]);
    expect(turn('Tackle', {}, { species_id: 'homebrew-pup', nfe: true, ...charm }).dealt).toBe(13);
    expect(turn('Tackle', {}, { species_id: 'homebrew-pup', ...charm }).dealt).toBe(19);
  });
});

describe('Utility Umbrella (PS data/items.ts utilityumbrella, sim/pokemon.ts effectiveWeather)', () => {
  const sun = { session: { field_effects: { weather: 'Sunshine' } } };
  const rain = { session: { field_effects: { weather: 'Rain' } } };
  it("official: sun's 1.5x on Flamethrower (41 -> 61) is gone when the TARGET holds it (PS sunnyday.onWeatherModifyDamage defender.effectiveWeather)", () => {
    expect(turn('Flamethrower', {}, {}, sun).dealt).toBe(61);
    expect(turn('Flamethrower', {}, { held_item_id: 'utility-umbrella' }, sun).dealt).toBe(41);
    expect(turn('Flamethrower', { held_item_id: 'utility-umbrella' }, {}, sun).dealt).toBe(61);
  });
  it("official: the user's umbrella keeps Weather Ball a 50 BP Normal move in rain (24); Thunder in rain still needs a roll on an umbrella target", () => {
    expect(turn('Weather Ball', { held_item_id: 'utility-umbrella' }, {}, rain).dealt).toBe(24);
    expect(turn('Weather Ball', {}, {}, rain).dealt).not.toBe(24);
    const a = mon('a', 'player'), f = mon('f', 'opponent', { held_item_id: 'utility-umbrella' });
    const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], field_effects: { weather: 'Rain' },
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Thunder', targetIds: ['f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
    expect(res.rolls.some((r: any) => r.key.startsWith('willHit_a_with_Thunder'))).toBe(true);
  });
  it('official: Protosynthesis still starts under the umbrella (PS protosynthesis reads field.isWeather)', () => {
    // Atk 120 x 5325/4096 = 156: Tackle floor(floor(22*40*156/120)/50)+2 = 24 (19 without the boost)
    expect(turn('Tackle', { ability_id: 'protosynthesis', held_item_id: 'utility-umbrella', base_stats: stats }, {}, sun).dealt).toBe(24);
  });
  it('homebrew: a custom item with ignore_weather Sandstorm keeps Weather Ball Normal in a sandstorm', () => {
    const charm = item([{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'ignore_weather', parameters: { weathers: ['Sandstorm'] } }] }]);
    // 24 + the sandstorm's 1/16 chip (12) on the Normal target; without it Rock 100 BP = 46 + 12
    expect(turn('Weather Ball', charm, {}, { session: { field_effects: { weather: 'Sandstorm' } } }).dealt).toBe(36);
    expect(turn('Weather Ball', {}, {}, { session: { field_effects: { weather: 'Sandstorm' } } }).dealt).toBe(58);
  });
});

describe('Ability Shield, Ring Target, Adrenaline Orb', () => {
  it("official: Ability Shield (PS abilityshield onSetAbility; Mold Breaker via sim/battle.ts suppressingAbility): Simple Beam fails, a Mold Breaker's Earth Power still misses the Levitate holder", () => {
    expect(turn('Simple Beam', {}, { ability_id: 'levitate' }).f.ability_id).toBe('simple');
    expect(turn('Simple Beam', {}, { ability_id: 'levitate', held_item_id: 'ability-shield' }).f.ability_id).toBe('levitate');
    expect(turn('Earth Power', { ability_id: 'mold-breaker' }, { ability_id: 'levitate' }).dealt).toBeGreaterThan(0);
    expect(turn('Earth Power', { ability_id: 'mold-breaker' }, { ability_id: 'levitate', held_item_id: 'ability-shield' }).dealt).toBe(0);
  });
  it('official: Ring Target (PS ringtarget onNegateImmunity false): Tackle hits a Ghost holder for 19 (0 without)', () => {
    expect(turn('Tackle', {}, { types: ['ghost'] }).dealt).toBe(0);
    expect(turn('Tackle', {}, { types: ['ghost'], held_item_id: 'ring-target' }).dealt).toBe(19);
  });
  const intimidated = (holder: Record<string, any>) => {
    const a = mon('a', 'player'), f = mon('f', 'opponent', holder), g = mon('g', 'player', { ability_id: 'intimidate' });
    const res = resolveTurn([a, f], [a, f, g], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'g' }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
    return res.updatedCombatants!.find((c: any) => c.id === 'f');
  };
  it('official: Adrenaline Orb (PS adrenalineorb.onAfterBoost): Intimidate -> -1 Atk, +1 Spe, used up; also when Clear Body blocks the drop; not at -6 Attack', () => {
    const f = intimidated({ held_item_id: 'adrenaline-orb' });
    expect(f.stat_stages.attack).toBe(-1);
    expect(f.stat_stages.speed).toBe(1);
    expect(f.held_item_consumed).toBe(true);
    const blocked = intimidated({ held_item_id: 'adrenaline-orb', ability_id: 'clear-body' });
    expect(blocked.stat_stages.attack ?? 0).toBe(0);
    expect(blocked.stat_stages.speed).toBe(1);
    expect(intimidated({ held_item_id: 'adrenaline-orb', stat_stages: { attack: -6 } }).stat_stages.speed ?? 0).toBe(0);
  });
  it('homebrew: custom items with protect_ability / negate_type_immunity / an even_if_blocked intimidate_reaction', () => {
    const rule = (id: string, parameters: Record<string, any> = {}) => item([{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id, parameters }] }]);
    expect(turn('Simple Beam', {}, { ability_id: 'levitate', ...rule('protect_ability') }).f.ability_id).toBe('levitate');
    expect(turn('Tackle', {}, { types: ['ghost'], ...rule('negate_type_immunity') }).dealt).toBe(19);
    expect(intimidated({ ability_id: 'clear-body', ...rule('intimidate_reaction', { stat: 'Defense', stages: 2, even_if_blocked: true }) }).stat_stages.defense).toBe(2);
  });
});

describe('Rusted Sword / Shield (PS pokedex.ts zaciancrowned / zamazentacrowned requiredItem + battleOnly; sim/battle.ts Iron Head -> Behemoth Blade / Bash)', () => {
  const lead = (extra: Record<string, any>) => {
    const z = mon('a', 'player', { turns_on_field: undefined, moves_details: { 'Iron Head': { name: 'Iron Head', type: 'steel', category: 'physical', power: 80, accuracy: 100, pp: 15 }, Splash: moves.Splash }, ...extra });
    const f = mon('f', 'opponent');
    const res = resolveTurn([z, f], [z, f], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Splash', targetIds: ['a'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
    return res.updatedCombatants!.find((c: any) => c.id === 'a');
  };
  it('official: Zacian holding the Rusted Sword enters as Zacian-Crowned (Fairy / Steel, Atk 150, Intrepid Sword +1 Atk) and its Iron Head is Behemoth Blade (100 BP, 5 PP)', () => {
    const z = lead({ species_id: 'zacian', name: 'Zacian', ability_id: 'intrepid-sword', held_item_id: 'rusted-sword' });
    expect(z.species_id).toBe('zacian-crowned');
    expect(z.types).toEqual(['fairy', 'steel']);
    expect(z.base_stats.attack).toBe(150);
    expect(z.stat_stages.attack).toBe(1);
    expect(z.moves_details['Behemoth Blade']).toMatchObject({ power: 100, type: 'steel', pp: 5 });
    expect(z.moves_details['Iron Head']).toBeUndefined();
    expect(lead({ species_id: 'zamazenta', name: 'Zamazenta', held_item_id: 'rusted-shield' }).moves_details['Behemoth Bash']).toBeTruthy();
    expect(lead({ species_id: 'zacian', name: 'Zacian', held_item_id: 'leftovers' }).species_id).toBe('zacian');
    // the next battle's launch restores Zacian and its Iron Head
    const reset = launchResetUpdates(z)!;
    expect(reset.species_id).toBe('zacian');
    expect(Object.keys(reset.moves_details)).toEqual(['Iron Head', 'Splash']);
  });
  it("data source rule: PokéAPI's prefetched Crowned form and Behemoth Blade (form_stats) win over PS's; PS fills what it lacks", () => {
    const z = lead({ species_id: 'zacian', name: 'Zacian', held_item_id: 'rusted-sword', form_stats: { 'zacian-crowned': {
      base_stats: { ...stats, attack: 151 }, types: ['fairy', 'steel'], ability_id: '', weight: 355.5, sprite_url: 'crowned.png',
      moves: { behemothblade: { name: 'behemoth blade', type: 'steel', category: 'physical', power: 101, accuracy: 100, pp: 6, max_pp: 6, priority: 0 } } } } });
    expect([z.base_stats.attack, z.weight, z.sprite_url]).toEqual([151, 355.5, 'crowned.png']);
    expect(z.moves_details['Behemoth Blade']).toMatchObject({ power: 101, pp: 6, max_pp: 6 });
    // no PokéAPI ability for the form: PS's (Intrepid Sword stays Zacian-Crowned's ability)
    expect(z.ability_id).toBe('intrepid-sword');
  });
  it('homebrew: a homebrew species with its own item transformation (kind item) and a prefetched form', () => {
    const z = lead({ species_id: 'homebrew-knight', held_item_id: 'homebrew-blade',
      transformations: [{ kind: 'item', label: 'Armed', item: 'homebrew-blade', into: 'homebrew-knight-armed', moves: { ironhead: 'behemothblade' } }],
      form_stats: { 'homebrew-knight-armed': { base_stats: { ...stats, attack: 150 }, types: ['steel'] } } });
    expect(z.species_id).toBe('homebrew-knight-armed');
    expect(z.types).toEqual(['steel']);
    expect(z.moves_details['Behemoth Blade']).toBeTruthy();
  });
});

describe('Eject Pack (PS data/items.ts ejectpack onAfterBoost + onAnyAfterMove)', () => {
  const run = (aItem: Record<string, any>, fItem: Record<string, any>, move: string) => {
    const a = mon('a', 'player', aItem), f = mon('f', 'opponent', fItem), a2 = mon('a2', 'player'), f2 = mon('f2', 'opponent');
    return resolveTurn([a, f], [a, f, a2, f2], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
  };
  const ejected = (res: any, id: string) => res.sessionUpdates.replacement_queue?.some((r: any) => r.pokemonId === id && r.reason === 'eject-pack');
  it("official: the foe's Growl lowers the holder's Attack -> it switches out, item used up; no drop, no switch", () => {
    const res = run({}, { held_item_id: 'eject-pack' }, 'Growl');
    expect(ejected(res, 'f')).toBe(true);
    expect(res.updatedCombatants!.find((c: any) => c.id === 'f').held_item_consumed).toBe(true);
    expect(ejected(run({}, { held_item_id: 'eject-pack' }, 'Tackle'), 'f')).toBeFalsy();
  });
  it('official: not after Parting Shot (PS activeMove.id === partingshot)', () => {
    expect(ejected(run({}, { held_item_id: 'eject-pack' }, 'Parting Shot'), 'f')).toBeFalsy();
  });
  it('homebrew: a custom item with eject_on_drop', () => {
    const res = run({}, item([{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'eject_on_drop', parameters: {} }] }]), 'Growl');
    expect(ejected(res, 'f')).toBe(true);
  });  // f switches to an Intimidate g before a (holding the pack) moves: PS ejectpack.onAnySwitchIn sends a out at once,
  // so its Tackle never happens (old: it tackled g first, then left)
  const switchIn = (aItem: Record<string, any>) => {
    const a = mon('a', 'player', aItem), f = mon('f', 'opponent'), g = mon('g', 'opponent', { ability_id: 'intimidate' }), a2 = mon('a2', 'player');
    const res = resolveTurn([a, f], [a, f, g, a2], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Tackle', targetIds: ['f'] }, f: { pokemonId: 'f', type: 'SWITCH', newPokemonId: 'g' } } }, {});
    return { res, g: res.updatedCombatants!.find((c: any) => c.id === 'g') };
  };
  it('official: an Intimidate switch-in ejects the holder before it moves (ejectpack.onAnySwitchIn)', () => {
    const { res, g } = switchIn({ held_item_id: 'eject-pack' });
    expect([ejected(res, 'a'), g.current_hp]).toEqual([true, 200]);
  });
  it('homebrew: a custom eject_on_drop item reacts on the switch-in too', () => {
    const { res, g } = switchIn(item([{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'eject_on_drop', parameters: {} }] }]));
    expect([ejected(res, 'a'), g.current_hp]).toEqual([true, 200]);
  });
});

describe('Throat Spray, Clear Amulet, Assault Vest', () => {
  it('official: Throat Spray +1 SpA after a sound move', () => {
    const t = turn('Hyper Voice', { held_item_id: 'throat-spray' });
    expect(t.a.stat_stages['special-attack']).toBe(1);
    expect(t.a.held_item_consumed).toBe(true);
  });
  it('official: Clear Amulet blocks the foe\'s Growl', () => {
    expect(turn('Splash', { held_item_id: 'clear-amulet' }, {}, { foeMove: 'Growl' }).a.stat_stages.attack ?? 0).toBe(0);
  });
  it('official: Assault Vest: Water Gun on SpD 180 = 13 x 1.5 STAB = 19 (28 without); the holder can\'t use Growl', () => {
    expect(turn('Water Gun').dealt).toBe(28);
    expect(turn('Water Gun', {}, { held_item_id: 'assault-vest' }).dealt).toBe(19);
    const t = turn('Growl', { held_item_id: 'assault-vest' });
    expect(t.f.stat_stages.attack ?? 0).toBe(0);
    expect(t.logs.some(l => l.includes("can't use the status move"))).toBe(true);
  });
  it('homebrew: a custom item with disable_status_moves', () => {
    const t = turn('Growl', item([{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'disable_status_moves', parameters: {} }] }]));
    expect(t.f.stat_stages.attack ?? 0).toBe(0);
  });
});
