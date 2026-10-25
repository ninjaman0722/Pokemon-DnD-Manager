import { describe, it, expect } from 'vitest';
import { restUpdates } from '../rest';

const mon = () => ({
  id: 'p1', max_hp: 40, current_hp: 10, status_conditions: ['burn'],
  moves_details: { tackle: { pp: 1, max_pp: 35 }, growl: { pp: 0 } },
}) as any;

describe('restUpdates', () => {
  it('full rest restores HP, PP and status', () => {
    const u = restUpdates(mon(), 'full');
    expect(u.current_hp).toBe(40);
    expect(u.status_conditions).toEqual([]);
    // the engine reads `pp` (OUTSIDE.md 3.4); with no known max the PP is dropped and loads full
    expect(u.moves_details).toEqual({ tackle: { pp: 35, max_pp: 35 }, growl: {} });
  });

  it('short rest heals half max HP, capped, and keeps status', () => {
    const u = restUpdates(mon(), 'short');
    expect(u.current_hp).toBe(30);
    expect('status_conditions' in u).toBe(false);
    expect(restUpdates({ ...mon(), current_hp: 35 }, 'short').current_hp).toBe(40);
  });

  it('does not mutate the Pokémon it reads from', () => {
    const p = mon();
    restUpdates(p, 'full');
    expect(p.moves_details.tackle.pp).toBe(1);
  });
});
