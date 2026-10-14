import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import type { Rule } from '../rules/RuleEvaluator';

// Whose on-hit rules run, the way PS picks handlers (sim/battle.ts runEvent): onDamagingHit is the target's
// handler (data/abilities.ts static, roughskin, ironbarbs, cursedbody, cottondown; data/items.ts jabocaberry),
// onSourceDamagingHit / onAfterMoveSecondarySelf the attacker's (poisontouch, lifeorb). Bystanders never react.
const mon = (id: string, side: 'player' | 'opponent', extra: Record<string, any> = {}): any => ({
  id,
  name: id.toUpperCase(),
  side,
  level: 50,
  types: ['normal'],
  ability_id: 'none',
  current_hp: 200,
  max_hp: 200,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
  status_conditions: [] as any[],
  moves_details: {},
  ...extra
});
const tackle = { Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100, flags: ['contact'] } };
const bite = { Bite: { name: 'Bite', type: 'dark', category: 'physical', power: 60, accuracy: 100, flags: ['contact'] } };
const answers = { isCrit_attacker_with_Tackle_on_target: false, damageRoll_attacker_with_Tackle_on_target: 100 };

/** attacker Tackles target; bystander is the target's partner. */
const run = (attacker: any, target: any, bystander: any, overrides: Record<string, any> = answers, move = 'Tackle') => {
  const all = [attacker, target, bystander];
  const session = { active_pokemon_ids: all.map(c => c.id), queued_actions: { attacker: { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: move, targetIds: ['target'] } } };
  return resolveTurn(all, all, session, overrides);
};

describe('On-hit rules run only for the Pokémon they belong to (PS onDamagingHit / onSourceDamagingHit)', () => {
  it("a bystander's Static, Flame Body, Rough Skin and Iron Barbs don't react (PS data/abilities.ts static, flamebody, roughskin, ironbarbs onDamagingHit)", () => {
    for (const ability of ['static', 'flame-body', 'rough-skin', 'iron-barbs']) {
      const attacker = mon('attacker', 'player', { moves_details: tackle });
      const res = run(attacker, mon('target', 'opponent'), mon('bystander', 'opponent', { ability_id: ability }));
      expect(res.rolls.map(r => r.key).filter(k => k.includes('bystander'))).toEqual([]);
      // Tackle: int(22 * 40 / 50) + 2 = 19 -> STAB 28; the attacker takes no recoil
      expect(res.hpUpdates['attacker'] ?? 200).toBe(200);
    }
  });

  it("the target's own Static and Rough Skin still react (PS onDamagingHit is the target's handler)", () => {
    const res = run(mon('attacker', 'player', { moves_details: tackle }), mon('target', 'opponent', { ability_id: 'static' }), mon('bystander', 'opponent'));
    expect(res.rolls.map(r => r.key)).toContain('willTriggerAbilityStatus_static_paralyzed_target_on_attacker');
    const skin = run(mon('attacker', 'player', { moves_details: tackle }), mon('target', 'opponent', { ability_id: 'rough-skin' }), mon('bystander', 'opponent'));
    expect(200 - skin.hpUpdates['attacker']).toBe(25); // PS: source.baseMaxhp / 8 = 25
  });

  it("the attacker's own Static and Justified don't fire as if it were the one hit", () => {
    const attacker = mon('attacker', 'player', { ability_id: 'static', moves_details: tackle });
    const keys = run(attacker, mon('target', 'opponent'), mon('bystander', 'opponent')).rolls.map(r => r.key);
    expect(keys.some(k => k.startsWith('willTriggerAbilityStatus_static_paralyzed_'))).toBe(false);

    // PS data/abilities.ts justified onDamagingHit: the target's Attack rises, never the Dark-move user's
    const dark = mon('attacker', 'player', { ability_id: 'justified', moves_details: bite });
    const target = mon('target', 'opponent', { ability_id: 'justified' });
    const res = run(dark, target, mon('bystander', 'opponent', { ability_id: 'justified' }),
      { isCrit_attacker_with_Bite_on_target: false, damageRoll_attacker_with_Bite_on_target: 100, willApplyEffect_attacker_Bite_on_target: false }, 'Bite');
    const stages = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id).stat_stages.attack;
    expect(stages('target')).toBe(1);
    expect(stages('attacker')).toBe(0);
    expect(stages('bystander')).toBe(0);
  });

  it("Life Orb recoil is the attacker's only (PS data/items.ts lifeorb onAfterMoveSecondarySelf: baseMaxhp / 10)", () => {
    const res = run(
      mon('attacker', 'player', { held_item_id: 'life-orb', moves_details: tackle }),
      mon('target', 'opponent', { held_item_id: 'life-orb' }),
      mon('bystander', 'opponent', { held_item_id: 'life-orb' })
    );
    expect(200 - res.hpUpdates['attacker']).toBe(20);
    expect(res.hpUpdates['bystander']).toBeUndefined();
  });

  it("a bystander's Jaboca Berry and Cotton Down stay put; the target's Jaboca hits the attacker (PS jabocaberry / cottondown onDamagingHit)", () => {
    const res = run(
      mon('attacker', 'player', { moves_details: tackle }),
      mon('target', 'opponent', { held_item_id: 'jaboca-berry' }),
      mon('bystander', 'opponent', { held_item_id: 'jaboca-berry', ability_id: 'cotton-down' })
    );
    const after = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
    expect(after('bystander').held_item_consumed).toBeFalsy();
    expect(after('attacker').stat_stages.speed).toBe(0);
    expect(after('target').held_item_consumed).toBe(true);
    // Jaboca: source.baseMaxhp / 8 = 25 to the attacker
    expect(200 - res.hpUpdates['attacker']).toBe(25);
  });

  it("Cursed Body disables the attacker's move, not its holder's (PS data/abilities.ts cursedbody: source.addVolatile('disable'))", () => {
    const res = run(mon('attacker', 'player', { moves_details: tackle }), mon('target', 'opponent', { ability_id: 'cursed-body' }), mon('bystander', 'opponent'),
      { ...answers, chance_on_damage_taken_effect_target: true });
    const disabled = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id).status_conditions.some((s: any) => s.type === 'disabled');
    expect(disabled('attacker')).toBe(true);
    expect(disabled('target')).toBe(false);
  });

  it("a loafing Truant only stops its own move (PS data/abilities.ts truant onBeforeMove(pokemon))", () => {
    const res = run(mon('attacker', 'player', { moves_details: tackle }),
      mon('target', 'opponent', { ability_id: 'truant', status_conditions: [{ type: 'loafing', is_volatile: true }] }), mon('bystander', 'opponent'));
    expect(200 - res.hpUpdates['target']).toBe(28);
  });

  it('homebrew gets the same scoping: a Static copy built with owner Target, an older rule scoped only by check_is_target, and a Life Orb copy', () => {
    const zap: Rule = {
      event: { id: 'on_attack_hit', parameters: { owner: 'Target' } },
      conditions: [{ id: 'check_move_flag', parameters: { operator: 'Equal To', flag_value: 'contact' } }],
      actions: [{ id: 'apply_status', parameters: { target: 'attacker', status_name: 'paralyzed', chance: 30 } }]
    };
    const legacy: Rule = { ...zap, event: { id: 'on_attack_hit', parameters: {} }, conditions: [{ id: 'check_is_target', parameters: {} }, ...zap.conditions!] };
    for (const triggers of [[zap], [legacy]]) {
      const custom = { id: 'zap-skin', name: 'Zap Skin', triggers };
      const res = run(
        mon('attacker', 'player', { ability_id: 'zap-skin', custom_ability: custom, moves_details: tackle }),
        mon('target', 'opponent', { ability_id: 'zap-skin', custom_ability: custom }),
        mon('bystander', 'opponent', { ability_id: 'zap-skin', custom_ability: custom })
      );
      expect(res.rolls.map(r => r.key).filter(k => k.startsWith('willTriggerAbilityStatus_'))).toEqual(['willTriggerAbilityStatus_zapskin_paralyzed_target_on_attacker']);
    }

    const orb = { id: 'cursed-orb', name: 'Cursed Orb', triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'deal_damage', parameters: { target: 'self', damage_type: 'Percent Max HP', amount: '10' } }] }] };
    const res = run(
      mon('attacker', 'player', { held_item_id: 'cursed-orb', custom_held_item: orb, moves_details: tackle }),
      mon('target', 'opponent', { held_item_id: 'cursed-orb', custom_held_item: orb }),
      mon('bystander', 'opponent', { held_item_id: 'cursed-orb', custom_held_item: orb })
    );
    expect(200 - res.hpUpdates['attacker']).toBe(20);
    expect(res.hpUpdates['bystander']).toBeUndefined();
  });
});
