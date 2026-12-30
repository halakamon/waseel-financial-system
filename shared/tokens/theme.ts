export const WASEEL_COLORS = {
  // Light palette from docs/DESIGN.md. Keep in step with web/src/app/globals.css
  bg: '#FAFAFA',
  surface: '#F6F7F9',
  card: '#FFFFFF',
  surfaceBright: '#F3F4F6',
  border: '#E5E7EB',
  divider: '#F0F1F3',
  outline: '#9CA3AF',

  // Primary orange accent (reserved for primary CTA & active tab)
  primary: '#FF6B1A',
  primaryHover: '#E85A0A',
  primaryText: '#A43E00', // Darker orange for text/icons on white and light tints
  primaryTint: '#FFF0E8',
  onPrimary: '#FFFFFF',

  // Secondary neutral pills & buttons
  secondary: '#FFFFFF',
  secondaryHover: '#F3F4F6',
  onSecondary: '#111827',

  // Text hierarchy
  text: '#111827',
  textSecondary: '#6B7280',
  textMuted: '#6B7280',

  // Semantic roles
  success: '#047857',
  successTint: '#ECFDF5',
  warning: '#B45309',
  warningTint: '#FFFBEB',
  error: '#DC2626',
  errorTint: '#FEF2F2',
  info: '#006493',
  infoTint: '#EBF7FF',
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