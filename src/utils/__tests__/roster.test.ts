import { describe, it, expect } from 'vitest';
import { allowedState, banWrites, buildRoster, groupMembers, searchRoster } from '../roster';
import { banOf } from '../policy';

const lines = buildRoster([
  { id: 'hb-sparkchu', name: 'Sparkchu', types: ['electric'], pre_evolution: 'raichu' },
  { id: 'hb-sparkchu-storm', name: 'Storm Sparkchu', types: ['electric'], base_species_id: 'hb-sparkchu' },
  { id: 'hb-loner', name: 'Loner', types: ['ghost'] },
]);
const lineOf = (id: string) => lines.find(l => l.species.some(s => s.id === id))!;

describe('campaign roster lines (PokéAPI evolution chains)', () => {
  it('groups a line by stage, with forms after their species', () => {
    const ids = lineOf('pikachu').species.map(s => s.id);
    expect(lineOf('pikachu').species.filter(s => !s.form && !s.custom).map(s => s.id)).toEqual(['pichu', 'pikachu', 'raichu']);
    expect(ids.indexOf('pikachu-gmax')).toBeLessThan(ids.indexOf('raichu'));
    expect(ids).toContain('raichu-alola');
    expect(ids.indexOf('raichu-alola')).toBeGreaterThan(ids.indexOf('raichu'));
    expect(lineOf('charizard-mega-x')).toBe(lineOf('charmander'));
    expect(lineOf('charmander').label).toBe('Charmander → Charmeleon → Charizard');
  });

  it('puts homebrew in the line of its pre-evolution or base species, else its own line', () => {
    expect(lineOf('hb-sparkchu')).toBe(lineOf('pichu'));
    expect(lineOf('hb-sparkchu-storm')).toBe(lineOf('pichu'));
    expect(lineOf('hb-loner').species.map(s => s.id)).toEqual(['hb-loner']);
  });

  it('covers every official species and form once, in National Dex order', () => {
    const all = lines.flatMap(l => l.species.map(s => s.id));
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeGreaterThan(1300);
    expect(lines[0].species[0].id).toBe('bulbasaur');
  });

  it('bulk groups: generation, regional dex, type, legendaries and mythicals, battle forms', () => {
    const gen1Legends = groupMembers(lines, { kind: 'gen', gen: 1 }, { kind: 'legendary' });
    expect(gen1Legends).toEqual(expect.arrayContaining(['articuno', 'zapdos', 'moltres', 'mewtwo', 'mew']));
    expect(gen1Legends).not.toContain('lugia');
    expect(groupMembers(lines, { kind: 'dex', dex: 'paldea' })).toContain('sprigatito');
    expect(groupMembers(lines, { kind: 'dex', dex: 'paldea' })).not.toContain('bulbasaur');
    expect(groupMembers(lines, { kind: 'type', type: 'Fire' })).toContain('charizard-mega-x');
    expect(groupMembers(lines, { kind: 'type', type: 'ghost' })).toContain('hb-loner');
    const battle = groupMembers(lines, { kind: 'battle' });
    expect(battle).toEqual(expect.arrayContaining(['charizard-mega-x', 'kyogre-primal', 'charizard-gmax']));
    expect(battle).not.toContain('raichu-alola');
    expect(battle).not.toContain('charizard');
  });

  it('search finds a line by any species in it', () => {
    expect(searchRoster(lines, 'mega x').map(l => l.id)).toContain(lineOf('charizard').id);
    expect(searchRoster(lines, 'sparkchu')).toEqual([lineOf('pichu')]);
  });
});

describe('roster writes the existing bans (blacklist.pokemon.<id>)', () => {
  const blacklist = { pokemon: { mewtwo: { teamBlocked: true, wildBlocked: false } } };

  it('writes only what changes and keeps the other side', () => {
    expect(banWrites(blacklist, ['mewtwo', 'mew'], { wild: false })).toEqual({
      mewtwo: { teamBlocked: true, wildBlocked: true },
      mew: { teamBlocked: false, wildBlocked: true },
    });
    expect(banWrites(blacklist, ['mewtwo', 'mew'], { team: true })).toEqual({ mewtwo: { teamBlocked: false, wildBlocked: false } });
  });

  it('a written ban is what banOf (and so the Compendium drawer) reads', () => {
    const writes = banWrites({}, ['charizard-mega-x'], { team: false });
    const after = { pokemon: writes };
    expect(banOf(after, 'pokemon', 'charizard-mega-x')).toEqual({ teamBlocked: true, wildBlocked: false });
  });

  it('toggle state over a line: on, off or some', () => {
    expect(allowedState(blacklist, ['mewtwo', 'mew'], 'team')).toBe('some');
    expect(allowedState(blacklist, ['mewtwo'], 'team')).toBe('off');
    expect(allowedState(blacklist, ['mewtwo', 'mew'], 'wild')).toBe('on');
  });
});
