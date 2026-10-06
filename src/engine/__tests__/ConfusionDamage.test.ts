import { describe, it, expect } from 'vitest';
import { calculateConfusionDamage } from '../DamageCalculator';
import { resolveTurn } from '../TurnResolver';
import { calculateTurnPreview } from '../TurnPreviewCalculator';

// PS sim/battle-actions.ts getConfusionDamage(pokemon, 40) + data/conditions.ts confusion onBeforeMove:
// a 40 BP typeless physical hit with the user's own Atk and Def (stages only: pokemon.calculateStat, no Modify*
// events, so no Huge Power, burn or crit), int(int(int(2L/5+2) * 40 * A) / D) / 50) + 2, then randomizer, min 1.
const mon = (id: string, extra: Record<string, any> = {}): any => ({
  id,
  name: id.toUpperCase(),
  side: 'player',
  level: 50,
  types: ['normal'],
  ability_id: 'none',
  current_hp: 200,
  max_hp: 200,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: { attack: 2 },
  status_conditions: [{ type: 'confused', is_volatile: true }],
  moves_details: { Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 } },
  ...extra
});

describe('Confusion self-hit damage (PS sim/battle-actions.ts getConfusionDamage)', () => {
  // Atk 120 at +2 = int(120 * 2) = 240, Def 120: int(int(22 * 40 * 240) / 120) / 50) + 2 = int(1760 / 50) + 2 = 37
  it('uses the staged Attack/Defense and the 85-100 roll: 37 at 100, int(37 * 85 / 100) = 31 at 85', () => {
    expect(calculateConfusionDamage(mon('a'))).toBe(37);
    expect(calculateConfusionDamage(mon('a'), undefined, 0.85)).toBe(31);
  });

  it('ignores Huge Power, burn and STAB (no Modify* events, typeless)', () => {
    expect(calculateConfusionDamage(mon('a', { ability_id: 'huge-power', status_conditions: [{ type: 'burned' }, { type: 'confused', is_volatile: true }] }))).toBe(37);
  });

  it('the resolver asks for the damage roll and applies it; the preview shows the range', () => {
    const a = mon('a');
    const t = mon('t', { side: 'opponent', status_conditions: [], stat_stages: {} });
    const session = { active_pokemon_ids: ['a', 't'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT' as const, moveName: 'Tackle', targetIds: ['t'] } } };
    const hurt = { willSnapOutOfConfusion_a: false, willHurtSelfInConfusion_a: true };

    const asked = resolveTurn([a, t], [a, t], session, hurt);
    expect(asked.rolls.map(r => r.key)).toContain('confusionDamageRoll_a');

    const res = resolveTurn([a, t], [a, t], session, { ...hurt, confusionDamageRoll_a: 85 });
    expect(200 - res.hpUpdates['a']).toBe(31);
    expect(res.hpUpdates['t']).toBeUndefined();

    const { previewActions } = calculateTurnPreview([a, t], session.queued_actions, false, hurt, session);
    expect(previewActions[0].resolutionText).toContain('31–37 HP');
  });
});
