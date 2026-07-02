/* eslint-disable react-refresh/only-export-components */
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, StyledEngineProvider } from '@mui/material/styles';
import { CssBaseline } from '@mui/material';
import { Provider } from 'react-redux';
import { store } from './store/redux/store.ts';
import { getDynamicTheme } from './theme.ts';
import { useThemeStore } from './store/zustand/useThemeStore.ts';
import './index.css';
import App from './App.tsx';

const AppWrapper = () => {
  const activePreset = useThemeStore((state) => state.theme);
  const mode = useThemeStore((state) => state.mode);
  const initTheme = useThemeStore((state) => state.initTheme);

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  const dynamicMuiTheme = getDynamicTheme(mode, activePreset);

  return (
    <ThemeProvider theme={dynamicMuiTheme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <StyledEngineProvider injectFirst>
        <AppWrapper />
      </StyledEngineProvider>
    </Provider>
  </StrictMode>,
);

