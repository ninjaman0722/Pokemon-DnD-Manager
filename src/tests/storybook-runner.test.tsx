import { describe, it, expect } from 'vitest';
import React, { ComponentType } from 'react';
import { render } from '@testing-library/react';
import { within } from '@testing-library/react';
import { setProjectAnnotations } from '@storybook/react';
import { userEvent } from 'storybook/test';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { Provider } from 'react-redux';
import { store } from '../store/redux/store';
import { ThemeProvider, StyledEngineProvider, CssBaseline } from '@mui/material/styles';
import { getDynamicTheme } from '../theme';
import { useThemeStore } from '../store/zustand/useThemeStore';
import '../index.css';

const mswHandlers = [
  http.get('https://pokeapi.co/api/v2/move/tackle', () =>
    HttpResponse.json({
      id: 'tackle',
      name: 'Tackle',
      type: { name: 'normal' },
      damage_class: { name: 'physical' },
      power: 40,
      accuracy: 100,
      pp: 35,
      effect_entries: [{ language: { name: 'en' }, short_effect: 'Inflicts regular damage.' }],
    })
  ),
];

const server = setupServer(...mswHandlers);
server.listen();

const previewAnnotations = {
  decorators: [
    (Story) => {
      const activePreset = useThemeStore.getState().theme;
      const mode = useThemeStore.getState().mode;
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
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    backgrounds: { disable: true },
  },
};

setProjectAnnotations([previewAnnotations]);

const storyModules = Object.entries(
  import.meta.glob('../components/**/*.stories.{ts,tsx,js,jsx}')
).map(([filePath, loadModule]) => {
  const parts = filePath.split('/');
  const fileName = parts[parts.length - 1].replace(/\.stories\.(ts|tsx|js|jsx)$/, '');
  return { name: fileName, module: loadModule as () => Promise<any> };
});

describe('Storybook stories', () => {
  for (const { name, module: loadModule } of storyModules) {
    it(`loads ${name}`, async () => {
      localStorage.setItem('theme-preset', 'nord');
      localStorage.setItem('theme-mode', 'dim');
      localStorage.setItem('last_nav_type', 'trainer');
      sessionStorage.setItem('authRedirectPath', '');
      document.body.setAttribute('data-theme', 'nord');
      document.body.setAttribute('data-mode', 'dim');

      const mod = await loadModule();
      const meta = mod.default;
      const stories = Object.entries(mod).filter(([key, val]) => key !== 'default' && val && typeof val === 'object' && 'args' in val);

      for (const [storyName, story] of stories) {
        const Component = meta.component as ComponentType<any>;
        const args = { ...(meta.args || {}), ...((story as any).args || {}) };
        const RenderFn = (story as any).render || meta.render;
        const { container } = render(
          RenderFn ? React.createElement(RenderFn, args) : React.createElement(Component, args)
        );

        if ((story as any).play) {
          const canvas = within(container);
          await (story as any).play({
            canvas,
            userEvent,
            canvasElement: container,
            args,
          });
        }

        expect(container).toBeTruthy();
      }
    });
  }
});
