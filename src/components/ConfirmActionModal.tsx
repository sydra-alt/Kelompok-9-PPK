import {
  useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text, AppTextInput as TextInput } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { AnimatedModal, ModalMotion } from '@/components/ModalMotion';
import { AppColors, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';

type SessionAction = 'open' | 'close';

interface ConfirmActionModalProps {
  visible: boolean;
  action: SessionAction;
  sessionName: string;
  defaultGracePeriodMinutes: number;
  classGracePeriodMinutes: number;
  onCancel: () => void;
  onConfirm: (gracePeriodMinutes?: number) => void;
}

/** Konfirmasi sebelum asisten mengubah status sesi. */
export function ConfirmActionModal({
  visible,
  action,
  sessionName,
  defaultGracePeriodMinutes,
  classGracePeriodMinutes,
  onCancel,
  onConfirm,
}: ConfirmActionModalProps) {
  const isOpening = action === 'open';
  const [gracePeriodText, setGracePeriodText] = useState(String(defaultGracePeriodMinutes));
  const [showGracePeriodError, setShowGracePeriodError] = useState(false);
  const gracePeriodMinutes = Number(gracePeriodText.trim());
  const validGracePeriod =
    Number.isInteger(gracePeriodMinutes) && gracePeriodMinutes >= 0 && gracePeriodMinutes <= 1440;
  const handleConfirm = () => {
    if (isOpening && !validGracePeriod) {
      setShowGracePeriodError(true);
      return;
    }
    onConfirm(isOpening ? gracePeriodMinutes : undefined);
  };

  return (
    <AnimatedModal
      visible={visible}
      variant="popup"
      onRequestClose={onCancel}
      >
      <View style={styles.backdrop}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardView}>
          <ModalMotion variant="popup" style={styles.card}>
            <View accessibilityViewIsModal>
          <View style={[styles.iconWrap, !isOpening && styles.closeIconWrap]}>
            <AppIcon name={isOpening ? 'arrowRight' : 'check'} size={24} color={isOpening ? AppColors.primary : AppColors.danger} />
          </View>
          <Text style={styles.title}>{isOpening ? 'Buka sesi praktikum?' : 'Tutup sesi praktikum?'}</Text>
          <Text style={styles.message}>
            {isOpening
              ? `Buka ${sessionName} di lokasi yang dipilih saat sesi dibuat atau diedit?`
              : `Praktikan tidak dapat melakukan presensi lagi untuk ${sessionName} setelah sesi ditutup.`}
          </Text>
              {isOpening ? (
                <>
                  {showGracePeriodError && !validGracePeriod ? (
                    <FeedbackBanner
                      type="error"
                      title="Batas toleransi tidak valid"
                      message="Masukkan bilangan bulat 0–1440 menit."
                    />
                  ) : null}
                  <View style={styles.gracePeriodField}>
                    <Text style={styles.gracePeriodLabel}>Batas toleransi keterlambatan (menit)</Text>
                    <Text style={styles.policyText}>Kebijakan kelas: {classGracePeriodMinutes} menit.</Text>
                    <TextInput
                      value={gracePeriodText}
                      onChangeText={(text) => {
                        setGracePeriodText(text);
                        setShowGracePeriodError(false);
                      }}
                      keyboardType="number-pad"
                      placeholder="15"
                      placeholderTextColor={AppColors.textMuted}
                      style={[styles.gracePeriodInput, showGracePeriodError && !validGracePeriod && styles.inputError]}
                      accessibilityLabel="Batas toleransi keterlambatan sesi"
                    />
                  </View>
                </>
              ) : null}
              <View style={styles.actions}>
                <Pressable onPress={onCancel} style={styles.cancelButton} accessibilityRole="button">
                  <Text style={styles.cancelText}>Kembali</Text>
                </Pressable>
                <AppButton
                  title={isOpening ? 'Ya, buka sesi' : 'Ya, tutup sesi'}
                  variant={isOpening ? 'primary' : 'danger'}
                  onPress={handleConfirm}
                  style={styles.confirmButton}
                />
              </View>
            </View>
          </ModalMotion>
        </KeyboardAvoidingView>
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
  keyboardView: { width: '100%', justifyContent: 'center', alignItems: 'center' },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.primarySoft,
    marginBottom: Spacing.three,
  },
  closeIconWrap: { backgroundColor: AppColors.dangerSoft },
  title: { color: AppColors.text, fontSize: 20, fontWeight: '800' },
  message: { color: AppColors.textMuted, fontSize: 14, lineHeight: 21, marginTop: Spacing.two },
  gracePeriodField: { marginTop: Spacing.three, gap: Spacing.one },
  gracePeriodInput: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    fontSize: 14,
    color: AppColors.text,
    backgroundColor: AppColors.background,
  },
  inputError: { borderColor: AppColors.danger, backgroundColor: AppColors.dangerSoft },
  gracePeriodLabel: { color: AppColors.text, fontSize: 13, fontWeight: '800' },
  policyText: { color: AppColors.textMuted, fontSize: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.four },
  cancelButton: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  cancelText: { color: AppColors.text, fontSize: 15, fontWeight: '700' },
  confirmButton: { flex: 1 },
});
