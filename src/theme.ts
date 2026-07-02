import { createTheme } from '@mui/material/styles';

export type ThemePreset = 'nord' | 'volcano' | 'forest' | 'lavender' | 'pokedex';
export type ThemeMode = 'light' | 'dim' | 'deep';

interface PaletteColors {
  primary: string;
  secondary: string;
  backgroundDefault: string;
  backgroundPaper: string;
  textPrimary: string;
  textSecondary: string;
  divider: string;
}

const themeColorMap: Record<ThemePreset, Record<ThemeMode, PaletteColors>> = {
  nord: {
    light: {
      primary: 'hsl(213, 32%, 52%)',
      secondary: 'hsl(311, 30%, 46%)',
      backgroundDefault: 'hsl(220, 15%, 97%)',
      backgroundPaper: '#ffffff',
      textPrimary: '#2e3440',
      textSecondary: '#4c566a',
      divider: 'hsl(220, 10%, 88%)',
    },
    dim: { // Original Nord Dark
      primary: 'hsl(193, 43%, 67%)',
      secondary: 'hsl(311, 20%, 63%)',
      backgroundDefault: 'hsl(220, 16%, 22%)',
      backgroundPaper: 'hsl(220, 16%, 28%)',
      textPrimary: '#eceff4',
      textSecondary: '#d8dee9',
      divider: 'hsl(220, 17%, 35%)',
    },
    deep: { // New Midnight Nord
      primary: 'hsl(193, 43%, 67%)',
      secondary: 'hsl(311, 20%, 63%)',
      backgroundDefault: 'hsl(220, 16%, 8%)',
      backgroundPaper: 'hsl(220, 16%, 13%)',
      textPrimary: '#eceff4',
      textSecondary: '#8fbcbb',
      divider: 'hsl(220, 17%, 24%)',
    }
  },
  volcano: {
    light: {
      primary: 'hsl(15, 85%, 45%)',
      secondary: 'hsl(38, 90%, 45%)',
      backgroundDefault: 'hsl(15, 25%, 97%)',
      backgroundPaper: '#ffffff',
      textPrimary: 'hsl(15, 25%, 15%)',
      textSecondary: 'hsl(15, 20%, 35%)',
      divider: 'hsl(15, 15%, 88%)',
    },
    dim: { // New Soft Volcano
      primary: 'hsl(20, 90%, 58%)',
      secondary: 'hsl(45, 95%, 55%)',
      backgroundDefault: 'hsl(15, 12%, 22%)',
      backgroundPaper: 'hsl(15, 12%, 28%)',
      textPrimary: 'hsl(15, 15%, 95%)',
      textSecondary: 'hsl(15, 10%, 75%)',
      divider: 'hsl(15, 12%, 35%)',
    },
    deep: { // Original Volcano Dark
      primary: 'hsl(20, 90%, 58%)',
      secondary: 'hsl(45, 95%, 55%)',
      backgroundDefault: 'hsl(15, 10%, 8%)',
      backgroundPaper: 'hsl(15, 12%, 14%)',
      textPrimary: 'hsl(15, 15%, 95%)',
      textSecondary: 'hsl(15, 10%, 75%)',
      divider: 'hsl(15, 12%, 24%)',
    }
  },
  forest: {
    light: {
      primary: 'hsl(150, 70%, 36%)',
      secondary: 'hsl(35, 80%, 44%)',
      backgroundDefault: 'hsl(140, 20%, 97%)',
      backgroundPaper: '#ffffff',
      textPrimary: 'hsl(140, 30%, 15%)',
      textSecondary: 'hsl(140, 20%, 35%)',
      divider: 'hsl(140, 12%, 87%)',
    },
    dim: { // New Soft Forest
      primary: 'hsl(150, 75%, 52%)',
      secondary: 'hsl(40, 90%, 54%)',
      backgroundDefault: 'hsl(140, 18%, 22%)',
      backgroundPaper: 'hsl(140, 18%, 28%)',
      textPrimary: 'hsl(140, 15%, 94%)',
      textSecondary: 'hsl(140, 10%, 75%)',
      divider: 'hsl(140, 18%, 35%)',
    },
    deep: { // Original Forest Dark
      primary: 'hsl(150, 75%, 52%)',
      secondary: 'hsl(40, 90%, 54%)',
      backgroundDefault: 'hsl(140, 18%, 8%)',
      backgroundPaper: 'hsl(140, 18%, 13%)',
      textPrimary: 'hsl(140, 15%, 94%)',
      textSecondary: 'hsl(140, 10%, 75%)',
      divider: 'hsl(140, 18%, 23%)',
    }
  },
  lavender: {
    light: {
      primary: 'hsl(265, 75%, 48%)',
      secondary: 'hsl(175, 75%, 38%)',
      backgroundDefault: 'hsl(260, 25%, 98%)',
      backgroundPaper: '#ffffff',
      textPrimary: 'hsl(260, 30%, 15%)',
      textSecondary: 'hsl(260, 20%, 38%)',
      divider: 'hsl(260, 12%, 88%)',
    },
    dim: { // New Soft Lavender
      primary: 'hsl(265, 80%, 66%)',
      secondary: 'hsl(175, 85%, 56%)',
      backgroundDefault: 'hsl(260, 25%, 22%)',
      backgroundPaper: 'hsl(260, 25%, 28%)',
      textPrimary: 'hsl(260, 20%, 95%)',
      textSecondary: 'hsl(260, 15%, 75%)',
      divider: 'hsl(260, 25%, 35%)',
    },
    deep: { // Original Lavender Dark
      primary: 'hsl(265, 80%, 66%)',
      secondary: 'hsl(175, 85%, 56%)',
      backgroundDefault: 'hsl(260, 25%, 8%)',
      backgroundPaper: 'hsl(260, 25%, 13%)',
      textPrimary: 'hsl(260, 20%, 95%)',
      textSecondary: 'hsl(260, 15%, 75%)',
      divider: 'hsl(260, 20%, 25%)',
    }
  },
  pokedex: {
    light: {
      primary: 'hsl(354, 80%, 50%)',
      secondary: 'hsl(45, 95%, 42%)',
      backgroundDefault: 'hsl(220, 14%, 96%)',
      backgroundPaper: '#ffffff',
      textPrimary: '#111827',
      textSecondary: '#4b5563',
      divider: '#d1d5db',
    },
    dim: { // New Soft Pokedex
      primary: 'hsl(354, 85%, 54%)',
      secondary: 'hsl(52, 95%, 52%)',
      backgroundDefault: 'hsl(0, 15%, 22%)',
      backgroundPaper: 'hsl(0, 15%, 28%)',
      textPrimary: 'hsl(0, 10%, 95%)',
      textSecondary: 'hsl(0, 10%, 75%)',
      divider: 'hsl(0, 15%, 35%)',
    },
    deep: { // Original Pokedex Dark
      primary: 'hsl(354, 85%, 54%)',
      secondary: 'hsl(52, 95%, 52%)',
      backgroundDefault: 'hsl(0, 15%, 9%)',
      backgroundPaper: 'hsl(0, 15%, 15%)',
      textPrimary: 'hsl(0, 10%, 95%)',
      textSecondary: 'hsl(0, 10%, 75%)',
      divider: 'hsl(0, 15%, 26%)',
    }
  }
};

export const getDynamicTheme = (mode: ThemeMode, preset: ThemePreset) => {
  const colors = themeColorMap[preset]?.[mode] || themeColorMap.nord[mode];
  const muiMode = mode === 'light' ? 'light' : 'dark';

  return createTheme({
    // 1. Breakpoints (Keep this right at the top)
    breakpoints: {
      values: {
        xs: 0,
        sm: 640,
        md: 768,
        lg: 1024,
        xl: 1280,
      },
    },

    // 2. Dynamic Palette mapping (Paste the new block here)
    palette: {
      mode: muiMode,
      primary: { main: colors.primary },
      secondary: { main: colors.secondary },
      background: {
        default: colors.backgroundDefault,
        paper: colors.backgroundPaper,
      },
      text: {
        primary: colors.textPrimary,
        secondary: colors.textSecondary,
      },
      divider: colors.divider,
      error: {
        main: muiMode === 'dark' ? 'hsl(0, 85%, 60%)' : 'hsl(0, 75%, 45%)',
      },
      success: {
        main: muiMode === 'dark' ? 'hsl(140, 75%, 55%)' : 'hsl(140, 70%, 40%)',
      },
      warning: {
        main: muiMode === 'dark' ? 'hsl(60, 80%, 55%)' : 'hsl(60, 75%, 45%)',
      },
    },

    // 3. Typography System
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

    // 4. Overrides and Custom Styling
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
            borderRadius: '0.75rem',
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
            backgroundColor: '#fff',
            border: '2px solid currentColor',
            boxShadow: '0 0 10px rgba(0,0,0,0.5)',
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

// Backwards compatibility export just in case
export const theme = getDynamicTheme('dim', 'nord');
