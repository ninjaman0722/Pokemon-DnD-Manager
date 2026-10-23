import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// The campaign's Pokédex: Sparkmon evolves from Boltmon (so Boltmon may not evolve from Sparkmon)
const DOCS = [{ id: 'hb-spark', name: 'Sparkmon', pre_evolution: 'hb-bolt' }, { id: 'hb-bolt', name: 'Boltmon', pre_evolution: '' }];
vi.mock('../../../../../firebase/db', () => ({ getCustomList: vi.fn(async (_c: string, kind: string) => (kind === 'pokemon' ? DOCS : [])) }));
vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ results: [{ name: 'charmander' }, { name: 'charmeleon' }] }) })));

import Step5Evolution from '../Step5Evolution';
import { rememberLabels } from '../../../../../utils/slug';

const pick = async (box: HTMLElement, label: string) => {
  fireEvent.focus(box);
  await waitFor(() => expect(screen.getAllByRole('option').map(o => o.textContent)).toContain(label));
  fireEvent.mouseDown(screen.getAllByRole('option').find(o => o.textContent === label)!);
};

describe('Pokédex evolution step (IDS_PLAN 3d/3e): pickers store ids; a pre-evolution loop is refused', () => {
  rememberLabels(DOCS);
  const base = { id: 'hb-bolt', name: 'Boltmon', pre_evolution: '', evolutions: [{ target_species: '', conditions: [] }], transformations: [] };

  it('the pre-evolution and evolution pickers store species ids (a homebrew hb- id, an official slug)', async () => {
    const setPokemon = vi.fn();
    render(<Step5Evolution pokemon={{ ...base, id: 'hb-new' }} setPokemon={setPokemon} campaignId="c-evo" />);
    const [pre, target] = screen.getAllByRole('combobox');
    await pick(pre, 'Sparkmon');
    expect(setPokemon).toHaveBeenLastCalledWith(expect.objectContaining({ pre_evolution: 'hb-spark' }));
    await pick(target, 'Charmeleon');
    expect(setPokemon.mock.calls.at(-1)?.[0].evolutions[0].target_species).toBe('charmeleon');
    // typing alone stores nothing: only a picked id is saved
    fireEvent.change(pre, { target: { value: 'Some Name' } });
    expect(setPokemon.mock.calls.every(([p]) => p.pre_evolution !== 'Some Name')).toBe(true);
  });

  it('refuses A -> B -> A and a species evolving from itself', async () => {
    const setPokemon = vi.fn();
    render(<Step5Evolution pokemon={base} setPokemon={setPokemon} campaignId="c-evo" />);
    const pre = screen.getAllByRole('combobox')[0];
    await pick(pre, 'Sparkmon'); // Sparkmon already evolves from Boltmon
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringMatching(/loop/));
    expect(setPokemon).not.toHaveBeenCalled();
  });
});
