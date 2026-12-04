import { StyleSheet, View } from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { CheckCircleBadge } from '@/components/CheckCircleBadge';
import { GradientFill } from '@/components/GradientFill';
import { AnimatedModal, ModalMotion } from '@/components/ModalMotion';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';

interface AttendanceResultModalProps {
  visible: boolean;
  isLate: boolean;
  fineAmount?: number | null;
  onClose: () => void;
  onGoHome: () => void;
  onGoToFines: () => void;
}

/** Popup hasil presensi (tepat waktu atau terlambat) yang konsisten untuk lokasi & scan QR. */
export function AttendanceResultModal({
  visible,
  isLate,
  fineAmount,
  onClose,
  onGoHome,
  onGoToFines,
}: AttendanceResultModalProps) {
  return (
    <AnimatedModal visible={visible} variant="popup" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ModalMotion variant="popup" style={styles.card}>
          <View accessibilityViewIsModal accessibilityRole="alert" style={styles.content}>
            <View style={styles.iconCenter}>
              {isLate ? (
                <View style={styles.lateCircle}>
                  <GradientFill variant="warning" />
                  <AppIcon name="time" size={32} color={AppColors.textOnPrimary} />
                </View>
              ) : (
                <CheckCircleBadge size={64} iconSize={34} />
              )}
            </View>
            <Text style={styles.title}>{isLate ? 'Kamu Terlambat!' : 'Presensi Berhasil'}</Text>
            {isLate && typeof fineAmount === 'number' && fineAmount > 0 ? (
              <Text style={styles.fineLabel}>
                Tagihan denda Rp {fineAmount.toLocaleString('id-ID')}
              </Text>
            ) : null}
            <AppButton
              title={isLate ? 'Lihat Tagihan' : 'Kembali ke Beranda'}
              icon={null}
              onPress={isLate ? onGoToFines : onGoHome}
              style={styles.button}
            />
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
    maxWidth: 380,
    backgroundColor: AppColors.modalSurface,
    borderRadius: Radius.xl,
    paddingVertical: Spacing.five,
    paddingHorizontal: Spacing.four,
    ...CardShadow,
  },
  content: {
    alignItems: 'center',
    gap: Spacing.four,
  },
  iconCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  lateCircle: {
    width: 64,
    height: 64,
    borderRadius: Radius.pill,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.warning,
  },
  title: {
    color: AppColors.text,
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
  },
  fineLabel: {
    color: AppColors.warning,
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: -Spacing.two,
  },
  button: {
    width: '100%',
    marginTop: Spacing.one,
  },
});
