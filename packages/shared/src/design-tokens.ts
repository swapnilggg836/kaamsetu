export const DESIGN_TOKENS = {
  colors: {
    primaryNavy: '#17324D',
    warmYellow: '#E4B84F',
    paleYellow: '#FFF4C7',
    background: '#F5F7FA',
    surface: '#FFFFFF',
    success: '#16834A',
    error: '#B42318',
    textPrimary: '#253041',
    textMuted: '#526173',
    border: '#D9E1EA',
  },
  typography: {
    latinFont: 'Inter',
    devanagariFont: 'Noto Sans Devanagari',
  },
  touchTarget: {
    minPx: 48,
    recommendedPx: 56,
  },
  breakpoints: {
    mobileCompactMax: 375,
    mobileMax: 767,
    tabletMax: 1023,
    desktopMin: 1024,
    wideMax: 1440,
  },
} as const;
