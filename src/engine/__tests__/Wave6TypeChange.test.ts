// Wave 6, type-changing moves (PS data/moves.ts weatherball / terrainpulse / judgment / revelationdance / aurawheel /
// ivycudgel / ragingbull onModifyType). L50, every stat base 100 (120), 200 max HP, max roll.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const atk = (name: string, type: string, category: string, power: number) => ({ name, type, category, power, accuracy: 100 });
const moves: Record<string, any> = {
  'Weather Ball': atk('Weather Ball', 'normal', 'special', 50),
  'Terrain Pulse': atk('Terrain Pulse', 'normal', 'special', 50),
  Judgment: atk('Judgment', 'normal', 'special', 100),
  'Revelation Dance': atk('Revelation Dance', 'normal', 'special', 90),
  'Aura Wheel': atk('Aura Wheel', 'electric', 'physical', 110),
  'Raging Bull': atk('Raging Bull', 'normal', 'physical', 90),
  RainShot: { ...atk('RainShot', 'normal', 'special', 50), id: 'rainshot', custom: true, priority: 0, flags: ['protect'],
    triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_weather', parameters: { operator: 'Equal To', value: 'Rain' } }],
      actions: [{ id: 'convert_move_type', parameters: { from_type: 'any', to_type: 'water' } }] }] }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const run = (move: string, user: Record<string, any> = {}, target: Record<string, any> = {}, field: Record<string, any> = {}) => {
  const a = mon('a', 'player', user), t = mon('t', 'opponent', target);
  const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], field_effects: field, queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['t'] } } }, {});
  return 200 - res.updatedCombatants!.find((c: any) => c.id === 't').current_hp;
};

describe('Weather Ball (PS weatherball onModifyType / onModifyMove)', () => {
  it('official: clear: Normal 50 BP with STAB = floor(1100 / 50) + 2 = 24 x 1.5 = 36', () => {
    expect(run('Weather Ball')).toBe(36);
  });
  it('official: rain: Water 100 BP, no STAB = 46, rain x1.5 = 69; sun: Fire 100 BP = 69', () => {
    expect(run('Weather Ball', {}, {}, { weather: 'Rain' })).toBe(69);
    expect(run('Weather Ball', {}, {}, { weather: 'Sunshine' })).toBe(69);
  });
  it('homebrew: convert_move_type gated on rain turns a Normal move Water, so it hits a Ghost', () => {
    expect(run('RainShot', {}, { types: ['ghost'] })).toBe(0);
    expect(run('RainShot', {}, { types: ['ghost'] }, { weather: 'Rain' })).toBeGreaterThan(0);
  });
});

describe('Terrain Pulse (PS terrainpulse onModifyType / onModifyMove, grounded user)', () => {
  it('official: Electric Terrain: Electric 100 BP, terrain 5325/4096 -> 130 BP = 59', () => {
    expect(run('Terrain Pulse', {}, {}, { terrain: 'Electric' })).toBe(59);
  });
  it('official: a Flying user isn\'t grounded: Normal 50 BP with STAB = 36', () => {
    expect(run('Terrain Pulse', { types: ['normal', 'flying'] }, {}, { terrain: 'Electric' })).toBe(36);
  });
});

describe('Judgment / Revelation Dance / Aura Wheel / Raging Bull take their type from the user (PS onModifyType)', () => {
  it('official: Judgment with an Earth Plate is Ground: a Flying target is immune', () => {
    expect(run('Judgment', {}, { types: ['flying'] })).toBeGreaterThan(0);
    expect(run('Judgment', { held_item_id: 'earth-plate' }, { types: ['flying'] })).toBe(0);
  });
  it('official: Revelation Dance from a Ghost type is Ghost: a Normal target is immune', () => {
    expect(run('Revelation Dance', { types: ['ghost'] }, { types: ['normal'] })).toBe(0);
    expect(run('Revelation Dance', { types: ['ghost'] }, { types: ['psychic'] })).toBeGreaterThan(0);
  });
  it('official: Aura Wheel is Dark as Morpeko-Hangry (hits a Ground type), Electric otherwise (doesn\'t)', () => {
    expect(run('Aura Wheel', { species_id: 'morpeko' }, { types: ['ground'] })).toBe(0);
    expect(run('Aura Wheel', { species_id: 'morpeko-hangry' }, { types: ['ground'] })).toBeGreaterThan(0);
  });
  it('official: Raging Bull from Tauros-Paldea-Aqua is Water and hits a Ghost', () => {
    expect(run('Raging Bull', { species_id: 'tauros' }, { types: ['ghost'] })).toBe(0);
    expect(run('Raging Bull', { species_id: 'tauros-paldea-aqua-breed' }, { types: ['ghost'] })).toBeGreaterThan(0);
  });
});
