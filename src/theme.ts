import { createTheme } from '@mui/material/styles';
import type { ThemeMode } from './store/zustand/useThemeStore';

// Colours live only in src/index.css. The palette points MUI at those CSS variables, and
// nativeColor makes MUI derive its light/dark/contrast shades in CSS (relative colours) instead
// of parsing the values in JS, so one theme serves every preset. Only light vs dark matters here.
// MUI's own variables go on <body>, where data-theme/data-mode set the app's variables.
export const getDynamicTheme = (mode: ThemeMode) => {
  return createTheme({
    cssVariables: { nativeColor: true, rootSelector: 'body' },

    breakpoints: {
      values: {
        xs: 0,
        sm: 640,
        md: 768,
        lg: 1024,
        xl: 1280,
      },
    },

    palette: {
      mode: mode === 'light' ? 'light' : 'dark',
      primary: { main: 'var(--color-primary)' },
      secondary: { main: 'var(--color-secondary)' },
      background: {
        default: 'var(--bg-surface)',
        paper: 'var(--bg-panel)',
      },
      text: {
        primary: 'var(--text-core)',
        secondary: 'var(--text-subtle)',
      },
      divider: 'var(--border-subtle)',
      error: { main: 'var(--color-danger)' },
      success: { main: 'var(--color-success)' },
      warning: { main: 'var(--color-warning)' },
      info: { main: 'var(--color-info)' },
    },

    // Typography
    typography: {
      fontFamily: 'var(--font-display)',
      h1: { fontFamily: 'var(--font-display)', fontWeight: 900 },
      h2: { fontFamily: 'var(--font-display)', fontWeight: 800 },
      h3: { fontFamily: 'var(--font-display)', fontWeight: 700 },
      h4: { fontFamily: 'var(--font-display)', fontWeight: 700 },
      button: {
        textTransform: 'none',
        fontWeight: 700,
      },
    },

    // Component overrides
    components: {
      MuiButton: {
        defaultProps: {
          disableElevation: true,
          disableRipple: false,
        },
        styleOverrides: {
          root: {
            borderRadius: '0.75rem',
            textTransform: 'none',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
          },
        },
      },
      MuiCard: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
          },
        },
      },
      MuiPaper: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            boxShadow: 'none',
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            backgroundImage: 'none',
            boxShadow: 'none',
            backgroundColor: 'transparent',
          },
        },
      },
      MuiTextField: {
        defaultProps: {
          variant: 'outlined',
        },
      },
      MuiInputBase: {
        styleOverrides: {
          root: {
            fontFamily: 'var(--font-display)',
            color: 'var(--text-core)',
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: '0.75rem',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            transition: 'all 0.2s ease',
            '& .MuiOutlinedInput-notchedOutline': {
              border: 'none',
            },
            '&:hover': {
              borderColor: 'var(--text-subtle)',
            },
            '&.Mui-focused': {
              borderColor: 'var(--color-primary)',
              boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-primary) 20%, transparent)',
            },
          },
        },
      },
      MuiSelect: {
        styleOverrides: {
          select: {
            paddingRight: '32px !important',
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-card)',
            boxShadow: 'var(--elevation-pop)', // SYSTEM.md §1: menus are the Pop level
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            fontFamily: 'var(--font-display)',
            fontWeight: 500,
            color: 'var(--text-core)',
            '&:hover': {
              backgroundColor: 'var(--bg-raised)',
            },
            '&.Mui-selected': {
              backgroundColor: 'color-mix(in srgb, var(--color-secondary) 15%, transparent)',
              '&:hover': {
                backgroundColor: 'var(--bg-raised)',
              },
            },
          },
        },
      },
      MuiSlider: {
        styleOverrides: {
          root: {
            height: 6,
          },
          thumb: {
            width: 20,
            height: 20,
            backgroundColor: 'var(--slider-thumb-bg)',
            border: '2px solid currentColor',
            boxShadow: 'var(--shadow-slider-thumb)',
            '&:hover, &.Mui-focusVisible': {
              boxShadow: '0 0 0 8px color-mix(in srgb, var(--color-secondary) 16%, transparent)',
            },
            '&.Mui-active': {
              boxShadow: '0 0 0 12px color-mix(in srgb, var(--color-secondary) 24%, transparent)',
            },
          },
          track: {
            height: 6,
            borderRadius: 3,
          },
          rail: {
            height: 6,
            borderRadius: 3,
            opacity: 0.2,
          },
        },
      },
      MuiCheckbox: {
        styleOverrides: {
          root: {
            color: 'var(--text-subtle)',
            '&.Mui-checked': {
              color: 'var(--color-primary)',
            },
          },
        },
      },
      MuiRadio: {
        styleOverrides: {
          root: {
            color: 'var(--text-subtle)',
            '&.Mui-checked': {
              color: 'var(--color-primary)',
            },
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          switchBase: {
            color: 'var(--text-subtle)',
            '&.Mui-checked': {
              color: 'var(--color-primary)',
              '& + .MuiSwitch-track': {
                backgroundColor: 'var(--color-primary)',
                opacity: 0.5,
              },
            },
          },
          track: {
            backgroundColor: 'var(--border-subtle)',
            opacity: 0.4,
          },
        },
      },
    },
  });
};
