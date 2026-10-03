import type { Preview } from "@storybook/react";
import React from "react";
import { initialize, mswLoader } from "msw-storybook-addon";
import { Provider } from "react-redux";
import { store } from "../src/store/redux/store";
import { ThemeProvider, StyledEngineProvider } from "@mui/material/styles";
import { CssBaseline } from "@mui/material";
import { useThemeStore } from "../src/store/zustand/useThemeStore";
import { getDynamicTheme } from "../src/theme";
import { mswHandlers } from "./msw-handlers";
// @ts-ignore - TypeScript doesn't natively understand CSS file imports
import "../src/index.css";

const isVitest = typeof process !== "undefined" && Boolean((process as any).env?.VITEST);

// Initialize MSW (browser Service Worker only, skip in Vitest/JSDOM)
if (!isVitest && typeof window !== "undefined" && typeof navigator !== "undefined" && 'serviceWorker' in navigator) {
  initialize({ onUnhandledRequest: "bypass" });
}

// 1. SAFE SETUP: Run storage and DOM attributes instantly when the file evaluates.
// This executes synchronously before React or Storybook even boot up, 
// entirely preventing the infinite loading loop.
localStorage.setItem("theme-preset", "nord");
localStorage.setItem("theme-mode", "dim");
localStorage.setItem("last_nav_type", "trainer");
sessionStorage.setItem("authRedirectPath", "");

if (typeof document !== "undefined") {
  document.body.setAttribute("data-theme", "nord");
  document.body.setAttribute("data-mode", "dim");
}

const preview: Preview = {
  loaders: isVitest ? [] : [mswLoader],
  globalTypes: {
    themePreset: {
      name: 'Theme Preset',
      description: 'Global theme color palette',
      defaultValue: 'nord',
      toolbar: {
        icon: 'paint-brush',
        items: [
          { value: 'nord', title: 'Nord (Default)' },
          { value: 'volcano', title: 'Volcano' },
          { value: 'forest', title: 'Forest' },
          { value: 'lavender', title: 'Lavender' },
          { value: 'pokedex', title: 'Pokédex' },
        ],
        dynamicTitle: true,
      },
    },
    themeMode: {
      name: 'Theme Mode',
      description: 'Global light/dark theme mode',
      defaultValue: 'dim',
      toolbar: {
        icon: 'sun',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dim', title: 'Dim' },
          { value: 'deep', title: 'Deep Midnight' },
        ],
        dynamicTitle: true,
      },
    },
  },
  parameters: {
    msw: { handlers: mswHandlers },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    backgrounds: { disable: true },
  },
  decorators: [
    (Story, context) => {
      const activePreset = (context.globals.themePreset || useThemeStore.getState().theme) as any;
      const mode = (context.globals.themeMode || useThemeStore.getState().mode) as any;

      if (typeof document !== "undefined") {
        document.body.setAttribute("data-theme", activePreset);
        document.body.setAttribute("data-mode", mode);
      }

      const muiTheme = getDynamicTheme(mode, activePreset);

      return (
        <Provider store={store}>
          <StyledEngineProvider injectFirst>
            <ThemeProvider theme={muiTheme}>
              <CssBaseline />
              <div className="bg-[var(--bg-panel)] text-[var(--text-core)] font-display p-8 rounded-xl border border-[var(--border-subtle)] w-full flex justify-center shadow-[var(--shadow-card)] my-4">
                <div className="w-full max-w-4xl">
                  <Story />
                </div>
              </div>
            </ThemeProvider>
          </StyledEngineProvider>
        </Provider>
      );
    },
  ],
};

export default preview;