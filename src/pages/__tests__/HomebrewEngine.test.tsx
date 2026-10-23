import { vi } from 'vitest';

// The open tab is read from and written to the URL (?tab=)
let params = new URLSearchParams('?campaignId=camp123');
const setSearchParams = vi.fn((next: URLSearchParams) => { params = next; });
vi.mock('react-router-dom', () => ({
  useSearchParams: vi.fn(() => [params, setSearchParams]),
}));

// Each tab's editor, mocked with paths relative to this test file
vi.mock('../homebrew/Pokedex/PokedexList', () => ({ default: () => <div data-testid="pokedex">Pokédex list</div> }));
vi.mock('../homebrew/MoveEditor', () => ({ default: () => <div data-testid="moves">Move editor</div> }));
vi.mock('../homebrew/AbilityEditor', () => ({ default: () => <div data-testid="abilities">Ability editor</div> }));
vi.mock('../homebrew/ItemEditor', () => ({ default: () => <div data-testid="items">Item editor</div> }));
vi.mock('../homebrew/TypeEditor', () => ({ default: () => <div data-testid="types">Type editor</div> }));
vi.mock('../homebrew/StatusEditor', () => ({ default: () => <div data-testid="status">Status editor</div> }));
vi.mock('../homebrew/FieldEditor', () => ({ default: () => <div data-testid="field">Field editor</div> }));
vi.mock('../homebrew/TrainerSkillEditor', () => ({ default: () => <div data-testid="trainers">Trainer Skill editor</div> }));

import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import HomebrewEngine from '../HomebrewEngine';

describe('HomebrewEngine', () => {
  beforeEach(() => { params = new URLSearchParams('?campaignId=camp123'); setSearchParams.mockClear(); });

  it('shows the eight flat tabs in order and opens the Pokédex by default', () => {
    render(<HomebrewEngine />);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(
      ['Pokédex', 'Moves', 'Abilities', 'Items', 'Types', 'Status', 'Field', 'Trainers']);
    expect(screen.getByTestId('pokedex')).toBeDefined();
  });

  it('a tab click writes ?tab= and keeps the campaign id', () => {
    const { rerender } = render(<HomebrewEngine />);
    for (const [name, id] of [['Moves', 'moves'], ['Abilities', 'abilities'], ['Items', 'items'], ['Types', 'types'],
      ['Status', 'status'], ['Field', 'field'], ['Trainers', 'trainers'], ['Pokédex', 'pokedex']]) {
      fireEvent.click(screen.getByRole('tab', { name }));
      expect(params.get('tab')).toBe(id);
      expect(params.get('campaignId')).toBe('camp123');
      rerender(<HomebrewEngine />);
      expect(screen.getByTestId(id)).toBeDefined();
    }
  });

  it('opens the tab named in the URL, and falls back to the Pokédex for an unknown one', () => {
    params = new URLSearchParams('?campaignId=camp123&tab=field');
    const { unmount } = render(<HomebrewEngine />);
    expect(screen.getByTestId('field')).toBeDefined();
    unmount();
    params = new URLSearchParams('?campaignId=camp123&tab=constructor');
    render(<HomebrewEngine />);
    expect(screen.getByTestId('pokedex')).toBeDefined();
  });
});
