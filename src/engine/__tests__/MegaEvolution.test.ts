// Mega Evolution, Primal Reversion and Mega Stone item locks (PS sim/battle-actions.ts canMegaEvo / runMegaEvo,
// sim/battle-queue.ts megaEvo order 104, sim/battle.ts gen 8+ speed re-sort, sim/pokemon.ts formeChange; data/items.ts
// megaStone / onTakeItem, redorb / blueorb onSwitchIn). L50; speed = floor((2B + 31) / 2) + 5.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { buildCombatants, launchResetUpdates } from '../battleSetup';
import { hasKeyStone, transformationOption } from '../transformations';

const base = (spe: number) => ({ hp: 65, attack: 90, defense: 40, 'special-attack': 45, 'special-defense': 80, speed: spe });
const moves: Record<string, any> = {
  Splash: { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null },
  'Knock Off': { name: 'Knock Off', type: 'dark', category: 'physical', power: 65, accuracy: 100 },
  'Dragon Ascent': { name: 'Dragon Ascent', type: 'flying', category: 'physical', power: 120, accuracy: 100 }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 150, max_hp: 150, ability_id: 'none', owner_id: side === 'player' ? 'ash' : 'gary',
  base_stats: base(100), stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const beedrill = (extra: Record<string, any> = {}) => mon('b', 'player', {
  name: 'beedrill', species_id: 'beedrill', types: ['bug', 'poison'], ability_id: 'swarm', weight: 29.5, base_stats: base(75),
  held_item_id: 'beedrillite', has_key_stone: true, ...extra
});
const act = (move: string, target: string, extra: Record<string, any> = {}) => ({ type: 'FIGHT', moveName: move, targetIds: [target], ...extra });
const turn = (active: any[], queued: Record<string, any>, session: Record<string, any> = {}) => {
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions: Object.fromEntries(Object.entries(queued).map(([id, a]) => [id, { pokemonId: id, ...a }])), ...session }, {});
  return Object.assign((id: string) => res.updatedCombatants!.find((c: any) => c.id === id), { res });
};
const firstMover = (logs: string[]) => logs.find(l => / used /.test(l));

describe('Mega Evolution (PS sim/battle-actions.ts canMegaEvo / runMegaEvo; sim/pokemon.ts formeChange isPermanent)', () => {
  it('official: Beedrill + Beedrillite + Key Stone becomes Mega Beedrill before moves: PS stats, types, Adaptability, 40.5 kg', () => {
    const get = turn([beedrill(), mon('f', 'opponent')], { b: act('Splash', 'b', { transform: true }), f: act('Splash', 'f') });
    const b = get('b');
    expect(b.species_id).toBe('beedrill-mega');
    expect(b.base_stats).toEqual({ hp: 65, attack: 150, defense: 40, 'special-attack': 15, 'special-defense': 80, speed: 145 });
    expect(b.types).toEqual(['bug', 'poison']);
    expect(b.ability_id).toBe('adaptability');
    expect(b.weight).toBe(40.5);
    expect(get.res.logs.some(l => /Mega Evolved into Beedrill-Mega/.test(l))).toBe(true);
    expect(get.res.sessionUpdates.transformations_used).toEqual({ ash: ['mega'] });
  });
  it('official: the turn order uses the Mega form\'s Speed (gen 8+): Beedrill 95 Speed is slower than the foe\'s 120, Mega Beedrill\'s 165 is faster', () => {
    const plain = turn([beedrill(), mon('f', 'opponent')], { b: act('Splash', 'b'), f: act('Splash', 'f') });
    expect(firstMover(plain.res.logs)).toMatch(/^.*\bf\b.* used/);
    const mega = turn([beedrill(), mon('f', 'opponent')], { b: act('Splash', 'b', { transform: true }), f: act('Splash', 'f') });
    expect(firstMover(mega.res.logs)).toMatch(/beedrill used/i);
  });
  it('official: needs the Key Stone, its own Mega Stone, and the trainer\'s one Mega per battle', () => {
    expect(transformationOption(beedrill({ has_key_stone: false }), {})).toBeUndefined();
    expect(transformationOption(beedrill({ held_item_id: 'charizardite-x' }), {})).toBeUndefined();
    expect(transformationOption(beedrill({ held_item_id: 'beedrillite', held_item_consumed: true }), {})).toBeUndefined();
    expect(transformationOption(beedrill(), { transformations_used: { ash: ['mega'] } })).toBeUndefined();
    expect(transformationOption(beedrill(), { transformations_used: { gary: ['mega'] } })?.into).toBe('beedrillmega');
  });
  it('official: two of one trainer\'s Pokémon toggle Mega in the same turn: only the faster one Mega Evolves', () => {
    const zard = mon('z', 'player', { name: 'charizard', species_id: 'charizard', types: ['fire', 'flying'], ability_id: 'blaze', held_item_id: 'charizardite-y', has_key_stone: true, base_stats: base(100) });
    const get = turn([beedrill(), zard, mon('f', 'opponent')], { b: act('Splash', 'b', { transform: true }), z: act('Splash', 'z', { transform: true }), f: act('Splash', 'f') });
    expect(get('z').species_id).toBe('charizard-mega-y');
    expect(get('b').species_id).not.toBe('beedrill-mega');
  });
  it('official: the new ability starts at once: Mega Charizard Y\'s Drought sets the sun (PS setAbility -> Start)', () => {
    const zard = mon('z', 'player', { name: 'charizard', species_id: 'charizard', types: ['fire', 'flying'], ability_id: 'blaze', held_item_id: 'charizardite-y', has_key_stone: true });
    const get = turn([zard, mon('f', 'opponent')], { z: act('Splash', 'z', { transform: true }), f: act('Splash', 'f') }, { field_effects: {} });
    expect(get('z').ability_id).toBe('drought');
    expect(String(get.res.sessionUpdates.field_effects.weather).toLowerCase()).toMatch(/sun/);
  });
  it('official: Rayquaza Mega Evolves with Dragon Ascent and no stone (PS canMegaEvo requiredMove)', () => {
    const ray = mon('r', 'player', { name: 'rayquaza', species_id: 'rayquaza', types: ['dragon', 'flying'], ability_id: 'air-lock', has_key_stone: true, moveset: ['dragon-ascent'] });
    expect(transformationOption(ray, {})?.into).toBe('rayquazamega');
    expect(transformationOption({ ...ray, moveset: [], moves_details: { Splash: moves.Splash } }, {})).toBeUndefined();
  });
  it('official: it lasts the battle and the battle-start cleanup restores Beedrill (ability, weight, stats)', () => {
    const get = turn([beedrill(), mon('f', 'opponent')], { b: act('Splash', 'b', { transform: true }), f: act('Splash', 'f') });
    const reset = launchResetUpdates(get('b'))!;
    expect(reset.species_id).toBe('beedrill');
    expect(reset.ability_id).toBe('swarm');
    expect(reset.weight).toBe(29.5);
    expect(reset.base_stats.speed).toBe(75);
  });
  it("data source rule: PokéAPI's prefetched Mega form (form_stats) wins over PS's stats, types, ability, weight; PS fills a missing ability", () => {
    const api = { base_stats: { ...base(146), attack: 151 }, types: ['bug', 'flying'], ability_id: 'sniper', weight: 41, sprite_url: 'beedrill-mega.png' };
    const b = turn([beedrill({ form_stats: { 'beedrill-mega': api } }), mon('f', 'opponent')], { b: act('Splash', 'b', { transform: true }), f: act('Splash', 'f') })('b');
    expect([b.base_stats.attack, b.base_stats.speed, b.types, b.ability_id, b.weight, b.sprite_url]).toEqual([151, 146, ['bug', 'flying'], 'sniper', 41, 'beedrill-mega.png']);
    // PokéAPI has no ability for some new Megas (Heatran-Mega...): PS's fills it
    const noAbility = turn([beedrill({ form_stats: { 'beedrill-mega': { ...api, ability_id: '' } } }), mon('f', 'opponent')], { b: act('Splash', 'b', { transform: true }), f: act('Splash', 'f') })('b');
    expect([noAbility.ability_id, noAbility.base_stats.attack]).toEqual(['adaptability', 151]);
  });
  // Legends Z-A Megas PokéAPI lists no ability for (DATA_SOURCES "Snapshots"): PS's pokedex.ts fills it. Tatsugiri's
  // and Magearna-Original's formes are 'Curly-Mega' / 'Original-Mega', which build-ps-data used to skip.
  it.each([
    ['zygarde', 'zygarde-mega', 'aura-break'], ['magearna', 'magearna-mega', 'soul-heart'], ['magearna-original', 'magearna-original-mega', 'soul-heart'],
    ['tatsugiri-curly', 'tatsugiri-curly-mega', 'commander'], ['tatsugiri-droopy', 'tatsugiri-droopy-mega', 'commander'],
    ['tatsugiri-stretchy', 'tatsugiri-stretchy-mega', 'commander'],
  ])('data source rule: %s -> %s with no PokéAPI ability takes PS\'s (%s); PokéAPI stats still win', (species, into, ability) => {
    const api = { base_stats: base(123), types: ['dragon'], ability_id: '', weight: 30, sprite_url: '' };
    const c = mon('z', 'player', { name: species, species_id: species, ability_id: 'none', held_item_id: 'z-stone', has_key_stone: true,
      transformations: [{ kind: 'mega', label: 'Mega Evolve', item: 'z-stone', into }], form_stats: { [into]: api } });
    const z = turn([c, mon('f', 'opponent')], { z: act('Splash', 'z', { transform: true }), f: act('Splash', 'f') }, { field_effects: {} })('z');
    expect([z.species_id, z.ability_id, z.base_stats.speed, z.types]).toEqual([into, ability, 123, ['dragon']]);
  });
  it('homebrew: a homebrew species with its own Mega form and stone (form data prefetched into form_stats)', () => {
    const pyro = mon('p', 'player', {
      name: 'Pyrofox', species_id: 'pyrofox', types: ['fire'], ability_id: 'blaze', weight: 12, held_item_id: 'pyrofoxite', has_key_stone: true,
      transformations: [{ kind: 'mega', label: 'Mega Evolve', item: 'pyrofoxite', into: 'pyrofox-mega' }],
      form_stats: { 'pyrofox-mega': { base_stats: base(200), types: ['fire', 'dragon'], ability_id: 'drought', weight: 50, sprite_url: 'mega.png' } }
    });
    const get = turn([pyro, mon('f', 'opponent')], { p: act('Splash', 'p', { transform: true }), f: act('Splash', 'f') }, { field_effects: {} });
    const p = get('p');
    expect([p.species_id, p.types, p.ability_id, p.weight, p.base_stats.speed, p.sprite_url]).toEqual(['pyrofox-mega', ['fire', 'dragon'], 'drought', 50, 200, 'mega.png']);
    expect(String(get.res.sessionUpdates.field_effects.weather).toLowerCase()).toMatch(/sun/);
    expect(transformationOption({ ...pyro, has_key_stone: false }, {})).toBeUndefined();
  });
});

describe('G11: Mega Evolution comes after the switches (PS sim/battle-queue.ts: switch 103 < megaEvo 104 < move 200)', () => {
  /** `megaMon` Mega Evolves (Splash) while the foe f switches out for a Drizzle Pokémon */
  const vsDrizzle = (megaMon: any) => {
    const f = mon('f', 'opponent'), p = mon('p', 'opponent', { name: 'politoed', ability_id: 'drizzle' });
    const res = resolveTurn([megaMon, f], [megaMon, f, p], { active_pokemon_ids: [megaMon.id, 'f'], field_effects: {},
      queued_actions: { [megaMon.id]: { pokemonId: megaMon.id, ...act('Splash', megaMon.id, { transform: true }) }, f: { pokemonId: 'f', type: 'SWITCH', newPokemonId: 'p' } } }, {});
    const logs = res.logs as string[];
    return { weather: String(res.sessionUpdates.field_effects.weather), switchAt: logs.findIndex(l => /switched out for politoed/.test(l)), megaAt: logs.findIndex(l => /Mega Evolved/.test(l)) };
  };
  it('official: Drizzle switches in first, then Mega Charizard Y\'s Drought: the turn ends in sun', () => {
    const r = vsDrizzle(mon('z', 'player', { name: 'charizard', species_id: 'charizard', types: ['fire', 'flying'], ability_id: 'blaze', held_item_id: 'charizardite-y', has_key_stone: true }));
    expect(r.weather).toMatch(/^sun/i);
    expect(r.switchAt).toBeGreaterThanOrEqual(0);
    expect(r.megaAt).toBeGreaterThan(r.switchAt);
  });
  it('homebrew: a homebrew Mega with Drought does the same', () => {
    const r = vsDrizzle(mon('q', 'player', { name: 'Pyrofox', species_id: 'pyrofox', types: ['fire'], ability_id: 'blaze', held_item_id: 'pyrofoxite', has_key_stone: true,
      transformations: [{ kind: 'mega', label: 'Mega Evolve', item: 'pyrofoxite', into: 'pyrofox-mega' }],
      form_stats: { 'pyrofox-mega': { base_stats: base(200), types: ['fire', 'dragon'], ability_id: 'drought', weight: 50, sprite_url: 'mega.png' } } }));
    expect([r.weather.toLowerCase().startsWith('sun'), r.megaAt > r.switchAt]).toEqual([true, true]);
  });
});

describe('Key Stone: a trainer inventory item (buildCombatants has_key_stone)', () => {
  it('reads the owner\'s inventory', () => {
    expect(hasKeyStone({ 'key-stone': { id: 'key-stone', quantity: 1 } })).toBe(true);
    expect(hasKeyStone({ 'mega-ring': { id: 'mega-ring', quantity: 1 } })).toBe(true);
    expect(hasKeyStone({ 'key-stone': { id: 'key-stone', quantity: 0 } })).toBe(false);
    expect(hasKeyStone({ potion: { id: 'potion', quantity: 3 } })).toBe(false);
    const p: any = { id: 'b', owner_id: 'ash', moveset: [], level: 50 };
    const [c] = buildCombatants({ playerTeamIds: ['b'] }, [p], [{ id: 'ash', name: 'Ash', inventory: { 'key-stone': { id: 'key-stone', quantity: 1 } } } as any], []);
    expect(c.has_key_stone).toBe(true);
  });
});

describe('Primal Reversion on switch-in (PS data/items.ts blueorb.onSwitchIn, onSwitchInPriority -1)', () => {
  it('official: Kyogre holding the Blue Orb enters as Primal Kyogre, and Primordial Sea starts', () => {
    const kyogre = mon('k', 'player', { name: 'kyogre', species_id: 'kyogre', types: ['water'], ability_id: 'drizzle', held_item_id: 'blue-orb', turns_on_field: undefined, base_stats: { hp: 100, attack: 100, defense: 90, 'special-attack': 150, 'special-defense': 140, speed: 90 } });
    const get = turn([kyogre, mon('f', 'opponent')], { k: act('Splash', 'k'), f: act('Splash', 'f') }, { field_effects: {} });
    const k = get('k');
    expect(k.species_id).toBe('kyogre-primal');
    expect(k.ability_id).toBe('primordial-sea');
    expect(k.base_stats['special-attack']).toBe(180);
    expect(k.weight).toBe(430);
    expect(get.res.sessionUpdates.field_effects.weather_strong).toBeTruthy();
  });
  it('homebrew: a homebrew species with a primal transformation on its own item', () => {
    const hb = mon('h', 'player', { species_id: 'tidelord', held_item_id: 'tide-orb', turns_on_field: undefined,
      transformations: [{ kind: 'primal', label: 'Primal Reversion', item: 'tide-orb', into: 'tidelord-primal' }],
      form_stats: { 'tidelord-primal': { base_stats: base(50), types: ['water', 'ghost'] } } });
    expect(turn([hb, mon('f', 'opponent')], { h: act('Splash', 'h'), f: act('Splash', 'f') })('h').types).toEqual(['water', 'ghost']);
  });
});

describe('Mega Stones can\'t be knocked off their own species (PS data/items.ts megastone onTakeItem)', () => {
  const knock = (holder: any) => turn([mon('a', 'player', { types: ['dark'] }), holder], { a: act('Knock Off', 'h'), h: act('Splash', 'h') });
  it('official: Charizardite X stays on Charizard; it is knocked off a Blastoise', () => {
    expect(knock(mon('h', 'opponent', { name: 'charizard', species_id: 'charizard', held_item_id: 'charizardite-x' }))('h').held_item_id).toBe('charizardite-x');
    expect(knock(mon('h', 'opponent', { name: 'blastoise', species_id: 'blastoise', held_item_id: 'charizardite-x' }))('h').held_item_id).toBeNull();
  });
  it('official: Ultranecrozium Z can never be removed (onTakeItem: false)', () => {
    expect(knock(mon('h', 'opponent', { name: 'pikachu', species_id: 'pikachu', held_item_id: 'ultranecrozium-z--held' }))('h').held_item_id).toBe('ultranecrozium-z--held');
  });
  it('homebrew: the item a homebrew species\' transformation needs stays on it', () => {
    const pyro = mon('h', 'opponent', { species_id: 'pyrofox', held_item_id: 'pyrofoxite', transformations: [{ kind: 'mega', label: 'Mega Evolve', item: 'pyrofoxite', into: 'pyrofox-mega' }] });
    expect(knock(pyro)('h').held_item_id).toBe('pyrofoxite');
  });
});
