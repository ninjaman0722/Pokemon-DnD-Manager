// Each end-of-turn damage logs ONE line, as PS logs one `-damage|POKEMON|HP|[from] brn` per residual hit
// (sim/battle.ts spreadDamage -> one '-damage' message; data/conditions.ts brn/psn/tox onResidual, sandstorm/hail
// onWeather, data/items.ts blacksludge.onResidual, data/moves.ts leechseed / saltcure / curse / nightmare onResidual).
// L50, 200 max HP: 1/16 = 12, 1/8 = 25, 1/4 = 50.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { StatusMechanics } from '../data/statuses';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const splash = { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null, pp: 10, max_pp: 10 };
const mon = (id: string, name: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: { Splash: splash }, ...extra
});
/** One Splash turn; the logs that name Zapper (the Pokémon taking the residual). */
const residualLogs = (zapper: Record<string, any>, session: any = {}) => {
  const a = mon('a', 'Zapper', 'player', zapper), f = mon('f', 'Foe', 'opponent');
  const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], ...session,
    queued_actions: {
      a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Splash', targetIds: ['a'] },
      f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] }
    } }, {});
  const after = res.updatedCombatants!.find((c: any) => c.id === 'a');
  return { lost: 200 - after.current_hp, lines: (res.logs as string[]).filter(l => /Zapper/.test(l) && !/used Splash|Splash|nothing happened/i.test(l)) };
};

describe('residual damage logs once (PS sim/battle.ts spreadDamage: one -damage line [from] the effect)', () => {
  const cases: [string, Record<string, any>, any, number][] = [
    ['burn (PS conditions.ts brn.onResidual 1/16)', { status_conditions: [{ type: 'Burned' }] }, {}, 12],
    ['poison (PS psn.onResidual 1/8)', { status_conditions: [{ type: 'Poisoned' }] }, {}, 25],
    ['toxic (PS tox.onResidual stage/16)', { status_conditions: [{ type: 'Badly Poisoned', turns_active: 1 }] }, {}, 24],
    ['sandstorm (PS sandstorm.onWeather 1/16)', {}, { field_effects: { weather: 'Sandstorm', weather_turns: 5 } }, 12],
    ['hail (PS hail.onWeather 1/16)', {}, { field_effects: { weather: 'Hail', weather_turns: 5 } }, 12],
    ['Black Sludge (PS items.ts blacksludge.onResidual 1/8)', { held_item_id: 'black-sludge' }, {}, 25],
    ['Salt Cure (PS moves.ts saltcure.condition.onResidual 1/8)', { status_conditions: [{ type: 'Salt Cure', is_volatile: true }] }, {}, 25],
  ];
  for (const [label, zapper, session, hp] of cases) {
    it(`official: ${label} drops ${hp} HP and logs exactly one line with that amount`, () => {
      const { lost, lines } = residualLogs(zapper, session);
      expect(lost).toBe(hp);
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain(String(hp));
    });
  }

  it('official: burn names the burn once, in its own words', () => {
    const { lines } = residualLogs({ status_conditions: [{ type: 'Burned' }] });
    expect(lines).toEqual(['🔥 Zapper takes damage from its burn! (-12 HP)']);
  });

  it('official: Magic Guard stops burn damage and no damage line claims otherwise (PS magicguard.onDamage)', () => {
    const { lost, lines } = residualLogs({ status_conditions: [{ type: 'Burned' }], ability_id: 'magic-guard' });
    expect(lost).toBe(0);
    expect(lines.some(l => /takes damage|took \d+ damage/.test(l))).toBe(false);
  });

  it('homebrew: a custom status with deal_damage + its own display_badge logs once, with the HP actually lost', () => {
    StatusMechanics['scorched'] = [{ event: { id: 'on_turn_end', parameters: {} }, conditions: [], actions: [
      { id: 'deal_damage', parameters: { target: 'self', damage_type: 'Percent Max HP', amount: '1/10' } },
      { id: 'display_badge', parameters: { target: 'self', text: '🌋 [name] is scorched!' } }
    ] }] as any;
    try {
      const { lost, lines } = residualLogs({ status_conditions: [{ type: 'Scorched', is_volatile: true }] });
      expect(lost).toBe(20);
      expect(lines).toEqual(['🌋 Zapper is scorched! (-20 HP)']);
    } finally {
      delete StatusMechanics['scorched'];
    }
  });
});
