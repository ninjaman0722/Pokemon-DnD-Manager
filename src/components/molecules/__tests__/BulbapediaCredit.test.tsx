import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { BulbapediaCredit } from '../BulbapediaCredit';
import { HABITAT_META } from '../../../engine/habitats';

describe('BulbapediaCredit (DATA_SOURCES.md: required on habitat/encounter screens and in Settings > Credits)', () => {
  it('links Bulbapedia and the CC BY-NC-SA 2.5 licence from habitats.json _meta', () => {
    render(<BulbapediaCredit />);
    expect(screen.getByTestId('bulbapedia-credit')).toHaveTextContent('Habitat and encounter-location data from Bulbapedia, licensed under CC BY-NC-SA 2.5.');
    expect(screen.getByRole('link', { name: 'Bulbapedia' })).toHaveAttribute('href', 'https://bulbapedia.bulbagarden.net');
    expect(screen.getByRole('link', { name: 'CC BY-NC-SA 2.5' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-nc-sa/2.5/');
    expect(screen.getByTestId('bulbapedia-credit')).toHaveAttribute('title', HABITAT_META.attribution);
  });
});
