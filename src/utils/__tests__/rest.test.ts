import { describe, it, expect } from 'vitest';
import { restSummary, restTargets, restUpdates } from '../rest';

const mon = (extra: Record<string, any> = {}) => ({
  id: 'p1', max_hp: 40, current_hp: 10, status_conditions: ['burn'], stat_stages: { attack: 2 },
  moves_details: { tackle: { pp: 1, max_pp: 35 }, growl: { pp: 0 } }, ...extra,
}) as any;

// TARGET Decision 16: Quick rest = HP; Rest = HP + status; Full rest = HP + status + PP; fainted revive on Rest/Full only
describe('restUpdates', () => {
  it('full rest restores HP, PP and status', () => {
    const u = restUpdates(mon(), 'full');
    expect(u.current_hp).toBe(40);
    expect(u.status_conditions).toEqual([]);
    // the engine reads `pp` (OUTSIDE.md 3.4); with no known max the PP is dropped and loads full
    expect(u.moves_details).toEqual({ tackle: { pp: 35, max_pp: 35 }, growl: {} });
  });

  it('rest restores HP and status, not PP', () => {
    const u = restUpdates(mon(), 'rest');
    expect(u.current_hp).toBe(40);
    expect(u.status_conditions).toEqual([]);
    expect('moves_details' in u).toBe(false);
  });

  it('quick rest restores HP only', () => {
    const u = restUpdates(mon(), 'quick');
    expect(u.current_hp).toBe(40);
    expect('status_conditions' in u).toBe(false);
    expect('moves_details' in u).toBe(false);
  });

  it('a fainted Pokémon stays fainted on a quick rest and is revived to full on rest and full rest', () => {
    expect(restUpdates(mon({ current_hp: 0 }), 'quick').current_hp).toBe(0);
    expect(restUpdates(mon({ current_hp: 0 }), 'rest').current_hp).toBe(40);
    expect(restUpdates(mon({ current_hp: 0 }), 'full').current_hp).toBe(40);
  });

  it('every rest clears stat stages', () => {
    for (const k of ['quick', 'rest', 'full'] as const) expect(restUpdates(mon(), k).stat_stages.attack).toBe(0);
  });

  it('does not mutate the Pokémon it reads from', () => {
    const p = mon();
    restUpdates(p, 'full');
    expect(p.moves_details.tackle.pp).toBe(1);
  });
});

describe('restTargets', () => {
  const trainers = [
    { id: 'ash', name: 'Ash', role: 'Player', categoryId: 'default' },
    { id: 'misty', name: 'Misty', role: 'Trainer', categoryId: 'x', user_id: 'uid' },
    { id: 'brock', name: 'Brock', role: 'Gym Leader', categoryId: 'gyms' },
  ] as any[];
  const pokemon = [mon({ id: 'a', owner_id: 'ash' }), mon({ id: 'm', owner_id: 'misty' }), mon({ id: 'b', owner_id: 'brock' }), mon({ id: 'w', owner_id: 'wild' })];

  it("'whole party' is every player trainer in the campaign, never NPCs", () => {
    const t = restTargets(trainers, pokemon, 'party');
    expect(t.trainers.map(x => x.id)).toEqual(['ash', 'misty']);
    expect(t.pokemon.map(x => x.id)).toEqual(['a', 'm']);
  });

  it('chosen trainers can be anyone, NPCs included', () => {
    expect(restTargets(trainers, pokemon, 'chosen', ['brock']).pokemon.map(x => x.id)).toEqual(['b']);
    expect(restTargets(trainers, pokemon, 'chosen', []).pokemon).toEqual([]);
  });

  it('summarises the rest for the confirm', () => {
    expect(restSummary('full', 4, 18)).toBe('Full rest for 4 trainers: 18 Pokémon');
    expect(restSummary('quick', 1, 1)).toBe('Quick rest for 1 trainer: 1 Pokémon');
  });
});
