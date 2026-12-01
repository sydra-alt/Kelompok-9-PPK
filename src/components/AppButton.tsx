import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { AppText as Text } from '@/components/app-text';
import { AppColors, Radius } from '@/constants/app-theme';
import { AppIcon, type AppIconName } from '@/components/AppIcon';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Variant = 'primary' | 'secondary' | 'ghost';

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
    opacity: scale.value < 1 ? 0.86 : 1,
  }));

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
      {variant === 'primary' && !disabled ? (
       <LinearGradient
         colors={['#9B72FF', '#658EFF', '#51A7FF']}
         start={{ x: 0, y: 0 }}
         end={{ x: 1, y: 1 }}
         pointerEvents="none"
         style={styles.gradientBackground}
       />
      ) : null}
      <View style={styles.content}>
        {icon ? <AppIcon name={icon} size={18} color={disabled ? AppColors.textMuted : variant === 'primary' ? AppColors.textOnPrimary : variant === 'secondary' ? AppColors.primary : AppColors.text} /> : null}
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
});

const textStyles = StyleSheet.create({
  primary: { color: AppColors.textOnPrimary },
  secondary: { color: AppColors.primary },
  ghost: { color: AppColors.text },
});
