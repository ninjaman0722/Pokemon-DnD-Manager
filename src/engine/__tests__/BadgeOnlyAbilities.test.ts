// Wave 5 (1a): badge-only abilities switched on through engine properties / actions that already existed.
// L50, every base stat 100 (stats 120): Tackle does int(int(22 * 40) / 50) + 2 = 19.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { handleEntryFieldResolution } from '../turn/TurnShared';
import { checkDynamicProperty } from '../CombatantProperties';
import { AbilityMechanics } from '../data/abilities';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const tackle = { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 };
const ember = { name: 'Ember', type: 'fire', category: 'special', power: 40, accuracy: 100 };
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['bug'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: { Tackle: tackle, Ember: ember }, ...extra
});
const turn = (active: any[], queued: Record<string, [string, string]> = {}, answers: Record<string, any> = {}) => {
  const queued_actions = Object.fromEntries(Object.entries(queued).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const session: any = { field_effects: {}, active_pokemon_ids: active.map(c => c.id), queued_actions };
  const res = resolveTurn(active, active, session, answers);
  return { res, get: (id: string) => res.updatedCombatants!.find((c: any) => c.id === id) };
};
const custom = (rules: any[]) => ({ ability_id: 'homebrew', custom_ability: { id: 'homebrew', name: 'Homebrew', triggers: rules } });

describe('badge-only abilities wired to existing engine support (Wave 5)', () => {
  it('Mimicry takes the terrain type on entry (PS mimicry.onTerrainChange: Electric Terrain -> Electric)', () => {
    const m = mon('stunfisk', 'player', { ability_id: 'mimicry', types: ['ground', 'steel'] });
    handleEntryFieldResolution(m, [m], { field_effects: { terrain: 'Electric' } }, {}, {}, {}, []);
    expect(m.types).toEqual(['Electric']);
  });

  // PS parentalbond.onPrepareHit: multihit 2; modifyDamage: the second hit x0.25 (Gen 7+). The second hit is its own calc: modify(19, 0.25) = tr((19 * 1024 + 2047) / 4096) = 5, so 19 + 5 = 24
  it('Parental Bond hits twice, the second hit at 1/4 (200 -> 176)', () => {
    const { get } = turn([mon('kangaskhan', 'player', { ability_id: 'parental-bond' }), mon('t', 'opponent')], { kangaskhan: ['Tackle', 't'] }, { damageRoll_kangaskhan_with_Tackle_on_t: 100 });
    expect(get('t').current_hp).toBe(176);
  });

  it('Perish Body: a contact hit gives both Pokémon a perish count (PS perishbody.onDamagingHit)', () => {
    const { get } = turn([mon('a', 'player'), mon('cursola', 'opponent', { ability_id: 'perish-body' })], { a: ['Tackle', 'cursola'] });
    for (const id of ['a', 'cursola']) expect(get(id).status_conditions.some((s: any) => /perish/i.test(s.type))).toBe(true);
    const ranged = turn([mon('a', 'player'), mon('cursola', 'opponent', { ability_id: 'perish-body' })], { a: ['Ember', 'cursola'] });
    expect(ranged.get('a').status_conditions.some((s: any) => /perish/i.test(s.type))).toBe(false);
  });

  it('Wimp Out has the same switch-out property as Emergency Exit (PS wimpout.onEmergencyExit)', () => {
    expect(checkDynamicProperty(mon('golisopod', 'p', { ability_id: 'wimp-out' }), null, 'emergency_exit_active')).toBe(true);
  });

  it("Pickpocket takes a contact attacker's item when it has none (PS pickpocket.onAfterMoveSecondary: move.flags.contact)", () => {
    const { get } = turn([mon('a', 'player', { held_item_id: 'leftovers' }), mon('weavile', 'opponent', { ability_id: 'pickpocket' })], { a: ['Tackle', 'weavile'] });
    expect([get('weavile').held_item_id, get('a').held_item_id]).toEqual(['leftovers', null]);
    const ranged = turn([mon('a', 'player', { held_item_id: 'leftovers' }), mon('weavile', 'opponent', { ability_id: 'pickpocket' })], { a: ['Ember', 'weavile'] });
    expect(ranged.get('a').held_item_id).toBe('leftovers');
  });

  it('Shed Skin cures its major status at the end of the turn on a 33% roll (PS shedskin.onResidual)', () => {
    const burned = () => mon('arbok', 'player', { ability_id: 'shed-skin', status_conditions: [{ type: 'Burned', turns_active: 1 }] });
    const { res, get } = turn([burned(), mon('t', 'opponent')], {}, { shedSkin_arbok: true });
    expect(get('arbok').status_conditions).toEqual([]);
    expect(turn([burned(), mon('t', 'opponent')], {}, {}).res.rolls.find((r: any) => r.key === 'shedSkin_arbok')?.chance).toBe(33);
    expect(res.rolls.length).toBeGreaterThan(0);
    expect(turn([burned(), mon('t', 'opponent')], {}, { shedSkin_arbok: false }).get('arbok').status_conditions.length).toBe(1);
  });

  it('homebrew: copies of the Pickpocket and Shed Skin rules behave the same', () => {
    const pick = turn([mon('a', 'player', { held_item_id: 'leftovers' }), mon('h', 'opponent', custom(AbilityMechanics.pickpocket))], { a: ['Tackle', 'h'] });
    expect(pick.get('h').held_item_id).toBe('leftovers');
    const shed = turn([mon('h', 'player', { ...custom(AbilityMechanics['shed-skin']), status_conditions: [{ type: 'Poisoned' }] }), mon('t', 'opponent')], {}, { shedSkin_h: true });
    expect(shed.get('h').status_conditions).toEqual([]);
  });
});
