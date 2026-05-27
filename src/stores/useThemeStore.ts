import { create } from 'zustand';

export type ThemePreset = 'nord' | 'volcano' | 'forest' | 'lavender' | 'pokedex';
export type ThemeMode = 'light' | 'dark';

interface ThemeStore {
  theme: ThemePreset;
  mode: ThemeMode;
  setTheme: (theme: ThemePreset) => void;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
  initTheme: () => void;
}

export const useThemeStore = create<ThemeStore>((set, get) => ({
  theme: 'nord',
  mode: 'dark',

  setTheme: (theme) => {
    set({ theme });
    localStorage.setItem('theme-preset', theme);
    document.body.setAttribute('data-theme', theme);
  },

  setMode: (mode) => {
    set({ mode });
    localStorage.setItem('theme-mode', mode);
    document.body.setAttribute('data-mode', mode);
  },

  toggleMode: () => {
    const currentMode = get().mode;
    const nextMode = currentMode === 'dark' ? 'light' : 'dark';
    get().setMode(nextMode);
  },

  initTheme: () => {
    const savedTheme = localStorage.getItem('theme-preset') as ThemePreset;
    const savedMode = localStorage.getItem('theme-mode') as ThemeMode;

    const theme = (savedTheme && ['nord', 'volcano', 'forest', 'lavender', 'pokedex'].includes(savedTheme)) ? savedTheme : 'nord';
    const mode = (savedMode && ['light', 'dark'].includes(savedMode)) ? savedMode : 'dark';

    set({ theme, mode });
    document.body.setAttribute('data-theme', theme);
    document.body.setAttribute('data-mode', mode);
  }
}));
