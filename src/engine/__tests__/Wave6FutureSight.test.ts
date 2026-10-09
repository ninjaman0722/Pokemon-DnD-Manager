// Future Sight / Doom Desire (PS data/moves.ts futuresight / doomdesire onTry addSlotCondition 'futuremove';
// data/conditions.ts futuremove: endingTurn = (turn - 1) + 2 read against getOverflowedTurnCount() = turn - 1, so a
// move used on turn N lands at the end of turn N+2 (onResidualOrder 3); onEnd trySpreadMoveHit on whoever is in the
// slot, damage worked out then (gen 5+), typed (moveData.ignoreImmunity false: a Dark target is immune when it lands).
// L50, base 100 everywhere (120): Water user vs Normal target, no STAB: damage = floor(22 * BP / 50) + 2.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100) => ({ name, type, category, power, accuracy, pp: 10 });
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1, ...extra
});
const fm = { Splash: mv('Splash', 'normal', 'status', 0, null), 'Future Sight': mv('Future Sight', 'psychic', 'special', 120),
  'Doom Desire': mv('Doom Desire', 'steel', 'special', 140, 100), Protect: mv('Protect', 'normal', 'status', 0, null) };

type Act = Record<string, any>;
/** Runs turns in order; each turn maps a Pokémon id to its action ({ move, target } or { switchTo }). */
function play(roster: any[], active: string[], turns: Record<string, Act>[], between: (t: number, all: any[]) => void = () => {}) {
  let all = roster.map(c => JSON.parse(JSON.stringify(c)));
  let session: any = { active_pokemon_ids: active, round: 1, field_effects: {} };
  const logs: string[] = [];
  let last: any;
  turns.forEach((acts, t) => {
    between(t, all);
    const queued: any = {};
    for (const [id, a] of Object.entries(acts)) {
      queued[id] = a.switchTo ? { pokemonId: id, type: 'SWITCH', newPokemonId: a.switchTo }
        : { pokemonId: id, type: 'FIGHT', moveName: a.move, targetIds: [a.target] };
    }
    const actives = session.active_pokemon_ids.map((id: string) => all.find(c => c.id === id));
    last = resolveTurn(actives, all, { ...session, queued_actions: queued }, {});
    logs.push(...last.logs);
    const updated = last.updatedCombatants as any[];
    all = all.map(c => {
      const u = updated.find(x => x.id === c.id);
      const next = u ? { ...JSON.parse(JSON.stringify(u)) } : c;
      if (last.hpUpdates[c.id] !== undefined) next.current_hp = last.hpUpdates[c.id];
      return next;
    });
    session = { ...session, ...last.sessionUpdates };
  });
  const hp = (id: string) => all.find(c => c.id === id).current_hp;
  return { hp, logs, session, last };
}
const a = mon('a', 'player', { moves_details: fm });
const f = mon('f', 'opponent', { moves_details: fm });
const g = mon('g', 'opponent', { moves_details: fm });
const b = mon('b', 'player', { moves_details: fm });
const splash = (ids: string[]) => Object.fromEntries(ids.map(id => [id, { move: 'Splash', target: id }]));

describe('Future Sight / Doom Desire (PS futuremove slot condition)', () => {
  it('official: nothing on turns 1 and 2; floor(22 * 120 / 50) + 2 = 54 at the end of turn 3', () => {
    const turn1 = play([a, f], ['a', 'f'], [{ a: { move: 'Future Sight', target: 'f' }, f: { move: 'Splash', target: 'f' } }]);
    expect(turn1.hp('f')).toBe(200);
    expect(turn1.session.field_effects.future_attacks).toHaveLength(1);
    const turn2 = play([a, f], ['a', 'f'], [{ a: { move: 'Future Sight', target: 'f' }, f: { move: 'Splash', target: 'f' } }, splash(['a', 'f'])]);
    expect(turn2.hp('f')).toBe(200);
    const turn3 = play([a, f], ['a', 'f'], [{ a: { move: 'Future Sight', target: 'f' }, f: { move: 'Splash', target: 'f' } }, splash(['a', 'f']), splash(['a', 'f'])]);
    expect(turn3.hp('f')).toBe(146);
    expect(turn3.session.field_effects.future_attacks).toHaveLength(0);
  });
  it('official: Doom Desire is the same with 140 BP Steel: floor(22 * 140 / 50) + 2 = 63', () => {
    const use = { a: { move: 'Doom Desire', target: 'f' }, f: { move: 'Splash', target: 'f' } };
    expect(play([a, f], ['a', 'f'], [use]).hp('f')).toBe(200);
    expect(play([a, f], ['a', 'f'], [use, splash(['a', 'f']), splash(['a', 'f'])]).hp('f')).toBe(137);
  });
  it('official: damage is worked out when it lands (+2 SpA by then: floor(floor(22 * 120 * 240 / 120) / 50) + 2 = 107)', () => {
    const r = play([a, f], ['a', 'f'], [{ a: { move: 'Future Sight', target: 'f' }, f: { move: 'Splash', target: 'f' } }, splash(['a', 'f']), splash(['a', 'f'])],
      (t, all) => { if (t === 2) all.find(c => c.id === 'a').stat_stages = { 'special-attack': 2 }; });
    expect(r.hp('f')).toBe(93);
  });
  it('official: it hits whoever is in the slot: f switches to g on turn 2, g takes 54 and f nothing', () => {
    const r = play([a, f, g], ['a', 'f'], [{ a: { move: 'Future Sight', target: 'f' }, f: { move: 'Splash', target: 'f' } },
      { a: { move: 'Splash', target: 'a' }, f: { switchTo: 'g' } }, splash(['a', 'g'])]);
    expect([r.hp('f'), r.hp('g')]).toEqual([200, 146]);
  });
  it('official: fails while one is pending on that slot (addSlotCondition returns false)', () => {
    const r = play([a, f], ['a', 'f'], [{ a: { move: 'Future Sight', target: 'f' }, f: { move: 'Splash', target: 'f' } },
      { a: { move: 'Future Sight', target: 'f' }, f: { move: 'Splash', target: 'f' } }]);
    expect(r.session.field_effects.future_attacks).toHaveLength(1);
    expect(r.logs.filter(l => l.includes('But it failed'))).toHaveLength(1);
  });
  it('official: the user can leave the field; Protect does not stop it (no protect flag); a Dark target is immune when it lands', () => {
    const away = play([a, b, f], ['a', 'f'], [{ a: { move: 'Future Sight', target: 'f' }, f: { move: 'Splash', target: 'f' } },
      { a: { switchTo: 'b' }, f: { move: 'Splash', target: 'f' } }, { b: { move: 'Splash', target: 'b' }, f: { move: 'Protect', target: 'f' } }]);
    expect([away.hp('f'), away.hp('a')]).toEqual([146, 200]);
    const dark = { ...f, types: ['dark'] };
    const r = play([a, dark], ['a', 'f'], [{ a: { move: 'Future Sight', target: 'f' }, f: { move: 'Splash', target: 'f' } }, splash(['a', 'f']), splash(['a', 'f'])]);
    expect(r.session.field_effects.future_attacks).toHaveLength(0);
    expect(r.hp('f')).toBe(200);
  });
  it('homebrew: a custom delay_attack move (1 turn later) lands at the end of the next turn', () => {
    const Omen = { ...mv('Omen', 'normal', 'special', 120), id: 'omen', custom: true, priority: 0, flags: [], triggers: [
      { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'delay_attack', parameters: { turns: 1, log_text: '[name] cast an omen!' } }] }] };
    const hb = mon('a', 'player', { moves_details: { ...fm, Omen } });
    const one = play([hb, f], ['a', 'f'], [{ a: { move: 'Omen', target: 'f' }, f: { move: 'Splash', target: 'f' } }]);
    expect(one.hp('f')).toBe(200);
    expect(one.logs).toContain('a cast an omen!');
    const two = play([hb, f], ['a', 'f'], [{ a: { move: 'Omen', target: 'f' }, f: { move: 'Splash', target: 'f' } }, splash(['a', 'f'])]);
    expect(two.hp('f')).toBe(146);
  });
});
