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
import { AnimatedModal, ModalMotion } from '@/components/ModalMotion';
import { AppColors, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { getErrorMessage } from '@/services/errors';
import {
  DEFAULT_GRACE_PERIOD_MINUTES,
  DEFAULT_LATE_FINE_AMOUNT,
  getLabInputValidationError,
  parseCoordinateInput,
  type LabInput,
  type LabInputField,
} from '@/services/lab-service';
import { getCurrentDeviceLocation } from '@/services/location-service';
import type { Lab } from '@/types';

interface LabFormModalProps {
  visible: boolean;
  initialData?: Lab | null;
  onClose: () => void;
  onSubmit: (data: LabInput) => Promise<void>;
}

const RADIUS_PRESETS = [50, 100, 200, 300];

export function LabFormModal({ visible, initialData, onClose, onSubmit }: LabFormModalProps) {
  return (
    <AnimatedModal
      visible={visible}
      variant="sheet"
      onRequestClose={onClose}
      >
      <SafeAreaView style={styles.backdrop} edges={['top', 'bottom', 'left', 'right']}>
        <ModalMotion variant="sheet" style={styles.motion}>
          <LabFormContent
            key={initialData?.id ?? 'new-lab'}
            initialData={initialData}
            onClose={onClose}
            onSubmit={onSubmit}
          />
        </ModalMotion>
      </SafeAreaView>
    </AnimatedModal>
  );
}

function LabFormContent({
  initialData,
  onClose,
  onSubmit,
}: {
  initialData?: Lab | null;
  onClose: () => void;
  onSubmit: (data: LabInput) => Promise<void>;
}) {
  const [name, setName] = useState(initialData?.name ?? '');
  const [courseName, setCourseName] = useState(initialData?.courseName ?? '');
  const [building, setBuilding] = useState(initialData?.building ?? '');
  const [latitudeText, setLatitudeText] = useState(
    initialData ? String(initialData.latitude) : '',
  );
  const [longitudeText, setLongitudeText] = useState(
    initialData ? String(initialData.longitude) : '',
  );
  const [radiusText, setRadiusText] = useState(
    initialData ? String(initialData.radiusMeters) : '100',
  );
  const [gracePeriodText, setGracePeriodText] = useState(
    initialData?.gracePeriodMinutes !== undefined
      ? String(initialData.gracePeriodMinutes)
      : String(DEFAULT_GRACE_PERIOD_MINUTES),
  );
  const [lateFineText, setLateFineText] = useState(
    initialData?.lateFineAmount !== undefined
      ? String(initialData.lateFineAmount)
      : String(DEFAULT_LATE_FINE_AMOUNT),
  );
  const [description, setDescription] = useState(initialData?.description ?? '');

  const [locating, setLocating] = useState(false);
  const [locationInfo, setLocationInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<LabInputField | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (field?: LabInputField) => {
    setError(null);
    setInvalidField((current) => (field === undefined || current === field ? null : current));
  };

  const handleUseCurrentLocation = async () => {
    if (locating || submitting) return;
    setLocating(true);
    setLocationInfo(null);
    clearFieldError();
    try {
      const coords = await getCurrentDeviceLocation();
      setLatitudeText(coords.latitude.toFixed(6));
      setLongitudeText(coords.longitude.toFixed(6));
      clearFieldError();
      setLocationInfo('Koordinat GPS perangkat berhasil diambil.');
    } catch (err: unknown) {
      setLocationInfo(null);
      setInvalidField(null);
      setError(getErrorMessage(err, 'Gagal mengambil koordinat GPS perangkat.'));
    } finally {
      setLocating(false);
    }
  };

  const handleSubmit = async () => {
    const payload: LabInput = {
      name: name.trim(),
      courseName: courseName.trim() || undefined,
      building: building.trim() || undefined,
      latitude: parseCoordinateInput(latitudeText),
      longitude: parseCoordinateInput(longitudeText),
      radiusMeters: parseCoordinateInput(radiusText),
      gracePeriodMinutes: parseCoordinateInput(gracePeriodText),
      lateFineAmount: parseCoordinateInput(lateFineText),
      description: description.trim() || undefined,
    };

    const validationError = getLabInputValidationError(payload);
    if (validationError) {
      setLocationInfo(null);
      setInvalidField(validationError.field);
      setError(validationError.message);
      return;
    }

    setSubmitting(true);
    setError(null);
    setLocationInfo(null);
    setInvalidField(null);
    try {
      await onSubmit(payload);
      onClose();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Gagal menyimpan data laboratorium.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.keyboardView}>
      <View style={styles.card} accessibilityViewIsModal>
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
          <Text style={styles.title}>
            {initialData ? 'Ubah Data Laboratorium' : 'Tambah Laboratorium'}
          </Text>
          <Text style={styles.subtitle}>
            Koordinat dan radius dipakai sebagai acuan validasi presensi lokasi dan marker peta.
          </Text>

          {error ? (
            <FeedbackBanner type="error" title="Aksi laboratorium gagal" message={error} />
          ) : locationInfo ? (
            <FeedbackBanner type="success" title="Lokasi berhasil diambil" message={locationInfo} />
          ) : null}

          <View style={styles.field}>
            <Text style={styles.label}>Nama Laboratorium</Text>
            <TextInput
              value={name}
              editable={!submitting}
              onChangeText={(text) => {
                setName(text);
                clearFieldError('name');
              }}
              placeholder="Contoh: Lab Komputasi Lanjut"
              placeholderTextColor={AppColors.textMuted}
              style={[styles.input, invalidField === 'name' && styles.invalidInput]}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Mata Kuliah (Opsional)</Text>
            <TextInput
              value={courseName}
              editable={!submitting}
              onChangeText={(text) => {
                setCourseName(text);
                clearFieldError();
              }}
              placeholder="Contoh: Pengembangan Platform Khusus"
              placeholderTextColor={AppColors.textMuted}
              style={[styles.input, invalidField === 'latitude' && styles.invalidInput]}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Gedung / Lokasi (Opsional)</Text>
            <TextInput
              value={building}
              editable={!submitting}
              onChangeText={(text) => {
                setBuilding(text);
                clearFieldError();
              }}
              placeholder="Contoh: Gedung E FSM Lantai 2"
              placeholderTextColor={AppColors.textMuted}
              style={[styles.input, invalidField === 'longitude' && styles.invalidInput]}
            />
          </View>

          <View style={styles.row}>
            <View style={[styles.field, styles.flex]}>
              <Text style={styles.label}>Latitude</Text>
              <TextInput
                value={latitudeText}
                editable={!submitting && !locating}
                onChangeText={(text) => {
                  setLatitudeText(text);
                  clearFieldError('latitude');
                }}
                keyboardType="numbers-and-punctuation"
                placeholder="-7.049000"
                placeholderTextColor={AppColors.textMuted}
                style={[styles.input, invalidField === 'radiusMeters' && styles.invalidInput]}
              />
            </View>
            <View style={[styles.field, styles.flex]}>
              <Text style={styles.label}>Longitude</Text>
              <TextInput
                value={longitudeText}
                editable={!submitting && !locating}
                onChangeText={(text) => {
                  setLongitudeText(text);
                  clearFieldError('longitude');
                }}
                keyboardType="numbers-and-punctuation"
                placeholder="110.438004"
                placeholderTextColor={AppColors.textMuted}
                style={styles.input}
              />
            </View>
          </View>

          <Pressable
            onPress={() => void handleUseCurrentLocation()}
            disabled={locating || submitting}
            style={[styles.gpsButton, (locating || submitting) && styles.disabled]}
            accessibilityRole="button">
            <Text style={styles.gpsButtonText}>
              {locating ? '⏳ Mengambil koordinat GPS...' : '📍 Gunakan Lokasi Perangkat Saat Ini'}
            </Text>
          </Pressable>

          <View style={styles.field}>
            <Text style={styles.label}>Radius Validasi Presensi (meter)</Text>
            <TextInput
              value={radiusText}
              editable={!submitting}
              onChangeText={(text) => {
                setRadiusText(text);
                clearFieldError('radiusMeters');
              }}
              keyboardType="numeric"
              placeholder="100"
              placeholderTextColor={AppColors.textMuted}
              style={styles.input}
            />
            <View style={styles.presetRow}>
              {RADIUS_PRESETS.map((preset) => {
                const active = Number(radiusText.trim()) === preset;
                return (
                  <Pressable
                    key={preset}
                    onPress={() => {
                      setRadiusText(String(preset));
                      clearFieldError('radiusMeters');
                    }}
                    style={[
                      styles.presetChip,
                      invalidField === 'radiusMeters' && styles.invalidInput,
                      active && styles.presetChipActive,
                    ]}>
                    <Text style={[styles.presetText, active && styles.presetTextActive]}>
                      {preset} m
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.row}>
            <View style={[styles.field, styles.flex]}>
              <Text style={styles.label}>Batas Toleransi (menit)</Text>
              <TextInput
                value={gracePeriodText}
                editable={!submitting}
                onChangeText={(text) => {
                  setGracePeriodText(text);
                  clearFieldError('gracePeriodMinutes');
                }}
                keyboardType="number-pad"
                placeholder="15"
                placeholderTextColor={AppColors.textMuted}
                style={[styles.input, invalidField === 'gracePeriodMinutes' && styles.invalidInput]}
              />
            </View>
            <View style={[styles.field, styles.flex]}>
              <Text style={styles.label}>Nominal Denda (Rp)</Text>
              <TextInput
                value={lateFineText}
                editable={!submitting}
                onChangeText={(text) => {
                  setLateFineText(text);
                  clearFieldError('lateFineAmount');
                }}
                keyboardType="number-pad"
                placeholder="10000"
                placeholderTextColor={AppColors.textMuted}
                style={[styles.input, invalidField === 'lateFineAmount' && styles.invalidInput]}
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Keterangan (Opsional)</Text>
            <TextInput
              value={description}
              editable={!submitting}
              onChangeText={setDescription}
              placeholder="Catatan tambahan ruang lab atau patokan gedung"
              placeholderTextColor={AppColors.textMuted}
              multiline
              numberOfLines={2}
              style={[styles.input, styles.textArea]}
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
              title={submitting ? 'Menyimpan...' : 'Simpan Lab'}
              onPress={() => void handleSubmit()}
              disabled={submitting || locating}
              style={styles.submitButton}
            />
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: AppColors.overlay,
  },
  motion: { width: '100%', maxWidth: 640, maxHeight: '92%' },
  keyboardView: {
    width: '100%',
    maxHeight: '100%',
  },
  card: {
    width: '100%',
    padding: Spacing.four,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    backgroundColor: AppColors.modalSurface,
  },
  scroll: {
    gap: Spacing.three,
  },
  title: {
    color: AppColors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  subtitle: {
    color: AppColors.textMuted,
    fontSize: 13,
    marginTop: -Spacing.one,
    lineHeight: 18,
  },
  field: {
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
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
  textArea: {
    minHeight: 68,
    paddingVertical: Spacing.two,
    textAlignVertical: 'top',
  },
  gpsButton: {
    paddingVertical: 11,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: AppColors.primary,
    backgroundColor: AppColors.primarySoft,
    alignItems: 'center',
  },
  gpsButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: AppColors.primaryDark,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one + 2,
    marginTop: 2,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.background,
  },
  presetChipActive: {
    backgroundColor: AppColors.primary,
    borderColor: AppColors.primary,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.text,
  },
  presetTextActive: {
    color: AppColors.textOnPrimary,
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
  disabled: {
    opacity: 0.6,
  },
});
