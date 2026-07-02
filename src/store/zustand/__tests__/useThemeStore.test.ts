import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useThemeStore } from '../useThemeStore';

describe('useThemeStore', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.removeAttribute('data-theme');
    document.body.removeAttribute('data-mode');

    // Reset Zustand store state before each test
    useThemeStore.setState({
      theme: 'nord',
      mode: 'dim',
    });
  });

  afterEach(() => {
    localStorage.clear();
    document.body.removeAttribute('data-theme');
    document.body.removeAttribute('data-mode');
  });

  it('should initialize with default values', () => {
    const state = useThemeStore.getState();
    expect(state.theme).toBe('nord');
    expect(state.mode).toBe('dim');
  });

  it('should set theme and update localStorage and document.body', () => {
    useThemeStore.getState().setTheme('volcano');

    expect(useThemeStore.getState().theme).toBe('volcano');
    expect(localStorage.getItem('theme-preset')).toBe('volcano');
    expect(document.body.getAttribute('data-theme')).toBe('volcano');
  });

  it('should set mode and update localStorage and document.body', () => {
    useThemeStore.getState().setMode('light');

    expect(useThemeStore.getState().mode).toBe('light');
    expect(localStorage.getItem('theme-mode')).toBe('light');
    expect(document.body.getAttribute('data-mode')).toBe('light');
  });

  it('should initialize theme from localStorage values', () => {
    localStorage.setItem('theme-preset', 'forest');
    localStorage.setItem('theme-mode', 'deep');

    useThemeStore.getState().initTheme();

    expect(useThemeStore.getState().theme).toBe('forest');
    expect(useThemeStore.getState().mode).toBe('deep');
    expect(document.body.getAttribute('data-theme')).toBe('forest');
    expect(document.body.getAttribute('data-mode')).toBe('deep');
  });

  it('should fallback to defaults on init if invalid values in localStorage', () => {
    localStorage.setItem('theme-preset', 'invalid-theme');
    localStorage.setItem('theme-mode', 'invalid-mode');

    useThemeStore.getState().initTheme();

    expect(useThemeStore.getState().theme).toBe('nord');
    expect(useThemeStore.getState().mode).toBe('dim');
    expect(document.body.getAttribute('data-theme')).toBe('nord');
    expect(document.body.getAttribute('data-mode')).toBe('dim');
  });
});
