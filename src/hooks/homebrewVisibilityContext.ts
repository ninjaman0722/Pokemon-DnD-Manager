import { createContext } from 'react';

/**
 * The campaign's homebrew_visibility map, provided once by the Homebrew page (pages/HomebrewEngine.tsx) for every
 * editor; null outside it (an editor rendered alone shows no visibility control).
 */
export const HomebrewVisibilityContext = createContext<Record<string, string> | null>(null);
