// Wave 2 (c): weather, terrain and rooms last 5 turns (8 with the setter's rock / Terrain Extender), setters act on
// switch-in only, weather wars and strong weathers follow PS sim/field.ts setWeather, and the countdown follows the
// residual order (weather first, rooms and terrain last).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], moves_details: {}, ...extra
});
const fast = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 150 };

/** Runs idle turns like the DM page: the session is updated in place and the combatants carry over. */
const battle = (combatants: any[], field: Record<string, any> = {}) => {
  const session: any = { queued_actions: {}, active_pokemon_ids: combatants.map(c => c.id), field_effects: { ...field } };
  let current = combatants;
  const turn = (queued: Record<string, any> = {}) => {
    session.queued_actions = queued;
    const res = resolveTurn(current, current, session, {});
    current = res.updatedCombatants!;
    Object.assign(session, res.sessionUpdates);
    return res;
  };
  return { session, turn, get: (id: string) => current.find(c => c.id === id), set: (id: string, v: any) => Object.assign(current.find(c => c.id === id), v) };
};

describe('field duration (PS data/conditions.ts duration / durationCallback)', () => {
  it('Drizzle rain lasts 5 turns and is not re-summoned each turn (PS drizzle onStart, raindance duration 5)', () => {
    const b = battle([mon('politoed', 'player', { ability_id: 'drizzle' }), mon('foe', 'opponent')]);
    const first = b.turn();
    expect(first.logs.some(l => l.includes('summoned Rain'))).toBe(true);
    expect(b.session.field_effects.weather_turns).toBe(4);
    for (let t = 2; t <= 4; t++) expect(b.turn().logs.some(l => l.includes('summoned'))).toBe(false);
    expect(b.session.field_effects.weather).toBe('Rain');
    const fifth = b.turn();
    expect(fifth.logs.some(l => l.includes('Rain stopped'))).toBe(true);
    expect(b.session.field_effects.weather).toBe('Clear');
  });

  it('Damp Rock makes it 8 turns (PS raindance durationCallback: source.hasItem("damprock"))', () => {
    const b = battle([mon('politoed', 'player', { ability_id: 'drizzle', held_item_id: 'damp-rock' }), mon('foe', 'opponent')]);
    for (let t = 1; t <= 7; t++) b.turn();
    expect(b.session.field_effects.weather).toBe('Rain');
    b.turn();
    expect(b.session.field_effects.weather).toBe('Clear');
  });

  it('weather war at battle start: setters act in speed order, so the slower one\'s weather stays (PS runSwitch speedSort)', () => {
    const b = battle([mon('politoed', 'player', { ability_id: 'drizzle', base_stats: fast }), mon('ninetales', 'opponent', { ability_id: 'drought' })]);
    b.turn();
    expect(b.session.field_effects.weather).toBe('Sunshine');
    const c = battle([mon('politoed', 'player', { ability_id: 'drizzle' }), mon('ninetales', 'opponent', { ability_id: 'drought', base_stats: fast })]);
    c.turn();
    expect(c.session.field_effects.weather).toBe('Rain');
  });

  it('the same weather again fails and keeps its counter (PS setWeather: this.weather === status.id)', () => {
    const b = battle([mon('politoed', 'player', { ability_id: 'drizzle' }), mon('foe', 'opponent')], { weather: 'Rain', weather_turns: 2 });
    b.turn();
    expect(b.session.field_effects.weather_turns).toBe(1);
  });

  it('a strong weather blocks weaker ones and ends when its holder leaves (PS primordialsea onAnySetWeather / onEnd)', () => {
    const b = battle([mon('kyogre', 'player', { ability_id: 'primordial-sea', base_stats: fast }), mon('ninetales', 'opponent', { ability_id: 'drought' })]);
    b.turn();
    expect(b.session.field_effects.weather).toBe('Heavy Rain');
    expect(b.session.field_effects.weather_turns).toBeNull();
    b.turn();
    expect(b.session.field_effects.weather).toBe('Heavy Rain');
    b.set('kyogre', { current_hp: 0 });
    const res = b.turn();
    expect(res.logs.some(l => l.includes('Heavy Rain faded'))).toBe(true);
    expect(b.session.field_effects.weather).toBe('Clear');
  });

  it('Rain Dance sets rain for 5 turns (PS raindance: weather "RainDance")', () => {
    const user = mon('user', 'player', { moves_details: { 'Rain Dance': { name: 'Rain Dance', type: 'water', category: 'status', power: 0, accuracy: 100 } } });
    const b = battle([user, mon('foe', 'opponent')]);
    b.turn({ user: { pokemonId: 'user', type: 'FIGHT', moveName: 'Rain Dance', targetIds: ['user'] } });
    expect(b.session.field_effects.weather).toBe('Rain');
    expect(b.session.field_effects.weather_turns).toBe(4);
  });

  it('Electric Surge terrain lasts 5 turns, 8 with Terrain Extender (PS electricterrain durationCallback)', () => {
    const b = battle([mon('tapu', 'player', { ability_id: 'electric-surge' }), mon('foe', 'opponent')]);
    for (let t = 1; t <= 4; t++) b.turn();
    expect(b.session.field_effects.terrain).toBe('Electric');
    b.turn();
    expect(b.session.field_effects.terrain).toBe('None');
    const c = battle([mon('tapu', 'player', { ability_id: 'electric-surge', held_item_id: 'terrain-extender' }), mon('foe', 'opponent')]);
    for (let t = 1; t <= 7; t++) c.turn();
    expect(c.session.field_effects.terrain).toBe('Electric');
    c.turn();
    expect(c.session.field_effects.terrain).toBe('None');
  });

  it('Grassy Terrain still heals on its last turn: terrain ends after the residual heals (PS order 5 heal, 27 terrain end)', () => {
    const b = battle([mon('rillaboom', 'player', { ability_id: 'grassy-surge', current_hp: 100 }), mon('foe', 'opponent')]);
    for (let t = 1; t <= 4; t++) b.turn();
    const hpBefore = b.get('rillaboom').current_hp;
    b.turn();
    expect(b.get('rillaboom').current_hp).toBe(Math.min(200, hpBefore + Math.floor(200 / 16)));
    expect(b.session.field_effects.terrain).toBe('None');
  });
});

describe('homebrew field effects take the same path', () => {
  it('a homebrew setter with a 3-turn duration', () => {
    const custom = mon('custom', 'player', { ability_id: 'cloudburst', custom_ability: { name: 'Cloudburst', triggers: [
      { event: { id: 'on_enter_field', parameters: {} }, conditions: [], actions: [{ id: 'set_weather', parameters: { weather_name: 'Rain', duration: 3 } }] }
    ] } });
    const b = battle([custom, mon('foe', 'opponent')]);
    b.turn(); b.turn();
    expect(b.session.field_effects.weather).toBe('Rain');
    b.turn();
    expect(b.session.field_effects.weather).toBe('Clear');
  });

  it('a homebrew room (set_room) counts down and using it again ends it (PS trickroom onFieldRestart)', () => {
    const custom = mon('custom', 'player', { ability_id: 'warp', custom_ability: { name: 'Warp', triggers: [
      { event: { id: 'on_enter_field', parameters: {} }, conditions: [], actions: [{ id: 'set_room', parameters: { room_name: 'Trick Room' } }] }
    ] } });
    const b = battle([custom, mon('foe', 'opponent')]);
    b.turn();
    expect(b.session.field_effects.room).toBe('Trick Room');
    expect(b.session.field_effects.trickRoom).toBe(true);
    expect(b.session.field_effects.room_turns).toBe(4);
    for (let t = 2; t <= 5; t++) b.turn();
    expect(b.session.field_effects.room).toBe('None');
    expect(b.session.field_effects.trickRoom).toBe(false);
  });
});
