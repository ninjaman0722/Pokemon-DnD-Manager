// Wave 5 group 1c: badge-only abilities that needed a small engine hook (PS data/abilities.ts, cited per test).
// L50, base 100 everywhere.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { AbilityMechanics } from '../data/abilities';
import { revertCombatantState } from '../turn/TurnShared';
import { getEffectiveSpeed } from '../turnOrder';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  'Double-Edge': { name: 'Double-Edge', type: 'normal', category: 'physical', power: 120, accuracy: 100 },
  'Giga Drain': { name: 'Giga Drain', type: 'grass', category: 'special', power: 75, accuracy: 100 },
  Ember: { name: 'Ember', type: 'fire', category: 'special', power: 40, accuracy: 100 },
  'Weather Ball': { name: 'Weather Ball', type: 'normal', category: 'special', power: 50, accuracy: 100 }
};
export const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
export const turn = (active: any[], plan: Record<string, [string, string]>, answers: Record<string, any> = {}) => {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions }, answers);
  return Object.assign((id: string) => res.updatedCombatants!.find((c: any) => c.id === id), { res });
};
const custom = (actionId: string) => ({ id: 'hb', name: 'Homebrew', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: actionId, parameters: {} }] }] });

describe('Rock Head (rockhead.onDamage: effect.id recoil -> null)', () => {
  // Double-Edge on a Fire type: floor(22 * 120 / 50) + 2 = 54, STAB 81; recoil round(81 * 33 / 100) = 27
  it('takes no recoil; without it the user loses 27', () => {
    expect(turn([mon('a', 'player'), mon('t', 'opponent', { types: ['fire'] })], { a: ['Double-Edge', 't'] })('a').current_hp).toBe(173);
    const get = turn([mon('a', 'player', { ability_id: 'rock-head' }), mon('t', 'opponent', { types: ['fire'] })], { a: ['Double-Edge', 't'] });
    expect(get('a').current_hp).toBe(200);
    expect(get('t').current_hp).toBe(119);
  });

  it('homebrew: recoil_immunity', () => {
    expect(turn([mon('a', 'player', { ability_id: 'hb', custom_ability: custom('recoil_immunity') }), mon('t', 'opponent', { types: ['fire'] })], { a: ['Double-Edge', 't'] })('a').current_hp).toBe(200);
  });
});

describe('Liquid Ooze (liquidooze.onSourceTryHeal: drain / leechseed heal -> damage)', () => {
  // Giga Drain from a Grass user: floor(22 * 75 / 50) + 2 = 35, STAB modify -> 52; drain round(52 / 2) = 26
  it('a drain move hurts the user by what it would have healed', () => {
    const drainer = () => mon('a', 'player', { types: ['grass'], current_hp: 100 });
    expect(turn([drainer(), mon('t', 'opponent')], { a: ['Giga Drain', 't'] })('a').current_hp).toBe(126);
    const get = turn([drainer(), mon('t', 'opponent', { ability_id: 'liquid-ooze' })], { a: ['Giga Drain', 't'] });
    expect(get('a').current_hp).toBe(74);
    expect(get('t').current_hp).toBe(148);
  });

  // Leech Seed: floor(200 / 8) = 25 from the seeded holder; the seeder loses 25
  it('Leech Seed on a holder hurts the seeder', () => {
    const seeded = (extra: any = {}) => mon('t', 'opponent', { status_conditions: [{ type: 'Leech Seed', source_id: 'a', source_side: 'player' }], ...extra });
    expect(turn([mon('a', 'player', { current_hp: 100 }), seeded()], {})('a').current_hp).toBe(125);
    const get = turn([mon('a', 'player', { current_hp: 100 }), seeded({ ability_id: 'liquid-ooze' })], {});
    expect(get('a').current_hp).toBe(75);
    expect(get('t').current_hp).toBe(175);
  });

  it('homebrew: liquid_ooze', () => {
    expect(turn([mon('a', 'player', { types: ['grass'], current_hp: 100 }), mon('t', 'opponent', { ability_id: 'hb', custom_ability: custom('liquid_ooze') })], { a: ['Giga Drain', 't'] })('a').current_hp).toBe(74);
  });
});

describe("Magician (magician.onAfterMoveSecondarySelf: a damaging move takes the target's item)", () => {
  it('the itemless user takes the hit target\'s item once per move; not with a status move or when holding one', () => {
    const get = turn([mon('a', 'player', { ability_id: 'magician' }), mon('t', 'opponent', { held_item_id: 'leftovers' })], { a: ['Tackle', 't'] });
    expect(get('a').held_item_id).toBe('leftovers');
    expect(get('t').held_item_id).toBeFalsy();
    expect(turn([mon('a', 'player', { ability_id: 'magician', held_item_id: 'charcoal' }), mon('t', 'opponent', { held_item_id: 'leftovers' })], { a: ['Tackle', 't'] })('t').held_item_id).toBe('leftovers');
    const growl = { Growl: { name: 'Growl', type: 'normal', category: 'status', power: 0, accuracy: 100 } };
    expect(turn([mon('a', 'player', { ability_id: 'magician', moves_details: growl }), mon('t', 'opponent', { held_item_id: 'leftovers' })], { a: ['Growl', 't'] })('t').held_item_id).toBe('leftovers');
  });
});

describe('Sticky Hold (stickyhold.onTakeItem: false when another Pokémon takes it)', () => {
  it('Magician and Pickpocket get nothing from the holder', () => {
    const get = turn([mon('a', 'player', { ability_id: 'magician' }), mon('t', 'opponent', { held_item_id: 'leftovers', ability_id: 'sticky-hold' })], { a: ['Tackle', 't'] });
    expect(get('t').held_item_id).toBe('leftovers');
    expect(get('a').held_item_id).toBeFalsy();
    const pick = turn([mon('a', 'player', { held_item_id: 'charcoal', ability_id: 'sticky-hold' }), mon('t', 'opponent', { ability_id: 'pickpocket' })], { a: ['Tackle', 't'] });
    expect(pick('a').held_item_id).toBe('charcoal');
  });

  it('homebrew: Magician\'s rules on a custom ability steal; sticky_hold stops them', () => {
    const thief = { id: 'hb', name: 'Light Fingers', triggers: AbilityMechanics['magician'] };
    expect(turn([mon('a', 'player', { ability_id: 'hb', custom_ability: thief }), mon('t', 'opponent', { held_item_id: 'leftovers' })], { a: ['Tackle', 't'] })('a').held_item_id).toBe('leftovers');
    expect(turn([mon('a', 'player', { ability_id: 'hb', custom_ability: thief }), mon('t', 'opponent', { held_item_id: 'leftovers', ability_id: 'hb2', custom_ability: custom('sticky_hold') })], { a: ['Tackle', 't'] })('t').held_item_id).toBe('leftovers');
  });
});

describe('Mummy / Lingering Aroma / Wandering Spirit (onDamagingHit with contact)', () => {
  const hit = (holder: string, attacker = 'blaze', move = 'Tackle') =>
    turn([mon('a', 'player', { ability_id: attacker }), mon('t', 'opponent', { ability_id: holder })], { a: [move, 't'] });
  it('a contact attacker gets Mummy / Lingering Aroma; restored on switch-out via original_ability_id', () => {
    for (const ability of ['mummy', 'lingering-aroma']) {
      const get = hit(ability);
      expect(get('a').ability_id).toBe(ability);
      expect(get('a').original_ability_id).toBe('blaze');
      expect(get('t').ability_id).toBe(ability);
    }
  });

  it('Wandering Spirit swaps the two abilities', () => {
    const get = hit('wandering-spirit');
    expect(get('a').ability_id).toBe('wandering-spirit');
    expect(get('t').ability_id).toBe('blaze');
  });

  it('nothing on a non-contact move or against an unsuppressable ability (cantsuppress)', () => {
    expect(hit('mummy', 'blaze', 'Giga Drain')('a').ability_id).toBe('blaze');
    expect(hit('mummy', 'battle-bond')('a').ability_id).toBe('battle-bond');
  });

  it('homebrew: a custom ability with spread_ability', () => {
    const custom_ability = { id: 'hb', name: 'Rot', triggers: AbilityMechanics['mummy'] };
    const get = turn([mon('a', 'player', { ability_id: 'blaze' }), mon('t', 'opponent', { ability_id: 'hb', custom_ability })], { a: ['Tackle', 't'] });
    expect(get('a').ability_id).toBe('hb');
    expect(get('a').custom_ability?.name).toBe('Rot');
    const switched = { ...get('a') };
    revertCombatantState(switched);
    expect(switched.ability_id).toBe('blaze');
    expect(switched.custom_ability).toBeFalsy();
  });
});

describe('Pressure (pressure.onDeductPP: +1 PP for each foe holder targeted)', () => {
  it('Tackle at a Pressure foe uses 2 PP; at a plain foe 1', () => {
    const withPp = () => ({ ...moves, Tackle: { ...moves.Tackle, pp: 35 } });
    expect(turn([mon('a', 'player', { moves_details: withPp() }), mon('t', 'opponent', { ability_id: 'pressure' })], { a: ['Tackle', 't'] })('a').moves_details.Tackle.pp).toBe(33);
    expect(turn([mon('a', 'player', { moves_details: withPp() }), mon('t', 'opponent')], { a: ['Tackle', 't'] })('a').moves_details.Tackle.pp).toBe(34);
    expect(turn([mon('a', 'player', { moves_details: withPp() }), mon('t', 'opponent', { ability_id: 'hb', custom_ability: custom('pressure') })], { a: ['Tackle', 't'] })('a').moves_details.Tackle.pp).toBe(33);
  });
});

describe('Unseen Fist (unseenfist.onModifyMove: contact moves lose the protect flag)', () => {
  // Tackle on a Fire type: floor(22 * 40 / 50) + 2 = 19, STAB 28
  it("contact moves hit through Protect; non-contact ones don't", () => {
    const shielded = () => mon('t', 'opponent', { types: ['fire'], status_conditions: [{ type: 'Protected', turns_left: 1 }] });
    expect(turn([mon('a', 'player', { ability_id: 'unseen-fist' }), shielded()], { a: ['Tackle', 't'] })('t').current_hp).toBe(172);
    expect(turn([mon('a', 'player'), shielded()], { a: ['Tackle', 't'] })('t').current_hp).toBe(200);
    expect(turn([mon('a', 'player', { ability_id: 'unseen-fist', types: ['grass'] }), shielded()], { a: ['Giga Drain', 't'] })('t').current_hp).toBe(200);
    expect(turn([mon('a', 'player', { ability_id: 'hb', custom_ability: custom('contact_ignores_protect') }), shielded()], { a: ['Tackle', 't'] })('t').current_hp).toBe(172);
  });
});

describe("Scrappy / Mind's Eye (move.ignoreImmunity Normal and Fighting)", () => {
  // Tackle on a Ghost type: neutral, floor(22 * 40 / 50) + 2 = 19, STAB 28; on Ghost/Steel: x0.5 -> 14
  it('Normal moves hit Ghost types, other type matchups still apply', () => {
    for (const ability_id of ['scrappy', 'minds-eye']) {
      expect(turn([mon('a', 'player', { ability_id }), mon('t', 'opponent', { types: ['ghost'] })], { a: ['Tackle', 't'] })('t').current_hp).toBe(172);
      expect(turn([mon('a', 'player', { ability_id }), mon('t', 'opponent', { types: ['ghost', 'steel'] })], { a: ['Tackle', 't'] })('t').current_hp).toBe(186);
    }
    expect(turn([mon('a', 'player'), mon('t', 'opponent', { types: ['ghost'] })], { a: ['Tackle', 't'] })('t').current_hp).toBe(200);
  });

  it('Scrappy gives no flinch immunity (that is Inner Focus)', () => {
    const scrappy = AbilityMechanics['scrappy'];
    expect(JSON.stringify(scrappy)).not.toContain('flinch');
  });

  it('homebrew: ignore_type_immunity', () => {
    const custom_ability = { id: 'hb', name: 'Ghostbuster', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'ignore_type_immunity', parameters: { move_types: ['normal'] } }] }] };
    expect(turn([mon('a', 'player', { ability_id: 'hb', custom_ability }), mon('t', 'opponent', { types: ['ghost'] })], { a: ['Tackle', 't'] })('t').current_hp).toBe(172);
  });
});

describe('Intimidate reactions (PS rattled.onAfterBoost, owntempo.onTryBoost)', () => {
  // A lead with Intimidate at battle start (no turns_on_field yet)
  const intimidated = (extra: any) => {
    const gyarados = mon('g', 'player', { ability_id: 'intimidate', turns_on_field: undefined });
    const foe = mon('f', 'opponent', { turns_on_field: undefined, stat_stages: { attack: 0, speed: 0 }, ...extra });
    return turn([gyarados, foe], {})('f').stat_stages;
  };
  it('Rattled: Attack -1 and Speed +1', () => {
    expect(intimidated({ ability_id: 'rattled' })).toMatchObject({ attack: -1, speed: 1 });
    expect(intimidated({})).toMatchObject({ attack: -1, speed: 0 });
  });
  it('Own Tempo blocks the drop', () => {
    expect(intimidated({ ability_id: 'own-tempo' })).toMatchObject({ attack: 0 });
  });
  it('homebrew: intimidate_reaction', () => {
    const custom_ability = { id: 'hb', name: 'Spite', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'intimidate_reaction', parameters: { stat: 'Defense', stages: 2 } }] }] };
    expect(intimidated({ ability_id: 'hb', custom_ability })).toMatchObject({ attack: -1, defense: 2 });
  });
});

describe('Normalize and the -ate exceptions (normalize / pixilate onModifyType noModifyType, onBasePower [4915, 4096])', () => {
  // Normalized Ember on a Fire type: BP modify(40, 4915/4096) = 48; floor(22 * 48 / 50) + 2 = 23, STAB 34 -> 166.
  // Plain Ember: 19, not very effective -> 9 -> 191.
  it('Normalize makes every move Normal with x4915/4096 power', () => {
    expect(turn([mon('a', 'player', { ability_id: 'normalize' }), mon('t', 'opponent', { types: ['fire'] })], { a: ['Ember', 't'] })('t').current_hp).toBe(166);
    expect(turn([mon('a', 'player'), mon('t', 'opponent', { types: ['fire'] })], { a: ['Ember', 't'] })('t').current_hp).toBe(191);
    expect(turn([mon('a', 'player', { ability_id: 'normalize' }), mon('t', 'opponent', { types: ['ghost'] })], { a: ['Ember', 't'] })('t').current_hp).toBe(200);
  });

  // Weather Ball stays Normal and unboosted: floor(22 * 50 / 50) + 2 = 24, STAB 36 -> 164 (converted it'd be Fairy 60 BP, 28 -> 172)
  it('Pixilate leaves Weather Ball alone', () => {
    expect(turn([mon('a', 'player', { ability_id: 'pixilate' }), mon('t', 'opponent')], { a: ['Weather Ball', 't'] })('t').current_hp).toBe(164);
  });
});

describe('Synchronize (synchronize.onAfterSetStatus: source.trySetStatus(status, target))', () => {
  const hit = (m: string) => ({ [`willHit_a_with_${m.replace(/ /g, '_')}_on_t`]: true });
  const sm = {
    ...moves,
    'Thunder Wave': { name: 'Thunder Wave', type: 'electric', category: 'status', power: 0, accuracy: 90 },
    Toxic: { name: 'Toxic', type: 'poison', category: 'status', power: 0, accuracy: 90 },
    Hypnosis: { name: 'Hypnosis', type: 'psychic', category: 'status', power: 0, accuracy: 60 }
  };
  const has = (c: any, s: string) => (c.status_conditions || []).map((x: any) => x.type).join(',').toLowerCase().includes(s);
  it('paralysis and bad poison from a foe are passed back (tox stays tox); sleep is not', () => {
    const get = turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { ability_id: 'synchronize', moves_details: sm })], { a: ['Thunder Wave', 't'] }, hit('Thunder Wave'));
    expect(has(get('t'), 'paraly')).toBe(true);
    expect(has(get('a'), 'paraly')).toBe(true);
    const tox = turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { ability_id: 'synchronize', moves_details: sm })], { a: ['Toxic', 't'] }, hit('Toxic'));
    expect(has(tox('a'), 'badly')).toBe(true);
    const slp = turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { ability_id: 'synchronize', moves_details: sm })], { a: ['Hypnosis', 't'] }, hit('Hypnosis'));
    expect(has(slp('t'), 'sl')).toBe(true);
    expect(slp('a').status_conditions.length).toBe(0);
  });

  it('the passed status still respects immunity (an Electric type is not paralysed); no Synchronize, nothing passes', () => {
    const elec = turn([mon('a', 'player', { types: ['electric'], moves_details: sm }), mon('t', 'opponent', { ability_id: 'synchronize', moves_details: sm })], { a: ['Thunder Wave', 't'] }, hit('Thunder Wave'));
    expect(elec('a').status_conditions.length).toBe(0);
    const plain = turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { moves_details: sm })], { a: ['Thunder Wave', 't'] }, hit('Thunder Wave'));
    expect(plain('a').status_conditions.length).toBe(0);
  });

  it('homebrew: synchronize', () => {
    const get = turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { ability_id: 'hb', custom_ability: custom('synchronize'), moves_details: sm })], { a: ['Thunder Wave', 't'] }, hit('Thunder Wave'));
    expect(has(get('a'), 'paraly')).toBe(true);
  });
});

describe('Toxic Chain (toxicchain.onSourceDamagingHit: 30% tox, Shield Dust / Covert Cloak block it)', () => {
  const key = 'willTriggerAbilityStatus_toxicchain_badlypoisoned_a_on_t';
  const sm = { ...moves, 'Body Slam': { name: 'Body Slam', type: 'normal', category: 'physical', power: 85, accuracy: 100 } };
  const statusOf = (c: any) => (c.status_conditions || []).map((x: any) => x.type).join(',');
  it('a damaging hit badly poisons the target when the 30% roll succeeds', () => {
    expect(statusOf(turn([mon('a', 'player', { ability_id: 'toxic-chain' }), mon('t', 'opponent')], { a: ['Tackle', 't'] }, { [key]: true })('t'))).toMatch(/badly/i);
    expect(statusOf(turn([mon('a', 'player', { ability_id: 'toxic-chain' }), mon('t', 'opponent')], { a: ['Tackle', 't'] }, { [key]: false })('t'))).toBe('');
    expect(statusOf(turn([mon('a', 'player', { ability_id: 'toxic-chain' }), mon('t', 'opponent', { ability_id: 'shield-dust' })], { a: ['Tackle', 't'] }, { [key]: true })('t'))).toBe('');
  });

  it("has its own roll, separate from the move's secondary (Body Slam 30% paralysis)", () => {
    const get = turn([mon('a', 'player', { ability_id: 'toxic-chain', moves_details: sm }), mon('t', 'opponent', { moves_details: sm })], { a: ['Body Slam', 't'] }, { [key]: true, willApplyEffect_a_Body_Slam_on_t: false });
    expect(statusOf(get('t'))).toMatch(/badly/i);
  });

  it('homebrew: on_attack_hit apply_status is_secondary', () => {
    const custom_ability = { id: 'hb', name: 'Venom Chain', triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'Badly Poisoned', chance: 30, is_secondary: true } }] }] };
    expect(statusOf(turn([mon('a', 'player', { ability_id: 'hb', custom_ability }), mon('t', 'opponent')], { a: ['Tackle', 't'] }, { willTriggerAbilityStatus_hb_badlypoisoned_a_on_t: true })('t'))).toMatch(/badly/i);
  });
});

describe('Unburden (unburden.onAfterUseItem / onTakeItem -> volatile; onModifySpe x2 with no item)', () => {
  // Speed at L50, base 100, 31 IVs: floor(231 * 50 / 100) + 5 = 120; doubled 240
  it('Speed doubles once the item is taken (Magician) or used (Focus Sash), and resets on switch-out', () => {
    const taken = turn([mon('a', 'player', { ability_id: 'magician' }), mon('t', 'opponent', { held_item_id: 'leftovers', ability_id: 'unburden' })], { a: ['Tackle', 't'] })('t');
    expect(getEffectiveSpeed(taken)).toBe(240);
    revertCombatantState(taken);
    expect(getEffectiveSpeed(taken)).toBe(120);
    const sash = turn([mon('a', 'player'), mon('t', 'opponent', { held_item_id: 'focus-sash', ability_id: 'unburden', current_hp: 10, max_hp: 10 })], { a: ['Tackle', 't'] })('t');
    expect(sash.current_hp).toBe(1);
    expect(getEffectiveSpeed(sash)).toBe(240);
  });

  it('no boost when it simply entered without an item, or without Unburden', () => {
    expect(getEffectiveSpeed(mon('t', 'opponent', { ability_id: 'unburden' }))).toBe(120);
    const plain = turn([mon('a', 'player', { ability_id: 'magician' }), mon('t', 'opponent', { held_item_id: 'leftovers' })], { a: ['Tackle', 't'] })('t');
    expect(getEffectiveSpeed(plain)).toBe(120);
  });

  it("homebrew: multiply_stat Speed with check_held_item 'Lost Its Item'", () => {
    const custom_ability = { id: 'hb', name: 'Lightfoot', triggers: [{ event: { id: 'passive' }, conditions: [{ id: 'check_held_item', parameters: { target: 'self', operator: 'Lost Its Item' } }], actions: [{ id: 'multiply_stat', parameters: { stat: 'Speed', multiplier: 2 } }] }] };
    const taken = turn([mon('a', 'player', { ability_id: 'magician' }), mon('t', 'opponent', { held_item_id: 'leftovers', ability_id: 'hb', custom_ability })], { a: ['Tackle', 't'] })('t');
    expect(getEffectiveSpeed(taken)).toBe(240);
  });
});

describe('Mirror Armor / Opportunist (mirrorarmor.onTryBoost, opportunist.onFoeAfterBoost)', () => {
  const sm = {
    ...moves,
    Growl: { name: 'Growl', type: 'normal', category: 'status', power: 0, accuracy: 100 },
    'Swords Dance': { name: 'Swords Dance', type: 'normal', category: 'status', power: 0, accuracy: null }
  };
  const atk = (c: any) => Object.entries(c.stat_stages || {}).find(([k]) => /^att/i.test(k))?.[1] ?? 0;
  it("Mirror Armor bounces a foe's Growl back; without it the holder drops", () => {
    const get = turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { ability_id: 'mirror-armor', moves_details: sm })], { a: ['Growl', 't'] });
    expect(atk(get('t'))).toBe(0);
    expect(atk(get('a'))).toBe(-1);
    const plain = turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { moves_details: sm })], { a: ['Growl', 't'] });
    expect(atk(plain('t'))).toBe(-1);
    expect(atk(plain('a'))).toBe(0);
  });

  it('two Mirror Armors bounce only once; Mold Breaker goes through', () => {
    const both = turn([mon('a', 'player', { ability_id: 'mirror-armor', moves_details: sm }), mon('t', 'opponent', { ability_id: 'mirror-armor', moves_details: sm })], { a: ['Growl', 't'] });
    expect(atk(both('a'))).toBe(-1);
    expect(atk(both('t'))).toBe(0);
    const mb = turn([mon('a', 'player', { ability_id: 'mold-breaker', moves_details: sm }), mon('t', 'opponent', { ability_id: 'mirror-armor', moves_details: sm })], { a: ['Growl', 't'] });
    expect(atk(mb('t'))).toBe(-1);
  });

  it("Opportunist copies a foe's Swords Dance (+2); an ally of the user does not", () => {
    const get = turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { ability_id: 'opportunist', moves_details: sm })], { a: ['Swords Dance', 'a'] });
    expect(atk(get('a'))).toBe(2);
    expect(atk(get('t'))).toBe(2);
    const ally = turn([mon('a', 'player', { moves_details: sm }), mon('b', 'player', { ability_id: 'opportunist', moves_details: sm })], { a: ['Swords Dance', 'a'] });
    expect(atk(ally('b'))).toBe(0);
  });

  it('Mirror Herb (mirrorherb.onFoeAfterBoost / onUse) copies once and is used up', () => {
    const get = turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { held_item_id: 'mirror-herb', moves_details: sm })], { a: ['Swords Dance', 'a'] });
    expect(atk(get('t'))).toBe(2);
    expect(get('t').held_item_id).toBeFalsy();
    expect(atk(turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { moves_details: sm })], { a: ['Swords Dance', 'a'] })('t'))).toBe(0);
  });

  it('homebrew: mirror_armor and opportunist actions', () => {
    const get = turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { ability_id: 'hb', custom_ability: custom('mirror_armor'), moves_details: sm })], { a: ['Growl', 't'] });
    expect(atk(get('a'))).toBe(-1);
    const opp = turn([mon('a', 'player', { moves_details: sm }), mon('t', 'opponent', { ability_id: 'hb', custom_ability: custom('opportunist'), moves_details: sm })], { a: ['Swords Dance', 'a'] });
    expect(atk(opp('t'))).toBe(2);
  });
});

describe('HP-threshold forms (PS data/abilities.ts zenmode.onResidual, schooling.onStart / onResidual, shieldsdown.onResidual / onSetStatus)', () => {
  const zen = { 'darmanitan-zen': { base_stats: { ...stats, attack: 30, 'special-attack': 140 }, types: ['fire', 'psychic'] } };
  it('Zen Mode: Darmanitan at <= 1/2 HP becomes Zen (Galar too) and changes back above 1/2', () => {
    const dar = (extra: any) => mon('d', 'player', { ability_id: 'zen-mode', species_id: 'darmanitan-standard', types: ['fire'], form_stats: zen, ...extra });
    const get = turn([dar({ current_hp: 100 }), mon('t', 'opponent')], {});
    expect(get('d').species_id).toBe('darmanitan-zen');
    expect(get('d').types).toEqual(['fire', 'psychic']);
    expect(turn([dar({ current_hp: 101 }), mon('t', 'opponent')], {})('d').species_id).toBe('darmanitan-standard');
    expect(turn([dar({ current_hp: 100, ability_id: 'none' }), mon('t', 'opponent')], {})('d').species_id).toBe('darmanitan-standard');
    expect(turn([dar({ current_hp: 100, species_id: 'darmanitan-galar-standard' }), mon('t', 'opponent')], {})('d').species_id).toBe('darmanitan-galar-zen');
    const back = turn([dar({ current_hp: 150, species_id: 'darmanitan-zen', form_base: { species_id: 'darmanitan-standard', types: ['fire'], base_stats: stats } }), mon('t', 'opponent')], {});
    expect(back('d').species_id).toBe('darmanitan-standard');
  });

  it('Schooling: level >= 20 and HP > 1/4 -> School; at 1/4 or below -> Solo', () => {
    const fish = (extra: any) => mon('w', 'player', { ability_id: 'schooling', species_id: 'wishiwashi-solo', types: ['water'], ...extra });
    expect(turn([fish({ current_hp: 51 }), mon('t', 'opponent')], {})('w').species_id).toBe('wishiwashi-school');
    expect(turn([fish({ current_hp: 50 }), mon('t', 'opponent')], {})('w').species_id).toBe('wishiwashi-solo');
    expect(turn([fish({ current_hp: 200, level: 19 }), mon('t', 'opponent')], {})('w').species_id).toBe('wishiwashi-solo');
    expect(turn([fish({ current_hp: 50, species_id: 'wishiwashi-school' }), mon('t', 'opponent')], {})('w').species_id).toBe('wishiwashi-solo');
  });

  it('Shields Down: Meteor above 1/2 HP (immune to status), Core at 1/2 or below', () => {
    const toxic = { Toxic: { name: 'Toxic', type: 'poison', category: 'status', power: 0, accuracy: null } };
    const rock = (extra: any) => mon('m', 'opponent', { ability_id: 'shields-down', species_id: 'minior-red', types: ['rock', 'flying'], ...extra });
    const get = turn([mon('a', 'player', { moves_details: toxic }), rock({ current_hp: 101 })], { a: ['Toxic', 'm'] });
    expect(get('m').species_id).toBe('minior-red-meteor');
    expect(get('m').status_conditions.length).toBe(0);
    expect(turn([mon('a', 'player'), rock({ current_hp: 100, species_id: 'minior-red-meteor' })], {})('m').species_id).toBe('minior-red');
    const core = turn([mon('a', 'player', { moves_details: toxic }), rock({ current_hp: 100 })], { a: ['Toxic', 'm'] });
    expect(core('m').status_conditions.length).toBe(1);
  });

  it('homebrew: a change_form rule gated on level (check_combatant_field Greater Than or Equal To)', () => {
    const ab = { id: 'hb', name: 'Homebrew', triggers: [{ event: { id: 'on_form_shift' }, conditions: [{ id: 'check_combatant_field', parameters: { target: 'self', field: 'level', operator: 'Greater Than or Equal To', value: 30 } }], actions: [{ id: 'change_form', parameters: { target: 'self', form_suffix: '-big' } }] }] };
    expect(turn([mon('h', 'player', { species_id: 'blob', ability_id: 'hb', custom_ability: ab, level: 35 }), mon('t', 'opponent')], {})('h').species_id).toBe('blob-big');
    expect(turn([mon('h', 'player', { species_id: 'blob', ability_id: 'hb', custom_ability: ab, level: 29 }), mon('t', 'opponent')], {})('h').species_id).toBe('blob');
  });
});
