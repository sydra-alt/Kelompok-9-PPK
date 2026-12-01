import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { AppText as Text } from '@/components/app-text';
import { AppColors, Radius } from '@/constants/app-theme';
import { AppIcon, type AppIconName } from '@/components/AppIcon';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface AppButtonProps {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  icon?: AppIconName;
}

/** Tombol standar aplikasi. */
export function AppButton({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  style,
  testID,
  icon,
}: AppButtonProps) {
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const resolvedIcon = icon ?? getActionIcon(title);

  return (
    <AnimatedPressable
      testID={testID}
      onPress={onPress}
      onPressIn={() => {
        if (!disabled) scale.set(withSpring(0.97, { damping: 16, stiffness: 300 }));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, { damping: 14, stiffness: 260 }));
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={[
        styles.base,
        variantStyles[variant],
        disabled && styles.disabled,
        pressStyle,
        style,
      ]}>
      {(variant === 'primary' || variant === 'danger') && !disabled ? (
        <View
          pointerEvents="none"
          style={[styles.gradientBackground, variant === 'danger' && styles.dangerGradientBackground]}
        />
      ) : null}
      <View style={styles.content}>
        {resolvedIcon ? (
          <AppIcon
            name={resolvedIcon}
            size={18}
            color={disabled
              ? AppColors.textMuted
              : variant === 'primary' || variant === 'danger'
                ? AppColors.textOnPrimary
                : variant === 'secondary'
                  ? AppColors.primary
                  : AppColors.text}
          />
        ) : null}
        <Text style={[styles.text, textStyles[variant], disabled && styles.disabledText]}>{title}</Text>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    paddingHorizontal: 20,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  gradientBackground: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: Radius.pill,
    experimental_backgroundImage: 'linear-gradient(135deg, #9B72FF 0%, #658EFF 55%, #51A7FF 100%)',
  },
  dangerGradientBackground: {
    experimental_backgroundImage: `linear-gradient(135deg, ${AppColors.dangerGradientStart} 0%, ${AppColors.dangerGradientEnd} 100%)`,
  },
  disabled: {
    backgroundColor: AppColors.neutralSoft,
    borderColor: AppColors.neutralSoft,
  },
  text: {
    fontSize: 15,
    fontWeight: '700',
  },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  disabledText: {
    color: AppColors.textMuted,
  },
});

const variantStyles = StyleSheet.create({
  primary: { backgroundColor: 'transparent' },
  secondary: { backgroundColor: AppColors.primarySoft },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: AppColors.border },
  danger: { backgroundColor: 'transparent' },
});

const textStyles = StyleSheet.create({
  primary: { color: AppColors.textOnPrimary },
  secondary: { color: AppColors.primary },
  ghost: { color: AppColors.text },
  danger: { color: AppColors.textOnPrimary },
});

function getActionIcon(title: string): AppIconName | undefined {
  const normalizedTitle = title.toLocaleLowerCase('id');
  if (/keluar|logout/.test(normalizedTitle)) return 'logout';
  if (/masuk|login/.test(normalizedTitle)) return 'login';
  if (/presensi|hadir/.test(normalizedTitle)) return 'checklist';
  if (/bayar|tagihan/.test(normalizedTitle)) return 'receipt';
  if (/scan|pindai|qr/.test(normalizedTitle)) return 'qr';
  if (/pengaturan/.test(normalizedTitle)) return 'settings';
  if (/izin/.test(normalizedTitle)) return 'permission';
  if (/hapus|delete/.test(normalizedTitle)) return 'delete';
  if (/tambah|buat|add|daftar|registrasi/.test(normalizedTitle)) return 'add';
  if (/edit|ubah|perubahan/.test(normalizedTitle)) return 'edit';
  if (/coba lagi|muat ulang|refresh/.test(normalizedTitle)) return 'refresh';
  if (/simpan|kirim|setuju|konfirmasi|lanjut|buka sesi/.test(normalizedTitle)) return 'check';
  if (/kembali|batal|tutup/.test(normalizedTitle)) return 'arrowLeft';
  if (/lihat|detail|praktikum/.test(normalizedTitle)) return 'arrowRight';
  return undefined;
}
