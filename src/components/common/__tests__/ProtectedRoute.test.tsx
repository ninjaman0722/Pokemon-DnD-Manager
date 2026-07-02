import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ProtectedRoute } from '../ProtectedRoute';

// Mock store
const mockSetRedirectPath = vi.fn();
let mockStoreState = {
  user: null as any,
  isLoading: false,
  setRedirectPath: mockSetRedirectPath
};

vi.mock('../../../store/zustand/useAuthStore', () => ({
  useAuthStore: vi.fn((selector) => selector(mockStoreState))
}));

describe('ProtectedRoute', () => {
  it('renders skeleton loader when auth state is loading', () => {
    mockStoreState = {
      user: null,
      isLoading: true,
      setRedirectPath: mockSetRedirectPath
    };

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <ProtectedRoute>
          <div>Protected Content</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    // Mui Skeleton should be rendered (indicated by DOM structures or generic placeholders)
    expect(screen.queryByText('Protected Content')).toBeNull();
  });

  it('redirects to /login and sets redirect path when user is unauthenticated', () => {
    mockStoreState = {
      user: null,
      isLoading: false,
      setRedirectPath: mockSetRedirectPath
    };

    render(
      <MemoryRouter initialEntries={['/protected?param=123']}>
        <Routes>
          <Route 
            path="/protected" 
            element={
              <ProtectedRoute>
                <div>Protected Content</div>
              </ProtectedRoute>
            } 
          />
          <Route path="/login" element={<div>Login Screen</div>} />
        </Routes>
      </MemoryRouter>
    );

    // Should call setRedirectPath with location path + search params
    expect(mockSetRedirectPath).toHaveBeenCalledWith('/protected?param=123');

    // Should navigate to /login
    expect(screen.getByText('Login Screen')).toBeDefined();
    expect(screen.queryByText('Protected Content')).toBeNull();
  });

  it('renders children normally when user is authenticated', () => {
    mockStoreState = {
      user: { uid: 'u1', email: 'test@example.com' },
      isLoading: false,
      setRedirectPath: mockSetRedirectPath
    };

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <ProtectedRoute>
          <div>Protected Content</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByText('Protected Content')).toBeDefined();
  });
});
