import { describe, it, expect } from 'vitest';
import { buildCombatants, launchResetUpdates, turnUpdates } from '../battleSetup';
import { resolveTurn } from '../TurnResolver';

// The engine's per-Pokémon battle state survives the save after a turn (DMBattlePage writes turnUpdates),
// the rebuild (buildCombatants) and the next turn, and battle launch (BattleSetup) clears it.
const mon = (id: string, extra: Record<string, any> = {}): any => ({
  id,
  name: id.toUpperCase(),
  species_id: id,
  level: 50,
  types: ['normal'],
  ability_id: 'none',
  held_item_id: null,
  current_hp: 200,
  max_hp: 200,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {},
  status_conditions: [],
  moveset: ['Tackle'],
  ...extra
});
const moves = { Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 } };
const answers = { isCrit_a_with_Tackle_on_t: false, damageRoll_a_with_Tackle_on_t: 100 };
const hardShell = {
  id: 'hard-shell',
  name: 'Hard Shell',
  triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'damage_shield', parameters: { state_field: 'shell_cracked', recoil_percent: 0, blocked_categories: 'physical, special' } }] }]
};

/** A battle as the DM page runs it: build, resolve, save the turn's updates onto the stored Pokémon. */
const battle = (stored: any[]) => {
  const session: any = {
    playerTeamIds: ['a'],
    opponentTeamIds: ['t'],
    active_pokemon_ids: ['a', 't'],
    field_effects: {},
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Tackle', targetIds: ['t'] } }
  };
  const turn = () => {
    const combatants = buildCombatants(session, stored, [], [hardShell], moves);
    const res = resolveTurn(combatants, combatants, session, answers);
    for (const [id, updates] of Object.entries(turnUpdates(res, stored))) {
      const i = stored.findIndex(p => p.id === id);
      stored[i] = { ...stored[i], ...updates };
    }
    return res;
  };
  const hp = (id: string) => stored.find(p => p.id === id).current_hp;
  return { turn, hp };
};

describe('battle_state: engine state persists between turns and is cleared at launch', () => {
  it('a used-up damage shield stays used up after save + rebuild, and battle launch restores it', () => {
    const stored = [mon('a'), mon('t', { ability_id: 'hard-shell' })];
    const { turn, hp } = battle(stored);
    turn();
    expect(hp('t')).toBe(200); // the shield took the hit
    expect(stored[1].battle_state).toEqual({ shell_cracked: true, times_attacked: 1, turns_on_field: 1 });
    turn();
    expect(hp('t')).toBe(172); // Tackle: int(22 * 40 / 50) + 2 = 19 -> STAB modify(19, 1.5) = 28

    // Battle launch clears it; nothing on the Pokémon itself changed
    const reset = launchResetUpdates(stored[1])!;
    expect(reset.battle_state).toBeNull();
    stored[1] = { ...stored[1], ...reset, current_hp: 200 };
    expect(stored[1].shell_cracked).toBeUndefined();
    turn();
    expect(hp('t')).toBe(200);
  });

  it('a busted Disguise stays busted (PS data/abilities.ts disguise: once per battle)', () => {
    const stored = [mon('a'), mon('t', { ability_id: 'disguise', species_id: 'mimikyu' })];
    const { turn, hp } = battle(stored);
    turn();
    expect(hp('t')).toBe(175); // blocked; PS: this.damage(pokemon.baseMaxhp / 8) = 25
    turn();
    expect(hp('t')).toBe(147); // 28 damage, no second block
  });

  it("Truant's alternation carries over between turns (PS data/abilities.ts truant onBeforeMove)", () => {
    const stored = [mon('a', { ability_id: 'truant' }), mon('t')];
    const { turn, hp } = battle(stored);
    turn();
    expect(hp('t')).toBe(172);
    expect(stored[0].battle_state.truant_turn).toBe(true);
    const loaf = turn();
    expect(hp('t')).toBe(172);
    expect(loaf.logs.some((l: string) => l.toLowerCase().includes('loafing'))).toBe(true);
    turn();
    expect(hp('t')).toBe(144);
  });

  it("battle_state doesn't duplicate what the page saves on the instance", () => {
    const stored = [mon('a'), mon('t', { ability_id: 'hard-shell' })];
    battle(stored).turn();
    expect(Object.keys(stored[1].battle_state).sort()).toEqual(['shell_cracked', 'times_attacked', 'turns_on_field']);
    expect(Object.keys(stored[0].battle_state).some(k => ['current_hp', 'stat_stages', 'status_conditions', 'side', 'moves_details'].includes(k))).toBe(false);
  });

  // Bulbapedia "Held item" (Mechanics): "Prior to Generation IX, single-use held items used outside of battle facilities
  // and link battles were consumed permanently. In Generation IX, this only applies to Berries." (OUTSIDE.md 7.1)
  it('a Berry the holder ate stays eaten after the battle; a used-up non-Berry (Focus Sash) comes back at launch', () => {
    const stored = [mon('a'), mon('t', { held_item_id: 'sitrus-berry', current_hp: 110 })];
    const { turn } = battle(stored);
    turn(); // Tackle: 28 damage -> 82/200, below half: Sitrus Berry is eaten
    expect(stored[1].held_item_id).toBeNull();
    const reset = launchResetUpdates(stored[1]) || {};
    expect({ ...stored[1], ...reset }.held_item_id).toBeNull();

    const sash = { ...mon('s', { held_item_id: 'focus-sash' }), battle_state: { held_item_id: null, held_item_consumed: true, last_item: 'focus-sash' } };
    const after = { ...sash, ...launchResetUpdates(sash) };
    expect(after.held_item_id).toBe('focus-sash');
  });

  it('a Berry knocked off (not eaten) comes back after the battle', () => {
    const stored = [mon('t', { held_item_id: 'sitrus-berry' })];
    const knocked = { ...stored[0], held_item_id: null, item_lost: true };
    const updates = turnUpdates({ hpUpdates: {}, statusUpdates: {}, statStageUpdates: {}, updatedCombatants: [knocked] }, stored).t;
    expect(updates.held_item_id).toBeUndefined();
    expect(updates.battle_state.held_item_id).toBeNull(); // only for this battle
  });

  // Bulbapedia "Power point": "PP can be fully restored by healing one's Pokémon at a Pokémon Center" (OUTSIDE.md 3.4)
  it('PP spent in one battle is still spent in the next; two Pokémon with the same move keep their own PP', () => {
    const loaded = { Tackle: { ...moves.Tackle, pp: 35, max_pp: 35 } };
    const a = mon('a', { moves_details: { Tackle: { name: 'Tackle', pp: 30, max_pp: 35 } } });
    const b = mon('b');
    const [ca, cb] = buildCombatants({ playerTeamIds: ['a'], opponentTeamIds: ['b'] }, [a, b], [], [], loaded);
    expect(ca.moves_details!.Tackle.pp).toBe(30);
    expect(cb.moves_details!.Tackle.pp).toBe(35);
    ca.moves_details!.Tackle.pp = 29;
    expect(cb.moves_details!.Tackle.pp).toBe(35);
    expect(loaded.Tackle.pp).toBe(35);
  });
});
