import { addDoc, collection, doc, writeBatch } from 'firebase/firestore';
import { useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText as Text, AppTextInput as TextInput } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { CheckCircleBadge } from '@/components/CheckCircleBadge';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { FeedbackToastLayer } from '@/components/FeedbackToastProvider';
import { GradientFill } from '@/components/GradientFill';
import { LoadingState } from '@/components/LoadingState';
import { AnimatedModal, ModalMotion } from '@/components/ModalMotion';
import { RolePageHeader } from '@/components/RolePageHeader';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAslabData } from '@/context/AslabDataContext';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { navigateTo } from '@/navigation/AppNavigator';
import { getErrorMessage } from '@/services/errors';
import { getDb } from '@/services/firebase';
import { COLLECTIONS } from '@/services/firestore-schema';
import { DEFAULT_GRACE_PERIOD_MINUTES } from '@/services/lab-service';
import type { PracticeClass } from '@/types';
import {
  CLASS_HEADER_ALIASES,
  CLASS_TEMPLATE,
  downloadCsvTemplate,
  getMappedImportRows,
  pickAndReadCsvText,
} from '@/utils/aslab-csv';

interface FeedbackState {
  type: FeedbackType;
  title: string;
  message: string;
}

interface StagingClassRow {
  id: string;
  values: [string, string, string, string];
  accepted: boolean;
}

const CLASS_REVIEW_FIELDS: {
  label: string;
  placeholder: string;
  keyboardType: 'default' | 'number-pad';
}[] = [
  { label: 'Nama Kelas', placeholder: 'PPK A1', keyboardType: 'default' },
  { label: 'Mata Kuliah', placeholder: 'Pengembangan Platform Khusus', keyboardType: 'default' },
  { label: 'Laboratorium / Tempat', placeholder: 'Lab Komputer 1', keyboardType: 'default' },
  { label: 'Toleransi Terlambat (menit)', placeholder: '15', keyboardType: 'number-pad' },
];

function parseGraceMinutes(raw: string): number {
  const parsed = Number.parseInt(raw.trim(), 10);
  if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  return DEFAULT_GRACE_PERIOD_MINUTES;
}

export default function AslabClassesScreen() {
  const { isOffline } = useNetworkStatus();
  const { classes, labs, sessions, members, loading, error } = useAslabData();

  const [searchQuery, setSearchQuery] = useState('');
  const [fabOpen, setFabOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [stagingRows, setStagingRows] = useState<StagingClassRow[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  // Manual form fields
  const [className, setClassName] = useState('');
  const [practicalName, setPracticalName] = useState('');
  const [labName, setLabName] = useState('');
  const [graceInput, setGraceInput] = useState(String(DEFAULT_GRACE_PERIOD_MINUTES));

  const sessionCountByClass = useMemo(() => {
    const map = new Map<string, number>();
    for (const session of sessions) {
      if (session.classId) {
        map.set(session.classId, (map.get(session.classId) ?? 0) + 1);
      }
    }
    return map;
  }, [sessions]);

  const studentCountByClass = useMemo(() => {
    const map = new Map<string, number>();
    for (const member of members) {
      map.set(member.classId, (map.get(member.classId) ?? 0) + 1);
    }
    return map;
  }, [members]);

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = [...classes].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    if (!q) return list;
    return list.filter((item) => {
      const target = `${item.name} ${item.practicalName} ${item.labName ?? ''}`.toLowerCase();
      return target.includes(q);
    });
  }, [classes, searchQuery]);

  const labLookupByName = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const lab of labs) {
      map.set(lab.name.trim().toLowerCase(), { id: lab.id, name: lab.name });
    }
    return map;
  }, [labs]);

  const resetManualForm = () => {
    setClassName('');
    setPracticalName('');
    setLabName('');
    setGraceInput(String(DEFAULT_GRACE_PERIOD_MINUTES));
  };

  const handleOpenManual = () => {
    setFabOpen(false);
    resetManualForm();
    setManualModalOpen(true);
  };

  const handleDownloadTemplate = async () => {
    try {
      const ok = await downloadCsvTemplate(
        'template-kelas.csv',
        CLASS_TEMPLATE,
        'Unduh Template Kelas (CSV)',
      );
      if (ok) {
        setFeedback({
          type: 'success',
          title: 'Template Diunduh',
          message: 'Template CSV kelas siap digunakan.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        title: 'Gagal Mengunduh',
        message: getErrorMessage(err),
      });
    }
  };

  const handlePickCsv = async () => {
    setFabOpen(false);
    try {
      const text = await pickAndReadCsvText();
      if (!text) return;
      const rows = getMappedImportRows(text, CLASS_HEADER_ALIASES, 'template-kelas.csv');
      setStagingRows(
        rows.map((values, index) => ({
          id: `class-import-${index}-${Date.now()}`,
          values: [
            values[0] ?? '',
            values[1] ?? '',
            values[2] ?? '',
            values[3] || String(DEFAULT_GRACE_PERIOD_MINUTES),
          ],
          accepted: true,
        })),
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        title: 'Gagal Membaca CSV',
        message: getErrorMessage(err),
      });
    }
  };

  const handleCreateManualClass = async () => {
    const trimmedName = className.trim();
    const trimmedPractical = practicalName.trim();
    const trimmedLab = labName.trim();

    if (!trimmedName || !trimmedPractical) {
      setFeedback({
        type: 'warning',
        title: 'Data Belum Lengkap',
        message: 'Nama kelas dan mata kuliah wajib diisi.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const matchedLab = trimmedLab ? labLookupByName.get(trimmedLab.toLowerCase()) : undefined;
      await addDoc(collection(getDb(), COLLECTIONS.classes), {
        name: trimmedName,
        practicalName: trimmedPractical,
        labId: matchedLab?.id ?? '',
        labName: matchedLab?.name ?? trimmedLab,
        gracePeriodMinutes: parseGraceMinutes(graceInput),
        assistantIds: [],
      });
      setManualModalOpen(false);
      resetManualForm();
      setFeedback({
        type: 'success',
        title: 'Kelas Ditambahkan',
        message: `Kelas ${trimmedName} berhasil disimpan.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        title: 'Gagal Menyimpan Kelas',
        message: getErrorMessage(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStagingValue = (rowId: string, fieldIndex: number, text: string) => {
    setStagingRows((prev) =>
      prev
        ? prev.map((row) => {
            if (row.id !== rowId) return row;
            const nextValues = [...row.values] as [string, string, string, string];
            nextValues[fieldIndex] = text;
            return { ...row, values: nextValues };
          })
        : null,
    );
  };

  const handleToggleStagingAccepted = (rowId: string) => {
    setStagingRows((prev) =>
      prev
        ? prev.map((row) => (row.id === rowId ? { ...row, accepted: !row.accepted } : row))
        : null,
    );
  };

  const handleCommitCsv = async () => {
    if (!stagingRows) return;
    const acceptedRows = stagingRows.filter((row) => row.accepted);
    if (acceptedRows.length === 0) {
      setFeedback({
        type: 'warning',
        title: 'Tidak Ada Baris Dipilih',
        message: 'Pilih minimal satu baris kelas untuk diimpor.',
      });
      return;
    }

    const invalidIndex = acceptedRows.findIndex(
      (row) => !row.values[0].trim() || !row.values[1].trim(),
    );
    if (invalidIndex !== -1) {
      setFeedback({
        type: 'warning',
        title: 'Data Tidak Lengkap',
        message: `Baris terpilih ke-${invalidIndex + 1} wajib memiliki Nama Kelas dan Mata Kuliah.`,
      });
      return;
    }

    setSubmitting(true);
    try {
      const db = getDb();
      const batch = writeBatch(db);
      for (const row of acceptedRows) {
        const name = row.values[0].trim();
        const practical = row.values[1].trim();
        const rawLab = row.values[2].trim();
        const matchedLab = rawLab ? labLookupByName.get(rawLab.toLowerCase()) : undefined;
        const ref = doc(collection(db, COLLECTIONS.classes));
        batch.set(ref, {
          name,
          practicalName: practical,
          labId: matchedLab?.id ?? '',
          labName: matchedLab?.name ?? rawLab,
          gracePeriodMinutes: parseGraceMinutes(row.values[3]),
          assistantIds: [],
        });
      }
      await batch.commit();
      setStagingRows(null);
      setFeedback({
        type: 'success',
        title: 'Impor Berhasil',
        message: `${acceptedRows.length} kelas berhasil ditambahkan.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        title: 'Gagal Mengimpor CSV',
        message: getErrorMessage(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const renderClassItem = ({ item }: { item: PracticeClass }) => {
    const meetingCount = sessionCountByClass.get(item.id) ?? 0;
    const assistantCount = item.assistantIds.length;
    const studentCount = studentCountByClass.get(item.id) ?? 0;
    const placeLabel = item.labName?.trim() || 'Tempat belum diatur';

    return (
      <Pressable
        onPress={() => navigateTo.aslabClass(item.id)}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleBlock}>
            <Text style={styles.className}>{item.name}</Text>
            <Text style={styles.practicalName}>{item.practicalName}</Text>
          </View>
          <View style={styles.placeBadge}>
            <AppIcon name="location" size={14} color={AppColors.primary} />
            <Text style={styles.placeText} numberOfLines={1}>
              {placeLabel}
            </Text>
          </View>
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metricPill}>
            <AppIcon name="calendar" size={14} color={AppColors.primary} />
            <Text style={styles.metricText}>{meetingCount} Pertemuan</Text>
          </View>
          <View style={styles.metricPill}>
            <AppIcon name="person" size={14} color={AppColors.primary} />
            <Text style={styles.metricText}>{assistantCount} Asisten</Text>
          </View>
          <View style={styles.metricPill}>
            <AppIcon name="group" size={14} color={AppColors.success} />
            <Text style={styles.metricText}>{studentCount} Praktikan</Text>
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <RolePageHeader title="Kelas" />

      {feedback ? (
        <FeedbackBanner
          type={feedback.type}
          title={feedback.title}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      ) : null}

      <ConnectionBanner isOffline={isOffline} error={error} />

      <View style={styles.searchWrapper}>
        <View style={styles.searchBar}>
          <AppIcon name="search" size={18} color={AppColors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Cari kelas, mata kuliah, atau tempat..."
            placeholderTextColor={AppColors.textMuted}
            style={styles.searchInput}
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <AppIcon name="close" size={18} color={AppColors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {loading && classes.length === 0 ? (
        <LoadingState message="Memuat daftar kelas..." />
      ) : (
        <FlatList
          data={filteredClasses}
          keyExtractor={(item) => item.id}
          renderItem={renderClassItem}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListEmptyComponent={
            <EmptyState
              icon="class"
              title={searchQuery ? 'Kelas Tidak Ditemukan' : 'Belum Ada Kelas'}
              message={
                searchQuery
                  ? 'Coba kata kunci kelas, mata kuliah, atau laboratorium lain.'
                  : 'Tekan tombol + di kanan bawah untuk menambahkan kelas secara manual atau impor CSV.'
              }
            />
          }
          ListFooterComponent={
            <View style={styles.footerContainer}>
              <Pressable
                onPress={handleDownloadTemplate}
                style={({ pressed }) => [styles.templateTextButton, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.templateTextButtonLabel}>Unduh Template Kelas (CSV)</Text>
              </Pressable>
            </View>
          }
        />
      )}

      {fabOpen ? (
        <Pressable style={styles.fabBackdrop} onPress={() => setFabOpen(false)} />
      ) : null}

      <View style={styles.fabContainer} pointerEvents="box-none">
        {fabOpen ? (
          <View style={styles.fabMenu}>
            <Pressable
              onPress={handleOpenManual}
              style={({ pressed }) => [styles.fabMenuItem, pressed && styles.fabMenuItemPressed]}
            >
              <View style={styles.fabMenuIconCircle}>
                <AppIcon name="edit" size={16} color={AppColors.primary} />
              </View>
              <Text style={styles.fabMenuText}>Input Manual</Text>
            </Pressable>

            <View style={styles.fabMenuDivider} />

            <Pressable
              onPress={handlePickCsv}
              style={({ pressed }) => [styles.fabMenuItem, pressed && styles.fabMenuItemPressed]}
            >
              <View style={styles.fabMenuIconCircle}>
                <AppIcon name="upload" size={16} color={AppColors.primary} />
              </View>
              <Text style={styles.fabMenuText}>Impor CSV</Text>
            </Pressable>
          </View>
        ) : null}

        <Pressable
          onPress={() => setFabOpen((prev) => !prev)}
          style={({ pressed }) => [styles.fabButton, pressed && styles.fabPressed]}
        >
          <GradientFill variant="primary" />
          <AppIcon name={fabOpen ? 'close' : 'add'} size={26} color="#FFFFFF" />
        </Pressable>
      </View>

      {/* Manual Class Input Modal */}
      <AnimatedModal
        visible={manualModalOpen}
        variant="popup"
        onRequestClose={() => setManualModalOpen(false)}
      >
        <SafeAreaView style={styles.modalBackdrop} edges={['top', 'bottom', 'left', 'right']}>
          <FeedbackToastLayer safeAreaTop={false} />
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalKeyboardWrapper}
          >
            <ModalMotion variant="popup" style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Tambah Kelas</Text>
                <Pressable
                  onPress={() => setManualModalOpen(false)}
                  hitSlop={10}
                  style={styles.modalCloseButton}
                >
                  <AppIcon name="close" size={20} color={AppColors.textMuted} />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalFormBody}
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Nama Kelas</Text>
                  <TextInput
                    value={className}
                    onChangeText={setClassName}
                    placeholder="Contoh: PPK A1"
                    placeholderTextColor={AppColors.textMuted}
                    style={styles.input}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Mata Kuliah</Text>
                  <TextInput
                    value={practicalName}
                    onChangeText={setPracticalName}
                    placeholder="Contoh: Pengembangan Platform Khusus"
                    placeholderTextColor={AppColors.textMuted}
                    style={styles.input}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Laboratorium / Tempat</Text>
                  <TextInput
                    value={labName}
                    onChangeText={setLabName}
                    placeholder="Contoh: Lab Komputer 1"
                    placeholderTextColor={AppColors.textMuted}
                    style={styles.input}
                  />
                  {labs.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.labChipRow}
                    >
                      {labs.map((lab) => {
                        const selected =
                          labName.trim().toLowerCase() === lab.name.trim().toLowerCase();
                        return (
                          <Pressable
                            key={lab.id}
                            onPress={() => setLabName(lab.name)}
                            style={[styles.labChip, selected && styles.labChipSelected]}
                          >
                            <Text
                              style={[styles.labChipText, selected && styles.labChipTextSelected]}
                            >
                              {lab.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  ) : null}
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Batas Toleransi Terlambat (menit)</Text>
                  <TextInput
                    value={graceInput}
                    onChangeText={setGraceInput}
                    placeholder="15"
                    placeholderTextColor={AppColors.textMuted}
                    keyboardType="number-pad"
                    style={styles.input}
                  />
                </View>
              </ScrollView>

              <View style={styles.modalActions}>
                <AppButton
                  title={submitting ? 'Menyimpan...' : 'Simpan Kelas'}
                  onPress={handleCreateManualClass}
                  disabled={submitting}
                  style={styles.fullWidthButton}
                />
              </View>
            </ModalMotion>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </AnimatedModal>

      {/* CSV Staging Review Modal */}
      <AnimatedModal
        visible={Boolean(stagingRows)}
        variant="sheet"
        onRequestClose={() => setStagingRows(null)}
      >
        <SafeAreaView style={styles.sheetBackdrop} edges={['top', 'bottom', 'left', 'right']}>
          <FeedbackToastLayer safeAreaTop={false} />
          <ModalMotion variant="sheet" style={styles.sheetContainer}>
            <View style={styles.modalHeader}>
              <View style={styles.sheetTitleGroup}>
                <Text style={styles.modalTitle}>Tinjau Impor Kelas</Text>
                <Text style={styles.sheetSubtitle}>
                  {stagingRows
                    ? `${stagingRows.filter((r) => r.accepted).length} dari ${stagingRows.length} baris dipilih`
                    : ''}
                </Text>
              </View>
              <Pressable
                onPress={() => setStagingRows(null)}
                hitSlop={10}
                style={styles.modalCloseButton}
              >
                <AppIcon name="close" size={20} color={AppColors.textMuted} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.stagingList}
              keyboardShouldPersistTaps="handled"
            >
              {(stagingRows ?? []).map((row, rowIndex) => (
                <View
                  key={row.id}
                  style={[styles.stagingCard, !row.accepted && styles.stagingCardRejected]}
                >
                  <View style={styles.stagingCardTop}>
                    <Text style={styles.stagingRowIndex}>Baris {rowIndex + 1}</Text>
                    <Pressable
                      onPress={() => handleToggleStagingAccepted(row.id)}
                      style={[
                        styles.stagingToggleBtn,
                        row.accepted ? styles.stagingToggleActive : styles.stagingToggleInactive,
                      ]}
                    >
                      {row.accepted ? (
                        <CheckCircleBadge size={18} iconSize={11} />
                      ) : (
                        <AppIcon name="close" size={14} color={AppColors.danger} />
                      )}
                      <Text
                        style={[
                          styles.stagingToggleLabel,
                          { color: row.accepted ? AppColors.success : AppColors.danger },
                        ]}
                      >
                        {row.accepted ? 'Disetujui' : 'Dilewati'}
                      </Text>
                    </Pressable>
                  </View>

                  {CLASS_REVIEW_FIELDS.map((field, fieldIndex) => (
                    <View key={field.label} style={styles.stagingField}>
                      <Text style={styles.stagingFieldLabel}>{field.label}</Text>
                      <TextInput
                        value={row.values[fieldIndex]}
                        onChangeText={(text) => handleUpdateStagingValue(row.id, fieldIndex, text)}
                        placeholder={field.placeholder}
                        placeholderTextColor={AppColors.textMuted}
                        keyboardType={field.keyboardType}
                        editable={row.accepted}
                        style={[styles.input, !row.accepted && styles.inputDisabled]}
                      />
                    </View>
                  ))}
                </View>
              ))}
            </ScrollView>

            <View style={styles.sheetFooter}>
              <AppButton
                title={
                  submitting
                    ? 'Mengimpor...'
                    : `Simpan ${stagingRows?.filter((r) => r.accepted).length ?? 0} Kelas`
                }
                onPress={handleCommitCsv}
                disabled={submitting}
                style={styles.fullWidthButton}
              />
            </View>
          </ModalMotion>
        </SafeAreaView>
      </AnimatedModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AppColors.background,
  },
  searchWrapper: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    paddingHorizontal: Spacing.three,
    height: 46,
    ...CardShadow,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: AppColors.text,
  },
  listContent: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: 110,
  },
  separator: {
    height: Spacing.two,
  },
  card: {
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    padding: Spacing.three,
    gap: Spacing.two,
    ...CardShadow,
  },
  cardPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cardTitleBlock: {
    flex: 1,
    gap: 2,
  },
  className: {
    fontSize: 16,
    fontWeight: '700',
    color: AppColors.text,
  },
  practicalName: {
    fontSize: 13,
    color: AppColors.textMuted,
  },
  placeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: AppColors.primarySoft,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    maxWidth: 150,
  },
  placeText: {
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.primary,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  metricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: AppColors.neutralSoft,
    paddingHorizontal: Spacing.two,
    paddingVertical: 5,
    borderRadius: Radius.md,
  },
  metricText: {
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.text,
  },
  footerContainer: {
    alignItems: 'center',
    paddingVertical: Spacing.four,
  },
  templateTextButton: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    backgroundColor: 'transparent',
  },
  templateTextButtonLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: AppColors.primary,
  },
  fabBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: AppColors.overlay,
    zIndex: 10,
  },
  fabContainer: {
    position: 'absolute',
    right: Spacing.three,
    bottom: Spacing.three,
    alignItems: 'flex-end',
    gap: Spacing.two,
    zIndex: 20,
  },
  fabMenu: {
    backgroundColor: AppColors.modalSurface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    paddingVertical: Spacing.one,
    minWidth: 185,
    ...CardShadow,
  },
  fabMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  fabMenuItemPressed: {
    backgroundColor: AppColors.neutralSoft,
  },
  fabMenuIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: AppColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabMenuText: {
    fontSize: 14,
    fontWeight: '600',
    color: AppColors.text,
  },
  fabMenuDivider: {
    height: 1,
    backgroundColor: AppColors.border,
    marginHorizontal: Spacing.two,
  },
  fabButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...CardShadow,
  },
  fabPressed: {
    transform: [{ scale: 0.96 }],
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: AppColors.overlay,
    justifyContent: 'center',
    padding: Spacing.three,
  },
  modalKeyboardWrapper: {
    width: '100%',
    maxHeight: '90%',
  },
  modalCard: {
    backgroundColor: AppColors.modalSurface,
    borderRadius: Radius.xl,
    padding: Spacing.four,
    gap: Spacing.three,
    maxHeight: '100%',
    ...CardShadow,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: AppColors.text,
  },
  modalCloseButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: AppColors.neutralSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFormBody: {
    gap: Spacing.three,
    paddingBottom: Spacing.one,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: AppColors.text,
  },
  input: {
    backgroundColor: AppColors.modalSurface,
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: 11,
    fontSize: 14,
    color: AppColors.text,
  },
  inputDisabled: {
    backgroundColor: AppColors.neutralSoft,
    color: AppColors.textMuted,
  },
  labChipRow: {
    gap: Spacing.one,
    paddingTop: 4,
  },
  labChip: {
    paddingHorizontal: Spacing.two,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: AppColors.neutralSoft,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  labChipSelected: {
    backgroundColor: AppColors.primarySoft,
    borderColor: AppColors.primary,
  },
  labChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.textMuted,
  },
  labChipTextSelected: {
    color: AppColors.primary,
  },
  modalActions: {
    paddingTop: Spacing.one,
  },
  fullWidthButton: {
    width: '100%',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: AppColors.overlay,
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: AppColors.modalSurface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.three,
    maxHeight: '88%',
    gap: Spacing.three,
  },
  sheetTitleGroup: {
    flex: 1,
    gap: 2,
  },
  sheetSubtitle: {
    fontSize: 13,
    color: AppColors.textMuted,
  },
  stagingList: {
    gap: Spacing.three,
    paddingBottom: Spacing.three,
  },
  stagingCard: {
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  stagingCardRejected: {
    opacity: 0.65,
    backgroundColor: AppColors.neutralSoft,
  },
  stagingCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stagingRowIndex: {
    fontSize: 14,
    fontWeight: '700',
    color: AppColors.text,
  },
  stagingToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  stagingToggleActive: {
    backgroundColor: AppColors.successSoft,
  },
  stagingToggleInactive: {
    backgroundColor: AppColors.dangerSoft,
  },
  stagingToggleLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  stagingField: {
    gap: 4,
  },
  stagingFieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: AppColors.textMuted,
  },
  sheetFooter: {
    paddingTop: Spacing.one,
  },
});
