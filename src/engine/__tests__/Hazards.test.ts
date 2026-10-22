// Wave 3 (f): entry hazards per PS data/moves.ts (stealthrock, spikes, toxicspikes, stickyweb conditions): Stealth
// Rock by Rock effectiveness, Spikes / Toxic Spikes layers, grounded checks, Poison types absorbing Toxic Spikes,
// Heavy-Duty Boots, the hazard moves landing on the foe side, and Rapid Spin / Mortal Spin / Defog / Tidy Up clearing.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { HazardMechanics } from '../data/fields';

const stats = (speed: number) => ({ hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed });
const move = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'physical', power: 40, accuracy: 100, ...extra });
const status = (name: string, type = 'normal') => move(name, { type, category: 'status', power: 0, accuracy: undefined });
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats(100), stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: {
    'Stealth Rock': status('Stealth Rock', 'rock'), Spikes: status('Spikes', 'ground'), 'Toxic Spikes': status('Toxic Spikes', 'poison'),
    'Rapid Spin': move('Rapid Spin', { power: 50 }), Defog: status('Defog', 'flying'), 'Tidy Up': status('Tidy Up')
  },
  ...extra
});
const act = (id: string, moveName: string, target = id) => ({ [id]: { pokemonId: id, type: 'FIGHT', moveName, targetIds: [target] } });
const swap = (id: string, to: string) => ({ [id]: { pokemonId: id, type: 'SWITCH', newPokemonId: to } });

const battle = (active: any[], bench: any[] = [], field: Record<string, any> = {}) => {
  let everyone = [...active, ...bench];
  const session: any = { field_effects: { ...field }, active_pokemon_ids: active.map(c => c.id) };
  const turn = (queued: Record<string, any> = {}, answers: Record<string, any> = {}) => {
    session.queued_actions = queued;
    const current = everyone.filter(c => session.active_pokemon_ids.includes(c.id));
    const res = resolveTurn(current, everyone, session, answers);
    const byId = new Map(res.updatedCombatants!.map(c => [c.id, c]));
    everyone = everyone.map(c => byId.get(c.id) || c);
    Object.assign(session, res.sessionUpdates);
    return res;
  };
  return { turn, get: (id: string) => everyone.find(c => c.id === id), field: session.field_effects as Record<string, any> };
};

describe('Stealth Rock (PS data/moves.ts stealthrock)', () => {
  it('the move lays it on the foe side, once (sideCondition, target foeSide)', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')]);
    b.turn(act('user', 'Stealth Rock'));
    expect(b.field.opponentHazards).toEqual({ 'Stealth Rock': 1 });
    expect(b.field.playerHazards).toBeUndefined();
    expect(b.turn(act('user', 'Stealth Rock')).logs.some(l => l.includes('But it failed'))).toBe(true);
  });

  it.each([
    ['Normal (1x): 1/8', ['normal'], 25],
    ['Fire (2x): 1/4', ['fire'], 50],
    ['Fire/Flying (4x): 1/2', ['fire', 'flying'], 100],
    ['Fighting (0.5x): 1/16', ['fighting'], 12],
    ['Steel/Ground (0.25x): 1/32', ['steel', 'ground'], 6]
  ])('switch-in damage by Rock effectiveness, max HP 200: %s', (_label, types, damage) => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')], [mon('in', 'opponent', { types })], { opponentHazards: { 'Stealth Rock': 1 } });
    b.turn(swap('foe', 'in'));
    expect(b.get('in').current_hp).toBe(200 - damage);
  });

  it('Heavy-Duty Boots ignore it (PS hasItem("heavydutyboots"))', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')], [mon('in', 'opponent', { held_item_id: 'heavy-duty-boots' })], { opponentHazards: { 'Stealth Rock': true } });
    b.turn(swap('foe', 'in'));
    expect(b.get('in').current_hp).toBe(200);
  });

  it('homebrew: a hazard of another type uses the same type_effectiveness (like G-Max Steelsurge: Steel vs Fairy 2x = 1/4)', () => {
    HazardMechanics['steel shards'] = [{ event: { id: 'on_enter_field', parameters: {} }, conditions: [], actions: [
      { id: 'deal_damage', parameters: { target: 'self', damage_type: 'Percent Max HP', amount: '1/8', type_effectiveness: 'Steel' } }] }];
    // a homebrew move carries its own rules (customMoveData); they are not mirrored into MoveMechanics (GAPS A2)
    const triggers = [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [
      { id: 'scatter_hazard_move', parameters: { hazard: 'Steel Shards' } }] }];
    try {
      const b = battle([mon('user', 'player', { moves_details: { 'Shard Scatter': { name: 'Shard Scatter', custom: true, type: 'steel', category: 'status', power: 0, triggers } } }), mon('foe', 'opponent')],
        [mon('in', 'opponent', { types: ['fairy'] })]);
      b.turn(act('user', 'Shard Scatter'));
      b.turn(swap('foe', 'in'));
      expect(b.get('in').current_hp).toBe(150);
    } finally {
      delete HazardMechanics['steel shards'];
    }
  });
});

describe('Spikes and Toxic Spikes layers (PS spikes / toxicspikes onSideRestart, onSwitchIn)', () => {
  it('Spikes stack to 3 layers, a 4th fails; 1/8, 1/6, 1/4 (damageAmounts [0, 3, 4, 6] / 24)', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')]);
    for (let i = 0; i < 3; i++) b.turn(act('user', 'Spikes'));
    expect(b.field.opponentHazards.Spikes).toBe(3);
    expect(b.turn(act('user', 'Spikes')).logs.some(l => l.includes('But it failed'))).toBe(true);
    for (const [layers, damage] of [[1, 25], [2, 33], [3, 50]]) {
      const c = battle([mon('user', 'player'), mon('foe', 'opponent')], [mon('in', 'opponent')], { opponentHazards: { Spikes: layers } });
      c.turn(swap('foe', 'in'));
      expect(c.get('in').current_hp).toBe(200 - damage);
    }
  });

  it('only grounded Pokémon: a Flying type takes no Spikes damage', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')], [mon('in', 'opponent', { types: ['flying'] })], { opponentHazards: { Spikes: 3 } });
    b.turn(swap('foe', 'in'));
    expect(b.get('in').current_hp).toBe(200);
  });

  it('Toxic Spikes: 1 layer poisons, 2 layers badly poison; the move stops at 2', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')]);
    b.turn(act('user', 'Toxic Spikes'));
    b.turn(act('user', 'Toxic Spikes'));
    expect(b.turn(act('user', 'Toxic Spikes')).logs.some(l => l.includes('But it failed'))).toBe(true);
    for (const [layers, ailment] of [[1, 'Poisoned'], [2, 'Badly Poisoned']] as const) {
      const c = battle([mon('user', 'player'), mon('foe', 'opponent')], [mon('in', 'opponent')], { opponentHazards: { 'Toxic Spikes': layers } });
      c.turn(swap('foe', 'in'));
      expect(c.get('in').status_conditions[0].type).toBe(ailment);
    }
  });

  it('a grounded Poison type absorbs Toxic Spikes, even with Heavy-Duty Boots; Steel types are untouched', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')], [mon('in', 'opponent', { types: ['poison'], held_item_id: 'heavy-duty-boots' })], { opponentHazards: { 'Toxic Spikes': 2 } });
    const res = b.turn(swap('foe', 'in'));
    expect(res.logs.some(l => l.includes('absorbed the Toxic Spikes'))).toBe(true);
    expect(b.field.opponentHazards['Toxic Spikes']).toBeUndefined();
    const c = battle([mon('user', 'player'), mon('foe', 'opponent')], [mon('in', 'opponent', { types: ['steel'] })], { opponentHazards: { 'Toxic Spikes': 2 } });
    c.turn(swap('foe', 'in'));
    expect(c.get('in').status_conditions).toEqual([]);
    expect(c.field.opponentHazards['Toxic Spikes']).toBe(2);
  });
});

describe('hazard removal', () => {
  it('Rapid Spin clears the user\'s hazards, Leech Seed and binding (PS rapidspin.onAfterHit), not the foe\'s', () => {
    const user = mon('user', 'player', { status_conditions: [
      { type: 'Leech Seed', is_volatile: true, source_id: 'foe', source_side: 'opponent' },
      { type: 'Partially Trapped', is_volatile: true, turns_left: 4, divisor: 8, source_id: 'foe', source_side: 'opponent' }] });
    const b = battle([user, mon('foe', 'opponent')], [], { playerHazards: { 'Stealth Rock': 1, Spikes: 2 }, opponentHazards: { Spikes: 1 } });
    b.turn(act('user', 'Rapid Spin', 'foe'));
    expect(b.field.playerHazards).toEqual({});
    expect(b.field.opponentHazards).toEqual({ Spikes: 1 });
    expect(b.get('user').status_conditions).toEqual([]);
    expect(b.get('user').stat_stages.speed).toBe(1);
  });

  it('Rapid Spin clears nothing under Sheer Force (PS: !move.hasSheerForce)', () => {
    const b = battle([mon('user', 'player', { ability_id: 'sheer-force' }), mon('foe', 'opponent')], [], { playerHazards: { 'Stealth Rock': 1 } });
    b.turn(act('user', 'Rapid Spin', 'foe'));
    expect(b.field.playerHazards).toEqual({ 'Stealth Rock': 1 });
  });

  it('Defog clears both sides and the terrain and lowers the target\'s evasion (PS defog.onHit)', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')], [], { playerHazards: { Spikes: 1 }, opponentHazards: { 'Stealth Rock': 1 }, terrain: 'Electric', terrain_turns: 3 });
    b.turn(act('user', 'Defog', 'foe'));
    expect(b.field.playerHazards).toEqual({});
    expect(b.field.opponentHazards).toEqual({});
    expect(b.field.terrain).toBe('None');
    expect(b.get('foe').stat_stages.evasion).toBe(-1);
  });

  it('Tidy Up clears both sides and raises Attack and Speed (PS tidyup.onHit)', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')], [], { playerHazards: { Spikes: 1 }, opponentHazards: { 'Toxic Spikes': 2 } });
    b.turn(act('user', 'Tidy Up'));
    expect(b.field.playerHazards).toEqual({});
    expect(b.field.opponentHazards).toEqual({});
    expect(b.get('user').stat_stages).toMatchObject({ attack: 1, speed: 1 });
  });
});
