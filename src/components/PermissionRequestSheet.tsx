import {
  useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText as Text, AppTextInput as TextInput } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { AppIcon } from '@/components/AppIcon';
import { AnimatedModal, ModalMotion } from '@/components/ModalMotion';
import { AppColors, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import {
  REASON_MAX_LENGTH,
  REASON_MIN_LENGTH,
  validatePermissionReason,
} from '@/services/permission-service';
import type { PracticeSession } from '@/types';
import { formatDate, formatTimeRange } from '@/utils/format';

interface PermissionRequestSheetProps {
  visible: boolean;
  session: PracticeSession;
  submitting?: boolean;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
}

const QUICK_TEMPLATES = [
  'Sakit dan sedang menjalani pemeriksaan/istirahat medis.',
  'Ada keperluan keluarga mendesak yang tidak dapat ditinggalkan.',
  'Mengikuti kegiatan akademik/lomba resmi kampus pada jam yang sama.',
];

/**
 * Bottom sheet pengajuan izin untuk sesi tertentu.
 * Memvalidasi panjang alasan sebelum menyimpan ke Firestore dan menganalisis sentimen lokal.
 */
export function PermissionRequestSheet({
  visible,
  session,
  submitting = false,
  onCancel,
  onSubmit,
}: PermissionRequestSheetProps) {
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const resetForm = () => {
    setReason('');
    setValidationError(null);
  };

  const handleSubmit = () => {
    if (submitting) return;
    const error = validatePermissionReason(reason);
    if (error) {
      setValidationError(error);
      return;
    }
    setValidationError(null);
    onSubmit(reason.trim());
  };

  return (
    <AnimatedModal
      visible={visible}
      variant="popup"
      onShow={resetForm}
      onRequestClose={onCancel}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom', 'left', 'right']}>
        <Pressable
          style={styles.backdrop}
          onPress={submitting ? undefined : onCancel}
          accessibilityLabel="Tutup form pengajuan izin"
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardView}>
          <ModalMotion variant="popup" style={styles.sheet}>
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              accessibilityViewIsModal>
              <View style={styles.headerRow}>
                <Text style={styles.title}>Ajukan Izin Praktikum</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Tutup"
                  disabled={submitting}
                  onPress={onCancel}
                  style={styles.closeIconButton}>
                  <AppIcon name="close" size={18} color={AppColors.textMuted} />
                </Pressable>
              </View>
              {validationError ? <FeedbackBanner type="error" title="Alasan izin belum valid" message={validationError} /> : null}

              <View style={styles.sessionBox}>
                <Text style={styles.sessionTitle}>
                  Kelas {session.className}
                </Text>
                <Text style={styles.sessionMeta}>
                  {formatDate(session.date)}
                </Text>
                <Text style={styles.sessionMeta}>
                  {formatTimeRange(session.startTime, session.endTime)}
                </Text>
              </View>

              <View style={styles.fieldGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>Alasan Izin</Text>
                  <Text style={styles.counter}>
                    {reason.trim().length}/{REASON_MAX_LENGTH} (min. {REASON_MIN_LENGTH})
                  </Text>
                </View>
                <TextInput
                  testID="permission-reason-input"
                  value={reason}
                  editable={!submitting}
                  onChangeText={(text) => {
                    setReason(text);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Tuliskan alasan ketidakhadiran"
                  placeholderTextColor={AppColors.textMuted}
                  multiline
                  maxLength={REASON_MAX_LENGTH}
                  textAlignVertical="top"
                  style={[styles.input, validationError && styles.inputError]}
                />
              </View>

              <View style={styles.templateSection}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templateList}>
                  {QUICK_TEMPLATES.map((tpl) => (
                    <Pressable
                      key={tpl}
                      disabled={submitting}
                      onPress={() => {
                        setReason(tpl);
                        setValidationError(null);
                      }}
                      style={({ pressed }) => [styles.templateChip, pressed && styles.pressed]}>
                      <Text style={styles.templateText} numberOfLines={1}>{tpl}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>

              <View style={styles.aiHintBox}>
                <AppIcon name="robot" size={18} color={AppColors.primary} />
                <Text style={styles.aiHintText}>EDOM hanya informasi pendukung; keputusan izin tetap oleh asisten.</Text>
              </View>

              <AppButton
                testID="permission-submit-button"
                title={submitting ? 'Mengirim...' : 'Kirim Pengajuan'}
                icon={null}
                variant="primary"
                disabled={submitting}
                onPress={handleSubmit}
              />
            </ScrollView>
          </ModalMotion>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </AnimatedModal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.three,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: AppColors.overlay,
  },
  keyboardView: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '88%',
    flexShrink: 1,
  },
  sheet: {
    width: '100%',
    maxHeight: '100%',
    flexShrink: 1,
    backgroundColor: AppColors.modalSurface,
    borderRadius: Radius.xl,
    padding: Spacing.four,
  },
  scroll: {
    flexShrink: 1,
  },
  scrollContent: {
    gap: Spacing.three + 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  closeIconButton: {
    width: 32,
    height: 32,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.background,
  },
  title: {
    flex: 1,
    fontSize: 19,
    fontWeight: '800',
    color: AppColors.text,
  },
  sessionBox: {
    backgroundColor: AppColors.background,
    borderRadius: Radius.md,
    padding: Spacing.three,
    gap: 2,
  },
  sessionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: AppColors.text,
  },
  sessionMeta: {
    fontSize: 12,
    color: AppColors.textMuted,
  },
  fieldGroup: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: AppColors.text,
  },
  counter: {
    fontSize: 12,
    color: AppColors.textMuted,
  },
  input: {
    minHeight: 100,
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: Radius.md,
    padding: Spacing.three,
    fontSize: 14,
    lineHeight: 20,
    color: AppColors.text,
    backgroundColor: AppColors.background,
  },
  inputError: {
    borderColor: AppColors.danger,
    backgroundColor: AppColors.dangerSoft,
  },
  templateSection: {
    gap: 6,
  },
  templateList: {
    flexDirection: 'row',
    gap: 6,
  },
  templateChip: {
    maxWidth: 250,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    backgroundColor: AppColors.primarySoft,
  },
  templateText: {
    fontSize: 12,
    color: AppColors.primaryDark,
    fontWeight: '600',
  },
  aiHintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    padding: Spacing.two + 4,
    borderRadius: Radius.md,
    backgroundColor: AppColors.background,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  aiHintIcon: {
    fontSize: 15,
  },
  aiHintText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: AppColors.textMuted,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two + 4,
  },
  actionButton: {
    flex: 1,
  },
  pressed: {
    opacity: 0.8,
  },
});
