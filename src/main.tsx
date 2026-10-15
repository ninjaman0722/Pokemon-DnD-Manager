/* eslint-disable react-refresh/only-export-components */
import { StrictMode, useEffect, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, StyledEngineProvider } from '@mui/material/styles';
import { CssBaseline } from '@mui/material';
import { getDynamicTheme } from './theme.ts';
import { useThemeStore } from './store/zustand/useThemeStore.ts';
import './index.css';
import App from './App.tsx';

const AppWrapper = () => {
  const mode = useThemeStore((state) => state.mode);
  const initTheme = useThemeStore((state) => state.initTheme);

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  const dynamicMuiTheme = useMemo(() => getDynamicTheme(mode), [mode]);

  return (
    <ThemeProvider theme={dynamicMuiTheme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StyledEngineProvider enableCssLayer>
      <AppWrapper />
    </StyledEngineProvider>
  </StrictMode>,
);

