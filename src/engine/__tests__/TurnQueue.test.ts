// Wave 5: the turn queue. PS fractional priority (sim/battle-queue.ts resolveAction runEvent('FractionalPriority'))
// and queue.willMove (Analytic). Quick Claw / Quick Draw are DM rolls (PS randomChance).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { buildTurnOrder } from '../turnOrder';

const stats = (speed: number) => ({ hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed });
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  'Quick Attack': { name: 'Quick Attack', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  Growl: { name: 'Growl', type: 'normal', category: 'status', power: 0, accuracy: 100 }
};
const mon = (id: string, side: string, speed: number, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats(speed), stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const turn = (active: any[], plan: Record<string, [string, string]>, answers: Record<string, any> = {}) => {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions }, answers);
  const firstMover = res.logs.find((l: string) => / used /.test(l));
  return { res, first: firstMover?.split(' used ')[0].replace(/^\W+\s*/, ''), get: (id: string) => res.updatedCombatants!.find((c: any) => c.id === id) };
};
const duel = (a: any, b: any, aMove = 'Tackle', bMove = 'Tackle'): [any[], Record<string, [string, string]>] => [[a, b], { [a.id]: [aMove, b.id], [b.id]: [bMove, a.id] }];

describe('moves last in the bracket (PS onFractionalPriority -0.1)', () => {
  it('Lagging Tail and Stall act after slower Pokémon but before lower priority', () => {
    for (const extra of [{ held_item_id: 'lagging-tail' }, { held_item_id: 'full-incense' }, { ability_id: 'stall' }]) {
      const [active, plan] = duel(mon('slowpoke', 'player', 150, extra), mon('foe', 'opponent', 50));
      expect(turn([...active], plan).first).toBe('foe');
    }
  });

  it('Mycelium Might: only status moves go last (myceliummight.onFractionalPriority)', () => {
    const might = () => mon('might', 'player', 150, { ability_id: 'mycelium-might' });
    let [active, plan] = duel(might(), mon('foe', 'opponent', 50), 'Growl');
    expect(turn([...active], plan).first).toBe('foe');
    [active, plan] = duel(might(), mon('foe', 'opponent', 50), 'Tackle');
    expect(turn([...active], plan).first).toBe('might');
  });

  it("the session's displayed order still puts moves_last holders at the back", () => {
    expect(buildTurnOrder([mon('tail', 'player', 150, { held_item_id: 'lagging-tail' }), mon('foe', 'opponent', 50)], { field_effects: {} }).map(o => o.id)).toEqual(['foe', 'tail']);
  });
});

describe('moves first in the bracket (PS onFractionalPriority +0.1)', () => {
  it('Quick Claw: a 20% DM roll; on yes the slower holder moves first, never ahead of higher priority (quickclaw)', () => {
    const [active, plan] = duel(mon('claw', 'player', 50, { held_item_id: 'quick-claw' }), mon('foe', 'opponent', 150));
    const asked = turn([...active], plan);
    expect(asked.res.rolls.find((r: any) => r.key === 'movesFirst_claw')?.chance).toBe(20);
    expect(asked.first).toBe('foe');
    const yes = turn([...active], plan, { movesFirst_claw: true });
    expect(yes.first).toBe('claw');
    expect(yes.res.logs.some((l: string) => l.includes('Quick Claw let it move first'))).toBe(true);
    const [a2, p2] = duel(mon('claw', 'player', 50, { held_item_id: 'quick-claw' }), mon('foe', 'opponent', 150), 'Tackle', 'Quick Attack');
    expect(turn([...a2], p2, { movesFirst_claw: true }).first).toBe('foe');
  });

  it('Quick Draw: a 30% roll for non-status moves only; it fires before Quick Claw, which then needs no roll (quickdraw)', () => {
    const [active, plan] = duel(mon('qd', 'player', 50, { ability_id: 'quick-draw', held_item_id: 'quick-claw' }), mon('foe', 'opponent', 150));
    const asked = turn([...active], plan);
    expect(asked.res.rolls.find((r: any) => r.key === 'movesFirst_qd')?.chance).toBe(30);
    const yes = turn([...active], plan, { movesFirst_qd: true });
    expect(yes.first).toBe('qd');
    expect(yes.res.rolls.some((r: any) => r.key === 'movesFirst_qd_2')).toBe(false);
    const [a2, p2] = duel(mon('qd', 'player', 50, { ability_id: 'quick-draw' }), mon('foe', 'opponent', 150), 'Growl');
    expect(turn([...a2], p2).res.rolls.some((r: any) => r.key.startsWith('movesFirst_'))).toBe(false);
  });

  it('Custap Berry: at <= 1/4 HP it is eaten as the turn starts and the holder moves first; not above 1/4 or under Unnerve (custapberry)', () => {
    const custap = (hp: number) => mon('berry', 'player', 50, { held_item_id: 'custap-berry', current_hp: hp });
    let [active, plan] = duel(custap(50), mon('foe', 'opponent', 150));
    const low = turn([...active], plan);
    expect(low.first).toBe('berry');
    expect(low.get('berry').held_item_consumed).toBe(true);
    expect(low.res.rolls.some((r: any) => r.key.startsWith('movesFirst_'))).toBe(false);
    [active, plan] = duel(custap(51), mon('foe', 'opponent', 150));
    const high = turn([...active], plan);
    expect(high.first).toBe('foe');
    expect(high.get('berry').held_item_consumed).toBeFalsy();
    [active, plan] = duel(custap(50), mon('foe', 'opponent', 150, { ability_id: 'unnerve' }));
    expect(turn([...active], plan).first).toBe('foe');
  });

  it('homebrew: a moves_first_in_bracket passive with a chance', () => {
    const custom_ability = { id: 'hb', name: 'Head Start', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'moves_first_in_bracket', parameters: { chance: 50 } }] }] };
    const [active, plan] = duel(mon('hb', 'player', 50, { ability_id: 'hb', custom_ability }), mon('foe', 'opponent', 150));
    expect(turn([...active], plan).res.rolls.find((r: any) => r.key === 'movesFirst_hb')?.chance).toBe(50);
    expect(turn([...active], plan, { movesFirst_hb: true }).first).toBe('hb');
  });
});

describe('Analytic reads the queue (PS analytic.onBasePower: no other active Pokémon will move)', () => {
  // BP modify(40, 5325/4096) = 52: floor(22 * 52 / 50) + 2 = 24, STAB 36 -> 164. Unboosted: 19, STAB 28 -> 172.
  it('boosts when every other Pokémon has already moved or has no action, not when one still has to move', () => {
    const analytic = (speed: number) => mon('an', 'player', speed, { ability_id: 'analytic' });
    expect(turn([analytic(50), mon('foe', 'opponent', 150)], { an: ['Tackle', 'foe'], foe: ['Tackle', 'an'] }).get('foe').current_hp).toBe(164);
    expect(turn([analytic(150), mon('foe', 'opponent', 50)], { an: ['Tackle', 'foe'], foe: ['Tackle', 'an'] }).get('foe').current_hp).toBe(172);
    // the faster holder with an idle foe: nobody else moves (raw-Speed 'last' said no)
    expect(turn([analytic(150), mon('foe', 'opponent', 50)], { an: ['Tackle', 'foe'] }).get('foe').current_hp).toBe(164);
  });
});
