// Evolution requirements and forms from PokéAPI evolution_details (OUTSIDE.md 4.1, 4.2, 4.3, 8.1). The rows below are
// PokéAPI's own (evolution-chain docs fetched 2026-10-24), trimmed to the fields that are set.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchEvolutionOptions } from '../pokeApi/evolution';
import { evaluatePath, evolutionPathsOf, sameAbilitySlot } from '../evolutionRules';

vi.mock('../../firebase/db', () => ({ getCustomList: vi.fn(async () => []) }));

const sp = (n: number) => ({ name: 'x', url: `https://pokeapi.co/api/v2/pokemon-species/${n}/` });
const row = (fields: Record<string, any>) => ({ is_default: true, ...fields });
const named = (name: string) => ({ name });

const CHAINS: Record<string, any> = {
  // vulpix -> ninetales: Fire Stone (any form in red-blue, i.e. the default form); Ice Stone for vulpix-alola -> ninetales-alola
  '/evolution-chain/15/': { chain: { species: { ...sp(37), name: 'vulpix' }, evolves_to: [{ species: { ...sp(38), name: 'ninetales' }, evolves_to: [], evolution_details: [
    row({ trigger: named('use-item'), item: named('fire-stone') }),
    row({ trigger: named('use-item'), item: named('ice-stone'), required_pokemon_form: named('vulpix-alola'), evolved_pokemon_form: named('ninetales-alola') }),
  ] }] } },
  // rockruff -> lycanroc by time of day; dusk only for rockruff-own-tempo
  '/evolution-chain/372/': { chain: { species: { ...sp(744), name: 'rockruff' }, evolves_to: [{ species: { ...sp(745), name: 'lycanroc' }, evolves_to: [], evolution_details: [
    row({ trigger: named('level-up'), min_level: 25, time_of_day: 'day', required_pokemon_form: named('rockruff'), evolved_pokemon_form: named('lycanroc-midday') }),
    row({ trigger: named('level-up'), min_level: 25, time_of_day: 'night', required_pokemon_form: named('rockruff'), evolved_pokemon_form: named('lycanroc-midnight') }),
    row({ trigger: named('level-up'), min_level: 25, time_of_day: 'dusk', required_pokemon_form: named('rockruff-own-tempo'), evolved_pokemon_form: named('lycanroc-dusk') }),
  ] }] } },
  // meowth: Persian (default form), Alolan Persian (meowth-alola), Perrserker (meowth-galar only)
  '/evolution-chain/22/': { chain: { species: { ...sp(52), name: 'meowth' }, evolves_to: [
    { species: { ...sp(53), name: 'persian' }, evolves_to: [], evolution_details: [
      row({ trigger: named('level-up'), min_level: 28 }),
      row({ trigger: named('level-up'), min_happiness: 160, required_pokemon_form: named('meowth-alola'), evolved_pokemon_form: named('persian-alola') }) ] },
    { species: { ...sp(863), name: 'perrserker' }, evolves_to: [], evolution_details: [
      row({ trigger: named('level-up'), min_level: 28, required_pokemon_form: named('meowth-galar') }) ] },
  ] } },
  // yamask -> runerigus: only a take-damage + location row (was unreachable)
  '/evolution-chain/292/': { chain: { species: { ...sp(562), name: 'yamask' }, evolves_to: [
    { species: { ...sp(563), name: 'cofagrigus' }, evolves_to: [], evolution_details: [row({ trigger: named('level-up'), min_level: 34 })] },
    { species: { ...sp(867), name: 'runerigus' }, evolves_to: [], evolution_details: [
      row({ trigger: named('take-damage'), location: named('dusty-bowl'), required_pokemon_form: named('yamask-galar'), min_damage_taken: 49 })] },
  ] } },
};
const SPECIES: Record<number, string> = { 37: '15', 744: '372', 52: '22', 562: '292' };
const NAMES: Record<number, string> = { 37: 'vulpix', 744: 'rockruff', 52: 'meowth', 562: 'yamask' };

beforeEach(() => {
  global.fetch = vi.fn(async (url: string) => {
    const u = String(url);
    const chain = Object.keys(CHAINS).find(k => u.endsWith(k));
    if (chain) return { ok: true, json: async () => CHAINS[chain] };
    const n = Number(u.match(/pokemon-species\/(\d+)/)?.[1]);
    if (n) return { ok: true, json: async () => ({ id: n, name: NAMES[n] || 'x', gender_rate: 4, has_gender_differences: false,
      evolution_chain: SPECIES[n] ? { url: `https://pokeapi.co/api/v2/evolution-chain/${SPECIES[n]}/` } : undefined }) };
    return { ok: false, status: 404 };
  }) as any;
});

const targets = async (id: string) => (await fetchEvolutionOptions(id)).map((o: any) => o.species_id).sort();

describe('evolution forms (OUTSIDE.md 4.2)', () => {
  it('Alolan Vulpix + Ice Stone -> Alolan Ninetales; a Kanto Vulpix only gets the Fire Stone path to Kanto Ninetales', async () => {
    expect(await targets('vulpix-alola')).toEqual(['ninetales-alola']);
    const kanto = await fetchEvolutionOptions('vulpix');
    expect(kanto.map((o: any) => o.species_id)).toEqual(['ninetales']);
    expect(kanto[0].conditions).toEqual([[{ type: 'trigger', value: 'use-item' }, { type: 'item', value: 'fire-stone' }]]);
    // the evolved form's own sprite (pokemon 10104 = ninetales-alola), not the species default's
    expect((await fetchEvolutionOptions('vulpix-alola'))[0].sprite_url).toMatch(/\/10104\.png$/);
  });

  it('Rockruff: Midday by day, Midnight by night (the DM sets the time); Dusk only for Own Tempo Rockruff', async () => {
    expect(await targets('rockruff')).toEqual(['lycanroc-midday', 'lycanroc-midnight']);
    expect(await targets('rockruff-own-tempo')).toEqual(['lycanroc-dusk']);
  });

  it('Kanto Meowth never gets Perrserker; Galarian Meowth only Perrserker; Alolan Meowth Alolan Persian', async () => {
    expect(await targets('meowth')).toEqual(['persian']);
    expect(await targets('meowth-galar')).toEqual(['perrserker']);
    expect(await targets('meowth-alola')).toEqual(['persian-alola']);
  });

  it('Galarian Yamask can reach Runerigus (location and damage are DM-confirmed, not dropped); Unova Yamask cannot', async () => {
    expect(await targets('yamask-galar')).toEqual(['runerigus']);
    expect(await targets('yamask')).toEqual(['cofagrigus']);
  });
});

describe('requirements the app cannot see are DM-confirmed, never "No requirements" (OUTSIDE.md 4.1)', () => {
  const ctx = { pokemon: { level: 40, nature: 'adamant' }, timeOfDay: 'day', weather: 'clear' };
  const states = (details: any[]) => evolutionPathsOf(details).map(p => evaluatePath(p, ctx).rows.map(r => `${r.text}:${r.state}`));

  it('Machoke trade, Gimmighoul coins, Annihilape Rage Fist x20, Kingambit, Pawmot steps, Ursaluna full moon', () => {
    expect(states([row({ trigger: named('trade') })])).toEqual([['Traded:dm']]);
    expect(states([row({ trigger: named('gimmighoul-coins') })])).toEqual([['The trainer has 999 Gimmighoul Coins:dm']]);
    expect(states([row({ trigger: named('use-move'), used_move: named('rage-fist'), min_move_count: 20 })]))
      .toEqual([['Uses the move below:dm', 'Used Rage Fist 20 times:dm']]);
    expect(states([row({ trigger: named('three-defeated-bisharp') })])[0][0]).toMatch(/Bisharp.*:dm$/);
    expect(states([row({ trigger: named('level-up'), min_steps: 1000 })])).toEqual([["Walked 1,000 steps (Let's Go):dm"]]);
    expect(states([row({ trigger: named('use-item'), item: named('peat-block'), time_of_day: 'full-moon' })])).toEqual([['Use Peat Block:unmet', 'Under a full moon:dm']]);
  });

  it('Toxel by nature, Tyrogue by Attack vs Defense, Wurmple 50% split for the table to roll', () => {
    const toxel = evolutionPathsOf([
      row({ trigger: named('level-up'), min_level: 30, allowed_natures: [named('adamant'), named('hardy')], evolved_pokemon_form: named('toxtricity-amped') }),
      row({ trigger: named('level-up'), min_level: 30, allowed_natures: [named('bold'), named('modest')], evolved_pokemon_form: named('toxtricity-low-key') }),
    ]).map(p => evaluatePath(p, ctx).possible);
    expect(toxel).toEqual([true, false]);
    const tyrogue = { pokemon: { level: 20, nature: 'hardy', base_stats: { attack: 35, defense: 35 } } };
    expect(evaluatePath(evolutionPathsOf([row({ trigger: named('level-up'), min_level: 20, relative_physical_stats: 0 })])[0], tyrogue).possible).toBe(true);
    expect(evaluatePath(evolutionPathsOf([row({ trigger: named('level-up'), min_level: 20, relative_physical_stats: 1 })])[0], tyrogue).possible).toBe(false);
    expect(states([row({ trigger: named('level-up'), min_level: 7, condition_expression: { percentage_chance: 50 } })])[0]).toContain('50% chance (the table rolls):dm');
  });

  it('only the current games\' rows: Leafeon by Leaf Stone, not the old mossy-rock locations', () => {
    const paths = evolutionPathsOf([{ trigger: named('level-up'), location: named('eterna-forest') }, row({ trigger: named('use-item'), item: named('leaf-stone') })]);
    expect(paths.map(p => p.conditions.map(c => c.type))).toEqual([['trigger', 'item']]);
  });
});

describe('the ability keeps its PokéAPI slot (OUTSIDE.md 8.1)', () => {
  const vaporeon = { ability_id: 'water-absorb', available_abilities: [{ name: 'water-absorb', is_hidden: false, slot: 1 }, { name: 'hydration', is_hidden: true, slot: 3 }] };
  it('an Adaptability Eevee (slot 2) becomes a Water Absorb Vaporeon, not its Hidden Ability Hydration', () => {
    const eevee: any = { ability_id: 'adaptability', available_abilities: [{ name: 'run-away', is_hidden: false, slot: 1 }, { name: 'adaptability', is_hidden: false, slot: 2 }, { name: 'anticipation', is_hidden: true, slot: 3 }] };
    expect(sameAbilitySlot(eevee, vaporeon)).toBe('water-absorb');
    expect(sameAbilitySlot({ ...eevee, ability_id: 'anticipation' }, vaporeon)).toBe('hydration');
  });
  it('records saved before slots were stored: the hidden flag and the regular abilities\' order give the slot', () => {
    const old: any = { ability_id: 'adaptability', available_abilities: [{ name: 'run-away', is_hidden: false }, { name: 'adaptability', is_hidden: false }, { name: 'anticipation', is_hidden: true }] };
    expect(sameAbilitySlot(old, vaporeon)).toBe('water-absorb');
  });
});
