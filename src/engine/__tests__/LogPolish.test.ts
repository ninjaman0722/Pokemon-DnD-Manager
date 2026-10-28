// Battle log order and roll-prompt labels (live-check polish, Oct 2026). Same setup as Wave7Lows2: L50, base 100.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100) => ({ name, type, category, power, accuracy, pp: 10 });
const moves: Record<string, any> = {
  Splash: mv('Splash', 'normal', 'status', 0, null), Tackle: mv('Tackle', 'normal', 'physical', 40),
  Growl: mv('Growl', 'normal', 'status', 0, 100), 'U-turn': mv('U-turn', 'bug', 'physical', 70)
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const run = (aMove: string, aTarget: string, foe: Record<string, any> = {}, extra: any[] = [], answers: any = {}, user: Record<string, any> = {}) => {
  const a = mon('a', 'player', user), f = mon('f', 'opponent', foe);
  const res = resolveTurn([a, f], [a, f, ...extra], { active_pokemon_ids: ['a', 'f'],
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: aMove, targetIds: [aTarget] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, answers);
  return { res, logs: res.logs as string[] };
};

describe('Log order (PS sim/battle-actions.ts spreadMoveHit: the -damage line, then the after-hit reactions)', () => {
  it('official: Emergency Exit logs after the damage line that took it to half (PS emergencyexit.onEmergencyExit runs after the damage)', () => {
    const { logs } = run('Tackle', 'f', { ability_id: 'emergency-exit', current_hp: 110 });
    const dmg = logs.findIndex(l => /f took \d+ damage/.test(l));
    const exit = logs.findIndex(l => /Emergency Exit activated/.test(l));
    expect(dmg).toBeGreaterThanOrEqual(0);
    expect(exit).toBeGreaterThan(dmg);
  });
  it('homebrew: a custom switch_out_below_hp ability logs after the damage line too', () => {
    const custom_ability = { name: 'Skittish', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'switch_out_below_hp', parameters: { threshold: 75 } }] }] };
    const { logs } = run('Tackle', 'f', { ability_id: 'skittish', custom_ability, current_hp: 160 });
    const dmg = logs.findIndex(l => /f took \d+ damage/.test(l));
    const exit = logs.findIndex(l => /Skittish activated/.test(l));
    expect(dmg).toBeGreaterThanOrEqual(0);
    expect(exit).toBeGreaterThan(dmg);
  });
});

describe('Status moves log no damage line (PS battle-actions.ts: only a damaging move calls spreadDamage / -damage)', () => {
  it('a self-targeted Splash and a Growl at the foe print no "took 0 damage"', () => {
    expect(run('Splash', 'a').logs.join('\n')).not.toMatch(/took 0 damage/);
    expect(run('Growl', 'f').logs.join('\n')).not.toMatch(/took 0 damage/);
  });
  it('a damaging move still logs its damage', () => {
    expect(run('Tackle', 'f').logs.join('\n')).toMatch(/f took \d+ damage/);
  });
});

describe('Roll prompts and choice chips show names, not slugs', () => {
  it('the pivot pick lists bench Pokémon by their shown name (species slug -> "Golem")', () => {
    const golem = mon('g', 'player', { name: 'golem', species_id: 'golem' });
    const noName = mon('h', 'player', { name: undefined, species_id: 'mr-mime' });
    const { res } = run('U-turn', 'f', {}, [golem, noName], {}, { name: 'scizor', species_id: 'scizor' });
    const roll: any = res.rolls.find((r: any) => r.key === 'pivotSwitch_a');
    expect(roll.label).toBe('Which Pokémon comes in for Scizor?');
    expect(roll.choices.map((c: any) => c.label)).toEqual(['Golem', 'Mr Mime']);
    const crit: any = res.rolls.find((r: any) => r.key.startsWith('isCrit_a'));
    expect(crit.label).toMatch(/^Scizor's U Turn lands a critical hit on F\?/);
  });
});
