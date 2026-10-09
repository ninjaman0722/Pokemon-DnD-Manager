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
