// End battle in XP mode: the editable award summary, then the experience (and level-ups) are written
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

vi.mock('../../../utils/pokeApi/cache', () => ({
  fetchCached: async (url: string) => url.includes('pokemon-species') ? { growth_rate: { name: 'medium' } } : { base_experience: 112 },
  getCachedCustomPokemonList: async () => [],
}));
vi.mock('../../../utils/pokeApi/pokemon', () => ({ fetchPokemonLearnset: async () => ({ levelUp: [{ level: 11, name: 'quick-attack' }] }) }));
import { XpAwardDialog } from '../XpAwardDialog';
import { calcHp } from '../../../utils/pokemonUtils';

const mon: any = { id: 'a1', name: 'pikachu', species_id: 'pikachu', level: 10, base_stats: { hp: 35 }, max_hp: calcHp(35, 10), current_hp: 20,
  moveset: ['thunder-shock'], learned_moves: ['thunder-shock'] };
const battle = { foes: [{ id: 'w1', name: 'pikachu', species_id: 'pikachu', level: 10 }], recipients: [{ id: 'a1', name: 'pikachu', species_id: 'pikachu', level: 10, participated: true, fainted: false }] };

describe('XpAwardDialog', () => {
  it('shows the formula XP, takes a bonus, and Give XP writes experience (levelling up when a threshold is passed)', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined), onClose = vi.fn();
    render(<XpAwardDialog battle={battle} pokemon={[mon]} campaignId="c" onUpdate={onUpdate} onClose={onClose} />);
    await vi.waitFor(() => expect(screen.getByLabelText('Pikachu formula XP').textContent).toBe('225'));
    const bonus = screen.getByLabelText('Pikachu bonus XP') as HTMLInputElement;
    fireEvent.change(bonus, { target: { value: '200' } });
    fireEvent.blur(bonus);
    const give = screen.getByRole('button', { name: 'Give XP' });
    await act(async () => { fireEvent.click(give); });
    // medium: 1000 (L10) + 425 = 1425 -> level 11 (1331)
    expect(onUpdate).toHaveBeenCalledWith('a1', expect.objectContaining({ experience: 1425, growth_rate: 'medium', level: 11,
      pending_level_up: { from: 10, to: 11, moves: ['quick-attack'] } }));
    expect(onClose).toHaveBeenCalledWith(true);
  });
});
