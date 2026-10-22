import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import Login from '../Login';

// A real zustand store, so clearRedirectPath re-renders Login the way the app's store does.
vi.mock('../../store/zustand/useAuthStore', async () => {
  const { create } = await import('zustand');
  const { z } = await import('zod');
  const useAuthStore = create<any>((set) => ({
    user: { uid: 'player1' },
    isLoading: false,
    error: null,
    redirectPath: '/join/camp123',
    clearRedirectPath: () => set({ redirectPath: null }),
    setError: () => {},
    loginWithEmail: vi.fn(),
    signUpWithEmail: vi.fn(),
    loginWithGoogle: vi.fn(),
  }));
  return { useAuthStore, LoginPayloadSchema: z.object({}), SignUpPayloadSchema: z.object({}) };
});

const Where = () => {
  const loc = useLocation();
  return <div data-testid="where">{loc.pathname}</div>;
};

describe('Login redirect', () => {
  it('sends a signed-in user back to the link they opened (an invite), not to home', async () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByTestId('where')).toHaveTextContent('/join/camp123');
  });
});
