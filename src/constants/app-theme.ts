/**
 * Design token aplikasi presensi (dipakai bersama alur praktikan & asisten).
 * Spacing tetap memakai `Spacing` dari `@/constants/theme`.
 */

export const AppColors = {
  primary: '#658EFF',
  primaryDark: '#526EDB',
  primarySoft: '#E2F1FF',
  accent: '#51A7FF',
  background: 'rgba(191, 228, 255, 0.12)',
  surface: 'rgba(255, 255, 255, 0.58)',
  modalSurface: '#FFFFFF',
  border: 'rgba(255, 255, 255, 0.82)',
  text: '#16274B',
  textMuted: '#546E95',
  textOnPrimary: '#FFFFFF',
  success: '#21856B',
  successSoft: '#DDF5EC',
  warning: '#B7791F',
  warningSoft: '#FFF2D6',
  info: '#526EDB',
  infoSoft: '#E7ECFF',
  danger: '#C23E58',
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

export const HeroGradient = 'linear-gradient(135deg, #9B72FF, #658EFF, #51A7FF)';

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
