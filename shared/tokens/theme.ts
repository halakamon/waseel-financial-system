export const WASEEL_COLORS = {
  // Core flat Waseel dark-mode surfaces
  bg: '#0E1210',
  surface: '#161C19',
  card: '#1C2320',
  surfaceBright: '#363A38',
  border: '#33403A',
  divider: '#27302C',
  outline: '#86948B',

  // Primary emerald accent (reserved for primary CTA & active tab)
  primary: '#34B98A',
  primaryHover: '#2DA67B',
  primaryText: '#5EDCAB', // Higher-contrast emerald for text/icons on dark tints
  primaryTint: '#16352A',
  onPrimary: '#0E1210',

  // Secondary neutral pills & buttons
  secondary: '#2A3530',
  secondaryHover: '#33403A',
  onSecondary: '#F2F4F3',

  // Text hierarchy
  text: '#F2F4F3',
  textSecondary: '#9DAAA3',
  textMuted: '#78857E',

  // Semantic roles
  success: '#8FD14F',
  successTint: '#1E2A16',
  warning: '#E9B44C',
  warningTint: '#2E2514',
  error: '#F07178',
  errorTint: '#32191B',
  info: '#7DA7F0',
  infoTint: '#162235',
} as const;

export const WASEEL_TYPOGRAPHY = {
  fontFamily: 'IBM Plex Sans Arabic',
  amountLg: { fontSize: 28, fontWeight: '600', lineHeight: 36 },
  amountMd: { fontSize: 22, fontWeight: '600', lineHeight: 28 },
  titleLg: { fontSize: 20, fontWeight: '600', lineHeight: 28 },
  titleMd: { fontSize: 17, fontWeight: '600', lineHeight: 24 },
  titleSm: { fontSize: 15, fontWeight: '600', lineHeight: 22 },
  bodyMd: { fontSize: 15, fontWeight: '400', lineHeight: 22 },
  bodySm: { fontSize: 13, fontWeight: '400', lineHeight: 18 },
  labelMd: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
  caption: { fontSize: 12, fontWeight: '400', lineHeight: 16 },
} as const;

export const WASEEL_RADII = {
  sm: 4,
  default: 8,
  control: 12, // buttons, inputs, chips
  card: 16, // cards & containers
  xl: 24,
  full: 9999,
} as const;

export const WASEEL_SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  gutter: 12,
  margin: 16,
} as const;

export const WASEEL_THEME = {
  colors: WASEEL_COLORS,
  typography: WASEEL_TYPOGRAPHY,
  radii: WASEEL_RADII,
  spacing: WASEEL_SPACING,
} as const;