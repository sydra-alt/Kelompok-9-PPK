import { Pressable, StyleSheet, View } from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { AnimatedModal, ModalMotion } from '@/components/ModalMotion';
import { AppColors, DangerGradient, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';

interface ConfirmDeleteModalProps {
  visible: boolean;
  title: string;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
  loading?: boolean;
  confirmLabel?: string;
  loadingLabel?: string;
  icon?: AppIconName;
}

/** Modal konfirmasi penghapusan data dengan pencegahan data loss. */
export function ConfirmDeleteModal({
  visible,
  title,
  message,
  onCancel,
  onConfirm,
  loading = false,
  confirmLabel = 'Ya, Hapus',
  loadingLabel = 'Menghapus...',
  icon = 'delete',
}: ConfirmDeleteModalProps) {
  return (
    <AnimatedModal
      visible={visible}
      variant="popup"
      onRequestClose={onCancel}
      >
      <View style={styles.backdrop}>
        <ModalMotion variant="popup" style={styles.card}>
        <View accessibilityViewIsModal>
          <View style={styles.iconWrap}>
            <AppIcon name={icon} size={24} color={AppColors.danger} />
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              disabled={loading}
              style={styles.cancelButton}
              accessibilityRole="button">
              <Text style={styles.cancelText}>Batal</Text>
            </Pressable>
            <AppButton
              title={loading ? loadingLabel : confirmLabel}
              variant="danger"
              onPress={onConfirm}
              disabled={loading}
              style={styles.deleteButton}
            />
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
    maxWidth: 420,
    padding: Spacing.four,
    borderRadius: Radius.xl,
    backgroundColor: AppColors.modalSurface,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.dangerSoft,
    marginBottom: Spacing.three,
  },
  icon: {
    fontSize: 24,
  },
  title: {
    color: AppColors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  message: {
    color: AppColors.textMuted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.four,
  },
  cancelButton: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  cancelText: {
    color: AppColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  deleteButton: {
    flex: 1,
    backgroundColor: AppColors.danger,
    experimental_backgroundImage: DangerGradient,
  },
});
