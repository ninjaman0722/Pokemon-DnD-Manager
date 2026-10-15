import { describe, it, expect } from 'vitest';
import { previewTurn, resolveTurn } from '../TurnResolver';

/** The turn preview (a dry run of the resolver) for these Pokémon and queued actions */
const previewOf = (active: any[], queued_actions: any, _trickRoom: boolean, overrides: Record<string, any>) =>
  ({ previewActions: previewTurn(active, active, { queued_actions, active_pokemon_ids: active.map(c => c.id) }, overrides).actions as any[] });
import { ItemMechanics } from '../data/items';

describe('turn preview (previewTurn: a dry run of the resolver)', () => {
  const pika = {
    id: 'pika',
    name: 'Pikachu',
    level: 50,
    types: ['electric'],
    base_stats: { hp: 35, attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 },
    stat_stages: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
    status_conditions: [],
    current_hp: 120,
    max_hp: 120,
    ability_id: 'static',
    held_item_id: null,
    moves_details: {
      tackle: {
        name: 'tackle',
        power: 40,
        accuracy: 100,
        type: 'normal',
        category: 'physical'
      }
    }
  };

  const eevee = {
    id: 'eevee',
    name: 'Eevee',
    level: 50,
    types: ['normal'],
    base_stats: { hp: 55, attack: 55, defense: 50, 'special-attack': 45, 'special-defense': 65, speed: 55 },
    stat_stages: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
    status_conditions: [],
    current_hp: 140,
    max_hp: 140,
    ability_id: 'run-away',
    held_item_id: null,
    moves_details: {
      tackle: {
        name: 'tackle',
        power: 40,
        accuracy: 100,
        type: 'normal',
        category: 'physical'
      }
    }
  };

  it('should generate sleep wake-up overrides and immobilize', () => {
    const asleepEevee = {
      ...eevee,
      status_conditions: [{ type: 'Asleep', turns_active: 0 }]
    };

    const actions = {
      eevee: {
        pokemonId: 'eevee',
        type: 'FIGHT' as const,
        moveName: 'tackle',
        targetIds: ['pika']
      }
    };

    // Case 1: a sleep set by hand has no counter yet: the resolver asks for its length (PS slp startTime), and the
    // preview assumes it stays asleep
    const { previewActions } = previewOf([pika, asleepEevee], actions, false, {});
    const { rolls } = resolveTurn([pika, asleepEevee], [pika, asleepEevee], { queued_actions: actions, active_pokemon_ids: ['pika', 'eevee'] }, {});
    expect(rolls.some(e => e.key === 'statusTurns_slp_eevee')).toBe(true);
    
    const eeveePreview = previewActions.find(p => p.pokemonId === 'eevee');
    expect(eeveePreview?.resolutionText).toBe('💤 Fast asleep!');

    // Case 2: the counter runs out on this move (PS time 1 -> 0) -> wakes, moves and hits!
    const wakingEevee = { ...asleepEevee, status_conditions: [{ type: 'Asleep', turns_active: 0, turns_left: 1 }] };
    const { previewActions: preview2 } = previewOf([pika, wakingEevee], actions, false, {});
    const eeveePreview2 = preview2.find(p => p.pokemonId === 'eevee');
    expect(eeveePreview2?.resolutionText).toBeUndefined(); // Acts successfully
  });

  it('should trigger contact abilities like static', () => {
    const actions = {
      eevee: {
        pokemonId: 'eevee',
        type: 'FIGHT' as const,
        moveName: 'tackle',
        targetIds: ['pika']
      }
    };

    const { rolls } = resolveTurn([pika, eevee], [pika, eevee], { queued_actions: actions, active_pokemon_ids: ['pika', 'eevee'] }, {});
    // Eevee uses physical Tackle on Pika (who has Static), should ask for the Static roll
    expect(rolls.some(e => e.key === 'willTriggerAbilityStatus_static_paralyzed_pika_on_eevee')).toBe(true);
  });

  it('should automate held berry cures like chesto-berry', () => {
    const asleepEevee = {
      ...eevee,
      held_item_id: 'chesto-berry',
      status_conditions: [{ type: 'Asleep', turns_active: 0 }]
    };

    const actions = {
      eevee: {
        pokemonId: 'eevee',
        type: 'FIGHT' as const,
        moveName: 'tackle',
        targetIds: ['pika']
      }
    };

    const { previewActions } = previewOf([pika, asleepEevee], actions, false, {});
    // Chesto berry cures sleep instantly at start of turn, so no wake-up roll is asked
    const { rolls } = resolveTurn([pika, asleepEevee], [pika, asleepEevee], { queued_actions: actions, active_pokemon_ids: ['pika', 'eevee'] }, {});
    expect(rolls.some(e => e.key === 'statusTurns_slp_eevee')).toBe(false);
    
    const eeveePreview = previewActions.find(p => p.pokemonId === 'eevee');
    expect(eeveePreview?.resolutionText).toBe('🍓 Ate held chesto berry!');
  });

  // CLEANUP_PLAN 4.8: the preview runs the held Berry's own on_update rules (data/items.ts statusCuringBerry), as the
  // resolver's Update event does, instead of its own table of Berry names (which had no Persim Berry)
  const fightPika = { eevee: { pokemonId: 'eevee', type: 'FIGHT' as const, moveName: 'tackle', targetIds: ['pika'] } };
  it('official: Persim Berry cures confusion before the move (PS persimberry.onUpdate), so no self-hit is shown', () => {
    const confused = { ...eevee, held_item_id: 'persim-berry', status_conditions: [{ type: 'Confused', turns_left: 3 }] };
    const { previewActions } = previewOf([pika, confused], fightPika, false, { willHurtSelfInConfusion_eevee: true });
    const preview = previewActions.find(p => p.pokemonId === 'eevee')!;
    expect(preview.resolutionText).toBe('🍓 Ate held persim berry!');
    expect(preview.targetResolutions).toHaveLength(1);
  });

  it('official: Lum Berry cures a major status (PS lumberry.onUpdate); under a foe\'s Unnerve it is not eaten', () => {
    const paralyzed = { ...eevee, side: 'opponent', held_item_id: 'lum-berry', status_conditions: [{ type: 'Paralyzed', turns_active: 0 }] };
    const ate = previewOf([{ ...pika, side: 'player' }, paralyzed], fightPika, false, { isFullyParalyzed_eevee: true }).previewActions.find(p => p.pokemonId === 'eevee')!;
    expect(ate.resolutionText).toBe('🍓 Ate held lum berry!');
    const unnerved = previewOf([{ ...pika, side: 'player', ability_id: 'unnerve' }, paralyzed], fightPika, false, { isFullyParalyzed_eevee: true })
      .previewActions.find(p => p.pokemonId === 'eevee')!;
    expect(unnerved.resolutionText).toBe('⚡ Fully paralyzed!');
  });

  it('homebrew: a custom Berry built from rules (on_update cure_status + consume_held_item) is eaten in the preview', () => {
    ItemMechanics['dream-berry'] = [{ event: { id: 'on_update', parameters: {} },
      conditions: [{ id: 'check_status', parameters: { target: 'self', operator: 'Specific Status', status_value: 'sleep' } }],
      actions: [{ id: 'cure_status', parameters: { target: 'self', status_name: 'sleep' } }, { id: 'consume_held_item', parameters: { target: 'self' } }] }] as any;
    try {
      const asleep = { ...eevee, held_item_id: 'dream-berry', status_conditions: [{ type: 'Asleep', turns_left: 3 }] };
      const preview = previewOf([pika, asleep], fightPika, false, {}).previewActions.find(p => p.pokemonId === 'eevee')!;
      expect(preview.resolutionText).toBe('🍓 Ate held dream berry!');
      expect(preview.targetResolutions).toHaveLength(1);
    } finally {
      delete ItemMechanics['dream-berry'];
    }
  });

  it('homebrew: a contact ability built from rules (on_attack_hit apply_status on the attacker) shows in later hits (Hex doubles)', () => {
    // CLEANUP_PLAN 4.8: the preview reads the target's own contact-status rules, not a table of official names
    const hex = { name: 'hex', power: 65, accuracy: 100, type: 'ghost', category: 'special' };
    const burnOnContact = { name: 'Ember Hide', triggers: [{ event: { id: 'on_attack_hit', parameters: { owner: 'Target' } },
      conditions: [{ id: 'check_move_flag', parameters: { operator: 'Equal To', flag_value: 'contact' } }],
      actions: [{ id: 'apply_status', parameters: { target: 'attacker', status_name: 'burned', chance: 30, is_secondary: false } }] }] };
    const holder = { ...pika, side: 'player', ability_id: 'homebrew', custom_ability: burnOnContact };
    const attacker = { ...eevee, side: 'opponent', types: ['water'], base_stats: { ...eevee.base_stats, speed: 200 } };
    const ghost = { ...pika, id: 'ghost', name: 'Ghost', side: 'player', ability_id: 'none', base_stats: { ...pika.base_stats, speed: 10 }, moves_details: { hex } };
    const actions = { ...fightPika, ghost: { pokemonId: 'ghost', type: 'FIGHT' as const, moveName: 'hex', targetIds: ['eevee'] } };
    const hexDamage = (answers: Record<string, any>) => previewOf([holder, attacker, ghost], actions, false, answers)
      .previewActions.find(p => p.pokemonId === 'ghost')!.targetResolutions[0].expectedDamage;
    const plain = hexDamage({});
    expect(hexDamage({ willTriggerAbilityStatus_homebrew_burned_pika_on_eevee: true })).toBeGreaterThan(plain * 1.8);
  });

  it('should generate previews for multi-target / AoE moves hitting multiple targets', () => {
    const targetA = { ...pika, id: 'targetA', name: 'Pikachu A' };
    const targetB = { ...eevee, id: 'targetB', name: 'Eevee B' };
    const attacker = {
      ...pika,
      id: 'attacker',
      name: 'Surf Attacker',
      moves_details: {
        surf: {
          name: 'surf',
          power: 90,
          accuracy: 100,
          type: 'water',
          category: 'special'
        }
      }
    };

    const actions = {
      attacker: {
        pokemonId: 'attacker',
        type: 'FIGHT' as const,
        moveName: 'surf',
        targetIds: ['targetA', 'targetB']
      }
    };

    const { previewActions } = previewOf([attacker, targetA, targetB], actions, false, {});
    const surfPreview = previewActions.find(p => p.pokemonId === 'attacker');
    expect(surfPreview).toBeDefined();
    expect(surfPreview?.targetResolutions.length).toBe(2);
    expect(surfPreview?.targetResolutions[0].targetId).toBe('targetA');
    expect(surfPreview?.targetResolutions[1].targetId).toBe('targetB');
    expect(surfPreview?.targetResolutions[0].expectedDamage).toBeGreaterThan(0);
    expect(surfPreview?.targetResolutions[1].expectedDamage).toBeGreaterThan(0);
  });

  it('should resolve and preview moves targeting an ally on the same side', () => {
    const ally = { ...pika, id: 'ally', name: 'Ally Pikachu', side: 'player' };
    const attacker = {
      ...eevee,
      id: 'attacker',
      name: 'Tackle Attacker',
      side: 'player',
      moves_details: {
        tackle: {
          name: 'tackle',
          power: 40,
          accuracy: 100,
          type: 'normal',
          category: 'physical'
        }
      }
    };

    const actions = {
      attacker: {
        pokemonId: 'attacker',
        type: 'FIGHT' as const,
        moveName: 'tackle',
        targetIds: ['ally']
      }
    };

    const { previewActions } = previewOf([attacker, ally], actions, false, {});
    const tacklePreview = previewActions.find(p => p.pokemonId === 'attacker');
    expect(tacklePreview).toBeDefined();
    expect(tacklePreview?.targetResolutions.length).toBe(1);
    expect(tacklePreview?.targetResolutions[0].targetId).toBe('ally');
    expect(tacklePreview?.targetResolutions[0].expectedDamage).toBeGreaterThan(0);
  });

  it('should calculate confusion self-injury damage with PS getConfusionDamage and the damage roll', () => {
    const confusedEevee = {
      ...eevee,
      status_conditions: [{ type: 'Confused', turns_active: 0 }]
    };

    const actions = {
      eevee: {
        pokemonId: 'eevee',
        type: 'FIGHT' as const,
        moveName: 'tackle',
        targetIds: ['pika']
      }
    };

    // Case 1: its counter runs out on this move (PS confusion time 1 -> 0): snaps out -> acts normally
    const snappingEevee = { ...confusedEevee, status_conditions: [{ type: 'Confused', turns_active: 0, turns_left: 1, is_volatile: true }] };
    const { previewActions: snapPreview } = previewOf([pika, snappingEevee], actions, false, {});
    const eeveeSnapPreview = snapPreview.find(p => p.pokemonId === 'eevee');
    expect(eeveeSnapPreview?.resolutionText).toBeUndefined();

    // Case 2: hurts itself in confusion. PS sim/battle-actions.ts getConfusionDamage(pokemon, 40):
    // Eevee Lv 50, Atk int(141 * 50 / 100) + 5 = 75, Def int(131 * 50 / 100) + 5 = 70
    // int(int(22 * 40 * 75 / 70) / 50) + 2 = int(942 / 50) + 2 = 20; roll 85: int(20 * 85 / 100) = 17
    const { previewActions: hurtPreview } = previewOf([pika, confusedEevee], actions, false, { willHurtSelfInConfusion_eevee: true });
    const eeveeHurtPreview = hurtPreview.find(p => p.pokemonId === 'eevee');
    expect(eeveeHurtPreview?.resolutionText).toBe('💫 Hurt itself in confusion! (-17–20 HP)');
    const { previewActions: rolled } = previewOf([pika, confusedEevee], actions, false, { willHurtSelfInConfusion_eevee: true, confusionDamageRoll_eevee: 85 });
    expect(rolled.find(p => p.pokemonId === 'eevee')?.resolutionText).toBe('💫 Hurt itself in confusion! (-17 HP)');
  });
});
