import { Platform, ViewStyle } from 'react-native';

export const colors = {
  // Light (Consumer & Admin)
  bg: '#F1F5F9',
  surface: '#FFFFFF',
  surfaceAlt: '#F8FAFC',
  surfaceMuted: '#E2E8F0',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  text: '#0F172A',
  textMuted: '#64748B',
  primary: '#0B3B66',
  primaryMid: '#155E9E',
  primaryLight: '#E0F2FE',
  accent: '#059669',
  accentBg: '#D1FAE5',
  success: '#15803D',
  successBg: '#DCFCE7',
  warning: '#B45309',
  warningBg: '#FEF3C7',
  danger: '#B91C1C',
  dangerBg: '#FEE2E2',
  info: '#0369A1',
  infoBg: '#E0F2FE',

  // Dark (Rider)
  riderBg: '#070B14',
  riderSurface: '#111827',
  riderSurfaceAlt: '#1E293B',
  riderBorder: '#283548',
  riderText: '#F8FAFC',
  riderMuted: '#94A3B8',
  riderPrimary: '#38BDF8',
  riderSuccess: '#22C55E',
  riderDanger: '#EF4444',
  riderWarning: '#F59E0B'
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999
} as const;

export const cardShadow: ViewStyle = Platform.select<ViewStyle>({
  web: {
    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06), 0 4px 14px rgba(15, 23, 42, 0.04)'
  } as ViewStyle,
  default: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2
  }
});

export const heroShadow: ViewStyle = Platform.select<ViewStyle>({
  web: {
    boxShadow: '0 8px 24px rgba(11, 59, 102, 0.22)'
  } as ViewStyle,
  default: {
    shadowColor: '#0B3B66',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 5
  }
});
