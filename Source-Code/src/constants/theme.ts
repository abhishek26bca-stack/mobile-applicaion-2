export interface AppColors {
  primary: string;
  primaryDark: string;
  primarySoft: string;
  primaryBorder: string;
  onPrimary: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  border: string;
  danger: string;
  dangerSolid: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  info: string;
  infoSoft: string;
  white: string;
  shadow: string;
}

export const lightColors: AppColors = {
  primary: '#2F6B4F',
  primaryDark: '#1F4D37',
  primarySoft: '#E3F0E8',
  primaryBorder: '#BFDAC8',
  onPrimary: '#FFFFFF',
  background: '#F5F8F4',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF4EF',
  text: '#1B2A22',
  textMuted: '#5B6B61',
  border: '#D8E3DA',
  danger: '#B3261E',
  dangerSolid: '#B3261E',
  dangerSoft: '#FBEAE8',
  warning: '#8A5300',
  warningSoft: '#FFF3DC',
  info: '#1D4E89',
  infoSoft: '#E6F0FB',
  white: '#FFFFFF',
  shadow: 'rgba(27, 42, 34, 0.06)',
};

export const darkColors: AppColors = {
  primary: '#3D8B63',
  primaryDark: '#93E2B4',
  primarySoft: '#1C3527',
  primaryBorder: '#3E6B50',
  onPrimary: '#FFFFFF',
  background: '#0E1712',
  surface: '#17241C',
  surfaceAlt: '#1F3126',
  text: '#ECF4EE',
  textMuted: '#A8BCB0',
  border: '#2D4436',
  danger: '#F49C95',
  dangerSolid: '#C93B32',
  dangerSoft: '#3A1E1C',
  warning: '#F2C15E',
  warningSoft: '#3A2D12',
  info: '#8CC4FF',
  infoSoft: '#16293D',
  white: '#FFFFFF',
  shadow: 'rgba(0, 0, 0, 0.35)',
};

/**
 * Legacy static export kept for non-component helpers that still reference it.
 * Screens and components should prefer `useTheme().colors` so dark mode updates live.
 */
export const colors = lightColors;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
};

export const typography = {
  screenTitle: 26,
  sectionTitle: 18,
  cardTitle: 16,
  body: 14,
  caption: 12,
};
