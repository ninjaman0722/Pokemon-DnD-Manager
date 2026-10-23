import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../../../firebase/db', () => ({
  getCustomList: vi.fn(async (_c: string, kind: string) => kind === 'abilities'
    ? [{ id: 'hb-ab1', name: 'Fraying' }]
    : [{ id: 'hb-mv1', name: 'Zap Lash' }]),
}));
vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
  ok: true,
  json: async () => ({ results: String(url).includes('/move') ? [{ name: 'thunderbolt' }] : [{ name: 'static' }] }),
})));

import Step4Learnset from '../Step4Learnset';
import { rememberLabels } from '../../../../../utils/slug';

describe('Pokédex learnset step (IDS_PLAN): pickers store ids, show names', () => {
  it('picking a homebrew ability stores its hb- id, and the chip shows its name', async () => {
    rememberLabels([{ id: 'hb-ab1', name: 'Fraying' }]);
    const setPokemon = vi.fn();
    const pokemon = { abilities: [], learnset: { levelUp: [], machine: [], egg: [], tutor: [] } };
    render(<Step4Learnset pokemon={pokemon} setPokemon={setPokemon} campaignId="c1" />);
    const box = screen.getAllByRole('combobox')[0];
    fireEvent.focus(box);
    await waitFor(() => expect(screen.getAllByRole('option').map(o => o.textContent)).toContain('Fraying'));
    fireEvent.mouseDown(screen.getAllByRole('option').find(o => o.textContent === 'Fraying')!);
    expect(setPokemon).toHaveBeenCalledWith(expect.objectContaining({ abilities: ['hb-ab1'] }));
  });
});
