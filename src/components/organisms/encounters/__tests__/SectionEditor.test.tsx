import { render, screen, fireEvent, within, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SectionEditor } from '../SectionEditor';
import { habitatsOf } from '../../../../engine/habitats';
import { useDialogStore } from '../../../../store/zustand/useDialogStore';

const base = { id: 's1', name: 'Tall grass', habitats: [], levels: { mode: 'fixed' as const, min: 3, max: 6 }, entries: [] };
const banMew = { blacklist: { pokemon: { mew: { teamBlocked: false, wildBlocked: true } } } };

const setup = (section: any = base, campaign: any = banMew, customDocs: any[] = []) => {
  const onSave = vi.fn();
  render(<SectionEditor section={section} campaign={campaign} customDocs={customDocs} onSave={onSave} onClose={() => {}} />);
  return onSave;
};
const pool = () => screen.getByRole('list', { name: 'Section Pokémon' });
const candidates = () => screen.getByRole('list', { name: 'Candidates' });
const shownCount = () => Number(/(\d+) shown/.exec(screen.getByText(/\d+ shown/).textContent || '')?.[1]);
const save = async (onSave: ReturnType<typeof vi.fn>) => {
  fireEvent.click(screen.getByRole('button', { name: 'Save section' }));
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  return onSave.mock.calls[0][0];
};

beforeEach(() => useDialogStore.setState({ dialog: null }));

describe('SectionEditor: habitats are a filter for finding Pokémon, the pool holds only what the DM adds', () => {
  it('a new section starts with an empty pool', async () => {
    const onSave = setup();
    expect(within(pool()).queryAllByRole('listitem')).toHaveLength(0);
    expect(within(pool()).getByText(/No Pokémon yet/)).toBeInTheDocument();
    expect((await save(onSave)).entries).toEqual([]);
  });

  it('the habitat filter only changes the candidates, never the pool', async () => {
    expect(habitatsOf('pidgey')).toContain('Grassland');
    const onSave = setup();
    const all = shownCount();
    fireEvent.click(screen.getByRole('button', { name: 'Grassland' }));
    expect(shownCount()).toBeLessThan(all);
    expect(within(pool()).queryAllByRole('listitem')).toHaveLength(0);
    const saved = await save(onSave);
    expect(saved.entries).toEqual([]);
    expect(saved.habitats).toEqual(['Grassland']); // remembered for reopening
  });

  it('a candidate row shows habitats and rarity; Add puts exactly one entry in the pool', async () => {
    const onSave = setup();
    fireEvent.change(screen.getByPlaceholderText('Search by name'), { target: { value: 'pidgey' } });
    const row = within(candidates()).getByRole('button', { name: 'Add Pidgey' }).closest('[role="listitem"]') as HTMLElement;
    expect(row).toHaveTextContent('Common');
    expect(row).toHaveTextContent('Grassland');
    fireEvent.click(screen.getByRole('button', { name: 'Add Pidgey' }));
    expect(within(pool()).getAllByRole('listitem')).toHaveLength(1);
    expect(within(pool()).getByText('Pidgey')).toBeInTheDocument();
    expect(screen.getByLabelText('Pidgey chance').textContent).toBe('100%');
    expect(screen.queryByRole('button', { name: 'Add Pidgey' })).toBeNull(); // already in the pool
    expect((await save(onSave)).entries).toEqual([{ speciesId: 'pidgey' }]);
  });

  it("'Add all shown' asks first above 20, and adds straight away at 20 or fewer", async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Grassland' }));
    const n = shownCount();
    expect(n).toBeGreaterThan(20);
    fireEvent.click(screen.getByRole('button', { name: /Add all shown/ }));
    await waitFor(() => expect(useDialogStore.getState().dialog?.kind).toBe('confirm'));
    expect(useDialogStore.getState().dialog?.message).toContain(String(n));
    await act(async () => useDialogStore.getState().close(false));
    expect(within(pool()).queryAllByRole('listitem')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: /Add all shown/ }));
    await waitFor(() => expect(useDialogStore.getState().dialog?.kind).toBe('confirm'));
    await act(async () => useDialogStore.getState().close(true));
    await waitFor(() => expect(within(pool()).getAllByRole('listitem')).toHaveLength(n));
  });

  it("'Add all shown' with a few candidates needs no confirm", async () => {
    setup();
    fireEvent.change(screen.getByPlaceholderText('Search by name'), { target: { value: 'pidge' } });
    fireEvent.click(screen.getByRole('button', { name: 'Grassland' }));
    expect(shownCount()).toBeLessThanOrEqual(20);
    const n = shownCount();
    fireEvent.click(screen.getByRole('button', { name: /Add all shown/ }));
    await waitFor(() => expect(within(pool()).getAllByRole('listitem')).toHaveLength(n));
    expect(useDialogStore.getState().dialog).toBeNull();
  });

  it('the generation filter narrows the candidates', () => {
    expect(habitatsOf('starly')).toContain('Grassland');
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Grassland' }));
    const grass = shownCount();
    fireEvent.change(screen.getByLabelText('Generation'), { target: { value: '1' } });
    expect(shownCount()).toBeLessThan(grass);
    expect(within(candidates()).getByRole('button', { name: 'Add Pidgey' })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Search by name'), { target: { value: 'starly' } });
    expect(within(candidates()).queryByRole('button', { name: 'Add Starly' })).toBeNull();
    // a name search also offers matches outside the filters
    expect(within(screen.getByRole('list', { name: 'Outside these filters' })).getByRole('button', { name: 'Add Starly' })).toBeInTheDocument();
  });

  it('regional Pokédex, type and rarity filters narrow the candidates too', () => {
    setup();
    fireEvent.change(screen.getByLabelText('Regional Pokédex'), { target: { value: 'kanto' } });
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'water' } });
    fireEvent.change(screen.getByLabelText('Rarity'), { target: { value: 'common' } });
    expect(within(candidates()).getByRole('button', { name: 'Add Magikarp' })).toBeInTheDocument();
    expect(within(candidates()).queryByRole('button', { name: 'Add Pidgey' })).toBeNull();
    expect(within(candidates()).queryByRole('button', { name: 'Add Lapras' })).toBeNull(); // rare
  });

  it('Wild-banned species are candidates only with Show hidden', () => {
    setup();
    fireEvent.change(screen.getByPlaceholderText('Search by name'), { target: { value: 'mew' } });
    expect(screen.queryByRole('button', { name: 'Add Mew' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Show hidden'));
    fireEvent.click(screen.getByRole('button', { name: 'Add Mew' }));
    expect(within(pool()).getByText('Mew')).toBeInTheDocument();
  });

  it('habitat matching uses the campaign biomeOverrides', () => {
    setup(base, { biomeOverrides: { magikarp: ['Desert'] } });
    fireEvent.click(screen.getByRole('button', { name: 'Desert' }));
    fireEvent.change(screen.getByPlaceholderText('Search by name'), { target: { value: 'magikarp' } });
    expect(within(candidates()).getByRole('button', { name: 'Add Magikarp' })).toBeInTheDocument();
  });

  it('remove takes an entry out; overrides are kept on the stored entries', async () => {
    const onSave = setup({ ...base, habitats: ['Grassland'], entries: [{ speciesId: 'pidgey' }, { speciesId: 'rattata' }, { speciesId: 'caterpie' }] });
    expect(within(pool()).getAllByRole('listitem')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Rattata' }));
    fireEvent.click(screen.getByRole('button', { name: 'Overrides for Caterpie' }));
    fireEvent.change(screen.getByLabelText('Rarity for Caterpie'), { target: { value: 'rare' } });
    expect(screen.getByLabelText('Pidgey chance').textContent).toBe('83%'); // 40 / (40 + 8)
    const saved = await save(onSave);
    expect(saved.entries).toEqual([{ speciesId: 'pidgey' }, { speciesId: 'caterpie', rarity: 'rare' }]);
    expect(saved.habitats).toEqual(['Grassland']);
  });

  it('a custom weight (starting from its current weight) and an own level range are stored on the entry', async () => {
    const onSave = setup({ ...base, entries: [{ speciesId: 'pidgey' }] });
    fireEvent.click(screen.getByRole('button', { name: 'Overrides for Pidgey' }));
    fireEvent.change(screen.getByLabelText('Rarity for Pidgey'), { target: { value: 'weight' } });
    fireEvent.click(screen.getByLabelText('Own level range for Pidgey'));
    expect((await save(onSave)).entries).toEqual([{ speciesId: 'pidgey', weight: 40, levelMin: 3, levelMax: 6 }]);
  });

  it('there is no Refresh from habitats; over 100 entries shows a short d100 warning', () => {
    const entries = Array.from({ length: 101 }, (_, i) => ({ speciesId: ['pidgey', 'rattata'][i % 2] + (i > 1 ? `-x${i}` : '') }));
    setup({ ...base, entries });
    expect(screen.queryByRole('button', { name: /Refresh from habitats/ })).toBeNull();
    expect(screen.getByText(/can’t give every one its own row/)).toBeInTheDocument();
  });

  it('conditions are optional per entry: time, weather (the shared list, homebrew too) and season are stored when set', async () => {
    const onSave = vi.fn();
    render(<SectionEditor section={{ ...base, entries: [{ speciesId: 'hoothoot' }, { speciesId: 'pidgey' }] }} campaign={{}} customDocs={[]}
      weatherOptions={[{ value: 'rain', label: 'Rain' }, { value: 'hb-ashfall', label: 'Ashfall' }]} onSave={onSave} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Overrides for Hoothoot' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Time of day for Hoothoot' })).getByRole('button', { name: 'Night' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Weather for Hoothoot' })).getByRole('button', { name: 'Ashfall' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Season for Hoothoot' })).getByRole('button', { name: 'Winter' }));
    expect(within(pool()).getByText(/Night · Ashfall · Winter/)).toBeInTheDocument();
    const saved = await save(onSave);
    expect(saved.entries).toEqual([{ speciesId: 'hoothoot', conditions: { time: ['night'], weather: ['hb-ashfall'], season: ['winter'] } }, { speciesId: 'pidgey' }]);
  });

  it('a Wild-banned species in the pool (copied from a template) stays, marked Hidden in this campaign', async () => {
    const onSave = setup({ ...base, entries: [{ speciesId: 'mew', weight: 3 }, { speciesId: 'pidgey' }] });
    const mewRow = within(pool()).getAllByRole('listitem')[0];
    expect(within(mewRow).getByText('Hidden in this campaign')).toBeInTheDocument();
    expect((await save(onSave)).entries.map((e: any) => e.speciesId)).toEqual(['mew', 'pidgey']);
  });
});
