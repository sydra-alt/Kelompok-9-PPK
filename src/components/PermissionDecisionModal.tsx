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
import { AiSentimentChip, PermissionStatusBadge } from '@/components/PermissionStatusBadge';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { AnimatedModal, ModalMotion } from '@/components/ModalMotion';
import { GradientFill } from '@/components/GradientFill';
import { AppColors, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import type { PermissionRequest, PermissionStatus } from '@/types';
import { formatDate } from '@/utils/format';

interface PermissionDecisionModalProps {
  visible: boolean;
  request: PermissionRequest | null;
  onClose: () => void;
  onDecide: (requestId: string, decision: PermissionStatus, note?: string) => Promise<void>;
}

export function PermissionDecisionModal({
  visible,
  request,
  onClose,
  onDecide,
}: PermissionDecisionModalProps) {
  const [lastRequest, setLastRequest] = useState(request);
  if (request && request !== lastRequest) setLastRequest(request);
  const displayRequest = request ?? lastRequest;

  return (
    <AnimatedModal visible={visible && Boolean(displayRequest)} variant="sheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.backdrop} edges={['top', 'bottom', 'left', 'right']}>
        {displayRequest ? (
          <PermissionDecisionContent
            key={displayRequest.id}
            request={displayRequest}
            onClose={onClose}
            onDecide={onDecide}
          />
        ) : null}
      </SafeAreaView>
    </AnimatedModal>
  );
}

function PermissionDecisionContent({
  request,
  onClose,
  onDecide,
}: {
  request: PermissionRequest;
  onClose: () => void;
  onDecide: (requestId: string, decision: PermissionStatus, note?: string) => Promise<void>;
}) {
  const [note, setNote] = useState(request.decisionNote ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    setSubmitting(true);
    setError(null);
    try {
      await onDecide(request.id, decision, note.trim() || undefined);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan keputusan izin.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.keyboardView}>
      <ModalMotion variant="sheet" style={styles.card}>
        <ScrollView
          style={styles.contentScroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          accessibilityViewIsModal>
          <View style={styles.headerRow}>
            <Text style={styles.title}>Pengajuan izin</Text>
            <PermissionStatusBadge status={request.status} />
          </View>

          {error ? <FeedbackBanner type="error" title="Keputusan gagal disimpan" message={error} /> : null}

          <View style={styles.metaRow}>
            <Text style={styles.metaText}>{request.studentName} · {request.studentIdentifier}</Text>
            <Text style={styles.metaText}>{request.className} · {formatDate(request.sessionDate)}</Text>
          </View>

          <View style={styles.reasonCard}>
            <Text style={styles.reasonLabel}>Alasan</Text>
            <Text style={styles.reasonText} numberOfLines={5}>{request.reason}</Text>
          </View>

          <View style={styles.aiCard}>
            <View style={styles.aiHeader}>
              <Text style={styles.aiTitle}>Analisis EDOM</Text>
              <AiSentimentChip classification={request.aiClassification} />
            </View>
            <Text style={styles.aiDisclaimer}>Informasi pendukung saja; keputusan tetap pada asisten.</Text>
          </View>

          {request.status === 'pending' ? (
            <View style={styles.field}>
              <Text style={styles.label}>Catatan (opsional)</Text>
              <TextInput
                value={note}
                editable={!submitting}
                onChangeText={setNote}
                placeholder="Catatan untuk praktikan"
                placeholderTextColor={AppColors.textMuted}
                multiline
                numberOfLines={2}
                style={styles.textArea}
              />
            </View>
          ) : request.decisionNote ? (
            <Text style={styles.decisionNote}>Catatan: {request.decisionNote}</Text>
          ) : null}

          <View style={styles.actions}>
            {request.status === 'pending' ? (
              <>
                <Pressable onPress={onClose} disabled={submitting} style={styles.cancelButton} accessibilityRole="button">
                  <Text style={styles.cancelText}>Batal</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleDecision('rejected')}
                  disabled={submitting}
                  style={[styles.rejectButton, submitting && styles.disabled]}
                  accessibilityRole="button">
                  <GradientFill variant="danger" />
                  <Text style={styles.rejectText}>{submitting ? 'Menyimpan...' : 'Tolak'}</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleDecision('approved')}
                  disabled={submitting}
                  style={[styles.approveButton, submitting && styles.disabled]}
                  accessibilityRole="button">
                  <GradientFill variant="success" />
                  <Text style={styles.approveText}>{submitting ? 'Menyimpan...' : 'Setujui'}</Text>
                </Pressable>
              </>
            ) : (
              <Pressable onPress={onClose} style={styles.closeButton} accessibilityRole="button">
                <Text style={styles.cancelText}>Tutup</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </ModalMotion>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: AppColors.overlay },
  keyboardView: { width: '100%', maxWidth: 640, maxHeight: '92%', flexShrink: 1 },
  card: { width: '100%', maxHeight: '100%', flexShrink: 1, padding: Spacing.three, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, backgroundColor: AppColors.modalSurface },
  contentScroll: { flexShrink: 1 },
  content: { gap: Spacing.two + 2 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  title: { flex: 1, color: AppColors.text, fontSize: 18, fontWeight: '800' },
  metaRow: { gap: 3 },
  metaText: { color: AppColors.textMuted, fontSize: 12 },
  reasonCard: { padding: Spacing.two + 2, borderRadius: Radius.md, backgroundColor: AppColors.background, gap: 4 },
  reasonLabel: { color: AppColors.textMuted, fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  reasonText: { color: AppColors.text, fontSize: 13, lineHeight: 18 },
  aiCard: { padding: Spacing.two + 2, borderRadius: Radius.md, backgroundColor: AppColors.primarySoft, gap: 5 },
  aiHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  aiTitle: { color: AppColors.primaryDark, fontSize: 12, fontWeight: '800' },
  aiDisclaimer: { color: AppColors.textMuted, fontSize: 11 },
  field: { gap: Spacing.one },
  label: { color: AppColors.text, fontSize: 12, fontWeight: '700' },
  textArea: { minHeight: 58, maxHeight: 76, borderWidth: 1, borderColor: AppColors.border, borderRadius: Radius.md, padding: Spacing.two, color: AppColors.text, textAlignVertical: 'top', backgroundColor: AppColors.background },
  decisionNote: { color: AppColors.textMuted, fontSize: 12 },
  actions: { flexDirection: 'row', gap: Spacing.two },
  cancelButton: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.border },
  closeButton: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.border },
  cancelText: { color: AppColors.text, fontSize: 13, fontWeight: '700' },
  rejectButton: { flex: 1, minHeight: 46, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, backgroundColor: AppColors.danger },
  rejectText: { color: AppColors.textOnPrimary, fontSize: 13, fontWeight: '800' },
  approveButton: { flex: 1, minHeight: 46, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, backgroundColor: AppColors.success },
  approveText: { color: AppColors.textOnPrimary, fontSize: 13, fontWeight: '800' },
  disabled: { opacity: 0.6 },
});
