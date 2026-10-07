// Wave 4: Magic Bounce (PS data/abilities.ts magicbounce.onTryHit / onAllyTryHitSide, flags.breakable): a move with
// PS flags.reflectable aimed at the holder, or at its side (Stealth Rock), is used again by the holder at the user.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const status = (name: string, type = 'normal', accuracy?: number) => ({ name, type, category: 'status', power: 0, accuracy });
const moves = {
  'Thunder Wave': status('Thunder Wave', 'electric', 90), 'Stealth Rock': status('Stealth Rock', 'rock'),
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: { ...moves }, ...extra
});
const turn = (active: any[], user: string, moveName: string, target: string, answers: Record<string, any> = {}) => {
  const session: any = { field_effects: {}, active_pokemon_ids: active.map(c => c.id), queued_actions: { [user]: { pokemonId: user, type: 'FIGHT', moveName, targetIds: [target] } } };
  const res = resolveTurn(active, active, session, answers);
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { res, get, field: { ...session.field_effects, ...(res.sessionUpdates?.field_effects || {}) } };
};
const paralyzed = (c: any) => c.status_conditions.some((s: any) => /paraly/i.test(s.type));
const homebrew = { id: 'mirror', name: 'Mirror Coat Skin', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'bounce_reflectable', parameters: {} }] }] };

describe('Magic Bounce (PS data/abilities.ts magicbounce)', () => {
  it('official: Thunder Wave is bounced back: the user is paralyzed, the holder is not (the bounced move rolls its own accuracy)', () => {
    const { get, res } = turn([mon('a', 'player'), mon('b', 'opponent', { ability_id: 'magic-bounce' })], 'a', 'Thunder Wave', 'b');
    expect(paralyzed(get('a'))).toBe(true);
    expect(paralyzed(get('b'))).toBe(false);
    // Only the bounced use asks for accuracy (onTryHit runs before hitStepAccuracy)
    const hitRolls = res.rolls.filter((r: any) => r.key.startsWith('willHit_')).map((r: any) => r.key);
    expect(hitRolls).toEqual(['willHit_b_with_Thunder_Wave_on_a']);
  });

  it('official: a side move (Stealth Rock, onAllyTryHitSide) lands on the user\'s own side', () => {
    const { field } = turn([mon('a', 'player'), mon('b', 'opponent', { ability_id: 'magic-bounce' })], 'a', 'Stealth Rock', 'a');
    expect(field.playerHazards).toEqual({ 'Stealth Rock': 1 });
    expect(field.opponentHazards || {}).toEqual({});
  });

  it("official: not a non-reflectable move (Tackle), and not through Mold Breaker", () => {
    expect(turn([mon('a', 'player'), mon('b', 'opponent', { ability_id: 'magic-bounce' })], 'a', 'Tackle', 'b').get('b').current_hp).toBeLessThan(200);
    const mb = turn([mon('a', 'player', { ability_id: 'mold-breaker' }), mon('b', 'opponent', { ability_id: 'magic-bounce' })], 'a', 'Thunder Wave', 'b');
    expect(paralyzed(mb.get('b'))).toBe(true);
    expect(paralyzed(mb.get('a'))).toBe(false);
  });

  it('official: a bounced move is not bounced again (hasBounced), even into another Magic Bounce', () => {
    const { get } = turn([mon('a', 'player', { ability_id: 'magic-bounce' }), mon('b', 'opponent', { ability_id: 'magic-bounce' })], 'a', 'Thunder Wave', 'b');
    expect(paralyzed(get('a'))).toBe(true);
    expect(paralyzed(get('b'))).toBe(false);
  });

  it('homebrew: an ability with only bounce_reflectable bounces the same way', () => {
    const { get } = turn([mon('a', 'player'), mon('b', 'opponent', { ability_id: 'mirror', custom_ability: homebrew })], 'a', 'Thunder Wave', 'b');
    expect(paralyzed(get('a'))).toBe(true);
    expect(paralyzed(get('b'))).toBe(false);
  });
});
