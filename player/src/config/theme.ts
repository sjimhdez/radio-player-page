import {
  createTheme,
  type PaletteOptions,
  type SimplePaletteColorOptions,
  type Theme,
  type ThemeOptions,
} from '@mui/material/styles'
import type { StaticAnimationColorId } from 'src/types/global'

const baseThemeOptions: Omit<ThemeOptions, 'palette'> = {
  typography: {
    fontFamily: 'system-ui, Avenir, Helvetica, Arial, sans-serif',
    h1: {
      fontSize: '2.5rem',
      fontWeight: 700,
      lineHeight: 1.2,
      letterSpacing: '-0.01562em',
    },
    h2: {
      fontSize: '2rem',
      fontWeight: 600,
      lineHeight: 1.2,
      letterSpacing: '-0.00833em',
    },
    h3: {
      fontSize: '1.75rem',
      fontWeight: 600,
      lineHeight: 1.2,
      letterSpacing: '0em',
    },
    h4: {
      fontSize: '1.5rem',
      fontWeight: 600,
      lineHeight: 1.2,
      letterSpacing: '0.00735em',
    },
    h5: {
      fontSize: '1.25rem',
      fontWeight: 500,
      lineHeight: 1.2,
      letterSpacing: '0em',
    },
    h6: {
      fontSize: '1rem',
      fontWeight: 500,
      lineHeight: 1.2,
      letterSpacing: '0.0075em',
    },
    subtitle1: {
      fontSize: '1rem',
      fontWeight: 400,
      lineHeight: 1.75,
      letterSpacing: '0.00938em',
    },
    subtitle2: {
      fontSize: '0.875rem',
      fontWeight: 500,
      lineHeight: 1.57,
      letterSpacing: '0.00714em',
    },
    body1: {
      fontSize: '1rem',
      fontWeight: 400,
      lineHeight: 1.5,
      letterSpacing: '0.00938em',
    },
    body2: {
      fontSize: '0.875rem',
      fontWeight: 400,
      lineHeight: 1.43,
      letterSpacing: '0.01071em',
    },
    button: {
      fontSize: '0.875rem',
      fontWeight: 500,
      lineHeight: 1.75,
      letterSpacing: '0.02857em',
      textTransform: 'none',
    },
    caption: {
      fontSize: '0.75rem',
      fontWeight: 400,
      lineHeight: 1.66,
      letterSpacing: '0.03333em',
    },
    overline: {
      fontSize: '0.75rem',
      fontWeight: 400,
      lineHeight: 2.66,
      letterSpacing: '0.08333em',
      textTransform: 'uppercase',
    },
  },
  shape: {
    borderRadius: 0,
  },
  components: {
    // "Reduce motion": nothing animates, neither the static animation, the collapses, the
    // dialogs, the tooltips nor the loading spinner. The canvas is out of reach of
    // CSS: the PlayerPage does not draw the visualizer then (K124, ADR 0072)
    MuiCssBaseline: {
      styleOverrides: {
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': {
            animation: 'none !important',
            transition: 'none !important',
          },
        },
      },
    },
    MuiDialog: {
      defaultProps: {
        maxWidth: 'sm',
        fullWidth: true,
      },
      styleOverrides: {
        // On phones the dialog takes the whole screen, without margins or rounded corners
        paper: ({ theme }) => ({
          [theme.breakpoints.down('sm')]: {
            margin: 0,
            width: '100%',
            maxWidth: '100%',
            height: '100%',
            maxHeight: '100%',
            borderRadius: 0,
          },
        }),
      },
    },
    MuiButtonBase: {
      defaultProps: {
        disableRipple: true,
      },
      styleOverrides: {
        root: {
          textTransform: 'none',
          '&:hover': {
            boxShadow: 'none',
          },
        },
      },
    },
  },
}

const neutralPalette: PaletteOptions = {
  mode: 'dark',
  primary: {
    main: '#FFFFFF',
    contrastText: '#000000',
  },
  secondary: {
    main: '#000000',
    contrastText: '#FFFFFF',
  },
  background: {
    default: '#000000',
    paper: '#121212',
  },
  text: {
    primary: '#FFFFFF',
    secondary: '#E0E0E0',
  },
  divider: '#333333',
}

const bluePalette: PaletteOptions = {
  mode: 'dark',
  primary: {
    main: '#009ACE',
    contrastText: '#000000',
  },
  secondary: {
    main: '#000000',
    contrastText: '#009ACE',
  },
  background: {
    default: '#000000',
    paper: '#121212',
  },
  text: {
    primary: '#FFFFFF',
    secondary: '#E0E0E0',
  },
  divider: '#333333',
}

const greenPalette: PaletteOptions = {
  mode: 'dark',
  primary: {
    main: '#44D62C',
    contrastText: '#000000',
  },
  secondary: {
    main: '#000000',
    contrastText: '#44D62C',
  },
  background: {
    default: '#000000',
    paper: '#121212',
  },
  text: {
    primary: '#FFFFFF',
    secondary: '#E0E0E0',
  },
  divider: '#333333',
}

const yellowPalette: PaletteOptions = {
  mode: 'dark',
  primary: {
    main: '#FFE900',
    contrastText: '#000000',
  },
  secondary: {
    main: '#000000',
    contrastText: '#FFE900',
  },
  background: {
    default: '#000000',
    paper: '#121212',
  },
  text: {
    primary: '#FFFFFF',
    secondary: '#E0E0E0',
  },
  divider: '#333333',
}

const orangePalette: PaletteOptions = {
  mode: 'dark',
  primary: {
    main: '#FFAA4D',
    contrastText: '#000000',
  },
  secondary: {
    main: '#000000',
    contrastText: '#FFAA4D',
  },
  background: {
    default: '#000000',
    paper: '#121212',
  },
  text: {
    primary: '#FFFFFF',
    secondary: '#E0E0E0',
  },
  divider: '#333333',
}

const redPalette: PaletteOptions = {
  mode: 'dark',
  primary: {
    main: '#FF0033',
    contrastText: '#000000',
  },
  secondary: {
    main: '#000000',
    contrastText: '#FF0033',
  },
  background: {
    default: '#000000',
    paper: '#121212',
  },
  text: {
    primary: '#FFFFFF',
    secondary: '#E0E0E0',
  },
  divider: '#333333',
}

const pinkPalette: PaletteOptions = {
  mode: 'dark',
  primary: {
    main: '#FF3EB5',
    contrastText: '#000000',
  },
  secondary: {
    main: '#000000',
    contrastText: '#FF3EB5',
  },
  background: {
    default: '#000000',
    paper: '#121212',
  },
  text: {
    primary: '#FFFFFF',
    secondary: '#E0E0E0',
  },
  divider: '#333333',
}

const purplePalette: PaletteOptions = {
  mode: 'dark',
  primary: {
    main: '#EA27C2',
    contrastText: '#000000',
  },
  secondary: {
    main: '#000000',
    contrastText: '#EA27C2',
  },
  background: {
    default: '#000000',
    paper: '#121212',
  },
  text: {
    primary: '#FFFFFF',
    secondary: '#E0E0E0',
  },
  divider: '#333333',
}

const palettes: Record<string, PaletteOptions> = {
  neutral: neutralPalette,
  red: redPalette,
  green: greenPalette,
  blue: bluePalette,
  yellow: yellowPalette,
  purple: purplePalette,
  orange: orangePalette,
  pink: pinkPalette,
}

/** The primary color of a palette, as a hex */
const primaryOf = (palette: PaletteOptions) => (palette.primary as SimplePaletteColorOptions).main

/**
 * The hex of each static animation color: the primary colors of the color schemes, apart
 * from the scheme of the station; white is the neutral one (ADR 0120)
 */
export const STATIC_ANIMATION_COLORS: Record<StaticAnimationColorId, string> = {
  red: primaryOf(redPalette),
  white: primaryOf(neutralPalette),
  green: primaryOf(greenPalette),
  blue: primaryOf(bluePalette),
  yellow: primaryOf(yellowPalette),
  purple: primaryOf(purplePalette),
  orange: primaryOf(orangePalette),
  pink: primaryOf(pinkPalette),
}

/**
 * The MUI theme of a color mode (neutral, red, green, blue, yellow, purple, orange or
 * pink), always dark on a black background; neutral if the mode is unknown.
 *
 * Dialogs and popovers (menus) are portals in `body`, outside the player's root, so each
 * one carries the player's language itself (K62). Tooltips render in place, inside the
 * controls region, so that they sit in a landmark (ADR 0051).
 *
 * @param lang - Language the player shows, as BCP 47 (omitted: no `lang`)
 */
export const getTheme = (colorMode: string = 'neutral', lang?: string): Theme => {
  const selectedPalette = palettes[colorMode] || palettes.neutral

  return createTheme({
    ...baseThemeOptions,
    components: {
      ...baseThemeOptions.components,
      MuiDialog: {
        ...baseThemeOptions.components?.MuiDialog,
        defaultProps: { ...baseThemeOptions.components?.MuiDialog?.defaultProps, lang },
      },
      MuiPopover: { defaultProps: { lang } },
      MuiTooltip: { defaultProps: { slotProps: { popper: { lang, disablePortal: true } } } },
    },
    palette: selectedPalette,
  })
}

export default getTheme('neutral')
