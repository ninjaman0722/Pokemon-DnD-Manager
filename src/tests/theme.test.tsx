import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ThemeProvider } from '@mui/material/styles';
import { Button, Slider, Alert } from '@mui/material';
import { getDynamicTheme } from '../theme';

describe('MUI theme', () => {
  it.each(['light', 'dim', 'deep'] as const)('takes its colours from the index.css variables (%s)', (mode) => {
    const theme = getDynamicTheme(mode);
    expect(theme.palette.mode).toBe(mode === 'light' ? 'light' : 'dark');
    expect(theme.palette.primary.main).toBe('var(--color-primary)');
    expect(theme.palette.background.paper).toBe('var(--bg-panel)');
    expect(theme.palette.text.primary).toBe('var(--text-core)');

    render(
      <ThemeProvider theme={theme}>
        <Button variant="contained">Save</Button>
        <Slider defaultValue={30} />
        <Alert severity="success">Done</Alert>
      </ThemeProvider>
    );
    expect(screen.getByText('Save')).toBeTruthy();
  });
});
