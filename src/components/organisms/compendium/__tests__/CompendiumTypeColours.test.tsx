import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CompendiumPokemonTab } from '../CompendiumPokemonTab';
import { CompendiumMovesTab } from '../CompendiumMovesTab';
import { CompendiumTypesTab } from '../CompendiumTypesTab';
import { TypeEffectiveness } from '../../../../engine/TypeDictionary';

describe('Compendium type colours', () => {
  it('colours Pokémon type badges from lowercase API types', () => {
    render(
      <CompendiumPokemonTab
        filteredPokemon={[{ id: 4, name: 'Charmander', slug: 'charmander', sprite: 'x.png', isCustom: false, types: ['fire'], teamBlocked: false, wildBlocked: false }]}
        isDM={false}
        handleSelectEntity={vi.fn()}
        handleToggleBlacklist={vi.fn()}
      />
    );
    // TypeBadge: Title case label, fill from the type variable (text colour is computed in CSS).
    expect(screen.getByText('Fire').style.getPropertyValue('--type-c')).toBe('var(--color-type-fire)');
  });

  it('colours move type badges', () => {
    render(
      <CompendiumMovesTab
        filteredMoves={[{ name: 'Surf', slug: 'surf', isCustom: false, type: 'water', teamBlocked: false, wildBlocked: false }]}
        isDM={false}
        handleSelectEntity={vi.fn()}
        handleToggleBlacklist={vi.fn()}
      />
    );
    expect(screen.getByText('Water').style.getPropertyValue('--type-c')).toBe('var(--color-type-water)');
  });

  it('uses --color-type-ice for Ice in the matchup chart', () => {
    render(<CompendiumTypesTab selectedAttackType="Fire" />);
    // Fire is super effective on Ice; the chip's background must be a real variable.
    const iceChips = screen.getAllByText('Ice');
    expect(iceChips.some(el => el.getAttribute('style')?.includes('var(--color-type-ice)'))).toBe(true);
    expect(document.body.innerHTML).not.toContain('var(--type-ice)');
  });

  it('builds the offensive chart from the engine type chart, including custom types', () => {
    TypeEffectiveness['shadow'] = { weak_to: ['fire'], resistant_to: [], immune_to: [] };
    try {
      render(<CompendiumTypesTab selectedAttackType="Fire" />);
      const superEffective = screen.getByText('Super Effective (2x Damage)').parentElement!;
      const names = Array.from(superEffective.querySelectorAll('.flex-wrap > span')).map(el => el.textContent);
      expect(names).toEqual(['Grass', 'Ice', 'Bug', 'Steel', 'Shadow']);
      fireEvent.change(screen.getByRole('combobox', { name: 'Primary type' }), { target: { value: 'Shadow' } });
      expect(screen.getByText(/Defending as Shadow/)).toBeTruthy();
    } finally {
      delete TypeEffectiveness['shadow'];
    }
  });
});
