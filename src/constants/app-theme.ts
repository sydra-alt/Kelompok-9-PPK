/**
 * Design token aplikasi presensi (dipakai bersama alur praktikan & asisten).
 * Spacing tetap memakai `Spacing` dari `@/constants/theme`.
 */

export const AppColors = {
  primary: '#658EFF',
  primaryDark: '#526EDB',
  primarySoft: '#E2F1FF',
  accent: '#51A7FF',
  primaryGradientStart: '#9B72FF',
  primaryGradientMid: '#658EFF',
  primaryGradientEnd: '#51A7FF',
  background: 'rgba(191, 228, 255, 0.12)',
  surface: 'rgba(255, 255, 255, 0.58)',
  modalSurface: '#FFFFFF',
  border: 'rgba(255, 255, 255, 0.82)',
  text: '#16274B',
  textMuted: '#546E95',
  textOnPrimary: '#FFFFFF',
  success: '#14B8A6',
  successSoft: '#DDF5EC',
  successGradientStart: '#34D399',
  successGradientEnd: '#14B8A6',
  warning: '#F59E0B',
  warningSoft: '#FFF2D6',
  warningGradientStart: '#FBBF24',
  warningGradientEnd: '#F59E0B',
  info: '#658EFF',
  infoSoft: '#E7ECFF',
  danger: '#FF2A61',
  dangerSoft: '#FCE4E9',
  dangerGradientStart: '#FF4D7A',
  dangerGradientEnd: '#FF2A61',
  neutral: '#546E95',
  neutralSoft: '#E2F1FF',
  overlay: 'rgba(22, 39, 75, 0.45)',
} as const;

export const Radius = {
  sm: 10,
  md: 16,
  lg: 24,
  xl: 28,
  pill: 999,
} as const;

export const PrimaryGradientColors = ['#9B72FF', '#658EFF', '#51A7FF'] as const;
export const SuccessGradientColors = ['#34D399', '#14B8A6'] as const;
export const WarningGradientColors = ['#FBBF24', '#F59E0B'] as const;
export const DangerGradientColors = ['#FF4D7A', '#FF2A61'] as const;
export const PageGradientColors = ['#BFE4FF', '#E2F1FF', '#C7E5FF'] as const;

export const HeroGradient = 'linear-gradient(135deg, #9B72FF 0%, #658EFF 55%, #51A7FF 100%)';
export const PrimaryGradient = HeroGradient;
export const SuccessGradient = 'linear-gradient(135deg, #34D399 0%, #14B8A6 100%)';
export const WarningGradient = 'linear-gradient(135deg, #FBBF24 0%, #F59E0B 100%)';
export const DangerGradient = 'linear-gradient(135deg, #FF4D7A 0%, #FF2A61 100%)';

export const AppFonts = {
  extraLight: 'PlusJakartaSans_200ExtraLight',
  light: 'PlusJakartaSans_300Light',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extraBold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const CardShadow = {
  boxShadow: '0px 8px 20px rgba(57, 113, 187, 0.12)',
} as const;
