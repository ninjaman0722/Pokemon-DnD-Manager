// Wave 7 LOW findings, part 2 (DOCS/ps-audit, grouped by root cause). Same setup as Wave7Lows.test.ts: L50, base 100
// everywhere (120); a Water user (Speed 150) vs a Normal target: damage = floor(22 * BP / 50) + 2 (unanswered rolls
// take the max).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100) => ({ name, type, category, power, accuracy, pp: 10 });
const moves: Record<string, any> = {
  Splash: mv('Splash', 'normal', 'status', 0, null), Tackle: mv('Tackle', 'normal', 'physical', 40),
  Thunderbolt: mv('Thunderbolt', 'electric', 'special', 90), 'Thunder Wave': mv('Thunder Wave', 'electric', 'status', 0, 90)
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
export const turn = (move: string, user: Record<string, any> = {}, foe: Record<string, any> = {}, session: any = {}, answers: any = {}) => {
  const a = mon('a', 'player', user), f = mon('f', 'opponent', foe);
  const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], ...session,
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [move === 'Splash' ? 'a' : 'f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, answers);
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { res, a: get('a'), f: get('f'), logs: res.logs as string[] };
};
/** g (opponent, gExtra) switches in for f while a (aExtra) uses Splash. */
const switchIn = (gExtra: Record<string, any>, aExtra: Record<string, any> = {}, answers: any = {}) => {
  const a = mon('a', 'player', aExtra), f = mon('f', 'opponent'), g = mon('g', 'opponent', gExtra);
  const res = resolveTurn([a, f], [a, f, g], { active_pokemon_ids: ['a', 'f'],
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Splash', targetIds: ['a'] }, f: { pokemonId: 'f', type: 'SWITCH', newPokemonId: 'g' } } }, answers);
  return { res, logs: res.logs as string[], get: (id: string) => res.updatedCombatants!.find((c: any) => c.id === id) };
};
const rollKeys = (res: any) => (res.rolls || []).map((r: any) => r.key);

describe('Forewarn and Anticipation (PS data/abilities.ts forewarn.onStart, anticipation.onStart)', () => {
  const foeMoves = (extra: Record<string, any>) => ({ moves_details: { ...moves, ...extra } });
  it('official: Forewarn reveals the foe\'s strongest move on entry; a tie is the DM\'s pick (PS this.sample)', () => {
    const one = switchIn({ ability_id: 'forewarn' }, foeMoves({ Surf: mv('Surf', 'water', 'special', 90), 'Hydro Pump': mv('Hydro Pump', 'water', 'special', 110) }));
    expect(one.logs.join('\n')).toMatch(/alerted to Hydro Pump/);
    expect(rollKeys(one.res)).not.toContain('forewarn_g');
    // Thunderbolt 90 ties Surf 90: rolled; Fissure (OHKO) counts as 150 and wins outright
    const tie = switchIn({ ability_id: 'forewarn' }, foeMoves({ Surf: mv('Surf', 'water', 'special', 90) }), { forewarn_g: 'Surf (a)' });
    expect(rollKeys(tie.res)).toContain('forewarn_g');
    expect(tie.logs.join('\n')).toMatch(/alerted to Surf \(a\)/);
    expect(switchIn({ ability_id: 'forewarn' }, foeMoves({ Fissure: mv('Fissure', 'ground', 'physical', 0, 30) })).logs.join('\n')).toMatch(/alerted to Fissure/);
  });
  it('official: Anticipation ignores status moves (Thunder Wave vs Water) and Explosion; a super-effective attack (Thunderbolt) still counts', () => {
    const shudder = (aMoves: Record<string, any>) => /shuddered/.test(switchIn({ ability_id: 'anticipation', types: ['water'] }, { moves_details: aMoves }).logs.join('\n'));
    expect(shudder({ Splash: moves.Splash, 'Thunder Wave': moves['Thunder Wave'] })).toBe(false);
    expect(shudder({ Splash: moves.Splash, Explosion: mv('Explosion', 'normal', 'physical', 250) })).toBe(false);
    expect(shudder({ Splash: moves.Splash, Thunderbolt: moves.Thunderbolt })).toBe(true);
  });
  it('homebrew: a custom ability with forewarn_reveal; a custom anticipation_shudder still skips status moves', () => {
    const seer = { name: 'Seer', triggers: [{ event: { id: 'on_enter_field', parameters: {} }, conditions: [], actions: [{ id: 'forewarn_reveal', parameters: { log_text: '[name] foresaw [move]' } }] }] };
    expect(switchIn({ ability_id: 'seer', custom_ability: seer }, foeMoves({ 'Hydro Pump': mv('Hydro Pump', 'water', 'special', 110) })).logs.join('\n')).toMatch(/g foresaw Hydro Pump/);
    const dread = { name: 'Dread', triggers: [{ event: { id: 'on_enter_field', parameters: {} }, conditions: [], actions: [{ id: 'anticipation_shudder', parameters: { check_super_effective: 'True' } }] }] };
    expect(/shuddered/.test(switchIn({ ability_id: 'dread', custom_ability: dread, types: ['water'] }, { moves_details: { Splash: moves.Splash, 'Thunder Wave': moves['Thunder Wave'] } }).logs.join('\n'))).toBe(false);
  });
});

describe('Aura stacking (PS data/abilities.ts darkaura / fairyaura onAnyBasePower: move.auraBooster, one holder per aura)', () => {
  const md = { moves_details: { ...moves, 'Dark Pulse': mv('Dark Pulse', 'dark', 'special', 80) } };
  it('official: Dark Pulse 80 -> 106 BP (5448/4096) = 48 with one Dark Aura and still 48 with two (not 1.33² = 64)', () => {
    expect(200 - turn('Dark Pulse', md).f.current_hp).toBe(37);
    expect(200 - turn('Dark Pulse', { ...md, ability_id: 'dark-aura' }).f.current_hp).toBe(48);
    expect(200 - turn('Dark Pulse', { ...md, ability_id: 'dark-aura' }, { ability_id: 'dark-aura' }).f.current_hp).toBe(48);
  });
  it('homebrew: two holders of the same custom 1.5x aura boost once (80 -> 120 BP = 54)', () => {
    const custom_ability = { name: 'Gloom Aura', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'apply_aura', parameters: { move_type: 'dark', multiplier: 1.5 } }] }] };
    const aura = { ability_id: 'gloom-aura', custom_ability };
    expect(200 - turn('Dark Pulse', { ...md, ...aura }, aura).f.current_hp).toBe(54);
  });
});

describe('Mold Breaker gaps (PS flags.breakable on damp, aromaveil, icescales; myceliummight.onModifyMove ignoreAbility)', () => {
  const md = { moves_details: { ...moves, Explosion: mv('Explosion', 'normal', 'physical', 250), Taunt: mv('Taunt', 'dark', 'status', 0, 100),
    Psyshock: mv('Psyshock', 'psychic', 'special', 80) } };
  const taunted = (r: any) => r.f.status_conditions.some((s: any) => /taunt/i.test(s.type));
  it('official: a Mold Breaker user\'s Explosion goes off next to Damp (250 BP: 112)', () => {
    expect(turn('Explosion', md, { ability_id: 'damp' }).f.current_hp).toBe(200);
    const r = turn('Explosion', { ...md, ability_id: 'mold-breaker' }, { ability_id: 'damp' });
    expect([r.f.current_hp, r.a.current_hp]).toEqual([88, 0]);
  });
  it('official: Aroma Veil stops Taunt, but not a Mold Breaker user\'s', () => {
    expect(taunted(turn('Taunt', md, { ability_id: 'aroma-veil' }))).toBe(false);
    expect(taunted(turn('Taunt', { ...md, ability_id: 'mold-breaker' }, { ability_id: 'aroma-veil' }))).toBe(true);
  });
  it('official: Ice Scales halves special damage (Thunderbolt 41 -> 20) incl. Psyshock (37 -> 18), not under Mold Breaker (icescales.onSourceModifyDamage)', () => {
    const scales = { ability_id: 'ice-scales' };
    expect(200 - turn('Thunderbolt', md, scales).f.current_hp).toBe(20);
    expect(200 - turn('Psyshock', md, scales).f.current_hp).toBe(18);
    expect(200 - turn('Thunderbolt', { ...md, ability_id: 'mold-breaker' }, scales).f.current_hp).toBe(41);
  });
  it('official: Mycelium Might\'s Thunder Wave ignores Volt Absorb; its Thunderbolt doesn\'t', () => {
    const para = (r: any) => r.f.status_conditions.some((s: any) => /paraly/i.test(s.type));
    expect(para(turn('Thunder Wave', {}, { ability_id: 'volt-absorb' }))).toBe(false);
    expect(para(turn('Thunder Wave', { ability_id: 'mycelium-might' }, { ability_id: 'volt-absorb' }))).toBe(true);
    expect(turn('Thunderbolt', { ability_id: 'mycelium-might' }, { ability_id: 'volt-absorb' }).f.current_hp).toBe(200);
  });
  it('homebrew: a custom Damp-like ability is broken by Mold Breaker; a custom status-move ability breaker', () => {
    const hush = { ability_id: 'hush', custom_ability: { name: 'Hush', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'damp_explosion_block', parameters: {} }] }] } };
    expect(turn('Explosion', md, hush).f.current_hp).toBe(200);
    expect(turn('Explosion', { ...md, ability_id: 'mold-breaker' }, hush).f.current_hp).toBe(88);
    const spores = { ability_id: 'spores', custom_ability: { name: 'Spores', triggers: [{ event: { id: 'passive', parameters: {} },
      conditions: [{ id: 'check_move_category', parameters: { operator: 'Equal To', value: 'status' } }], actions: [{ id: 'bypass_abilities', parameters: {} }] }] } };
    expect(turn('Thunder Wave', spores, { ability_id: 'volt-absorb' }).f.status_conditions.length).toBe(1);
  });
});

describe('Self-inflicted drop scope (PS flowerveil.onAllyTryBoost `source && target === source`; curiousmedicine.onStart adjacentAllies)', () => {
  const cc = { moves_details: { ...moves, 'Close Combat': mv('Close Combat', 'fighting', 'physical', 120) } };
  it('official: a Grass Flower Veil holder\'s own Close Combat still lowers its Defense / Sp. Def', () => {
    expect(turn('Close Combat', { ...cc, types: ['grass'], ability_id: 'flower-veil' }).a.stat_stages).toMatchObject({ defense: -1, 'special-defense': -1 });
  });
  const medicine = (gExtra: Record<string, any>) => {
    const a = mon('a', 'player'), f = mon('f', 'opponent'), h = mon('h', 'opponent', { stat_stages: { attack: 1 } }), g = mon('g', 'opponent', { stat_stages: { attack: 2 }, ...gExtra });
    const res = resolveTurn([a, f, h], [a, f, h, g], { active_pokemon_ids: ['a', 'f', 'h'], queued_actions: {
      a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Splash', targetIds: ['a'] }, h: { pokemonId: 'h', type: 'FIGHT', moveName: 'Splash', targetIds: ['h'] },
      f: { pokemonId: 'f', type: 'SWITCH', newPokemonId: 'g' } } }, {});
    const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
    return [get('g').stat_stages.attack || 0, get('h').stat_stages.attack || 0];
  };
  it('official: Curious Medicine clears the ally\'s stages, not the holder\'s own (e.g. Baton-Passed +2)', () => {
    expect(medicine({ ability_id: 'curious-medicine' })).toEqual([2, 0]);
  });
  it('homebrew: a custom ability resetting other_allies; a custom Flower Veil-like flower_veil_active still lets self drops through', () => {
    const custom_ability = { name: 'Tonic', triggers: [{ event: { id: 'on_enter_field', parameters: {} }, conditions: [], actions: [{ id: 'reset_stat_stages', parameters: { target: 'other_allies' } }] }] };
    expect(medicine({ ability_id: 'tonic', custom_ability })).toEqual([2, 0]);
    const petals = { name: 'Petals', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'flower_veil_active', parameters: {} }] }] };
    expect(turn('Close Combat', { ...cc, types: ['grass'], ability_id: 'petals', custom_ability: petals }).a.stat_stages.defense).toBe(-1);
  });
});

describe('Residual triggers (PS emergencyexit after residual damage, baddreams vs comatose, mentalherb.onUpdate, micleberry)', () => {
  it('official: Emergency Exit switches out when poison takes it from 104 to 79 of 200 (sim/battle.ts EmergencyExit after the residuals)', () => {
    const r = turn('Splash', {}, { ability_id: 'emergency-exit', current_hp: 104, status_conditions: [{ type: 'Poisoned' }] });
    expect(r.f.current_hp).toBe(79);
    const queued = (x: any) => (x.res.sessionUpdates.replacement_queue || []).map((p: any) => `${p.pokemonId}:${p.reason}`);
    expect(queued(r)).toEqual(['f:emergency-exit']);
    // already at or below half before the residual: no switch
    expect(queued(turn('Splash', {}, { ability_id: 'emergency-exit', current_hp: 90, status_conditions: [{ type: 'Poisoned' }] }))).toEqual([]);
  });
  it('official: Bad Dreams hurts a Comatose foe 1/8 (baddreams.onResidual `status === slp || hasAbility(comatose)`)', () => {
    expect(turn('Splash', { ability_id: 'bad-dreams' }, { ability_id: 'comatose' }).f.current_hp).toBe(175);
  });
  const tauntRace = (fExtra: Record<string, any>) => {
    const a = mon('a', 'player', { moves_details: { ...moves, Taunt: mv('Taunt', 'dark', 'status', 0, 100) } }), f = mon('f', 'opponent', fExtra);
    const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], queued_actions: {
      a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Taunt', targetIds: ['f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Thunder Wave', targetIds: ['a'] } } }, {});
    return res.updatedCombatants!.find((c: any) => c.id === 'a').status_conditions.length;
  };
  it('official: Mental Herb cures Taunt at once (onUpdate), so the holder\'s Thunder Wave still works the same turn', () => {
    expect(tauntRace({})).toBe(0);
    expect(tauntRace({ held_item_id: 'mental-herb' })).toBe(1);
  });
  it('official: Micle Berry: eaten at the end of the turn at <= 1/4 HP, then only the next move gets 1.2x accuracy (Thunder Wave 90 -> 108: no roll)', () => {
    const twKey = (r: any) => rollKeys(r.res).some((k: string) => k.startsWith('willHit_a_with_Thunder'));
    const low = turn('Thunder Wave', { held_item_id: 'micle-berry', current_hp: 40 });
    expect(twKey(low)).toBe(true);
    expect([low.a.held_item_id === 'micle-berry' && !low.a.held_item_consumed, low.a.status_conditions.map((s: any) => s.type)]).toEqual([false, ['Micle Berry']]);
    const next = turn('Thunder Wave', { current_hp: 40, status_conditions: [{ type: 'Micle Berry', is_volatile: true, turns_left: 1 }] });
    expect([twKey(next), next.a.status_conditions.length]).toEqual([false, 0]);
    // Ripen doesn't make it 1.4x: still the same volatile
    expect(turn('Splash', { held_item_id: 'micle-berry', current_hp: 40, ability_id: 'ripen' }).a.status_conditions.map((s: any) => s.type)).toEqual(['Micle Berry']);
  });
  it('homebrew: a custom ability with emergency_exit_active leaves after residual damage too', () => {
    const custom_ability = { name: 'Skedaddle', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'emergency_exit_active', parameters: {} }] }] };
    const r = turn('Splash', {}, { ability_id: 'skedaddle', custom_ability, current_hp: 104, status_conditions: [{ type: 'Poisoned' }] });
    expect((r.res.sessionUpdates.replacement_queue || []).map((p: any) => p.pokemonId)).toEqual(['f']);
  });
  it('homebrew: a custom pinch item giving the Micle Berry volatile; a custom on_update cure item; a custom sleep-only residual hits Comatose', () => {
    const custom_held_item = { name: 'Focus Seed', triggers: [{ event: { id: 'on_turn_end', parameters: {} }, conditions: [{ id: 'check_hp_percent', parameters: { target: 'self', operator: 'Less Than or Equal To', threshold: 25 } }],
      actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Micle Berry', chance: 100, is_secondary: false } }, { id: 'consume_held_item', parameters: { target: 'self' } }] }] };
    expect(turn('Splash', { held_item_id: 'focus-seed', custom_held_item, current_hp: 40 }).a.status_conditions.map((s: any) => s.type)).toEqual(['Micle Berry']);
    const calm = { name: 'Calm Herb', triggers: [{ event: { id: 'on_update', parameters: {} }, conditions: [{ id: 'check_status', parameters: { target: 'self', operator: 'Specific Status', status_value: 'taunt' } }],
      actions: [{ id: 'cure_status', parameters: { target: 'self', status_name: 'taunt' } }, { id: 'consume_held_item', parameters: { target: 'self' } }] }] };
    expect(tauntRace({ held_item_id: 'calm-herb', custom_held_item: calm })).toBe(1);
    const nightmare = { name: 'Nightmare Aura', triggers: [{ event: { id: 'on_turn_end', parameters: {} }, conditions: [], actions: [{ id: 'deal_damage', parameters: { target: 'all_enemies', damage_type: 'Percent Max HP', amount: '12.5', only_if_status: 'sleep' } }] }] };
    expect(turn('Splash', { ability_id: 'nightmare-aura', custom_ability: nightmare }, { ability_id: 'comatose' }).f.current_hp).toBe(175);
  });
});

describe('Items (PS data/items.ts leppaberry, occaberry hitSub / Ripen, stickybarb.onHit, destinyknot.onAttract, adamantorb)', () => {
  const md = { moves_details: { ...moves, Attract: mv('Attract', 'normal', 'status', 0, 100), 'Dragon Pulse': mv('Dragon Pulse', 'dragon', 'special', 85) } };
  it('official: a resist berry isn\'t eaten and doesn\'t halve a hit on a Substitute (hitSub); Ripen makes it 0.25x (Thunderbolt 82 -> 41 / 20)', () => {
    const water = { types: ['water'], held_item_id: 'wacan-berry' };
    const plain = turn('Thunderbolt', {}, water);
    expect([200 - plain.f.current_hp, !!plain.f.held_item_consumed || !plain.f.held_item_id]).toEqual([41, true]);
    const sub = turn('Thunderbolt', {}, { ...water, substitute_hp: 100 });
    expect([sub.f.current_hp, sub.f.substitute_hp, sub.f.held_item_id, !!sub.f.held_item_consumed]).toEqual([200, 18, 'wacan-berry', false]);
    expect(200 - turn('Thunderbolt', {}, { ...water, ability_id: 'ripen' }).f.current_hp).toBe(20);
  });
  it('official: Sticky Barb moves to an item-less attacker that makes contact, and hurts it 1/8 at the end of the turn', () => {
    const r = turn('Tackle', {}, { held_item_id: 'sticky-barb' });
    expect([r.a.held_item_id, r.f.held_item_id || null, r.a.current_hp, r.f.current_hp]).toEqual(['sticky-barb', null, 175, 181]);
    expect(turn('Tackle', { held_item_id: 'leftovers' }, { held_item_id: 'sticky-barb' }).f.held_item_id).toBe('sticky-barb');
  });
  it('official: Destiny Knot: infatuating its holder infatuates the user too', () => {
    const inf = (r: any) => r.status_conditions.some((s: any) => /infatuat|attract/i.test(s.type));
    const r = turn('Attract', { ...md, gender: 'male' }, { gender: 'female', held_item_id: 'destiny-knot' });
    expect([inf(r.f), inf(r.a)]).toEqual([true, true]);
    expect(inf(turn('Attract', { ...md, gender: 'male' }, { gender: 'female' }).a)).toBe(false);
  });
  it('official: Leppa Berry gives 10 PP back the moment a move hits 0 (20 with Ripen)', () => {
    const pp1 = (extra: any) => ({ held_item_id: 'leppa-berry', moves_details: { ...moves, Tackle: { ...moves.Tackle, pp: 1 } }, ...extra });
    expect(turn('Tackle', pp1({})).a.moves_details.Tackle.pp).toBe(10);
    expect(turn('Tackle', pp1({ ability_id: 'ripen' })).a.moves_details.Tackle.pp).toBe(20);
  });
  it('official: Adamant Orb powers up Dialga-Origin too (baseSpecies.num 483): Dragon Pulse 85 -> 102 BP = 46', () => {
    expect(200 - turn('Dragon Pulse', { ...md, name: 'Dialga', species_id: 'dialga-origin', held_item_id: 'adamant-orb' }).f.current_hp).toBe(46);
    expect(200 - turn('Dragon Pulse', { ...md, held_item_id: 'adamant-orb' }).f.current_hp).toBe(39);
  });
  it('homebrew: custom items with check_hits_substitute, pass_status_back, restore_pp amount', () => {
    const shell = { name: 'Shell Fruit', triggers: [{ event: { id: 'passive', parameters: { owner: 'Target' } }, conditions: [{ id: 'check_hits_substitute', parameters: { operator: 'False' } }], actions: [{ id: 'multiply_damage', parameters: { multiplier: 0.5 } }] }] };
    expect(200 - turn('Tackle', {}, { held_item_id: 'shell-fruit', custom_held_item: shell }).f.current_hp).toBe(9);
    expect(turn('Tackle', {}, { held_item_id: 'shell-fruit', custom_held_item: shell, substitute_hp: 100 }).f.substitute_hp).toBe(81);
    const knot = { name: 'Love Knot', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'pass_status_back', parameters: { status: 'attract' } }] }] };
    expect(turn('Attract', { ...md, gender: 'male' }, { gender: 'female', held_item_id: 'love-knot', custom_held_item: knot }).a.status_conditions.length).toBe(1);
    const ether = { name: 'Ether Seed', triggers: [{ event: { id: 'on_update', parameters: {} }, conditions: [{ id: 'check_move_out_of_pp', parameters: { target: 'self', operator: 'True' } }],
      actions: [{ id: 'restore_pp', parameters: { target: 'self', amount: 5 } }, { id: 'consume_held_item', parameters: { target: 'self' } }] }] };
    expect(turn('Tackle', { held_item_id: 'ether-seed', custom_held_item: ether, moves_details: { ...moves, Tackle: { ...moves.Tackle, pp: 1 } } }).a.moves_details.Tackle.pp).toBe(5);
  });
});
