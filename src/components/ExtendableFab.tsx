import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { AppText as Text } from '@/components/app-text';
import { AppIcon } from '@/components/AppIcon';
import { GradientFill } from '@/components/GradientFill';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';

interface ExtendableFabProps {
  open: boolean;
  onToggle: () => void;
  onManual: () => void;
  onImportCsv: () => void;
}

export function ExtendableFab({
  open,
  onToggle,
  onManual,
  onImportCsv,
}: ExtendableFabProps) {
  const progress = useSharedValue(open ? 1 : 0);

  useEffect(() => {
    progress.value = open
      ? withSpring(1, { damping: 16, stiffness: 200 })
      : withTiming(0, { duration: 160 });
  }, [open, progress]);

  const firstOptionStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateY: interpolate(progress.value, [0, 1], [16, 0]) },
      { scale: interpolate(progress.value, [0, 1], [0.9, 1]) },
    ],
  }));

  const secondOptionStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateY: interpolate(progress.value, [0, 1], [10, 0]) },
      { scale: interpolate(progress.value, [0, 1], [0.9, 1]) },
    ],
  }));

  const iconRotateStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(progress.value, [0, 1], [0, 45])}deg` }],
  }));

  return (
    <>
      {open ? <Pressable style={styles.backdrop} onPress={onToggle} /> : null}

      <View style={styles.container} pointerEvents="box-none">
        <View style={styles.optionsColumn} pointerEvents={open ? 'auto' : 'none'}>
          <Animated.View style={firstOptionStyle}>
            <Pressable
              onPress={onManual}
              accessibilityRole="button"
              accessibilityLabel="Input Manual"
              style={({ pressed }) => [styles.optionPill, pressed && styles.optionPressed]}
            >
              <View style={styles.optionIconCircle}>
                <AppIcon name="edit" size={16} color={AppColors.primary} />
              </View>
              <Text style={styles.optionText}>Input Manual</Text>
            </Pressable>
          </Animated.View>

          <Animated.View style={secondOptionStyle}>
            <Pressable
              onPress={onImportCsv}
              accessibilityRole="button"
              accessibilityLabel="Impor CSV"
              style={({ pressed }) => [styles.optionPill, pressed && styles.optionPressed]}
            >
              <View style={styles.optionIconCircle}>
                <AppIcon name="upload" size={16} color={AppColors.primary} />
              </View>
              <Text style={styles.optionText}>Impor CSV</Text>
            </Pressable>
          </Animated.View>
        </View>

        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={open ? 'Tutup menu tambah' : 'Buka menu tambah'}
          style={({ pressed }) => [styles.fabButton, pressed && styles.fabPressed]}
        >
          <GradientFill variant="primary" />
          <Animated.View style={iconRotateStyle}>
            <AppIcon name="add" size={26} color={AppColors.textOnPrimary} />
          </Animated.View>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: AppColors.overlay,
    zIndex: 10,
  },
  container: {
    position: 'absolute',
    right: Spacing.three,
    bottom: Spacing.three,
    alignItems: 'flex-end',
    gap: Spacing.two,
    zIndex: 20,
  },
  optionsColumn: {
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  optionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    backgroundColor: AppColors.modalSurface,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: AppColors.border,
    paddingVertical: Spacing.two,
    paddingLeft: Spacing.two,
    paddingRight: Spacing.three,
    ...CardShadow,
  },
  optionPressed: {
    transform: [{ scale: 0.97 }],
    opacity: 0.92,
  },
  optionIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: AppColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    fontSize: 14,
    fontWeight: '700',
    color: AppColors.text,
  },
  fabButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...CardShadow,
  },
  fabPressed: {
    transform: [{ scale: 0.95 }],
  },
});
