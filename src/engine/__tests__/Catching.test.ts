// Poké Balls are item data (CLEANUP_PLAN 3.10, Kendon answer 6): on_catch_attempt rules give the catch multiplier or an
// auto-catch; catching itself stays the d20 DC system (a deliberate difference: PS has no catching).
import { describe, it, expect, afterEach } from 'vitest';
import { ballCatch, catchBalls, allPokeBalls, ballSituations } from '../catching';
import { hasSpeciesTag } from '../pokedex';
import { ItemMechanics } from '../data/items';
import { calculateCatchMechanics } from '../../utils/catchFormula';

const wild = (extra: Record<string, any> = {}) => ({ id: 'w', name: 'Pikachu', species_id: 'pikachu', types: ['Electric'], current_hp: 50, max_hp: 100, status_conditions: [], ...extra });

describe('official balls (the multipliers the catch assistant always used)', () => {
  it('Poké x1, Great x1.5, Ultra x2, Master auto-catch; Beast x5 on an Ultra Beast (PS pokedex tag), x0.1 otherwise', () => {
    expect(ballCatch('poke-ball', wild())).toEqual({ multiplier: 1, autoCatch: false, rateModifier: 0 });
    expect(ballCatch('great-ball', wild()).multiplier).toBe(1.5);
    expect(ballCatch('ultra-ball', wild()).multiplier).toBe(2);
    expect(ballCatch('master-ball', wild()).autoCatch).toBe(true);
    expect(ballCatch('beast-ball', wild()).multiplier).toBe(0.1);
    // a PokéAPI instance stores the Dex number: the tag is found by name (the old list compared species_id)
    expect(ballCatch('beast-ball', wild({ name: 'Nihilego', species_id: 'nihilego' })).multiplier).toBe(5);
  });

  it('the catch assistant offers every official ball; any ball can hold a Pokémon', () => {
    expect(catchBalls()).toHaveLength(27);
    expect(allPokeBalls()).toContain('cherish-ball');
  });
});

describe('homebrew balls built from rules', () => {
  afterEach(() => { delete ItemMechanics['dream catcher']; delete ItemMechanics['sure shot ball']; });

  it('a "Dream Catcher": x4 on a sleeping Pokémon, x1 otherwise, through the same d20 DC', () => {
    ItemMechanics['dream catcher'] = [
      { event: { id: 'on_catch_attempt', parameters: {} }, conditions: [], actions: [{ id: 'catch_multiplier', parameters: { multiplier: 1 } }] },
      { event: { id: 'on_catch_attempt', parameters: {} }, conditions: [{ id: 'check_status', parameters: { target: 'self', operator: 'Specific Status', status_value: 'sleep' } }],
        actions: [{ id: 'catch_multiplier', parameters: { multiplier: 4 } }] }
    ];
    expect(ballCatch('dream catcher', wild()).multiplier).toBe(1);
    expect(ballCatch('dream catcher', wild({ status_conditions: [{ type: 'Asleep' }] })).multiplier).toBe(4);
    expect(catchBalls()).toContain('dream-catcher'); // listed under its registry key (engine/data/registry.ts)
    const dc = (ballBonus: number) => calculateCatchMechanics({ hpMax: 100, hpCurrent: 50, baseCatchRate: 45, ballBonus, statusBonus: 1, isShiny: false, additionalModifier: 0 }).playerModifier;
    expect(dc(4)).toBeGreaterThan(dc(1));
  });

  it('a homebrew ball with auto_catch, and one gated on the target\'s type', () => {
    ItemMechanics['sure shot ball'] = [{ event: { id: 'on_catch_attempt', parameters: {} },
      conditions: [{ id: 'check_type', parameters: { target: 'self', operator: 'Equal To', type_value: 'Water' } }], actions: [{ id: 'auto_catch', parameters: {} }] }];
    expect(ballCatch('sure shot ball', wild()).autoCatch).toBe(false);
    expect(ballCatch('sure shot ball', wild({ types: ['Water'] })).autoCatch).toBe(true);
  });
});

// Gen 9 multipliers (Bulbapedia "Catch rate": Poké Ball effectiveness rates); PS has no catching
describe('official balls with conditions', () => {
  const lv = (level: number, extra: Record<string, any> = {}) => wild({ level, ...extra });
  const m = (ball: string, target: any, s: Record<string, any> = {}) => ballCatch(ball, target, [], s).multiplier;

  it('Net x3.5 on Water or Bug; Dream x4 asleep; Fast x4 at base Speed 100+', () => {
    expect(m('net-ball', wild())).toBe(1);
    expect(m('net-ball', wild({ types: ['Bug', 'Flying'] }))).toBe(3.5);
    expect(m('net-ball', wild({ types: ['Water'] }))).toBe(3.5);
    expect(m('dream-ball', wild())).toBe(1);
    expect(m('dream-ball', wild({ status_conditions: [{ type: 'Asleep' }] }))).toBe(4);
    expect(m('fast-ball', wild({ base_stats: { speed: 90 } }))).toBe(1);
    expect(m('fast-ball', wild({ base_stats: { speed: 100 } }))).toBe(4);
  });

  it('Nest (41 - level) / 10 below level 30; Level x2 / x4 / x8 by the thrower\'s level', () => {
    expect(m('nest-ball', lv(1))).toBeCloseTo(4);
    expect(m('nest-ball', lv(21))).toBeCloseTo(2);
    expect(m('nest-ball', lv(30))).toBe(1);
    const thrower = (level: number) => ({ thrower: { id: 't', level, side: 'player' } });
    expect(m('level-ball', lv(10), thrower(10))).toBe(1);
    expect(m('level-ball', lv(10), thrower(20))).toBe(2);
    expect(m('level-ball', lv(10), thrower(21))).toBe(4);
    expect(m('level-ball', lv(10), thrower(40))).toBe(8);
    expect(m('level-ball', lv(10))).toBe(1); // nobody throwing: x1
  });

  it('Quick x5 on the first round only; Timer 1 + 1229/4096 per round passed, at most x4', () => {
    expect(m('quick-ball', wild(), { round: 1 })).toBe(5);
    expect(m('quick-ball', wild(), { round: 2 })).toBe(1);
    expect(m('timer-ball', wild(), { round: 1 })).toBe(1);
    expect(m('timer-ball', wild(), { round: 2 })).toBeCloseTo(1 + 1229 / 4096);
    expect(m('timer-ball', wild(), { round: 11 })).toBe(4);
    expect(m('timer-ball', wild(), { round: 30 })).toBe(4);
  });

  it('Love x8 on the same species and the opposite gender; Moon x4 on a Moon Stone species (PS evoItem)', () => {
    const pika = (gender: string) => wild({ gender });
    const thrower = (gender: string, name = 'Pikachu') => ({ thrower: { id: 't', name, species_id: 'pikachu', gender, side: 'player' } });
    expect(m('love-ball', pika('Female'), thrower('Male'))).toBe(8);
    expect(m('love-ball', pika('Male'), thrower('Male'))).toBe(1);
    expect(m('love-ball', pika('Female'), { thrower: { id: 't', name: 'Raichu', species_id: 'raichu', gender: 'Male' } })).toBe(1);
    expect(m('moon-ball', wild({ name: 'Clefairy', species_id: 'clefairy' }))).toBe(4);
    expect(m('moon-ball', wild({ name: 'Munna', species_id: 'munna' }))).toBe(4);
    expect(m('moon-ball', wild())).toBe(1);
  });

  it('Heavy adds to the catch rate by weight (-20 under 100 kg, +20 from 200, +30 from 300); the rate stays at least 1', () => {
    const r = (weight: number) => ballCatch('heavy-ball', wild({ weight })).rateModifier;
    expect([r(50), r(150), r(250), r(400)]).toEqual([-20, 0, 20, 30]);
    const a = (rateModifier: number, baseCatchRate = 45) => calculateCatchMechanics({ hpMax: 100, hpCurrent: 100, baseCatchRate, ballBonus: 1, rateModifier, statusBonus: 1, isShiny: false, additionalModifier: 0 }).aCurrent;
    expect(a(30)).toBeCloseTo(a(0) * 75 / 45);
    expect(a(-20, 3)).toBeCloseTo(1 / 3); // Beldum (3): at least 1 (USUM onward)
  });

  it('Dive, Dusk, Lure, Repeat: situations the app does not track are DM checkboxes', () => {
    expect(ballSituations('dive-ball')).toEqual(['In or On Water']);
    expect(ballSituations('lure-ball')).toEqual(['Fishing', 'In or On Water']);
    expect(m('dive-ball', wild())).toBe(1);
    expect(m('dive-ball', wild(), { situations: ['In or On Water'] })).toBe(3.5);
    expect(m('dusk-ball', wild(), { situations: ['Night or Cave'] })).toBe(3);
    expect(m('lure-ball', wild(), { situations: ['Fishing'] })).toBe(4);
    expect(m('repeat-ball', wild(), { situations: ['Caught Before'] })).toBe(3.5);
    expect(m('repeat-ball', wild(), { situations: ['Night or Cave'] })).toBe(1);
  });

  it('plain balls x1 (Safari / Sport are x1 since Sword / Shield); Park Ball always catches', () => {
    for (const b of ['safari-ball', 'sport-ball', 'luxury-ball', 'premier-ball', 'heal-ball', 'friend-ball', 'cherish-ball']) expect(m(b, wild())).toBe(1);
    expect(ballCatch('park-ball', wild()).autoCatch).toBe(true);
  });
});

describe('homebrew balls with the same capabilities', () => {
  afterEach(() => { delete ItemMechanics['tide ball']; delete ItemMechanics['ton ball']; });

  it('a "Tide Ball": x3 when the DM ticks Raining, x(round) as a formula otherwise; a "Ton Ball" adds weight / 10 to the rate', () => {
    ItemMechanics['tide ball'] = [
      { event: { id: 'on_catch_attempt', parameters: {} }, conditions: [], actions: [{ id: 'catch_multiplier', parameters: { multiplier: 'min(3, [battle.turn])' } }] },
      { event: { id: 'on_catch_attempt', parameters: {} }, conditions: [{ id: 'check_catch_situation', parameters: { operator: 'Equal To', situation: 'Raining' } }],
        actions: [{ id: 'catch_multiplier', parameters: { multiplier: 3 } }] }
    ];
    ItemMechanics['ton ball'] = [{ event: { id: 'on_catch_attempt', parameters: {} }, conditions: [], actions: [{ id: 'catch_rate_modifier', parameters: { amount: '[user.weight] / 10' } }] }];
    expect(ballSituations('tide ball')).toEqual(['Raining']);
    expect(ballCatch('tide ball', wild(), [], { round: 2 }).multiplier).toBe(2);
    expect(ballCatch('tide ball', wild(), [], { round: 1, situations: ['Raining'] }).multiplier).toBe(3);
    expect(ballCatch('ton ball', wild({ weight: 300 })).rateModifier).toBe(30);
  });
});

describe('species tags', () => {
  it('a homebrew species\' own tags count for check_species_tag (Beast Ball x5)', () => {
    const ub = wild({ name: 'Voidling', species_id: 'voidling', tags: ['ultrabeast'] });
    expect(hasSpeciesTag(ub, 'Ultra Beast')).toBe(true);
    expect(ballCatch('beast-ball', ub).multiplier).toBe(5);
    expect(ballCatch('beast-ball', wild({ name: 'Voidling', species_id: 'voidling' })).multiplier).toBe(0.1);
  });
});
