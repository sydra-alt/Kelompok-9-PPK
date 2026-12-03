import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { AppColors, Radius, SuccessGradient } from '@/constants/app-theme';

interface CheckCircleBadgeProps {
  size?: number;
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
}

/** Ikon checklist putih di dalam lingkaran bergradasi hijau standar aplikasi. */
export function CheckCircleBadge({
  size = 24,
  iconSize,
  style,
}: CheckCircleBadgeProps) {
  const resolvedIconSize = iconSize ?? Math.max(12, Math.round(size * 0.56));
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: Radius.pill,
        },
        style,
      ]}>
      <AppIcon name="check" size={resolvedIconSize} color={AppColors.textOnPrimary} />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.success,
    experimental_backgroundImage: SuccessGradient,
  },
});
