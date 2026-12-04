import { StyleSheet, View } from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { GradientFill } from '@/components/GradientFill';
import { AnimatedModal, ModalMotion } from '@/components/ModalMotion';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';

interface DevicePromptModalProps {
  visible: boolean;
  icon: AppIconName;
  tone?: 'primary' | 'warning';
  title: string;
  message: string;
  primaryLabel: string;
  onPrimaryPress: () => void;
  primaryDisabled?: boolean;
  secondaryLabel?: string;
  onSecondaryPress?: () => void;
  onDismiss: () => void;
}

/** Popup terpusat untuk izin/status perangkat (notifikasi, lokasi) sesuai design system. */
export function DevicePromptModal({
  visible,
  icon,
  tone = 'primary',
  title,
  message,
  primaryLabel,
  onPrimaryPress,
  primaryDisabled = false,
  secondaryLabel = 'Tutup',
  onSecondaryPress,
  onDismiss,
}: DevicePromptModalProps) {
  return (
    <AnimatedModal visible={visible} variant="popup" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <ModalMotion variant="popup" style={styles.card}>
          <View accessibilityViewIsModal style={styles.content}>
            <View style={styles.iconCircle}>
              <GradientFill variant={tone} />
              <AppIcon name={icon} size={26} color={AppColors.textOnPrimary} />
            </View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.message}>{message}</Text>
            <View style={styles.actions}>
              <AppButton
                title={primaryLabel}
                disabled={primaryDisabled}
                onPress={onPrimaryPress}
              />
              {secondaryLabel ? (
                <AppButton
                  title={secondaryLabel}
                  variant="ghost"
                  disabled={primaryDisabled}
                  onPress={onSecondaryPress ?? onDismiss}
                />
              ) : null}
            </View>
          </View>
        </ModalMotion>
      </View>
    </AnimatedModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
    backgroundColor: AppColors.overlay,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: AppColors.modalSurface,
    borderRadius: Radius.xl,
    padding: Spacing.four,
    ...CardShadow,
  },
  content: {
    alignItems: 'center',
    gap: Spacing.two + 2,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: Radius.pill,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.primary,
    marginBottom: Spacing.one,
  },
  title: {
    color: AppColors.text,
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
  },
  message: {
    color: AppColors.textMuted,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
});
