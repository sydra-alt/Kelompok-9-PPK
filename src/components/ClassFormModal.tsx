import {
  useState } from 'react';
import { KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText as Text, AppTextInput as TextInput } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { AnimatedModal, ModalMotion } from '@/components/ModalMotion';
import { AppColors, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import type { PracticeClass } from '@/types';

interface ClassFormModalProps {
  visible: boolean;
  initialData?: PracticeClass | null;
  onClose: () => void;
  onSubmit: (data: { name: string; practicalName: string }) => Promise<void>;
}

export function ClassFormModal({
  visible,
  initialData,
  onClose,
  onSubmit,
}: ClassFormModalProps) {
  return (
    <AnimatedModal
      visible={visible}
      variant="popup"
      onRequestClose={onClose}
      >
      <SafeAreaView style={styles.backdrop} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ width: '100%', maxWidth: 460 }}>
          <ModalMotion variant="popup" style={styles.motion}>
            <ClassFormContent
              key={initialData?.id ?? 'new-class'}
              initialData={initialData}
              onClose={onClose}
              onSubmit={onSubmit}
            />
          </ModalMotion>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </AnimatedModal>
  );
}

function ClassFormContent({
  initialData,
  onClose,
  onSubmit,
}: {
  initialData?: PracticeClass | null;
  onClose: () => void;
  onSubmit: (data: { name: string; practicalName: string }) => Promise<void>;
}) {
  const [name, setName] = useState(initialData?.name ?? '');
  const [practicalName, setPracticalName] = useState(initialData?.practicalName ?? '');
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<'name' | 'practicalName' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const trimmedName = name.trim();
    const trimmedPractical = practicalName.trim();
    if (!trimmedName) {
      setInvalidField('name');
      setError('Nama kelas wajib diisi (mis. TI-3A).');
      return;
    }
    if (!trimmedPractical) {
      setInvalidField('practicalName');
      setError('Nama mata kuliah wajib diisi (mis. Pemrograman Mobile).');
      return;
    }

    setSubmitting(true);
    setError(null);
    setInvalidField(null);
    try {
      await onSubmit({ name: trimmedName, practicalName: trimmedPractical });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan kelas.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.card} accessibilityViewIsModal>
      <Text style={styles.title}>
        {initialData ? 'Ubah Data Kelas' : 'Tambah Kelas Baru'}
      </Text>
      <Text style={styles.subtitle}>
        {initialData
          ? 'Perbarui informasi kelas praktikum.'
          : 'Buat kelas baru untuk praktikum dan jadwalkan sesi.'}
      </Text>

      {error ? <FeedbackBanner type="error" title="Kelas belum tersimpan" message={error} /> : null}

      <View style={styles.field}>
        <Text style={styles.label}>Nama Kelas</Text>
        <TextInput
          value={name}
          editable={!submitting}
          onChangeText={(text) => {
            setName(text);
            setError(null);
            setInvalidField(null);
          }}
          placeholder="Contoh: TI-3A"
          placeholderTextColor={AppColors.textMuted}
          style={[styles.input, invalidField === 'name' && styles.invalidInput]}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Mata Kuliah</Text>
        <TextInput
          value={practicalName}
          editable={!submitting}
          onChangeText={(text) => {
            setPracticalName(text);
            setError(null);
            setInvalidField(null);
          }}
          placeholder="Contoh: Pemrograman Mobile"
          placeholderTextColor={AppColors.textMuted}
          style={[styles.input, invalidField === 'practicalName' && styles.invalidInput]}
        />
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={onClose}
          disabled={submitting}
          style={styles.cancelButton}
          accessibilityRole="button">
          <Text style={styles.cancelText}>Batal</Text>
        </Pressable>
        <AppButton
          title={submitting ? 'Menyimpan...' : 'Simpan'}
          onPress={() => void handleSubmit()}
          disabled={submitting}
          style={styles.submitButton}
        />
      </View>
    </View>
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
    maxWidth: 440,
    padding: Spacing.four,
    borderRadius: Radius.xl,
    backgroundColor: AppColors.modalSurface,
    gap: Spacing.three,
  },
  motion: { width: '100%', maxWidth: 440 },
  title: {
    color: AppColors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  subtitle: {
    color: AppColors.textMuted,
    fontSize: 13,
    marginTop: -Spacing.one,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: AppColors.text,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    fontSize: 14,
    color: AppColors.text,
    backgroundColor: AppColors.background,
  },
  invalidInput: {
    borderColor: AppColors.danger,
    borderWidth: 2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.two,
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
  submitButton: {
    flex: 1,
  },
});
