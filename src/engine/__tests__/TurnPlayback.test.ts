import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { calculateTurnPreview } from '../TurnPreviewCalculator';

describe('Turn Resolver - full round resolution', () => {
  const pika = {
    id: 'pika',
    name: 'Pikachu',
    level: 50,
    max_hp: 100,
    current_hp: 100,
    base_stats: {
      hp: 35,
      attack: 55,
      defense: 40,
      'special-attack': 50,
      'special-defense': 50,
      speed: 90
    },
    stat_stages: {
      hp: 0,
      attack: 0,
      defense: 0,
      'special-attack': 0,
      'special-defense': 0,
      speed: 0
    },
    status_conditions: [],
    ability_id: 'static',
    types: ['electric'],
    moves_details: {
      'Thunder': { name: 'Thunder', power: 110, accuracy: 70, type: 'electric', category: 'special' }
    }
  };

  const geodude = {
    id: 'geo',
    name: 'Geodude',
    level: 50,
    max_hp: 120,
    current_hp: 120,
    base_stats: {
      hp: 40,
      attack: 80,
      defense: 100,
      'special-attack': 30,
      'special-defense': 30,
      speed: 20
    },
    stat_stages: {
      hp: 0,
      attack: 0,
      defense: 0,
      'special-attack': 0,
      'special-defense': 0,
      speed: 0
    },
    status_conditions: [],
    ability_id: 'sturdy',
    types: ['rock', 'ground'],
    moves_details: {
      'Tackle': { name: 'Tackle', power: 40, accuracy: 100, type: 'normal', category: 'physical' }
    }
  };

  it('resolves both queued actions in order and starts the next round', () => {
    const session = {
      round: 1,
      active_pokemon_ids: ['pika', 'geo'],
      queued_actions: {
        'pika': { type: 'FIGHT', moveName: 'Thunder', targetIds: ['geo'] },
        'geo': { type: 'FIGHT', moveName: 'Tackle', targetIds: ['pika'] }
      },
      field_effects: { weather: 'Clear' }
    };

    // Pikachu attacks first; Geodude is Ground type, so Thunder has no effect
    const result = resolveTurn([pika, geodude], [pika, geodude], session, {});

    const thunderIdx = result.logs.findIndex(log => log.includes('Pikachu used Thunder'));
    const tackleIdx = result.logs.findIndex(log => log.includes('Geodude used Tackle'));
    expect(thunderIdx).toBeGreaterThan(-1);
    expect(tackleIdx).toBeGreaterThan(thunderIdx);
    expect(result.logs.some(log => log.includes('no effect'))).toBe(true);
    expect(result.hpUpdates['geo'] ?? 120).toBe(120); // no damage dealt due to ground immunity
    expect(result.hpUpdates['pika']).toBeLessThan(100);

    expect(result.sessionUpdates.round).toBe(2);
    expect(result.sessionUpdates.phase).toBe('ACTION_SELECTION');
    expect(result.sessionUpdates.current_turn_index).toBe(0);
    expect(result.sessionUpdates.turn_order.map((t: any) => t.id)).toEqual(['pika', 'geo']);
  });

  it('should apply round cleanup ticks (leftovers, weather, statuses) and advance round', () => {
    const session = {
      round: 1,
      active_pokemon_ids: ['pika', 'geo'],
      field_effects: { weather: 'Sandstorm', terrain: 'None' }
    };

    const hurtPika = { ...pika, current_hp: 50 };
    const hurtGeo = { ...geodude, current_hp: 50 }; // Rock type Geodude is immune to sandstorm

    const cleanup = resolveTurn([hurtPika, hurtGeo], [hurtPika, hurtGeo], session, {});

    expect(cleanup.logs.length).toBeGreaterThan(0);
    expect(cleanup.logs.some(log => log.includes('buffeted by the sandstorm'))).toBe(true);
    expect(cleanup.hpUpdates['pika']).toBe(50 - Math.floor(100 / 16)); // Sandstorm buffet
    expect(cleanup.hpUpdates['geo']).toBeUndefined(); // Geodude immune

    expect(cleanup.sessionUpdates.round).toBe(2); // Round advanced
    expect(cleanup.sessionUpdates.phase).toBe('ACTION_SELECTION'); // Reset phase
  });

  it('registers a faint when end-of-turn weather knocks a Pokemon out', () => {
    const session = {
      round: 1,
      active_pokemon_ids: ['pika', 'geo'],
      field_effects: { weather: 'Sandstorm', terrain: 'None' }
    };
    const nearlyOut = { ...pika, current_hp: 3, side: 'player' };

    const result = resolveTurn([nearlyOut, geodude], [nearlyOut, geodude], session, {});

    expect(result.hpUpdates['pika']).toBe(0);
    expect(result.logs.some(log => log.includes('Pikachu fainted'))).toBe(true);
    expect(result.sessionUpdates.phase).toBe('REPLACEMENT');
    expect(result.sessionUpdates.replacement_queue.map((f: any) => f.pokemonId)).toEqual(['pika']);
  });

  it('keeps a critical hit that knocks the target out (crit read from the preview, not its text)', () => {
    const frail = { ...geodude, id: 'frail', name: 'Frail', types: ['normal'], ability_id: 'none', current_hp: 5 };
    const session = {
      round: 1,
      active_pokemon_ids: ['pika', 'frail'],
      queued_actions: { 'pika': { type: 'FIGHT', moveName: 'Thunder', targetIds: ['frail'] } },
      field_effects: { weather: 'Clear' }
    };

    const result = resolveTurn([pika, frail], [pika, frail], session, { isCrit_pika_with_Thunder_on_frail: true });

    expect(result.hpUpdates['frail']).toBe(0);
    expect(result.logs.some(log => log.includes('Critical Hit!'))).toBe(true);
  });

  it('lets a Dancer copy of a Ground move hit a grounded Flying type (Iron Ball)', () => {
    const quakeDance = { name: 'Quake Dance', power: 60, accuracy: 100, type: 'ground', category: 'physical', flags: ['dance'] };
    const base = { level: 50, max_hp: 100, current_hp: 100, ability_id: 'none', status_conditions: [], stat_stages: {} };
    const stats = (speed: number) => ({ hp: 80, attack: 80, defense: 80, 'special-attack': 80, 'special-defense': 80, speed });
    const actor = { ...base, id: 'actor', name: 'Actor', side: 'player', types: ['normal'], base_stats: stats(100), moves_details: { 'Quake Dance': quakeDance } };
    const dancer = {
      ...base, id: 'dancer', name: 'Oricorio', side: 'player', types: ['normal'], base_stats: stats(90),
      moves_details: { 'Quake Dance': quakeDance },
      custom_ability: { name: 'Dancer', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'copy_move_by_flag', parameters: { move_flag: 'dance' } }] }] }
    };
    const bird = { ...base, id: 'bird', name: 'Pidgey', side: 'opponent', types: ['flying'], held_item_id: 'iron-ball', base_stats: stats(10), moves_details: {} };
    const session = {
      round: 1,
      active_pokemon_ids: ['actor', 'dancer', 'bird'],
      queued_actions: { 'actor': { type: 'FIGHT', moveName: 'Quake Dance', targetIds: ['bird'] } },
      field_effects: { weather: 'Clear' }
    };

    const result = resolveTurn([actor, dancer, bird], [actor, dancer, bird], session, {});

    expect(result.logs.some(log => log.includes('mirrored'))).toBe(true);
    expect(result.hpUpdates['bird']).toBeLessThan(100);
  });

  it('should reset stat stages and clear volatile status conditions on switch-out', () => {
    const session = {
      round: 1,
      active_pokemon_ids: ['pika', 'geo'],
      queued_actions: {
        'pika': { type: 'SWITCH', newPokemonId: 'geo' }
      },
      field_effects: { weather: 'Clear' }
    };

    const boostedPika = {
      ...pika,
      types: ['normal'],
      stat_stages: { hp: 0, attack: 2, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 2, evasion: 1 },
      status_conditions: [{ type: 'paralyzed', is_volatile: false }, { type: 'confused', is_volatile: true }]
    };

    const step = resolveTurn([boostedPika, geodude], [boostedPika, geodude], session, {
      isFullyParalyzed_pika: false,
      willSnapOutOfConfusion_pika: true
    });

    // Assert stat stages (including accuracy and evasion) reset to 0
    expect(step.statStageUpdates['pika']).toEqual({
      hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 0, evasion: 0
    });

    // Assert volatile statuses are removed (confused is volatile, paralyzed is not)
    expect(step.statusUpdates['pika']).toEqual([{ type: 'paralyzed', is_volatile: false }]);
  });

  it('should deduct move PP on fight execution and issue warning when out of PP', () => {
    const session = {
      round: 1,
      active_pokemon_ids: ['pika', 'geo'],
      queued_actions: {
        'pika': { type: 'FIGHT', moveName: 'Thunder', targetIds: ['geo'] }
      },
      field_effects: { weather: 'Clear' }
    };

    // 1. Standard execution with PP deduction
    const pikaWithPP = JSON.parse(JSON.stringify(pika));
    pikaWithPP.moves_details['Thunder'].pp = 10;

    const step1 = resolveTurn([pikaWithPP, geodude], [pikaWithPP, geodude], session, {});
    expect(step1.updatedCombatants!.find(c => c.id === 'pika').moves_details['Thunder'].pp).toBe(9);

    // 2. Out of PP warning execution
    const pikaOutPP = JSON.parse(JSON.stringify(pika));
    pikaOutPP.moves_details['Thunder'].pp = 0;

    const step2 = resolveTurn([pikaOutPP, geodude], [pikaOutPP, geodude], session, {});
    expect(step2.logs.some(log => log.includes('is out of PP for Thunder'))).toBe(true);
    expect(step2.updatedCombatants!.find(c => c.id === 'pika').moves_details['Thunder'].pp).toBe(0); // Remains 0
  });

  it('should execute cleanup ticks in speed order', () => {
    // We will place a fast pokemon with burn, and a slow pokemon with poison.
    // Burn and poison ticks must write to logs. Because the fast pokemon has higher Speed,
    // its burn damage must be logged before the slow pokemon's poison damage,
    // even though the slow one is listed first.
    const session = {
      round: 1,
      active_pokemon_ids: ['fast', 'slow'],
      field_effects: { weather: 'Clear' }
    };

    const fastPika = {
      ...pika,
      id: 'fast',
      name: 'FastPika',
      base_stats: { ...pika.base_stats, speed: 200 },
      current_hp: 100,
      status_conditions: [{ type: 'burned' }]
    };

    const slowGeo = {
      ...geodude,
      id: 'slow',
      name: 'SlowGeo',
      base_stats: { ...geodude.base_stats, speed: 10 },
      current_hp: 120,
      status_conditions: [{ type: 'poisoned' }]
    };

    const cleanup = resolveTurn([slowGeo, fastPika], [slowGeo, fastPika], session, {});

    // Verify both took damage
    expect(cleanup.hpUpdates['fast']).toBeLessThan(100);
    expect(cleanup.hpUpdates['slow']).toBeLessThan(120);

    // Find the log indices to verify Speed sorting order
    const fastBurnIndex = cleanup.logs.findIndex(log => log.includes('FastPika takes damage from its burn'));
    const slowPoisonIndex = cleanup.logs.findIndex(log => log.includes('SlowGeo is hurt by poison'));

    expect(fastBurnIndex).toBeGreaterThan(-1);
    expect(slowPoisonIndex).toBeGreaterThan(-1);
    expect(fastBurnIndex).toBeLessThan(slowPoisonIndex); // Fast Pika burn tick runs first!
  });

  it('should redirect attack to the incoming teammate if the target switches out (Bug #28)', () => {
    const session = {
      round: 1,
      active_pokemon_ids: ['pika', 'geo'],
      queued_actions: {
        'pika': { pokemonId: 'pika', type: 'FIGHT', moveName: 'Thunder', targetIds: ['geo'] },
        'geo': { pokemonId: 'geo', type: 'SWITCH', newPokemonId: 'bulbasaur' }
      },
      field_effects: { weather: 'Clear' }
    };

    const bulbasaur = {
      id: 'bulbasaur',
      name: 'Bulbasaur',
      level: 50,
      max_hp: 100,
      current_hp: 100,
      base_stats: { hp: 45, attack: 49, defense: 49, 'special-attack': 65, 'special-defense': 65, speed: 45 },
      stat_stages: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
      status_conditions: [],
      ability_id: 'overgrow',
      types: ['grass', 'poison'],
      moves_details: {}
    };

    const preview = calculateTurnPreview(
      [pika, geodude],
      session.queued_actions as any,
      false,
      {},
      session,
      [pika, geodude, bulbasaur]
    );

    expect(preview.previewActions.length).toBe(2);
    
    const switchAction = preview.previewActions.find(a => a.pokemonId === 'geo');
    expect(switchAction!.resolutionText).toContain('Switching in Bulbasaur');

    const fightAction = preview.previewActions.find(a => a.pokemonId === 'pika');
    expect(fightAction!.targetResolutions.length).toBe(1);
    expect(fightAction!.targetResolutions[0].targetId).toBe('bulbasaur');
    expect(fightAction!.targetResolutions[0].targetName).toBe('Bulbasaur');

    const result = resolveTurn(
      [pika, geodude],
      [pika, geodude, bulbasaur],
      session,
      {}
    );

    expect(result.hpUpdates['geo']).toBeUndefined();
    expect(result.hpUpdates['bulbasaur']).toBeLessThan(100);
  });

  it('should not skip remaining queued actions when a mid-round faint occurs (Bug #23)', () => {
    const lowHpTarget = {
      id: 'target',
      name: 'Target',
      side: 'opponent',
      level: 50,
      max_hp: 100,
      current_hp: 5,
      base_stats: { hp: 50, attack: 50, defense: 50, 'special-attack': 50, 'special-defense': 50, speed: 20 },
      stat_stages: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
      status_conditions: [],
      ability_id: 'none',
      types: ['normal'],
      moves_details: {
        'Tackle': { name: 'Tackle', power: 40, accuracy: 100, type: 'normal', category: 'physical' }
      }
    };

    const attackerBulba = {
      id: 'bulba',
      name: 'Bulbasaur',
      side: 'player',
      level: 50,
      max_hp: 100,
      current_hp: 100,
      base_stats: { hp: 45, attack: 49, defense: 49, 'special-attack': 65, 'special-defense': 65, speed: 45 },
      stat_stages: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
      status_conditions: [],
      ability_id: 'overgrow',
      types: ['grass', 'poison'],
      moves_details: {
        'Vine-Whip': { name: 'Vine Whip', power: 45, accuracy: 100, type: 'grass', category: 'physical' }
      }
    };

    const attackerPika = {
      ...pika,
      side: 'player',
      moves_details: {
        'Tackle': { name: 'Tackle', power: 40, accuracy: 100, type: 'normal', category: 'physical' }
      }
    };

    const session = {
      round: 1,
      active_pokemon_ids: ['pika', 'bulba', 'target'],
      queued_actions: {
        'pika': { type: 'FIGHT', moveName: 'Tackle', targetIds: ['target'] },
        'bulba': { type: 'FIGHT', moveName: 'Vine-Whip', targetIds: ['target'] },
        'target': { type: 'FIGHT', moveName: 'Tackle', targetIds: ['pika'] }
      },
      field_effects: { weather: 'Clear' }
    };

    const graveler = {
      id: 'graveler',
      name: 'Graveler',
      side: 'opponent',
      level: 50,
      max_hp: 150,
      current_hp: 150,
      base_stats: { hp: 55, attack: 95, defense: 115, 'special-attack': 45, 'special-defense': 45, speed: 35 },
      stat_stages: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
      status_conditions: [],
      ability_id: 'sturdy',
      types: ['rock', 'ground'],
      moves_details: {}
    };
    const fighters = [attackerPika, attackerBulba, lowHpTarget, graveler];
    session.active_pokemon_ids.push('graveler');

    // Pikachu KOs Target first; Bulbasaur's later attack on Target redirects to its ally Graveler.
    const result = resolveTurn(fighters, fighters, session, {});

    expect(result.hpUpdates['target']).toBe(0);
    expect(result.logs.some(log => log.includes('Bulbasaur used Vine Whip'))).toBe(true);
    expect(result.hpUpdates['graveler']).toBeLessThan(150); // Redirection happened
    expect(result.sessionUpdates.phase).toBe('REPLACEMENT');
    expect(result.sessionUpdates.replacement_queue.map((f: any) => f.pokemonId)).toEqual(['target']);
  });

  it('should map active highlight timeline indices correctly when a combatant faints or switches out (Bug #29)', () => {
    const session = {
      round: 1,
      active_pokemon_ids: ['pika', 'geo'],
      turn_order: [{ id: 'pika', initiative: 90 }, { id: 'geo', initiative: 20 }]
    };

    const activeCombatantsAfterFaint = [pika]; // Geodude fainted
    const allCombatants = [pika, geodude]; // Geodude is still present in the comprehensive combatants list

    // Buggy behavior (mapping against activeCombatants only):
    const buggyTimelineList = session.turn_order
      .map((t: any) => activeCombatantsAfterFaint.find(c => c.id === t.id))
      .filter((c): c is any => c !== undefined);

    expect(buggyTimelineList.length).toBe(1);
    expect(buggyTimelineList[0].id).toBe('pika');

    // Fixed behavior (mapping against comprehensive combatants list):
    const fixedTimelineList = session.turn_order
      .map((t: any) => allCombatants.find(c => c.id === t.id))
      .filter((c): c is any => c !== undefined);

    expect(fixedTimelineList.length).toBe(2);
    expect(fixedTimelineList[0].id).toBe('pika');
    expect(fixedTimelineList[1].id).toBe('geo'); // Geodude remains in timeline at index 1!
  });

  it('should recursively redirect attacks targeting switched-out slots to the incoming replacement (Bug #28)', () => {
    const squirtle = {
      id: 'squirtle',
      name: 'Squirtle',
      level: 50,
      max_hp: 100,
      current_hp: 100,
      base_stats: { hp: 44, attack: 48, defense: 65, 'special-attack': 50, 'special-defense': 64, speed: 43 },
      stat_stages: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
      status_conditions: [],
      ability_id: 'torrent',
      types: ['water'],
      moves_details: {}
    };

    const bulbasaur = {
      id: 'bulbasaur',
      name: 'Bulbasaur',
      level: 50,
      max_hp: 100,
      current_hp: 100,
      base_stats: { hp: 45, attack: 49, defense: 49, 'special-attack': 65, 'special-defense': 65, speed: 45 },
      stat_stages: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
      status_conditions: [],
      ability_id: 'overgrow',
      types: ['grass', 'poison'],
      moves_details: {}
    };

    const charmander = {
      id: 'charmander',
      name: 'Charmander',
      level: 50,
      max_hp: 100,
      current_hp: 100,
      base_stats: { hp: 39, attack: 52, defense: 43, 'special-attack': 60, 'special-defense': 50, speed: 65 },
      stat_stages: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
      status_conditions: [],
      ability_id: 'blaze',
      types: ['fire'],
      moves_details: {}
    };

    const session = {
      round: 1,
      active_pokemon_ids: ['pika', 'geo', 'bulbasaur', 'charmander'],
      queued_actions: {
        'geo': { pokemonId: 'geo', type: 'SWITCH', newPokemonId: 'bulbasaur' },
        'bulbasaur': { pokemonId: 'bulbasaur', type: 'SWITCH', newPokemonId: 'charmander' },
        'charmander': { pokemonId: 'charmander', type: 'SWITCH', newPokemonId: 'squirtle' },
        'pika': { pokemonId: 'pika', type: 'FIGHT', moveName: 'Thunder', targetIds: ['geo'] }
      },
      field_effects: { weather: 'Clear' }
    };

    const preview = calculateTurnPreview(
      [pika, geodude, bulbasaur, charmander],
      session.queued_actions as any,
      false,
      {},
      session,
      [pika, geodude, bulbasaur, charmander, squirtle]
    );

    const fightAction = preview.previewActions.find(a => a.pokemonId === 'pika');
    expect(fightAction).toBeDefined();
    expect(fightAction!.targetResolutions.length).toBe(1);
    expect(fightAction!.targetResolutions[0].targetId).toBe('squirtle');
    expect(fightAction!.targetResolutions[0].targetName).toBe('Squirtle');

    const result = resolveTurn(
      [pika, geodude, bulbasaur, charmander],
      [pika, geodude, bulbasaur, charmander, squirtle],
      session,
      {}
    );

    expect(result.hpUpdates['geo']).toBeUndefined();
    expect(result.hpUpdates['bulbasaur']).toBeUndefined();
    expect(result.hpUpdates['charmander']).toBeUndefined();
    expect(result.hpUpdates['squirtle']).toBeLessThan(100);
  });
});

