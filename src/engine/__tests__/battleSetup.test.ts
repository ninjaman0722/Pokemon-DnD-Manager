import { describe, it, expect } from 'vitest';
import { benchCanReplace, buildCombatants, disabledMoveReason, getMultiHitRange, getTargetOptions, movesToLoad, resolveReplacement, unloadedMoves, usableMoves } from '../battleSetup';
import { StatusMechanics } from '../data/statuses';
import { calculateAttackDamage } from '../DamageCalculator';

const mon = (id: string, extra: any = {}): any => ({
  id,
  name: id,
  level: 50,
  types: ['normal'],
  ability_id: 'none',
  current_hp: 100,
  max_hp: 100,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {},
  status_conditions: [],
  moveset: ['tackle'],
  ...extra
});

describe('buildCombatants', () => {
  it('builds both teams plus custom/wild opponents with owner names and perks', () => {
    const trainers: any[] = [{ id: 't1', name: 'Ash', active_perks: ['rallying-cry'] }];
    const session = {
      playerTeamIds: ['p1'],
      opponentTeamIds: ['o1'],
      customOpponents: [mon('wild1', { owner_id: 'wild' })],
      turn_order: [{ id: 'p1', initiative: 120 }]
    };
    const pokemon = [mon('p1', { owner_id: 't1' }), mon('o1', { owner_id: 'gone', original_trainer: 'Gary' })];

    const combatants = buildCombatants(session, pokemon, trainers, [], { tackle: { name: 'tackle', power: 40 } });

    expect(combatants.map(c => [c.id, c.side, c.original_trainer])).toEqual([
      ['p1', 'player', 'Ash'],
      ['o1', 'opponent', 'Gary'],
      ['wild1', 'opponent', 'Wild']
    ]);
    expect(combatants[0].initiative).toBe(120);
    expect(combatants[0].active_perks).toEqual(['rallying-cry']);
    expect(combatants[0].moves_details!.tackle.power).toBe(40);
  });

  it("leaves a move that hasn't loaded out of moves_details instead of faking an 80-power Normal move (CLEANUP_PLAN answer 4)", () => {
    const session = { playerTeamIds: ['p1'] };
    const [c] = buildCombatants(session, [mon('p1', { moveset: ['tackle', 'surf'] })], [], [], { tackle: { name: 'tackle', power: 40 } });
    expect(Object.keys(c.moves_details!)).toEqual(['tackle']);
    expect(unloadedMoves(c)).toEqual(['surf']);
  });

  it('keeps the moves Transform gave a Pokémon after the turn is saved, and needs no loading for them (PS sim/pokemon.ts transformInto)', () => {
    const copied = { flamethrower: { name: 'flamethrower', type: 'fire', power: 90, pp: 4 } };
    const stored = mon('p1', { moves_details: copied, original_moves_details: { tackle: { name: 'tackle', power: 40 } }, transformed: true });
    const [c] = buildCombatants({ playerTeamIds: ['p1'] }, [stored], [], [], { tackle: { name: 'tackle', power: 40 } });
    expect(c.moves_details).toEqual(copied);
    expect(usableMoves(c)).toEqual(['flamethrower']);
    expect(movesToLoad([stored])).toEqual([]);
    expect(unloadedMoves(c)).toEqual([]);
  });

  it("keeps Mimic's copied move (saved in battle_state) after the turn is saved (PS data/moves.ts mimic)", () => {
    const moves = { thunderbolt: { name: 'thunderbolt', power: 90, pp: 5 }, tackle: { name: 'tackle', power: 40 } };
    const stored = mon('p1', { moveset: ['mimic', 'tackle'], moves_details: moves, battle_state: { mimicked: { move: 'thunderbolt', slot: 'mimic', details: { name: 'mimic' } } } });
    const [c] = buildCombatants({ playerTeamIds: ['p1'] }, [stored], [], [], {});
    expect(usableMoves(c)).toEqual(['thunderbolt', 'tackle']);
    expect(c.moves_details!.thunderbolt.power).toBe(90);
  });
});

describe('getTargetOptions', () => {
  const attacker = mon('me', { side: 'player' });
  const ally = mon('ally', { side: 'player' });
  const foe = mon('foe', { side: 'opponent' });
  const faintedFoe = mon('down', { side: 'opponent', current_hp: 0 });
  const active = [attacker, ally, foe, faintedFoe];

  it('offers conscious opponents, then the ally, for single-target moves (PS target normal / any; BATTLE.md G12)', () => {
    expect(getTargetOptions('selected-pokemon', attacker, active)).toEqual({ selfOrField: false, potentialIds: ['foe', 'ally'], initialSelected: [] });
  });

  it('pre-selects everyone a spread move hits', () => {
    expect(getTargetOptions('all-opponents', attacker, active).initialSelected).toEqual(['foe']);
    expect(getTargetOptions('all-other-pokemon', attacker, active).initialSelected).toEqual(['ally', 'foe']);
  });

  it('flags self and field moves so they queue without picking', () => {
    expect(getTargetOptions('entire-field', attacker, active).selfOrField).toBe(true);
    expect(getTargetOptions('ally', attacker, active).potentialIds).toEqual(['ally']);
  });
});

describe('getMultiHitRange', () => {
  it('returns no multi-hit for normal moves', () => {
    expect(getMultiHitRange('Tackle', mon('a')).isMultiHit).toBe(false);
  });

  it('fixes Water Shuriken at 3 hits for Ash-Greninja', () => {
    expect(getMultiHitRange('Water Shuriken', mon('g', { species_id: 'greninja-ash', ability_id: 'battle-bond' }))).toEqual({ isMultiHit: true, minHits: 3, maxHits: 3, hitCount: 3 });
  });
});

describe('resolveReplacement', () => {
  it('moves to the next faint while the queue still has entries', () => {
    const session = {
      active_pokemon_ids: ['a', 'b'],
      replacement_queue: [{ pokemonId: 'a' }, { pokemonId: 'b' }]
    };
    const updates = resolveReplacement(session, 'c', [mon('c')]);
    expect(updates).toMatchObject({ active_pokemon_ids: ['c', 'b'], phase: 'REPLACEMENT', replacement_info: { pokemonId: 'b' } });
  });

  it('starts the next round and keeps custom/wild opponents in the turn order', () => {
    const session = {
      round: 3,
      active_pokemon_ids: ['fainted', 'wild1'],
      replacement_queue: [{ pokemonId: 'fainted' }],
      customOpponents: [mon('wild1', { base_stats: { speed: 200 } })],
      field_effects: {}
    };
    // The trainer page only knows the campaign's Pokemon instances, not the session's custom opponents
    const updates: any = resolveReplacement(session, 'fresh', [mon('fresh')]);

    expect(updates.phase).toBe('ACTION_SELECTION');
    expect(updates.round).toBe(4);
    expect(updates.turn_order.map((t: any) => t.id)).toEqual(['wild1', 'fresh']);
  });

  it('returns null when nothing is waiting', () => {
    expect(resolveReplacement({ active_pokemon_ids: [] }, 'x', [])).toBeNull();
  });
});

describe('calculateAttackDamage', () => {
  it('applies the critical-hit multiplier constant on a crit', () => {
    const attacker = mon('a');
    const target = mon('t');
    const move = { category: 'physical', type: 'normal', power: 80 };
    const normal = calculateAttackDamage(attacker, target, move, false);
    const crit = calculateAttackDamage(attacker, target, move, true);
    expect(normal.multiplier).toBe(1);
    expect(crit.damage).toBe(Math.floor(normal.damage * 1.5));
  });
});

describe('disabledMoveReason (PS onDisableMove: the move pickers grey these out)', () => {
  const vol = (type: string, extra: any = {}) => ({ type, is_volatile: true, turns_left: 2, turns_active: 0, ...extra });
  it('official: Throat Chop (throatchop.condition.onDisableMove: flags.sound), Taunt (status moves), Heal Block (flags.heal), Disable', () => {
    const chopped = mon('a', { status_conditions: [vol('Throat Chop')] });
    expect(disabledMoveReason(chopped, 'Hyper Voice', { type: 'normal', category: 'special', power: 90 })).toBe('Throat Chop');
    expect(disabledMoveReason(chopped, 'Tackle', { type: 'normal', category: 'physical', power: 40 })).toBeNull();
    const taunted = mon('a', { status_conditions: [vol('Taunt')] });
    expect(disabledMoveReason(taunted, 'Swords Dance', { type: 'normal', category: 'status' })).toBe('Taunt');
    expect(disabledMoveReason(taunted, 'Tackle', { type: 'normal', category: 'physical' })).toBeNull();
    expect(disabledMoveReason(mon('a', { status_conditions: [vol('Heal Block')] }), 'Recover', { type: 'normal', category: 'status' })).toBe('Heal Block');
    expect(disabledMoveReason(mon('a', { status_conditions: [vol('Disabled', { move: 'Tackle' })] }), 'Tackle')).toBe('Disabled');
    expect(disabledMoveReason(mon('a', { status_conditions: [vol('Flinch')] }), 'Tackle')).toBeNull();
  });
  it('homebrew: a custom status whose on_before_move skip says disable_move greys out the moves its conditions match', () => {
    StatusMechanics['scorched'] = [{ event: { id: 'on_before_move', parameters: { disable_move: true } },
      conditions: [{ id: 'check_move_flag', parameters: { operator: 'Equal To', flag_value: 'contact' } }],
      actions: [{ id: 'skip_turn', parameters: {} }] }] as any;
    const c = mon('a', { status_conditions: [vol('Scorched')] });
    expect(disabledMoveReason(c, 'Tackle', { type: 'normal', category: 'physical' })).toBe('Scorched');
    expect(disabledMoveReason(c, 'Swift', { type: 'normal', category: 'special' })).toBeNull();
    delete StatusMechanics['scorched'];
  });
});

describe('benchCanReplace (bench channeling)', () => {
  it("lets only the same trainer's Pokémon come in, by owner id or trainer name", () => {
    expect(benchCanReplace({ owner_id: 't1' }, { owner_id: 't1' })).toBe(true);
    expect(benchCanReplace({ owner_id: 't1' }, { owner_id: 't2' })).toBe(false);
    expect(benchCanReplace({ owner_id: 'wild', original_trainer: 'Gary' }, { original_trainer: ' gary ' })).toBe(true);
    expect(benchCanReplace({ owner_id: 'wild', original_trainer: 'Gary' }, { original_trainer: 'Ash' })).toBe(false);
  });

  it('a wild or ownerless Pokémon can be replaced by anyone on its side', () => {
    expect(benchCanReplace({ owner_id: 'wild', original_trainer: 'Wild' }, { owner_id: 't9' })).toBe(true);
    expect(benchCanReplace({ original_trainer: 'Unknown' }, { owner_id: 't9' })).toBe(true);
  });
});
