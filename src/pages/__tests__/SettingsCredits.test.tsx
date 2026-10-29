import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import Settings from '../Settings';

vi.mock('../../store/zustand/useAuthStore', () => ({
  useAuthStore: (sel: any) => sel({ user: { uid: 'u', displayName: 'Ash', email: 'a@b.c' }, updateUsername: vi.fn(), updateEmail: vi.fn(), updatePassword: vi.fn() }),
}));

describe('Settings > Credits', () => {
  it('shows the Bulbapedia credit line DATA_SOURCES.md requires', () => {
    render(<MemoryRouter><Settings /></MemoryRouter>);
    expect(screen.getByTestId('credits')).toHaveTextContent('Habitat and encounter-location data from Bulbapedia, licensed under CC BY-NC-SA 2.5.');
  });
});
