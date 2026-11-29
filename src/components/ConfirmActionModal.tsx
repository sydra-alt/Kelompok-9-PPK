import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { AnimatedModal, ModalMotion } from '@/components/ModalMotion';
import { AppColors, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import type { Lab } from '@/types';

type SessionAction = 'open' | 'close';

interface ConfirmActionModalProps {
  visible: boolean;
  action: SessionAction;
  sessionName: string;
  labs: Lab[];
  defaultLabId?: string;
  defaultGracePeriodMinutes: number;
  classGracePeriodMinutes: number;
  onCancel: () => void;
  onConfirm: (lab?: Lab, gracePeriodMinutes?: number) => void;
}

/** Konfirmasi sebelum asisten mengubah status sesi. */
export function ConfirmActionModal({
  visible,
  action,
  sessionName,
  labs,
  defaultLabId,
  defaultGracePeriodMinutes,
  classGracePeriodMinutes,
  onCancel,
  onConfirm,
}: ConfirmActionModalProps) {
  const isOpening = action === 'open';
  const [selectedLabId, setSelectedLabId] = useState(defaultLabId ?? '');
  const [gracePeriodText, setGracePeriodText] = useState(String(defaultGracePeriodMinutes));
  const selectedLab = labs.find((lab) => lab.id === selectedLabId);
  const gracePeriodMinutes = Number(gracePeriodText.trim());
  const validGracePeriod =
    Number.isInteger(gracePeriodMinutes) && gracePeriodMinutes >= 0 && gracePeriodMinutes <= 1440;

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
              ? `Pilih lokasi praktikum untuk ${sessionName}. Lokasi kelas menjadi pilihan awal, tetapi dapat diubah untuk sesi ini.`
              : `Praktikan tidak dapat melakukan presensi lagi untuk ${sessionName} setelah sesi ditutup.`}
          </Text>
              {isOpening ? (
                <>
                  <View style={styles.labPicker}>
              <Text style={styles.labPickerTitle}>Laboratorium sesi</Text>
              {labs.length > 0 ? (
                <ScrollView style={styles.labList} nestedScrollEnabled>
                  {labs.map((lab) => {
                    const selected = lab.id === selectedLabId;
                    return (
                      <Pressable
                        key={lab.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => setSelectedLabId(lab.id)}
                        style={[styles.labOption, selected && styles.labOptionSelected]}>
                        <View style={styles.labOptionText}>
                          <Text style={styles.labName}>{lab.name}</Text>
                          {lab.building ? (
                            <Text style={styles.labBuilding}>{lab.building}</Text>
                          ) : null}
                        </View>
                        <View style={[styles.radio, selected && styles.radioSelected]}>
                          {selected ? <View style={styles.radioDot} /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : (
                <Text style={styles.labEmpty}>Belum ada laboratorium yang dapat dipilih.</Text>
              )}
                  </View>
                  <View style={styles.gracePeriodField}>
                    <Text style={styles.labPickerTitle}>Batas toleransi keterlambatan (menit)</Text>
                    <Text style={styles.labBuilding}>Kebijakan kelas: {classGracePeriodMinutes} menit.</Text>
                    <TextInput
                      value={gracePeriodText}
                      onChangeText={setGracePeriodText}
                      keyboardType="number-pad"
                      placeholder="15"
                      placeholderTextColor={AppColors.textMuted}
                      style={styles.gracePeriodInput}
                      accessibilityLabel="Batas toleransi keterlambatan sesi"
                    />
                    {!validGracePeriod ? (
                      <Text style={styles.validationError}>Masukkan bilangan bulat 0–1440 menit.</Text>
                    ) : null}
                  </View>
                </>
              ) : null}
              <View style={styles.actions}>
                <Pressable onPress={onCancel} style={styles.cancelButton} accessibilityRole="button">
                  <Text style={styles.cancelText}>Kembali</Text>
                </Pressable>
                <AppButton
                  title={isOpening ? 'Ya, buka sesi' : 'Ya, tutup sesi'}
                  onPress={() =>
                    onConfirm(
                      isOpening ? selectedLab : undefined,
                      isOpening ? gracePeriodMinutes : undefined,
                    )
                  }
                  disabled={isOpening && (!selectedLab || !validGracePeriod)}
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
    backgroundColor: AppColors.surface,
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
  labPicker: { marginTop: Spacing.three },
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
  validationError: { color: AppColors.danger, fontSize: 12 },
  labPickerTitle: { color: AppColors.text, fontSize: 13, fontWeight: '800', marginBottom: Spacing.one },
  labList: { maxHeight: 180 },
  labOption: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: Radius.md,
    marginTop: Spacing.one,
  },
  labOptionSelected: { borderColor: AppColors.primary, backgroundColor: AppColors.primarySoft },
  labOptionText: { flex: 1 },
  labName: { color: AppColors.text, fontSize: 14, fontWeight: '700' },
  labBuilding: { color: AppColors.textMuted, fontSize: 12, marginTop: 2 },
  labEmpty: { color: AppColors.danger, fontSize: 13, paddingVertical: Spacing.two },
  radio: {
    width: 20,
    height: 20,
    borderRadius: Radius.pill,
    borderWidth: 2,
    borderColor: AppColors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: Spacing.two,
  },
  radioSelected: { borderColor: AppColors.primary },
  radioDot: { width: 10, height: 10, borderRadius: Radius.pill, backgroundColor: AppColors.primary },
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
