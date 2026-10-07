// Wave 4: PS move volatiles the engine has a condition for are applied from psMoves.json (ShowdownMoveRules
// PS_VOLATILE): attract (PS data/moves.ts attract.condition onStart: male + female only; ends when the source leaves),
// gastroacid (suppresses the ability; PS gastroacid.condition), magiccoat (PS magiccoat.condition.onTryHit bounces
// reflectable moves, duration 1).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { isAbilitySuppressed } from '../CombatantProperties';
import { showdownMoveRules } from '../ShowdownMoveRules';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const status = (name: string, type = 'normal', accuracy?: number) => ({ name, type, category: 'status', power: 0, accuracy });
const moves = {
  Attract: status('Attract', 'normal', 100), 'Gastro Acid': status('Gastro Acid', 'poison', 100),
  'Magic Coat': status('Magic Coat', 'psychic'), 'Thunder Wave': status('Thunder Wave', 'electric', 90)
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: { ...moves }, ...extra
});
const turn = (active: any[], queued: Record<string, [string, string]>) => {
  const queued_actions = Object.fromEntries(Object.entries(queued).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const session: any = { field_effects: {}, active_pokemon_ids: active.map(c => c.id), queued_actions };
  const res = resolveTurn(active, active, session, {});
  return (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
};
const has = (c: any, re: RegExp) => c.status_conditions.some((s: any) => re.test(s.type));

describe('PS move volatiles with an engine condition', () => {
  it('official Attract: infatuates a Pokémon of the other gender, not the same gender or a genderless one', () => {
    expect(has(turn([mon('a', 'player', { gender: 'Male' }), mon('b', 'opponent', { gender: 'Female' })], { a: ['Attract', 'b'] })('b'), /infatuat/i)).toBe(true);
    expect(has(turn([mon('a', 'player', { gender: 'Male' }), mon('b', 'opponent', { gender: 'Male' })], { a: ['Attract', 'b'] })('b'), /infatuat/i)).toBe(false);
    expect(has(turn([mon('a', 'player', { gender: 'Male' }), mon('b', 'opponent', { gender: 'Genderless' })], { a: ['Attract', 'b'] })('b'), /infatuat/i)).toBe(false);
  });

  it("official Gastro Acid: the target's ability is suppressed", () => {
    const b = turn([mon('a', 'player'), mon('b', 'opponent', { ability_id: 'levitate' })], { a: ['Gastro Acid', 'b'] })('b');
    expect(isAbilitySuppressed(b, { battleEngine: { combatants: [b] } })).toBe(true);
  });

  it('official Magic Coat (priority 4): a Thunder Wave aimed at the user that turn comes back', () => {
    const get = turn([mon('a', 'player'), mon('b', 'opponent')], { a: ['Thunder Wave', 'b'], b: ['Magic Coat', 'b'] });
    expect(has(get('a'), /paraly/i)).toBe(true);
    expect(has(get('b'), /paraly/i)).toBe(false);
  });

  it('every major status and every mapped PS volatile turns into an apply_status rule', () => {
    const actions = (name: string) => showdownMoveRules({ name }).flatMap(r => r.actions).filter(a => a.id === 'apply_status').map(a => a.parameters.status_name);
    expect(actions('Attract')).toEqual(['Infatuated']);
    expect(actions('Gastro Acid')).toEqual(['gastro-acid']);
    expect(actions('Toxic')).toEqual(['Badly Poisoned']);
  });

  it('homebrew: a custom move applying Infatuated through its own rule gets the same gender check', () => {
    const charm = { name: 'Wink', type: 'fairy', category: 'status', power: 0, accuracy: 100, custom: true,
      triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'Infatuated' } }] }] };
    const run = (g: string) => turn([mon('a', 'player', { gender: 'Male', moves_details: { Wink: charm } }), mon('b', 'opponent', { gender: g })], { a: ['Wink', 'b'] })('b');
    expect(has(run('Female'), /infatuat/i)).toBe(true);
    expect(has(run('Male'), /infatuat/i)).toBe(false);
  });
});
