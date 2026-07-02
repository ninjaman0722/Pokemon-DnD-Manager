import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { ErrorBoundary } from '../ErrorBoundary';

// Helper component that throws an error when rendered
const BuggyComponent: React.FC = () => {
  throw new Error('Simulated render error');
};

describe('ErrorBoundary', () => {
  let originalConsoleError: typeof console.error;

  beforeAll(() => {
    // Suppress console.error logs from the simulated crash during testing
    originalConsoleError = console.error;
    console.error = vi.fn();
  });

  afterAll(() => {
    console.error = originalConsoleError;
  });

  it('renders children normally when there is no error', () => {
    render(
      <ErrorBoundary>
        <div>Test Child Content</div>
      </ErrorBoundary>
    );

    expect(screen.getByText('Test Child Content')).toBeDefined();
  });

  it('catches runtime errors and renders fallback screen', () => {
    render(
      <ErrorBoundary>
        <BuggyComponent />
      </ErrorBoundary>
    );

    // Verify fallback UI is rendered
    expect(screen.getByText('Sub-Feature Crash')).toBeDefined();
    expect(screen.getByText(/Simulated render error/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /try again/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /reload page/i })).toBeDefined();
  });

  it('renders custom fallback element when provided', () => {
    render(
      <ErrorBoundary fallback={<div>Custom Crash View</div>}>
        <BuggyComponent />
      </ErrorBoundary>
    );

    expect(screen.getByText('Custom Crash View')).toBeDefined();
    expect(screen.queryByText('Sub-Feature Crash')).toBeNull();
  });

  it('allows trying again to reset error state', () => {
    const { rerender } = render(
      <ErrorBoundary>
        <BuggyComponent />
      </ErrorBoundary>
    );

    // Crash fallback is active
    expect(screen.getByText('Sub-Feature Crash')).toBeDefined();

    // Swap the child to a safe component first, then click "Try Again" to recover
    rerender(
      <ErrorBoundary>
        <div>Recovered Content</div>
      </ErrorBoundary>
    );

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));

    expect(screen.getByText('Recovered Content')).toBeDefined();
  });
});
