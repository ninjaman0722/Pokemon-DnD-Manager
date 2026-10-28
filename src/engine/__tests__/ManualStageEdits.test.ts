// A stat stage the DM set by hand reaches the engine. L50, base-100 stats (120): Tackle 40 BP on a Normal target from a
// Water user = floor(22 * 40 * 120 / 120 / 50) + 2 = 19; at +1 Attack (PS boostTable 1.5: 180 Atk) = 28.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { buildCombatants, manualStageChange, manualStatusToggle } from '../battleSetup';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const tackle = { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100, pp: 35, max_pp: 35 };
const splash = { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null, pp: 10, max_pp: 10 };
const inst = (id: string, extra: Record<string, any> = {}): any => ({
  id, name: id, level: 50, types: id === 'a' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moveset: ['Tackle', 'Splash'], ...extra
});

const tackleDamage = (aStages: Record<string, any>) => {
  const session = { playerTeamIds: ['a'], opponentTeamIds: ['f'], active_pokemon_ids: ['a', 'f'] };
  const all = buildCombatants(session, [inst('a', { stat_stages: aStages }), inst('f')], [], [], { Tackle: tackle, Splash: splash });
  const res = resolveTurn(all, all, { ...session, queued_actions: {
    a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Tackle', targetIds: ['f'], dmOverrides: {} },
    f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] }
  } }, {});
  return 200 - res.updatedCombatants!.find((c: any) => c.id === 'f').current_hp;
};

describe('Manage-panel stat stages reach the engine (PS sim/pokemon.ts getStat boostTable [1, 1.5, 2, ...])', () => {
  it('+1 Attack set by hand: 19 -> 28 damage', () => {
    expect(tackleDamage({})).toBe(19);
    expect(tackleDamage(manualStageChange({}, 'Attack', 1))).toBe(28);
  });

  it('a stage stored under the old label ({ Attack: 1 }) is read as +1 Attack, not as a second key', () => {
    const session = { playerTeamIds: ['a'], opponentTeamIds: [], active_pokemon_ids: ['a'] };
    const [a] = buildCombatants(session, [inst('a', { stat_stages: { Attack: 1, 'Sp. Def': -2 } })], [], [], {});
    expect(a.stat_stages).toEqual({ attack: 1, 'special-defense': -2 });
    expect(tackleDamage({ Attack: 1 })).toBe(28);
  });

  it('manualStageChange clamps to -6..+6 and keeps one key per stat', () => {
    expect(manualStageChange({ attack: 6 }, 'Attack', 1)).toEqual({ attack: 6 });
    expect(manualStageChange({ Speed: -6, speed: -1 }, 'speed', -1)).toEqual({ speed: -2 });
  });

  it('manualStatusToggle matches any spelling, replaces a major status, marks volatiles', () => {
    expect(manualStatusToggle([{ type: 'Burned' }], 'burn')).toEqual([]);
    expect(manualStatusToggle([{ type: 'Paralyzed' }, { type: 'confusion' }], 'Poisoned'))
      .toEqual([{ type: 'confusion' }, { type: 'Poisoned', turns_active: 0 }]);
    expect(manualStatusToggle([], 'Confused')).toEqual([{ type: 'Confused', turns_active: 0, is_volatile: true }]);
  });
});
