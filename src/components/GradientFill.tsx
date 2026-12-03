import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import {
  DangerGradientColors,
  PageGradientColors,
  PrimaryGradientColors,
  SuccessGradientColors,
  WarningGradientColors,
} from '@/constants/app-theme';

export type GradientVariant = 'primary' | 'success' | 'warning' | 'danger' | 'page';

const GRADIENT_CONFIG: Record<
  GradientVariant,
  {
    colors: readonly [string, string, ...string[]];
    locations?: readonly [number, number, ...number[]];
    start: { x: number; y: number };
    end: { x: number; y: number };
  }
> = {
  primary: {
    colors: PrimaryGradientColors,
    locations: [0, 0.55, 1],
    start: { x: 0, y: 0 },
    end: { x: 1, y: 1 },
  },
  success: {
    colors: SuccessGradientColors,
    start: { x: 0, y: 0 },
    end: { x: 1, y: 1 },
  },
  warning: {
    colors: WarningGradientColors,
    start: { x: 0, y: 0 },
    end: { x: 1, y: 1 },
  },
  danger: {
    colors: DangerGradientColors,
    start: { x: 0, y: 0 },
    end: { x: 1, y: 1 },
  },
  page: {
    colors: PageGradientColors,
    locations: [0, 0.5, 1],
    start: { x: 0.5, y: 0 },
    end: { x: 0.5, y: 1 },
  },
};

/** Lapisan gradasi lintas platform (iOS, Android, dan Web) menggunakan expo-linear-gradient. */
export function GradientFill({
  variant = 'primary',
  style,
}: {
  variant?: GradientVariant;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, locations, start, end } = GRADIENT_CONFIG[variant];
  return (
    <LinearGradient
      pointerEvents="none"
      colors={colors}
      locations={locations}
      start={start}
      end={end}
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}
