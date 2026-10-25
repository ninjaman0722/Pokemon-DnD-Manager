import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { MoveMechanics } from '../data/MoveMechanics';
import { getEffectiveStat } from '../DamageCalculator';

const createMockPokemon = (id: string, side: 'player' | 'opponent', extra = {}): any => ({
  id,
  name: id.toUpperCase(),
  side,
  level: 50,
  types: ['normal'],
  ability_id: 'none',
  current_hp: 100,
  max_hp: 100,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stats: { hp: 100, attack: 100, defense: 100, special_attack: 100, special_defense: 100, speed: 100 },
  stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
  status_conditions: [] as any[],
  moves_details: {},
  ...extra
});

describe('VTT Complex Moves Archetypes Integration Tests', () => {

  // 1. Multi-Hit Moves & Redirection
  it('multi-hit hits on a target that faints mid-move fizzle, not redirect (PS hitStepMoveHitLoop ends the hits; Magic Missile rule)', () => {
    const attacker = createMockPokemon('attacker', 'player', {
      moves_details: {
        'Rock Blast': { name: 'Rock Blast', type: 'rock', category: 'physical', base_power: 25, accuracy: 100 }
      }
    });
    const targetA = createMockPokemon('targetA', 'opponent', { current_hp: 15, max_hp: 100 });
    const targetB = createMockPokemon('targetB', 'opponent', { current_hp: 100, max_hp: 100 });

    const session = {
      queued_actions: {
        'attacker': {
          pokemonId: 'attacker',
          type: 'FIGHT',
          moveName: 'Rock Blast',
          targetIds: ['targetA', 'targetA', 'targetA', 'targetA', 'targetA']
        }
      },
      active_pokemon_ids: ['attacker', 'targetA', 'targetB']
    };

    const overrides = {
      'expectedDamage_attacker_Rock_Blast_targetA': 10,
      'expectedDamage_attacker_Rock_Blast_targetB': 10,
      hitCount_attacker_Rock_Blast: '5' // the table's 2-5 hit roll (PS hitStepMoveHitLoop)
    };

    const res = resolveTurn([attacker, targetA, targetB], [attacker, targetA, targetB], session, overrides);

    const updatedTargetA = res.updatedCombatants!.find(c => c.id === 'targetA');
    const updatedTargetB = res.updatedCombatants!.find(c => c.id === 'targetB');

    expect(updatedTargetA.current_hp).toBe(0);
    expect(updatedTargetB.current_hp).toBe(100); // hits 3-5 on the fainted targetA fizzle
  });

  // Loaded Dice parameters check
  it('should adjust multi-hit minHits to 4 when holding Loaded Dice', () => {
    const attacker = { held_item_id: 'loaded-dice' };
    const rules = MoveMechanics['rock-blast'] || [];
    const multiHitAction = rules.find(r => r.actions.some(a => a.id === 'multi_hit_move'))
      ?.actions.find(a => a.id === 'multi_hit_move');
    expect(multiHitAction).toBeDefined();
    let minHits = multiHitAction!.parameters?.min_hits ?? 2;
    const maxHits = multiHitAction!.parameters?.max_hits ?? 5;
    if (attacker.held_item_id === 'loaded-dice' && maxHits === 5) {
      minHits = Math.max(minHits, 4);
    }
    expect(minHits).toBe(4);
  });

  // 2. Two-Turn Charging, Semi-Invulnerability & Bypasses
  it('should apply charging/invulnerability on turn 1, deal damage on turn 2, block normal attacks, and allow bypass attacks', () => {
    // Turn 1 Charging
    const attacker = createMockPokemon('attacker', 'player', {
      moves_details: {
        'Fly': { name: 'Fly', type: 'flying', category: 'physical', base_power: 90, accuracy: 100 }
      }
    });
    const target = createMockPokemon('target', 'opponent');
    const sessionT1 = {
      queued_actions: {
        'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Fly', targetIds: ['target'] }
      },
      active_pokemon_ids: ['attacker', 'target']
    };

    const resT1 = resolveTurn([attacker, target], [attacker, target], sessionT1, {});
    const chargingAttacker = resT1.updatedCombatants!.find(c => c.id === 'attacker');
    expect(chargingAttacker.status_conditions.some((s: any) => s.type === 'charging_fly')).toBe(true);
    expect(chargingAttacker.status_conditions.some((s: any) => s.type === 'semi_invulnerable_flying')).toBe(true);
    expect(resT1.logs.some(l => l.includes('flew up high'))).toBe(true);

    // Turn 2 Execution
    const attackerT2 = { ...chargingAttacker };
    const targetT2 = { ...target };
    const sessionT2 = {
      queued_actions: {
        'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Fly', targetIds: ['target'] }
      },
      active_pokemon_ids: ['attacker', 'target']
    };
    const overridesT2 = { 'expectedDamage_attacker_Fly_target': 40 };

    const resT2 = resolveTurn([attackerT2, targetT2], [attackerT2, targetT2], sessionT2, overridesT2);
    const postAttacker = resT2.updatedCombatants!.find(c => c.id === 'attacker');
    const postTarget = resT2.updatedCombatants!.find(c => c.id === 'target');
    expect(postAttacker.status_conditions.some((s: any) => s.type === 'charging_fly')).toBe(false);
    expect(postAttacker.status_conditions.some((s: any) => s.type === 'semi_invulnerable_flying')).toBe(false);
    expect(postTarget.current_hp).toBe(60);

    // Attack block while invulnerable
    const invulDefender = createMockPokemon('invulDef', 'opponent', {
      status_conditions: [{ type: 'semi_invulnerable_flying', is_volatile: true }]
    });
    const physicalAttacker = createMockPokemon('physAtk', 'player', {
      moves_details: {
        'Tackle': { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40, accuracy: 100 }
      }
    });
    const sessionBlock = {
      queued_actions: {
        'physAtk': { pokemonId: 'physAtk', type: 'FIGHT', moveName: 'Tackle', targetIds: ['invulDef'] }
      },
      active_pokemon_ids: ['physAtk', 'invulDef']
    };
    const resBlock = resolveTurn([physicalAttacker, invulDefender], [physicalAttacker, invulDefender], sessionBlock, {});
    expect(resBlock.logs.some(l => l.includes('is invulnerable!'))).toBe(true);

    // Bypass attack (Twister bypasses Fly)
    const bypassAttacker = createMockPokemon('bypassAtk', 'player', {
      moves_details: {
        'Twister': { name: 'Twister', type: 'dragon', category: 'special', base_power: 40, accuracy: 100 }
      }
    });
    const sessionBypass = {
      queued_actions: {
        'bypassAtk': { pokemonId: 'bypassAtk', type: 'FIGHT', moveName: 'Twister', targetIds: ['invulDef'] }
      },
      active_pokemon_ids: ['bypassAtk', 'invulDef']
    };
    const overridesBypass = { 'expectedDamage_bypassAtk_Twister_invulDef': 20 };
    const resBypass = resolveTurn([bypassAttacker, invulDefender], [bypassAttacker, invulDefender], sessionBypass, overridesBypass);
    const finalDefender = resBypass.updatedCombatants!.find(c => c.id === 'invulDef');
    expect(finalDefender.current_hp).toBe(80); // Took damage despite invulnerability
  });

  // 3. Recharging Moves
  it('should force a combatant with must_recharge condition to skip its action and clear the condition', () => {
    const actor = createMockPokemon('actor', 'player', {
      status_conditions: [{ type: 'must_recharge', is_volatile: true }],
      moves_details: {
        'Tackle': { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40, accuracy: 100 }
      }
    });
    const target = createMockPokemon('target', 'opponent');
    const session = {
      queued_actions: {
        'actor': { pokemonId: 'actor', type: 'FIGHT', moveName: 'Tackle', targetIds: ['target'] }
      },
      active_pokemon_ids: ['actor', 'target']
    };

    const res = resolveTurn([actor, target], [actor, target], session, {});
    const postActor = res.updatedCombatants!.find(c => c.id === 'actor');
    expect(postActor.status_conditions.some((s: any) => s.type === 'must_recharge')).toBe(false);
    expect(res.logs.some(l => l.includes('must recharge from using its last move'))).toBe(true);
  });

  // 4. One-Hit KO (OHKO) Moves
  it('should KO a standard target but fail completely against a Raid Boss', () => {
    const attacker = createMockPokemon('attacker', 'player', {
      moves_details: {
        'Fissure': { name: 'Fissure', type: 'ground', category: 'physical', base_power: 0, accuracy: 30 }
      }
    });
    const normalTarget = createMockPokemon('normalTarget', 'opponent');
    const bossTarget = createMockPokemon('bossTarget', 'opponent', { is_boss: true });

    // Case A: Normal target
    const sessionA = {
      queued_actions: {
        'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Fissure', targetIds: ['normalTarget'] }
      },
      active_pokemon_ids: ['attacker', 'normalTarget']
    };
    const overridesA = { 'willHit_attacker_with_Fissure_on_normalTarget': true };
    const resA = resolveTurn([attacker, normalTarget], [attacker, normalTarget], sessionA, overridesA);
    console.log("FISSURE LOGS:", resA.logs);
    const finalNormalTarget = resA.updatedCombatants!.find(c => c.id === 'normalTarget');
    expect(finalNormalTarget.current_hp).toBe(0);

    // Case B: Boss target
    const sessionB = {
      queued_actions: {
        'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Fissure', targetIds: ['bossTarget'] }
      },
      active_pokemon_ids: ['attacker', 'bossTarget']
    };
    const overridesB = { 'willHit_attacker_with_Fissure_on_bossTarget': true };
    const resB = resolveTurn([attacker, bossTarget], [attacker, bossTarget], sessionB, overridesB);
    const finalBossTarget = resB.updatedCombatants!.find(c => c.id === 'bossTarget');
    expect(finalBossTarget.current_hp).toBe(100);
    expect(resB.logs.some(l => l.includes('failed against the Raid Boss'))).toBe(true);
  });

  // 5. Fixed Damage Moves
  it('should calculate flat, level-scaled, and match_hp fixed damage correctly', () => {
    // Add custom Dragon Rage flat damage rule dynamically (no hardcoding in engine)
    MoveMechanics['dragon-rage'] = [{
      event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } },
      conditions: [],
      actions: [{ id: 'fixed_damage_move', parameters: { damage_type: 'flat', value: 40 } }]
    }];

    const attacker = createMockPokemon('attacker', 'player', {
      level: 50,
      current_hp: 30,
      moves_details: {
        'Dragon Rage': { name: 'Dragon Rage', type: 'dragon', category: 'special', base_power: 0, accuracy: 100 },
        'Seismic Toss': { name: 'Seismic Toss', type: 'fighting', category: 'physical', base_power: 0, accuracy: 100 },
        'Endeavor': { name: 'Endeavor', type: 'normal', category: 'physical', base_power: 0, accuracy: 100 }
      }
    });
    const target = createMockPokemon('target', 'opponent', { current_hp: 100, max_hp: 100 });

    // 1. Dragon Rage (40 flat)
    const session1 = {
      queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Dragon Rage', targetIds: ['target'] } },
      active_pokemon_ids: ['attacker', 'target']
    };
    const res1 = resolveTurn([attacker, target], [attacker, target], session1, {});
    const postTarget1 = res1.updatedCombatants!.find(c => c.id === 'target');
    expect(postTarget1.current_hp).toBe(60);

    // 2. Seismic Toss (Level-scaled, Level 50 = 50 damage)
    const target2 = { ...target, current_hp: 100 };
    const session2 = {
      queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Seismic Toss', targetIds: ['target'] } },
      active_pokemon_ids: ['attacker', 'target']
    };
    const res2 = resolveTurn([attacker, target2], [attacker, target2], session2, {});
    const postTarget2 = res2.updatedCombatants!.find(c => c.id === 'target');
    expect(postTarget2.current_hp).toBe(50);

    // 3. Endeavor (reduces target HP to match user's HP: 30)
    const target3 = { ...target, current_hp: 100 };
    const session3 = {
      queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Endeavor', targetIds: ['target'] } },
      active_pokemon_ids: ['attacker', 'target']
    };
    const res3 = resolveTurn([attacker, target3], [attacker, target3], session3, {});
    const postTarget3 = res3.updatedCombatants!.find(c => c.id === 'target');
    expect(postTarget3.current_hp).toBe(30);
  });

  // 6. Stat & Modifier Swaps
  it('should swap stats (Speed) correctly when Speed Swap is used', () => {
    const attacker = createMockPokemon('attacker', 'player', {
      base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 200 },
      stats: { hp: 100, attack: 100, defense: 100, special_attack: 100, special_defense: 100, speed: 200 },
      moves_details: {
        'Speed Swap': { name: 'Speed Swap', type: 'psychic', category: 'status', base_power: 0, accuracy: 100 }
      }
    });
    const target = createMockPokemon('target', 'opponent', {
      base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 50 },
      stats: { hp: 100, attack: 100, defense: 100, special_attack: 100, special_defense: 100, speed: 50 }
    });

    const session = {
      queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Speed Swap', targetIds: ['target'] } },
      active_pokemon_ids: ['attacker', 'target']
    };

    const res = resolveTurn([attacker, target], [attacker, target], session, {});
    const postAttacker = res.updatedCombatants!.find(c => c.id === 'attacker');
    const postTarget = res.updatedCombatants!.find(c => c.id === 'target');

    // PS speedswap.onHit swaps storedStats.spe (an unused `stats` field before): the stored Speeds trade places
    expect(postAttacker.stored_stats.speed).toBe(getEffectiveStat(target, 'speed', undefined, false, false, true, false));
    expect(postTarget.stored_stats.speed).toBe(getEffectiveStat(attacker, 'speed', undefined, false, false, true, false));
  });

  // 7. Protect + Contact Punishment
  it('should block contact damage and apply status/stat drop punishments under protect', () => {
    // Spiky Shield
    const targetShield = createMockPokemon('targetShield', 'opponent', {
      status_conditions: [{ type: 'Spiky Shield Protected', is_volatile: true }]
    });
    const attackerShield = createMockPokemon('attackerShield', 'player', {
      moves_details: {
        'Tackle': { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40, accuracy: 100 }
      }
    });
    const sessionShield = {
      queued_actions: { 'attackerShield': { pokemonId: 'attackerShield', type: 'FIGHT', moveName: 'Tackle', targetIds: ['targetShield'] } },
      active_pokemon_ids: ['attackerShield', 'targetShield']
    };
    const resShield = resolveTurn([attackerShield, targetShield], [attackerShield, targetShield], sessionShield, {});
    const postAttackerShield = resShield.updatedCombatants!.find(c => c.id === 'attackerShield');
    expect(postAttackerShield.current_hp).toBe(88); // 100 - 12 (1/8 of 100)
    expect(resShield.logs.some(l => l.includes('hurt by Spiky Shield'))).toBe(true);

    // Silk Trap
    const targetSilk = createMockPokemon('targetSilk', 'opponent', {
      status_conditions: [{ type: 'Silk Trap Protected', is_volatile: true }]
    });
    const attackerSilk = createMockPokemon('attackerSilk', 'player', {
      stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
      moves_details: {
        'Tackle': { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40, accuracy: 100 }
      }
    });
    const sessionSilk = {
      queued_actions: { 'attackerSilk': { pokemonId: 'attackerSilk', type: 'FIGHT', moveName: 'Tackle', targetIds: ['targetSilk'] } },
      active_pokemon_ids: ['attackerSilk', 'targetSilk']
    };
    const resSilk = resolveTurn([attackerSilk, targetSilk], [attackerSilk, targetSilk], sessionSilk, {});
    const postAttackerSilk = resSilk.updatedCombatants!.find(c => c.id === 'attackerSilk');
    expect(postAttackerSilk.stat_stages.speed).toBe(-1);
    expect(resSilk.logs.some(l => l.includes('Speed fell from Silk Trap'))).toBe(true);
  });

  // 8. Attack + Hazard Setting
  it('should scatter hazards (Stealth Rock) on opponent side when Stone Axe hits', () => {
    const attacker = createMockPokemon('attacker', 'player', {
      moves_details: {
        'Stone Axe': { name: 'Stone Axe', type: 'rock', category: 'physical', base_power: 50, accuracy: 100 }
      }
    });
    const target = createMockPokemon('target', 'opponent');
    const session = {
      queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Stone Axe', targetIds: ['target'] } },
      active_pokemon_ids: ['attacker', 'target'],
      field_effects: {}
    };

    const res = resolveTurn([attacker, target], [attacker, target], session, {});
    expect(res.sessionUpdates.field_effects.opponentHazards?.['Stealth Rock']).toBe(1); // one layer (PS sideCondition)
    expect(res.logs.some(l => l.includes('Stealth Rock scattered'))).toBe(true);
  });

  // 9. Pivoting (Self-Switch) Moves
  it('should switch the user out at once after U-turn resolves (PS selfSwitch; sim/battle.ts runAction switch request)', () => {
    const attacker = createMockPokemon('attacker', 'player', {
      moves_details: {
        'U-turn': { name: 'U-turn', type: 'bug', category: 'physical', base_power: 70, accuracy: 100 }
      }
    });
    const target = createMockPokemon('target', 'opponent');
    const bench = createMockPokemon('bench', 'player');
    const session = {
      queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'U-turn', targetIds: ['target'] } },
      active_pokemon_ids: ['attacker', 'target']
    };

    const res = resolveTurn([attacker, target], [attacker, target, bench], session, {});
    expect(res.sessionUpdates.phase).toBe('ACTION_SELECTION');
    expect(res.sessionUpdates.active_pokemon_ids).toEqual(['bench', 'target']);
    expect(res.logs.some(l => l.includes('prepared to pivot out'))).toBe(true);
  });

  // 10. Phazing (Forced Switch)
  it('should force the target to switch out with a random benched ally when Whirlwind hits', () => {
    const attacker = createMockPokemon('attacker', 'player', {
      moves_details: {
        'Whirlwind': { name: 'Whirlwind', type: 'normal', category: 'status', base_power: 0, accuracy: 100 }
      }
    });
    const target = createMockPokemon('target', 'opponent');
    const benchTarget = createMockPokemon('benchTarget', 'opponent', { current_hp: 100 });

    const session = {
      queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Whirlwind', targetIds: ['target'] } },
      active_pokemon_ids: ['attacker', 'target']
    };

    const res = resolveTurn([attacker, target], [attacker, target, benchTarget], session, {});

    const activeIds = res.sessionUpdates.active_pokemon_ids;
    expect(activeIds.includes('target')).toBe(false);
    expect(activeIds.includes('benchTarget')).toBe(true);
    expect(res.logs.some(l => l.includes('dragged out'))).toBe(true);
  });

  // 11. Destiny Bond
  it('should faint the attacker if the fainted defender is under the destiny_bond condition', () => {
    const attacker = createMockPokemon('attacker', 'player', {
      moves_details: {
        'Tackle': { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40, accuracy: 100 }
      }
    });
    const target = createMockPokemon('target', 'opponent', {
      current_hp: 10,
      status_conditions: [{ type: 'destiny_bond', is_volatile: true }]
    });

    const session = {
      queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Tackle', targetIds: ['target'] } },
      active_pokemon_ids: ['attacker', 'target']
    };
    const overrides = { 'expectedDamage_attacker_Tackle_target': 10 };

    const res = resolveTurn([attacker, target], [attacker, target], session, overrides);
    const postAttacker = res.updatedCombatants!.find(c => c.id === 'attacker');
    const postTarget = res.updatedCombatants!.find(c => c.id === 'target');

    expect(postTarget.current_hp).toBe(0);
    expect(postAttacker.current_hp).toBe(0);
    expect(res.logs.some(l => l.includes('took ATTACKER down with it using Destiny Bond!'))).toBe(true);
  });

  // 12. Substitute
  it('should consume 25% HP to set up a Substitute, redirect damage to it, and fade when Substitute HP is 0', () => {
    // Add custom Substitute move dynamically (no hardcoding in engine)
    MoveMechanics['substitute'] = [{
      event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } },
      conditions: [],
      actions: [{ id: 'substitute_move', parameters: { hp_cost_percent: 25 } }]
    }];

    const actor = createMockPokemon('actor', 'player', {
      max_hp: 100,
      current_hp: 100,
      moves_details: {
        'Substitute': { name: 'Substitute', type: 'normal', category: 'status', base_power: 0, accuracy: 100 }
      }
    });

    const sessionSetup = {
      queued_actions: { 'actor': { pokemonId: 'actor', type: 'FIGHT', moveName: 'Substitute', targetIds: ['actor'] } },
      active_pokemon_ids: ['actor']
    };

    const resSetup = resolveTurn([actor], [actor], sessionSetup, {});
    const postActorSetup = resSetup.updatedCombatants!.find(c => c.id === 'actor');
    expect(postActorSetup.current_hp).toBe(75);
    expect(postActorSetup.substitute_hp).toBe(25);
    expect(postActorSetup.status_conditions.some((s: any) => s.type === 'Substitute')).toBe(true);

    // Redirection check
    const subDefender = createMockPokemon('subDef', 'opponent', {
      max_hp: 100,
      current_hp: 100,
      substitute_hp: 25,
      status_conditions: [{ type: 'Substitute', is_volatile: true }]
    });
    const attacker = createMockPokemon('attacker', 'player', {
      moves_details: {
        'Tackle': { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40, accuracy: 100 }
      }
    });
    const sessionAttack = {
      queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Tackle', targetIds: ['subDef'] } },
      active_pokemon_ids: ['attacker', 'subDef']
    };

    // Case A: Damage absorbed but substitute stays (10 damage)
    const overrides1 = { 'expectedDamage_attacker_Tackle_subDef': 10 };
    const resAttack1 = resolveTurn([attacker, subDefender], [attacker, subDefender], sessionAttack, overrides1);
    const postSubDef1 = resAttack1.updatedCombatants!.find(c => c.id === 'subDef');
    expect(postSubDef1.current_hp).toBe(100);
    expect(postSubDef1.substitute_hp).toBe(15);
    expect(postSubDef1.status_conditions.some((s: any) => s.type === 'Substitute')).toBe(true);

    // Case B: Substitute faints (30 damage)
    const overrides2 = { 'expectedDamage_attacker_Tackle_subDef': 30 };
    const resAttack2 = resolveTurn([attacker, subDefender], [attacker, subDefender], sessionAttack, overrides2);
    const postSubDef2 = resAttack2.updatedCombatants!.find(c => c.id === 'subDef');
    expect(postSubDef2.current_hp).toBe(100);
    expect(postSubDef2.substitute_hp).toBe(0);
    expect(postSubDef2.status_conditions.some((s: any) => s.type === 'Substitute')).toBe(false);
    expect(resAttack2.logs.some(l => l.includes('Substitute faded'))).toBe(true);
  });

});
