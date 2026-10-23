// Species-specific signature transformations: Ultra Burst, Ogerpon's and Terapagos's Terastallization (PS
// sim/battle-actions.ts canUltraBurst / runMegaEvo / terastallize / modifyDamage STAB; data/abilities.ts embodyaspect*,
// terashift, terashell, teraformzero; data/moves.ts terablast / terastarstorm onModifyType). No general Tera / Z button.
// L50, 31 IVs: stat = floor((2B + 31) / 2) + 5; damage = floor(floor(floor(22 * BP * A / D) / 50) + 2.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { transformationOption } from '../transformations';
import { getModifiedMoveType } from '../CombatantProperties';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const ogerStats = { hp: 80, attack: 120, defense: 84, 'special-attack': 60, 'special-defense': 96, speed: 110 };
const moves: Record<string, any> = {
  Splash: { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null },
  'Aqua Jet': { name: 'Aqua Jet', type: 'water', category: 'physical', power: 40, accuracy: 100 },
  'Close Combat': { name: 'Close Combat', type: 'fighting', category: 'physical', power: 40, accuracy: 100 },
  'Rain Dance': { name: 'Rain Dance', type: 'water', category: 'status', power: 0, accuracy: null }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none', owner_id: side === 'player' ? 'ash' : 'gary',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const act = (move: string, target: string, extra: Record<string, any> = {}) => ({ type: 'FIGHT', moveName: move, targetIds: [target], ...extra });
const turn = (active: any[], queued: Record<string, any>, session: Record<string, any> = {}) => {
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions: Object.fromEntries(Object.entries(queued).map(([id, a]) => [id, { pokemonId: id, ...a }])), ...session }, {});
  return Object.assign((id: string) => res.updatedCombatants!.find((c: any) => c.id === id), { res });
};
const wellspring = (extra: Record<string, any> = {}) => mon('o', 'player', { name: 'ogerpon-wellspring-mask', species_id: 'ogerpon-wellspring-mask', types: ['grass', 'water'], ability_id: 'water-absorb', held_item_id: 'wellspring-mask', base_stats: ogerStats, weight: 39.8, ...extra });

describe('Ultra Burst (PS sim/battle-actions.ts canUltraBurst: Dusk Mane / Dawn Wings Necrozma + Ultranecrozium Z)', () => {
  const dusk = (extra: Record<string, any> = {}) => mon('n', 'player', { name: 'necrozma-dusk', species_id: 'necrozma-dusk', types: ['psychic', 'steel'], ability_id: 'prism-armor', held_item_id: 'ultranecrozium-z--held', weight: 460, ...extra });
  it('official: no Key Stone needed; becomes Ultra Necrozma (Psychic / Dragon, Neuroforce, 129 Speed, 230 kg) before moves', () => {
    expect(transformationOption(dusk(), {})?.label).toBe('Ultra Burst');
    const n = turn([dusk(), mon('f', 'opponent')], { n: act('Splash', 'n', { transform: true }), f: act('Splash', 'f') })('n');
    expect([n.species_id, n.types, n.ability_id, n.base_stats.speed, n.weight]).toEqual(['necrozma-ultra', ['psychic', 'dragon'], 'neuroforce', 129, 230]);
  });
  it('official: only Dusk Mane / Dawn Wings with the Z-Crystal; once per trainer per battle', () => {
    expect(transformationOption(dusk({ held_item_id: 'life-orb' }), {})).toBeUndefined();
    expect(transformationOption(dusk({ name: 'necrozma', species_id: 'necrozma' }), {})).toBeUndefined();
    expect(transformationOption(dusk(), { transformations_used: { ash: ['ultraburst'] } })).toBeUndefined();
    expect(transformationOption(dusk(), { transformations_used: { ash: ['mega'] } })?.label).toBe('Ultra Burst');
  });
});

describe('Ogerpon Terastallizes (PS terastallize: ogerpon<mask>tera; embodyaspect*.onStart; modifyDamage Tera STAB)', () => {
  it('official: only Ogerpon is offered Terastallize; Pikachu has no transformation', () => {
    expect(transformationOption(wellspring(), {})?.label).toBe('Terastallize');
    expect(transformationOption(mon('p', 'player', { name: 'pikachu', species_id: 'pikachu' }), {})).toBeUndefined();
  });
  it('official: Wellspring Mask -> Ogerpon-Wellspring-Tera, pure Water, Embody Aspect (Wellspring) +1 Sp. Def', () => {
    const o = turn([wellspring(), mon('f', 'opponent')], { o: act('Splash', 'o', { transform: true }), f: act('Splash', 'f') })('o');
    expect(o.species_id).toBe('ogerpon-wellspring-tera');
    expect(o.types).toEqual(['water']);
    expect(o.ability_id).toBe('embody-aspect-wellspring');
    expect(o.stat_stages['special-defense']).toBe(1);
  });
  // The Wellspring Mask itself is 1.2x (PS wellspringmask.onBasePower chainModify([4915, 4096])): 40 -> 48 BP
  it('official: Tera STAB: Aqua Jet (48 BP with the mask, Atk 140 vs Def 120) = 26 base; 1.5x = 39 before, 2x = 52 once Terastallized into Water', () => {
    const hit = (transform: boolean) => {
      const get = turn([wellspring(), mon('f', 'opponent')], { o: act('Aqua Jet', 'f', { transform }), f: act('Splash', 'f') });
      return 200 - get('f').current_hp;
    };
    expect(hit(false)).toBe(39);
    expect(hit(true)).toBe(52);
  });
  it('official: plain Ogerpon (Teal) -> Ogerpon-Teal-Tera, Grass, +1 Speed', () => {
    const o = turn([mon('o', 'player', { name: 'ogerpon', species_id: 'ogerpon', types: ['grass'], ability_id: 'defiant', base_stats: ogerStats }), mon('f', 'opponent')],
      { o: act('Splash', 'o', { transform: true }), f: act('Splash', 'f') })('o');
    expect([o.species_id, o.types, o.ability_id, o.stat_stages.speed]).toEqual(['ogerpon-teal-tera', ['grass'], 'embody-aspect-teal', 1]);
  });
  it('official: Tera Blast takes the Tera type once Terastallized, else stays Normal', () => {
    const teraBlast = { name: 'Tera Blast', type: 'normal', category: 'special', power: 80 };
    expect(getModifiedMoveType(wellspring(), 'normal', {}, teraBlast)).toBe('normal');
    expect(getModifiedMoveType(wellspring({ terastallized: 'water' }), 'normal', {}, teraBlast)).toBe('water');
  });
});

describe('Terapagos (PS terashift.onSwitchIn, terashell.onEffectiveness, terastallize -> Stellar, teraformzero, terastarstorm)', () => {
  const pagos = (extra: Record<string, any> = {}) => mon('t', 'player', { name: 'terapagos', species_id: 'terapagos', types: ['normal'], ability_id: 'tera-shift', weight: 6.5, max_hp: 165, current_hp: 165,
    base_stats: { hp: 90, attack: 65, defense: 85, 'special-attack': 65, 'special-defense': 85, speed: 60 }, turns_on_field: undefined, ...extra });
  it('official: check_species reads a PokéAPI instance by name (species_id is its Dex number, 1024)', () => {
    expect(turn([pagos(), mon('f', 'opponent')], { t: act('Splash', 't'), f: act('Splash', 'f') })('t').species_id).toBe('terapagos-terastal');
  });
  it('official: Tera Shift on entry -> Terastal Form: PS stats, Tera Shell, 16 kg; max HP 165 -> 170 (base 90 -> 95)', () => {
    const t = turn([pagos(), mon('f', 'opponent')], { t: act('Splash', 't'), f: act('Splash', 'f') })('t');
    expect([t.species_id, t.ability_id, t.base_stats.defense, t.weight, t.max_hp, t.current_hp]).toEqual(['terapagos-terastal', 'tera-shell', 110, 16, 170, 170]);
  });
  it('official: Tera Shell at full HP makes a super-effective hit not very effective: 40 BP Fighting vs Def 130 = 2x 36 -> 0.5x 9', () => {
    // Defense 110 base -> 130; floor(floor(22 * 40 * 120 / 130) / 50) + 2 = 18; 2x = 36 without the shell, 0.5x = 9
    const hit = (ability: string) => {
      const t = mon('t', 'opponent', { name: 'terapagos-terastal', species_id: 'terapagos-terastal', ability_id: ability, base_stats: { ...stats, defense: 110 } });
      return 200 - turn([mon('a', 'player'), t], { a: act('Close Combat', 't'), t: act('Splash', 't') })('t').current_hp;
    };
    expect(hit('none')).toBe(36);
    expect(hit('tera-shell')).toBe(9);
  });
  it('official: Terastallize -> Terapagos-Stellar: Teraform Zero clears the rain; Tera Starstorm turns Stellar', () => {
    const t0 = mon('t', 'player', { name: 'terapagos', species_id: 'terapagos-terastal', types: ['normal'], ability_id: 'tera-shell', current_hp: 170, max_hp: 170,
      base_stats: { hp: 95, attack: 95, defense: 110, 'special-attack': 105, 'special-defense': 110, speed: 85 } });
    expect(transformationOption(t0, {})?.label).toBe('Terastallize');
    const get = turn([t0, mon('f', 'opponent')], { t: act('Splash', 't', { transform: true }), f: act('Splash', 'f') }, { field_effects: { weather: 'Rain', weather_turns: 3 } });
    const t = get('t');
    expect([t.species_id, t.ability_id, t.terastallized, t.types, t.weight]).toEqual(['terapagos-stellar', 'teraform-zero', 'stellar', ['normal'], 77]);
    expect(String(get.res.sessionUpdates.field_effects.weather).toLowerCase()).toBe('clear');
    // updateMaxHp: base 95 -> 160 at L50 adds floor(351 / 2) - floor(221 / 2) = 175 - 110 = 65
    expect([t.max_hp, t.current_hp]).toEqual([235, 235]);
    expect(getModifiedMoveType(t, 'normal', {}, { name: 'Tera Starstorm', type: 'normal' })).toBe('stellar');
  });
});

describe('Homebrew: a species defines its own once-per-battle signature transformation', () => {
  const fox = (extra: Record<string, any> = {}) => mon('g', 'player', {
    name: 'Glimmerfox', species_id: 'glimmerfox', types: ['fairy'], held_item_id: 'prism-core', weight: 9,
    transformations: [{ kind: 'signature', label: 'Prism Burst', item: 'prism-core', into: 'glimmerfox-prism' }],
    form_stats: { 'glimmerfox-prism': { base_stats: { ...stats, speed: 150 }, types: ['fairy', 'psychic'], ability_id: 'magic-guard', weight: 30 } }, ...extra
  });
  it('homebrew: the toggle says its own name, needs no Key Stone, and transforms before moves', () => {
    expect(transformationOption(fox(), {})?.label).toBe('Prism Burst');
    const get = turn([fox(), mon('f', 'opponent')], { g: act('Splash', 'g', { transform: true }), f: act('Splash', 'f') });
    expect([get('g').species_id, get('g').types, get('g').ability_id, get('g').weight]).toEqual(['glimmerfox-prism', ['fairy', 'psychic'], 'magic-guard', 30]);
    expect(get.res.sessionUpdates.transformations_used).toEqual({ ash: ['prismburst'] });
  });
  it('homebrew: once per battle, and a homebrew Terastallization with a tera_type gets the Tera STAB', () => {
    expect(transformationOption(fox(), { transformations_used: { ash: ['prismburst'] } })).toBeUndefined();
    const tera = fox({ types: ['water'], transformations: [{ kind: 'signature', label: 'Terastallize', into: 'glimmerfox-prism', tera_type: 'water' }],
      form_stats: { 'glimmerfox-prism': { base_stats: { ...stats, attack: 120 }, types: ['water'] } } });
    const get = turn([tera, mon('f', 'opponent')], { g: act('Aqua Jet', 'f', { transform: true }), f: act('Splash', 'f') });
    // Atk 140, Def 120, 40 BP: 22 -> Tera STAB 2x = 44
    expect(200 - get('f').current_hp).toBe(44);
  });
});
