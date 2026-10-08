// Wave 6: the Tera details the signature Terastallizations (Ogerpon, Terapagos) need (PS sim/battle-actions.ts
// getDamage 60 BP floor; data/moves.ts terablast / terastarstorm). L50, base 100 = 120 (base 150 = 170).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const moves: Record<string, any> = {
  'Water Gun': { name: 'Water Gun', type: 'water', category: 'special', power: 40, accuracy: 100 },
  'Aqua Jet': { name: 'Aqua Jet', type: 'water', category: 'physical', power: 40, accuracy: 100 },
  'Tera Blast': { name: 'Tera Blast', type: 'normal', category: 'special', power: 80, accuracy: 100 },
  'Tera Starstorm': { name: 'Tera Starstorm', type: 'normal', category: 'special', power: 120, accuracy: 100 },
  Splash: { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 300, max_hp: 300, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const run = (user: Record<string, any>, move: string, foes = ['f']) => {
  const a = mon('a', 'player', user);
  const others = foes.map(id => mon(id, 'opponent'));
  const queued_actions: any = { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [foes[0]] } };
  for (const f of others) queued_actions[f.id] = { pokemonId: f.id, type: 'FIGHT', moveName: 'Splash', targetIds: [f.id] };
  const res = resolveTurn([a, ...others], [a, ...others], { active_pokemon_ids: ['a', ...foes], queued_actions }, {});
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { lost: (id: string) => 300 - get(id).current_hp, a: get('a') };
};
const teraWater = { terastallized: 'water', tera_base_types: ['water'], types: ['water'] };
const custom = (name: string, extra: Record<string, any>, actions: any[] = []) => ({ name, accuracy: 100, id: name.toLowerCase().replace(/ /g, '-'), custom: true, priority: 0, flags: ['protect'],
  triggers: actions.length ? [{ event: { id: 'passive', parameters: {} }, conditions: [], actions }] : [], ...extra });

describe('Tera 60 BP floor (PS getDamage: Tera-type move under 60 BP, priority <= 0, not multi-hit)', () => {
  it('official: Terastallized Water Gun is 60 BP: 28 x 2 (Tera STAB) = 56; priority Aqua Jet stays 40 BP: 38', () => {
    expect(run(teraWater, 'Water Gun').lost('f')).toBe(56);
    expect(run(teraWater, 'Aqua Jet').lost('f')).toBe(38);
  });
  it('homebrew: a custom 40 BP move of the Tera type gets the floor too', () => {
    const Drip = custom('Drip', { type: 'water', category: 'special', power: 40 });
    expect(run({ ...teraWater, moves_details: { ...moves, Drip } }, 'Drip').lost('f')).toBe(56);
  });
});

describe('Tera Blast / Tera Starstorm turn physical when Attack beats Sp. Atk (PS terablast.onModifyMove getStat(atk, false, true))', () => {
  it('official: a Fire-Tera user with base 150 Attack: physical Fire Tera Blast, 51 x 1.5 = 76 (special would be 55)', () => {
    const tera = { terastallized: 'fire', tera_base_types: ['grass'], types: ['fire'], base_stats: { ...stats, attack: 150 } };
    expect(run(tera, 'Tera Blast').lost('f')).toBe(76);
  });
  it('official: without Terastallization it stays a special Normal move (37 x 1.5 STAB = 55 for a Normal type)', () => {
    expect(run({ base_stats: { ...stats, attack: 150 } }, 'Tera Blast').lost('f')).toBe(55);
  });
  it('homebrew: a custom move with category_by_stat', () => {
    const Shift = custom('Shift Strike', { type: 'water', category: 'special', power: 80 }, [{ id: 'category_by_stat', parameters: {} }]);
    expect(run({ types: ['water'], base_stats: { ...stats, attack: 150 }, moves_details: { ...moves, 'Shift Strike': Shift } }, 'Shift Strike').lost('f')).toBe(76); // 51 x 1.5 STAB
  });
});

describe('Stellar Tera Blast: 100 BP, then -1 Atk / -1 SpA (PS terablast.basePowerCallback, onModifyMove self boosts)', () => {
  it('official: Stellar (no STAB on a non-Normal... here 4915/4096): 46 -> 55, and the user\'s Attack and Sp. Atk drop', () => {
    const { lost, a } = run({ terastallized: 'stellar', tera_base_types: ['water'], types: ['water'] }, 'Tera Blast');
    expect(lost('f')).toBe(55);
    expect(a.stat_stages.attack).toBe(-1);
    expect(a.stat_stages['special-attack']).toBe(-1);
  });
});

describe('Tera Starstorm hits both foes as Terapagos-Stellar (PS terastarstorm.onModifyMove allAdjacentFoes)', () => {
  const stellar = { species_id: 'terapagos-stellar', terastallized: 'stellar', tera_base_types: ['normal'], types: ['normal'] };
  it('official: 120 BP Stellar spread: 54 -> 40 (0.75) -> 48 on each foe, though only one was chosen', () => {
    const { lost } = run(stellar, 'Tera Starstorm', ['f', 'g']);
    expect(lost('f')).toBe(48);
    expect(lost('g')).toBe(48);
  });
  it('homebrew: a custom move with modify_target all-opponents (19 -> 14 each)', () => {
    const Storm = custom('Star Rain', { type: 'water', category: 'special', power: 40 }, [{ id: 'modify_target', parameters: { target: 'all-opponents' } }]);
    const { lost } = run({ moves_details: { ...moves, 'Star Rain': Storm } }, 'Star Rain', ['f', 'g']);
    expect([lost('f'), lost('g')]).toEqual([14, 14]);
  });
});
