import { useMemo, useState } from 'react';
import {
  FlatList,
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
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { FeedbackToastLayer } from '@/components/FeedbackToastProvider';
import { GradientFill } from '@/components/GradientFill';
import { LabFormModal } from '@/components/LabFormModal';
import { LoadingState } from '@/components/LoadingState';
import { AnimatedModal, ModalMotion } from '@/components/ModalMotion';
import { RolePageHeader } from '@/components/RolePageHeader';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { formatRupiah, useAslabData } from '@/context/AslabDataContext';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { getErrorMessage } from '@/services/errors';
import {
  bulkCreateLabs,
  createLab,
  DEFAULT_GRACE_PERIOD_MINUTES,
  DEFAULT_LATE_FINE_AMOUNT,
  deleteLab,
  updateLab,
  validateLabInput,
  type LabInput,
} from '@/services/lab-service';
import type { Lab } from '@/types';
import {
  buildLabInputFromRow,
  downloadCsvTemplate,
  getMappedImportRows,
  LAB_HEADER_ALIASES,
  LAB_REVIEW_FIELDS,
  LAB_TEMPLATE,
  pickAndReadCsvText,
} from '@/utils/aslab-csv';

interface FeedbackState {
  type: FeedbackType;
  title: string;
  message: string;
}

interface StagingLabRow {
  id: string;
  values: string[];
  accepted: boolean;
}

export default function AslabLabsScreen() {
  const { isOffline } = useNetworkStatus();
  const { labs, loading, error } = useAslabData();

  const [searchQuery, setSearchQuery] = useState('');
  const [fabOpen, setFabOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingLab, setEditingLab] = useState<Lab | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lab | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [stagingRows, setStagingRows] = useState<StagingLabRow[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const filteredLabs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = [...labs].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    if (!q) return list;
    return list.filter((lab) => {
      const target = `${lab.name} ${lab.courseName ?? ''} ${lab.building ?? ''}`.toLowerCase();
      return target.includes(q);
    });
  }, [labs, searchQuery]);

  const handleOpenManual = () => {
    setFabOpen(false);
    setEditingLab(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (lab: Lab) => {
    setEditingLab(lab);
    setFormOpen(true);
  };

  const handleSubmitLab = async (input: LabInput) => {
    if (editingLab) {
      await updateLab(editingLab.id, input);
      setFeedback({
        type: 'success',
        title: 'Laboratorium Diperbarui',
        message: `${input.name} berhasil diperbarui.`,
      });
    } else {
      await createLab(input);
      setFeedback({
        type: 'success',
        title: 'Laboratorium Ditambahkan',
        message: `${input.name} berhasil disimpan.`,
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteLab(deleteTarget.id);
      setFeedback({
        type: 'success',
        title: 'Laboratorium Dihapus',
        message: `${deleteTarget.name} telah dihapus.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        title: 'Gagal Menghapus',
        message: getErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const ok = await downloadCsvTemplate(
        'template-laboratorium.csv',
        LAB_TEMPLATE,
        'Unduh Template Laboratorium (CSV)',
      );
      if (ok) {
        setFeedback({
          type: 'success',
          title: 'Template Diunduh',
          message: 'Template CSV laboratorium siap digunakan.',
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
      const rows = getMappedImportRows(text, LAB_HEADER_ALIASES, 'template-laboratorium.csv');
      setStagingRows(
        rows.map((values, index) => ({
          id: `lab-import-${index}-${Date.now()}`,
          values: [
            values[0] ?? '',
            values[1] ?? '',
            values[2] ?? '',
            values[3] ?? '',
            values[4] ?? '',
            values[5] || '100',
            values[6] || String(DEFAULT_GRACE_PERIOD_MINUTES),
            values[7] || String(DEFAULT_LATE_FINE_AMOUNT),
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

  const handleUpdateStagingValue = (rowId: string, fieldIndex: number, text: string) => {
    setStagingRows((prev) =>
      prev
        ? prev.map((row) => {
            if (row.id !== rowId) return row;
            const nextValues = [...row.values];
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
        message: 'Pilih minimal satu laboratorium untuk diimpor.',
      });
      return;
    }

    const inputs: LabInput[] = [];
    for (let index = 0; index < acceptedRows.length; index += 1) {
      const built = buildLabInputFromRow(acceptedRows[index].values);
      const validation = validateLabInput(built);
      if (validation) {
        setFeedback({
          type: 'warning',
          title: `Baris Terpilih ke-${index + 1} Tidak Valid`,
          message: validation,
        });
        return;
      }
      inputs.push(built);
    }

    setSubmitting(true);
    try {
      await bulkCreateLabs(inputs);
      setStagingRows(null);
      setFeedback({
        type: 'success',
        title: 'Impor Berhasil',
        message: `${inputs.length} laboratorium berhasil ditambahkan.`,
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

  const renderLabItem = ({ item }: { item: Lab }) => {
    const graceMinutes = item.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES;
    const fineAmount = item.lateFineAmount ?? DEFAULT_LATE_FINE_AMOUNT;

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleBlock}>
            <Text style={styles.labName}>{item.name}</Text>
            {item.courseName ? (
              <Text style={styles.courseName}>{item.courseName}</Text>
            ) : null}
            <Text style={styles.buildingText}>
              {item.building?.trim() || 'Gedung belum diatur'}
            </Text>
          </View>

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => handleOpenEdit(item)}
              hitSlop={8}
              style={styles.iconActionBtn}
            >
              <AppIcon name="edit" size={17} color={AppColors.primary} />
            </Pressable>
            <Pressable
              onPress={() => setDeleteTarget(item)}
              hitSlop={8}
              style={[styles.iconActionBtn, styles.deleteActionBtn]}
            >
              <AppIcon name="delete" size={17} color={AppColors.danger} />
            </Pressable>
          </View>
        </View>

        <View style={styles.coordsBox}>
          <AppIcon name="location" size={14} color={AppColors.primary} />
          <Text style={styles.coordsText}>
            {item.latitude.toFixed(6)}, {item.longitude.toFixed(6)}
          </Text>
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metricPill}>
            <Text style={styles.metricLabel}>Radius</Text>
            <Text style={styles.metricValue}>{item.radiusMeters} m</Text>
          </View>
          <View style={styles.metricPill}>
            <Text style={styles.metricLabel}>Toleransi</Text>
            <Text style={styles.metricValue}>{graceMinutes} menit</Text>
          </View>
          <View style={styles.metricPill}>
            <Text style={styles.metricLabel}>Denda</Text>
            <Text style={styles.metricValue}>{formatRupiah(fineAmount)}</Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <RolePageHeader title="Laboratorium" />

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
            placeholder="Cari laboratorium, mata kuliah, atau gedung..."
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

      {loading && labs.length === 0 ? (
        <LoadingState message="Memuat daftar laboratorium..." />
      ) : (
        <FlatList
          data={filteredLabs}
          keyExtractor={(item) => item.id}
          renderItem={renderLabItem}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListEmptyComponent={
            <EmptyState
              icon="lab"
              title={searchQuery ? 'Laboratorium Tidak Ditemukan' : 'Belum Ada Laboratorium'}
              message={
                searchQuery
                  ? 'Coba kata kunci nama laboratorium, mata kuliah, atau gedung lain.'
                  : 'Tekan tombol + di kanan bawah untuk menambahkan laboratorium secara manual atau impor CSV.'
              }
            />
          }
          ListFooterComponent={
            <View style={styles.footerContainer}>
              <Pressable
                onPress={handleDownloadTemplate}
                style={({ pressed }) => [styles.templateTextButton, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.templateTextButtonLabel}>
                  Unduh Template Laboratorium (CSV)
                </Text>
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

      <LabFormModal
        visible={formOpen}
        initialData={editingLab}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSubmitLab}
      />

      <ConfirmDeleteModal
        visible={Boolean(deleteTarget)}
        title="Hapus Laboratorium?"
        message={
          deleteTarget
            ? `Laboratorium "${deleteTarget.name}" akan dihapus permanen. Kelas yang terhubung perlu diperbarui.`
            : ''
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
      />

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
                <Text style={styles.modalTitle}>Tinjau Impor Laboratorium</Text>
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

                  {LAB_REVIEW_FIELDS.map((field, fieldIndex) => (
                    <View key={field.label} style={styles.stagingField}>
                      <Text style={styles.stagingFieldLabel}>{field.label}</Text>
                      <TextInput
                        value={row.values[fieldIndex] ?? ''}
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
                    : `Simpan ${stagingRows?.filter((r) => r.accepted).length ?? 0} Laboratorium`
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
  labName: {
    fontSize: 16,
    fontWeight: '700',
    color: AppColors.text,
  },
  courseName: {
    fontSize: 13,
    fontWeight: '600',
    color: AppColors.primary,
  },
  buildingText: {
    fontSize: 13,
    color: AppColors.textMuted,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: AppColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteActionBtn: {
    backgroundColor: AppColors.dangerSoft,
  },
  coordsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: AppColors.neutralSoft,
    paddingHorizontal: Spacing.two,
    paddingVertical: 6,
    borderRadius: Radius.md,
  },
  coordsText: {
    fontSize: 12,
    fontWeight: '500',
    color: AppColors.text,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
  metricPill: {
    flex: 1,
    backgroundColor: AppColors.neutralSoft,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.two,
    paddingVertical: 6,
    gap: 2,
  },
  metricLabel: {
    fontSize: 11,
    color: AppColors.textMuted,
  },
  metricValue: {
    fontSize: 12,
    fontWeight: '700',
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  sheetTitleGroup: {
    flex: 1,
    gap: 2,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: AppColors.text,
  },
  sheetSubtitle: {
    fontSize: 13,
    color: AppColors.textMuted,
  },
  modalCloseButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: AppColors.neutralSoft,
    alignItems: 'center',
    justifyContent: 'center',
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
  sheetFooter: {
    paddingTop: Spacing.one,
  },
  fullWidthButton: {
    width: '100%',
  },
});
