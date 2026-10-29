import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SectionEditor } from '../SectionEditor';
import { habitatsOf } from '../../../../engine/habitats';
import { habitatPool } from '../../../../utils/encounters';

const base = { id: 's1', name: 'Tall grass', habitats: [], levels: { mode: 'fixed' as const, min: 3, max: 6 }, entries: [] };
const banMew = { blacklist: { pokemon: { mew: { teamBlocked: false, wildBlocked: true } } } };

const setup = (section: any = base, campaign: any = banMew, customDocs: any[] = []) => {
  const onSave = vi.fn();
  render(<SectionEditor section={section} campaign={campaign} customDocs={customDocs} onSave={onSave} onClose={() => {}} />);
  return onSave;
};
const list = () => screen.getByRole('list', { name: 'Section Pokémon' });

describe('SectionEditor', () => {
  it('picking habitats fills the list with every Wild-allowed species there, homebrew included, with rarity and %', () => {
    expect(habitatsOf('pidgey')).toContain('Grassland');
    setup(base, banMew, [{ id: 'hb-sprout', name: 'Sprout', types: ['grass'] }]);
    fireEvent.click(screen.getByRole('button', { name: 'Grassland' }));
    fireEvent.click(screen.getByRole('button', { name: 'Forest' }));
    const pool = habitatPool(['Grassland', 'Forest'], banMew, [{ id: 'hb-sprout', types: ['grass'] }]);
    expect(screen.getByText(`${pool.length} of ${pool.length} ticked`)).toBeInTheDocument();
    expect(within(list()).getByText('Pidgey')).toBeInTheDocument();
    expect(within(list()).getAllByText('Common').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Pidgey chance').textContent).toMatch(/^(\d+(\.\d)?|<0\.1)%$/);
    expect(pool).toContain('hb-sprout');
  });

  it('untick, add one from outside (Show hidden for Wild-banned), override a rarity; save stores exactly the result', async () => {
    const onSave = setup({ ...base, habitats: ['Grassland'], entries: [{ speciesId: 'pidgey' }, { speciesId: 'rattata' }, { speciesId: 'caterpie' }] });
    fireEvent.click(screen.getByLabelText('Include Rattata'));
    expect(screen.getByLabelText('Rattata chance').textContent).toBe('–');

    fireEvent.change(screen.getByPlaceholderText('Search all Pokémon'), { target: { value: 'mew' } });
    expect(screen.queryByRole('button', { name: 'Add Mew' })).toBeNull(); // Wild-banned: hidden
    fireEvent.click(screen.getByLabelText('Show hidden'));
    fireEvent.click(screen.getByRole('button', { name: 'Add Mew' }));
    expect(within(list()).getByText('Mew')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Overrides for Caterpie' }));
    fireEvent.change(screen.getByLabelText('Rarity for Caterpie'), { target: { value: 'rare' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save section' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const saved = onSave.mock.calls[0][0];
    expect(saved.entries).toEqual([{ speciesId: 'mew', outside: true }, { speciesId: 'pidgey' }, { speciesId: 'caterpie', rarity: 'rare' }]);
    expect(saved.habitats).toEqual(['Grassland']);
  });

  it('a stored section keeps its entries until Refresh from habitats re-pulls the list (overrides and outside picks kept)', () => {
    setup({ ...base, habitats: ['Grassland'], entries: [{ speciesId: 'pidgey', weight: 5 }, { speciesId: 'magikarp', outside: true }] });
    expect(screen.getByText('2 of 2 ticked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Refresh from habitats/ }));
    const n = habitatPool(['Grassland'], banMew).length;
    expect(screen.getByText(`${n + 1} of ${n + 1} ticked`)).toBeInTheDocument();
    expect(within(list()).getByText(/Weight 5/)).toBeInTheDocument();
    expect(within(list()).getByText('Magikarp')).toBeInTheDocument();
  });

  it('long lists: filter, Untick all / Tick all shown, and an outside pick appears at the top', () => {
    setup({ ...base, entries: [{ speciesId: 'pidgey' }, { speciesId: 'rattata' }, { speciesId: 'pidgeotto' }] });
    fireEvent.click(screen.getByRole('button', { name: 'Untick all' }));
    expect(screen.getByText('0 of 3 ticked')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Filter this list'), { target: { value: 'pidge' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tick all shown' }));
    expect(screen.getByText('2 of 3 ticked')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Filter this list'), { target: { value: '' } });
    fireEvent.change(screen.getByPlaceholderText('Search all Pokémon'), { target: { value: 'onix' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Onix' }));
    expect(within(list()).getAllByRole('listitem')[0]).toHaveTextContent('Onix');
    expect(screen.getByLabelText('Pidgey chance').textContent).toBe('45%'); // 40 / (40 + 40 + Onix's rare 8)
  });

  it('a custom weight (starting from its current weight) and an own level range are stored on the entry', async () => {
    const onSave = setup({ ...base, entries: [{ speciesId: 'pidgey' }] });
    fireEvent.click(screen.getByRole('button', { name: 'Overrides for Pidgey' }));
    fireEvent.change(screen.getByLabelText('Rarity for Pidgey'), { target: { value: 'weight' } });
    fireEvent.click(screen.getByLabelText('Own level range for Pidgey'));
    fireEvent.click(screen.getByRole('button', { name: 'Save section' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].entries).toEqual([{ speciesId: 'pidgey', weight: 40, levelMin: 3, levelMax: 6 }]);
  });
});
