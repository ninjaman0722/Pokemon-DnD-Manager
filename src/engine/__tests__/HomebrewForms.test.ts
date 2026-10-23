// Forms are species rows linked to their base by base_species_id (IDS_PLAN phase 6, TARGET.md §1).
// A homebrew regional form of an official species goes through the production chain: the Pokédex doc -> the species
// list a trainer picks from -> fetchPokemonData -> buildCombatants -> resolveTurn. An official Mega keeps working.
import { describe, it, expect, vi, afterEach } from 'vitest';

const docs = vi.hoisted(() => ({ pokemon: [] as any[] }));
vi.mock('../../firebase/db', () => ({ getCustomList: vi.fn(async (_c: string, kind: string) => (kind === 'pokemon' ? docs.pokemon : [])) }));

import { fetchPokemonList, fetchPokemonData } from '../../utils/pokeApi/pokemon';
import { openCampaign, instance, officialMove, runBattle, type Campaign } from './helpers/homebrewE2E';
import { baseSpeciesIdOf, officialBaseOf, officialFormsOf } from '../officialSpecies';
import { transformationOption } from '../transformations';
import { evaluateCondition } from '../rules/conditions';
import { speciesLinkProblem } from '../../utils/speciesLinks';

const STATS = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
// What the Pokémon editor saves for a Kantonian-style regional Pikachu: its own species row, base Pikachu
const REGIONAL = { id: 'hb-kantopika', name: 'Kantonian Pikachu', base_species_id: 'pikachu', types: ['Fighting'], base_stats: STATS, abilities: ['static'] };

global.fetch = vi.fn(async (url: string) => ({ ok: true, json: async () => (String(url).includes('/pokemon?') ? { results: [{ name: 'pikachu' }, { name: 'raichu' }] } : {}) })) as any;

let open: Campaign[] = [];
afterEach(() => { open.forEach(c => c.close()); open = []; });

describe('forms are species rows with a base_species_id (IDS_PLAN phase 6)', () => {
  it('official forms come from PokéAPI: Raichu-Alola and the Megas link to their base', () => {
    expect(officialBaseOf('raichu-alola')).toBe('raichu');
    expect(officialBaseOf('charizard-mega-x')).toBe('charizard');
    expect(officialBaseOf('charizard')).toBeUndefined();
    expect(officialFormsOf('raichu')).toContain('raichu-alola');
    expect(baseSpeciesIdOf({ species_id: 'hb-x', base_species_id: 'raichu' })).toBe('raichu');
  });

  it("homebrew: a regional form of Pikachu is picked for a trainer, built by fetchPokemonData, and gets Light Ball's doubled Attack in battle (PS data/items.ts lightball: pokemon.baseSpecies.baseSpecies === 'Pikachu')", async () => {
    docs.pokemon = [REGIONAL, { ...REGIONAL, id: 'hb-plain', name: 'Plainmon', base_species_id: undefined }];
    // the trainer's species picker lists the homebrew form by id
    const list = await fetchPokemonList(2, 'forms-camp');
    expect(list).toEqual(['hb-kantopika', 'hb-plain', 'pikachu', 'raichu']);
    const picked: any = await fetchPokemonData('hb-kantopika', 50, 'forms-camp');
    expect(picked).toMatchObject({ species_id: 'hb-kantopika', base_species_id: 'pikachu', name: 'Kantonian Pikachu' });
    const plain: any = await fetchPokemonData('hb-plain', 50, 'forms-camp');
    expect(plain.base_species_id).toBeNull();

    const tackle = { tackle: officialMove('Tackle', 'normal', 'physical', 40) };
    const fight = (mon: any) => {
      const campaign = openCampaign();
      open.push(campaign);
      const a = instance('a', 't1', { species_id: mon.species_id, base_species_id: mon.base_species_id, name: mon.name, types: ['fighting'], held_item_id: 'light-ball', moveset: ['tackle'] });
      const res = runBattle(campaign, { player: [a], opponent: [instance('f', 'wild')], official: tackle, actions: { a: 'tackle' } });
      return 200 - res.hp('f')!;
    };
    // L50, base 100 (Atk 120 vs Def 120), Tackle 40, no STAB, damage roll 100: floor(22*40*120/120/50)+2 = 19;
    // Light Ball doubles Attack (240): floor(22*40*240/120/50)+2 = 37
    expect(fight(plain)).toBe(19);
    expect(fight(picked)).toBe(37);
  });

  it('official: a Mega still works (Charizard + Charizardite X + Key Stone), and include_forms counts the Mega as a Charizard', () => {
    const zard = { id: 'z', species_id: 'charizard', name: 'charizard', held_item_id: 'charizardite-x', has_key_stone: true, current_hp: 100, types: ['fire', 'flying'] };
    expect(transformationOption(zard, {})).toMatchObject({ kind: 'mega', into: expect.stringMatching(/charizard-?mega-?x/) });
    const mega = { ...zard, species_id: 'charizard-mega-x', form_base: { species_id: 'charizard' } };
    const isA = (species_id: string, c: any) => evaluateCondition({ id: 'check_species', parameters: { target: 'self', operator: 'Equal To', species_id, include_forms: true } }, c, {} as any);
    expect(isA('charizard', mega)).toBe(true);
    expect(isA('charizard', { ...mega, form_base: undefined })).toBe(true); // PokéAPI's base link alone
    expect(isA('blastoise', mega)).toBe(false);
  });

  it('the editor refuses a form link that loops (no self, no A -> B -> A)', () => {
    const rows = [{ id: 'hb-a', base_species_id: 'hb-b' }, { id: 'hb-b', base_species_id: '' }, { id: 'hb-c', base_species_id: 'raichu' }];
    expect(speciesLinkProblem('hb-a', 'hb-a', 'base_species_id', rows)).toMatch(/itself/);
    expect(speciesLinkProblem('hb-b', 'hb-a', 'base_species_id', rows)).toMatch(/loop/);
    expect(speciesLinkProblem('hb-b', 'hb-c', 'base_species_id', rows)).toBe('');
    expect(speciesLinkProblem('', 'raichu', 'base_species_id', rows)).toBe('');
  });
});
