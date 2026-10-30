import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { EncounterRunner } from '../EncounterRunner';

const section = (levels: any, entries: any[]): any => ({ id: 's1', name: 'Tall grass', habitats: ['Grassland'], levels, entries });
const grass = [{ speciesId: 'rattata', weight: 20 }, { speciesId: 'pidgey', weight: 40 }, { speciesId: 'caterpie', weight: 8 }, { speciesId: 'mew', weight: 3 }];
const setup = (s: any, campaign: any = {}) => {
  const onStart = vi.fn();
  render(<EncounterRunner section={s} campaign={campaign} customDocs={[]} onStart={onStart} onClose={() => {}} />);
  return onStart;
};

describe('EncounterRunner', () => {
  it('shows the % table, most likely first, with d100 ranges that cover 01–00', () => {
    setup(section({ mode: 'fixed', min: 3, max: 6 }, grass));
    const rows = within(screen.getByRole('table', { name: 'Encounter table' })).getAllByRole('row').map(r => r.getAttribute('aria-label'));
    expect(rows).toEqual(['01–57 Pidgey 57%', '58–85 Rattata 28%', '86–96 Caterpie 11%', '97–00 Mew 4%']);
  });

  it('a typed roll finds its row; clicking a row goes to the confirm step with the fixed range and Shiny off', async () => {
    const onStart = setup(section({ mode: 'fixed', min: 3, max: 6 }, grass));
    fireEvent.click(screen.getByRole('row', { name: /^58–85 Rattata/ }));
    expect(screen.getByTestId('encounter-confirm')).toHaveTextContent('A wild Rattata');
    expect(screen.getByText(/suggested 3–6/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Shiny')).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    fireEvent.click(screen.getByRole('button', { name: /Start battle/ }));
    await waitFor(() => expect(onStart).toHaveBeenCalledWith({ speciesId: 'rattata', level: 5, shiny: false }));
  });

  it('relative levels: party level plus the offsets, the DM picks one; Shiny when ticked', async () => {
    const onStart = setup(section({ mode: 'relative', min: -5, max: -2 }, grass), { levelling_mode: 'party_level', party_level: 20 });
    expect(screen.getByText(/party level 20, offset -5 to -2/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('row', { name: /Pidgey/ }));
    expect(screen.getByText(/suggested 15–18/)).toBeInTheDocument();
    expect(['15', '16', '17', '18'].every(l => screen.getByRole('button', { name: l }))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '17' }));
    fireEvent.click(screen.getByLabelText('Shiny'));
    fireEvent.click(screen.getByRole('button', { name: /Start battle/ }));
    await waitFor(() => expect(onStart).toHaveBeenCalledWith({ speciesId: 'pidgey', level: 17, shiny: true }));
  });

  it('Pick another searches every species (Wild-banned only with Show hidden)', () => {
    render(<EncounterRunner section={section({ mode: 'fixed', min: 3, max: 6 }, grass)} campaign={{ blacklist: { pokemon: { onix: { teamBlocked: false, wildBlocked: true } } } }}
      customDocs={[]} onStart={vi.fn()} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Pick another/ }));
    fireEvent.change(screen.getByPlaceholderText('Search all Pokémon'), { target: { value: 'onix' } });
    expect(screen.queryByRole('button', { name: 'Pick Onix' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Show hidden'));
    fireEvent.click(screen.getByRole('button', { name: 'Pick Onix' }));
    expect(screen.getByTestId('encounter-confirm')).toHaveTextContent('A wild Onix');
    expect(screen.getByText(/suggested 3–6/)).toBeInTheDocument();
  });

  it('Current conditions hide entries that do not fit, recompute the %, and are remembered', () => {
    const entries = [{ speciesId: 'hoothoot', weight: 50, conditions: { time: ['night'] } }, { speciesId: 'ledyba', weight: 25, conditions: { time: ['morning', 'day'] } }, { speciesId: 'pidgey', weight: 25 }];
    const onConditionsChange = vi.fn();
    render(<EncounterRunner section={section({ mode: 'fixed', min: 3, max: 6 }, entries)} campaign={{ encounter_conditions: { time: 'night' } }} customDocs={[]}
      weatherOptions={[{ value: 'rain', label: 'Rain' }, { value: 'hb-ashfall', label: 'Ashfall' }]} onConditionsChange={onConditionsChange} onStart={vi.fn()} onClose={() => {}} />);
    const rows = () => within(screen.getByRole('table', { name: 'Encounter table' })).getAllByRole('row').map(r => r.getAttribute('aria-label'));
    expect(screen.getByLabelText('Time of day')).toHaveValue('night');
    expect(rows()).toEqual(['01–67 Hoothoot 67%', '68–00 Pidgey 33%']);
    expect(screen.getByText(/1 Pokémon hidden/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Time of day'), { target: { value: 'day' } });
    expect(rows()).toEqual(['01–50 Ledyba 50%', '51–00 Pidgey 50%']);
    expect(onConditionsChange).toHaveBeenLastCalledWith({ time: 'day' });
    expect(within(screen.getByLabelText('Weather')).getByRole('option', { name: 'Ashfall' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Time of day'), { target: { value: '' } });
    expect(rows()).toHaveLength(3);
  });

  it('the campaign\'s Wild bans apply: a banned entry (e.g. from a template) is left out of the table and counted', () => {
    setup(section({ mode: 'fixed', min: 3, max: 6 }, grass), { blacklist: { pokemon: { mew: { teamBlocked: false, wildBlocked: true } } } });
    const rows = within(screen.getByRole('table', { name: 'Encounter table' })).getAllByRole('row').map(r => r.getAttribute('aria-label'));
    expect(rows).toEqual(['01–59 Pidgey 59%', '60–88 Rattata 29%', '89–00 Caterpie 12%']);
    expect(screen.getByText(/1 Pokémon hidden in this campaign/)).toBeInTheDocument();
  });
});
