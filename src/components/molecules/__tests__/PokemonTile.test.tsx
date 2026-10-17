import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { MoveRow } from '../MoveRow';
import { PokemonTile } from '../PokemonTile';

describe('MoveRow', () => {
  it('shows name, category · power · accuracy, the type pill and PP', () => {
    render(<MoveRow moveId="vine-whip" moveData={{ name: 'vine-whip', type: 'grass', category: 'physical', power: 45, accuracy: 100, pp: 25 }} currentPp={20} />);
    expect(screen.getByText('Vine Whip')).toBeDefined();
    expect(screen.getByText('Physical · 45 power · 100%')).toBeDefined();
    expect(screen.getByTestId('type-badge').textContent).toBe('Grass');
    expect(screen.getByLabelText('PP').textContent).toBe('20/25');
  });

  it('a status move has no power; a move with no accuracy never misses', () => {
    render(<MoveRow moveId="swift" moveData={{ name: 'Growl', type: 'normal', category: 'status', power: null, accuracy: null, pp: 40 }} />);
    expect(screen.getByText('Status · never misses')).toBeDefined();
    expect(screen.getByLabelText('PP').textContent).toBe('40/40');
  });

  it('an empty slot is a dashed row', () => {
    render(<MoveRow moveId={null} />);
    expect(screen.getByText('Empty move slot')).toBeDefined();
  });
});

describe('PokemonTile', () => {
  const mon = { id: 'p1', name: 'Bulbasaur', level: 5, current_hp: 0, max_hp: 20, types: ['grass', 'poison'], sprite_url: 'http://x/1.png', gender: 'Male' as const, status_conditions: [{ type: 'Burned' as const, turns_active: 0 }] };

  it('shows Lv, name, types, status, HP and marks a fainted sprite', () => {
    render(<PokemonTile pokemon={mon} selected />);
    expect(screen.getByText('Lv 5')).toBeDefined();
    expect(screen.getByText('Bulbasaur')).toBeDefined();
    expect(screen.getAllByTestId('type-badge').map(b => b.textContent)).toEqual(['Grass', 'Poison']);
    expect(screen.getByTestId('status-tag').textContent).toBe('BRN');
    expect(screen.getByText('0 / 20')).toBeDefined();
    expect(screen.getByText('FNT')).toBeDefined();
    expect(screen.getByTestId('pokemon-tile').getAttribute('aria-selected')).toBe('true');
  });
});
