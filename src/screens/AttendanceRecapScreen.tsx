import {
  useLocalSearchParams } from 'expo-router';
import { useMemo,
  useState } from 'react';
import { Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text, AppTextInput as TextInput } from '@/components/app-text';
import { AppIcon } from '@/components/AppIcon';
import { CheckCircleBadge } from '@/components/CheckCircleBadge';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { GradientFill } from '@/components/GradientFill';
import { LoadingState } from '@/components/LoadingState';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAssistantData } from '@/context/AssistantDataContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { formatClock, formatDate } from '@/utils/format';

/**
 * FR-06 & Sprint 2 — Rekap presensi mandiri asisten berbasis Cloud Firestore real-time.
 * Menampilkan identitas praktikan, sesi praktikum, tanggal, dan waktu presensi.
 */
export default function AttendanceRecapScreen() {
  const { assistantId, sessionId } = useLocalSearchParams<{
    assistantId: string;
    sessionId: string;
  }>();
  const [filter, setFilter] = useState<'hadir' | 'terlambat' | 'izin' | 'lainnya'>('hadir');
  const [search, setSearch] = useState('');

  const {
    sessions,
    attendance,
    permissionRequests,
    members,
    loading,
    error,
    fromCache,
    isOffline,
    retry,
  } = useAssistantData();

  const selectedSession = useMemo(() => sessions.find((session) => session.id === sessionId), [sessions, sessionId]);
  const sessionRecords = attendance.filter((record) => record.sessionId === sessionId);
  const sessionPermissions = permissionRequests.filter((request) => request.sessionId === sessionId);
  const records = sessionRecords.filter((record) =>
    filter === 'hadir'
      ? record.attendanceStatus !== 'late' && record.attendanceStatus !== 'excused_absence'
      : filter === 'terlambat'
        ? record.attendanceStatus === 'late'
      : filter === 'izin'
        ? record.attendanceStatus === 'excused_absence'
        : false,
  );
  const otherRequests = filter === 'lainnya'
    ? sessionPermissions.filter((request) => request.status !== 'approved')
    : [];
  const absentMembers = filter === 'lainnya' && selectedSession?.status === 'closed'
    ? members.filter((member) =>
        member.classId === selectedSession.classId &&
        !sessionRecords.some((record) => record.studentId === member.studentId) &&
        !sessionPermissions.some((request) => request.studentId === member.studentId),
      )
    : [];
  const permissionRecords = filter === 'izin'
    ? sessionPermissions.filter((request) => request.status === 'approved' &&
        !sessionRecords.some((record) => record.studentId === request.studentId && record.attendanceStatus === 'excused_absence'))
    : [];
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const matchesSearch = (name: string, identifier: string) =>
    !normalizedSearch || `${name} ${identifier}`.toLocaleLowerCase().includes(normalizedSearch);
  const visibleRecords = records.filter((record) =>
    matchesSearch(record.studentName, record.studentIdentifier ?? record.studentId),
  );
  const visibleOtherRequests = otherRequests.filter((request) =>
    matchesSearch(request.studentName, request.studentIdentifier),
  );
  const visibleAbsentMembers = absentMembers.filter((member) =>
    matchesSearch(member.studentName, member.studentIdentifier),
  );
  const visiblePermissionRecords = permissionRecords.filter((request) =>
    matchesSearch(request.studentName, request.studentIdentifier),
  );

  if (loading && !selectedSession) {
    return <LoadingState title="Memuat rekap kehadiran..." />;
  }

  if (!selectedSession) {
    return (
      <View style={styles.content}>
        <EmptyState
          icon="checklist"
          title="Sesi tidak ditemukan"
          message="Kembali ke daftar sesi dan buka rekap dari detail sesi yang dipilih."
          actionLabel="Kembali ke Dashboard"
          onAction={() => navigateTo.assistantHome(assistantId)}
        />
      </View>
    );
  }

  const filteredTotal = visibleRecords.length + visiblePermissionRecords.length + visibleOtherRequests.length + visibleAbsentMembers.length;
  const filterTitle =
    filter === 'hadir'
      ? 'Total praktikan hadir'
      : filter === 'terlambat'
        ? 'Total praktikan terlambat'
        : filter === 'izin'
          ? 'Total praktikan izin'
          : 'Total status lainnya';

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heading}>
        <Text style={styles.title}>{selectedSession.className}</Text>
        <Text style={styles.subtitle}>{selectedSession.practicalName}</Text>
        <Text style={styles.subtitle}>{formatDate(selectedSession.date)}</Text>
      </View>

      <ConnectionBanner
        isOffline={isOffline}
        fromCache={fromCache}
        error={error}
        onRetry={retry}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.filterRow}>
        {(['hadir', 'terlambat', 'izin', 'lainnya'] as const).map((value) => (
          <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: filter === value }}
            onPress={() => setFilter(value)} style={[styles.filterChip, filter === value && styles.filterChipSelected]}>
            {filter === value ? <GradientFill variant="primary" /> : null}
            <Text style={[styles.filterText, filter === value && styles.filterTextSelected]}>
              {value === 'hadir' ? 'Hadir' : value === 'terlambat' ? 'Terlambat' : value === 'izin' ? 'Izin' : 'Lainnya'}
            </Text>
          </Pressable>
        ))}
        </View>
      </ScrollView>
      <View style={styles.searchWrap}>
        <AppIcon name="search" size={18} color={AppColors.textMuted} />
        <TextInput
          accessibilityLabel="Cari nama atau NIM praktikan"
          placeholder="Cari nama atau NIM"
          placeholderTextColor={AppColors.textMuted}
          value={search}
          onChangeText={setSearch}
          style={styles.searchInput}
        />
      </View>

      {selectedSession ? (
        <>
          <View style={styles.totalRow}>
            <View>
              <Text style={styles.totalLabel}>{filterTitle}</Text>
              <Text style={styles.totalValue}>
                {filteredTotal} <Text style={styles.totalUnit}>orang</Text>
              </Text>
            </View>
            {filter === 'hadir' ? (
              <CheckCircleBadge size={40} iconSize={20} />
            ) : (
              <View style={[styles.totalIcon, filter === 'terlambat' && styles.totalIconWarning]}>
                <GradientFill variant={filter === 'terlambat' ? 'warning' : 'primary'} />
                <AppIcon
                  name={filter === 'terlambat' ? 'time' : filter === 'izin' ? 'permission' : 'person'}
                  size={20}
                  color={AppColors.textOnPrimary}
                />
              </View>
            )}
          </View>

          {visibleRecords.length > 0 ? (
            <View style={styles.recordsCard}>
              {visibleRecords.map((record, index) => {
                const datePart = record.attendanceTime?.split('T')[0] ?? '';
                const formattedDate = /^\d{4}-\d{2}-\d{2}$/.test(datePart)
                  ? formatDate(datePart)
                  : '-';

                return (
                  <View
                    key={record.id}
                    style={[
                      styles.recordRow,
                      index === visibleRecords.length - 1 && styles.lastRecordRow,
                    ]}>
                    <View style={styles.indexBadge}>
                      <Text style={styles.indexText}>{String(index + 1).padStart(2, '0')}</Text>
                    </View>
                    <View style={styles.studentInfo}>
                      <Text style={styles.studentName}>{record.studentName}</Text>
                      <Text style={styles.studentId}>
                        {record.studentIdentifier
                          ? `NIM ${record.studentIdentifier}`
                          : `UID: ${record.studentId}`}
                      </Text>
                      <Text style={[styles.statusLabel, record.attendanceStatus === 'late' && styles.statusLabelLate]}>
                        {record.attendanceStatus === 'late'
                          ? `Terlambat ${record.lateMinutes ?? 0} menit`
                          : 'Tepat waktu'}
                      </Text>
                    </View>
                    <View style={styles.timeColumn}>
                      <Text style={styles.timeValue}>
                        {record.attendanceTime ? `${formatClock(record.attendanceTime)} WIB` : '—'}
                      </Text>
                      <Text style={styles.timeLabel}>{formattedDate}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : visiblePermissionRecords.length + visibleOtherRequests.length + visibleAbsentMembers.length > 0 ? (
            <View style={styles.recordsCard}>
              {[...visiblePermissionRecords.map((request) => ({ name: request.studentName, identifier: request.studentIdentifier, status: 'Izin disetujui' })),
                ...visibleOtherRequests.map((request) => ({ name: request.studentName, identifier: request.studentIdentifier, status: request.status === 'pending' ? 'Menunggu keputusan' : 'Izin ditolak' })),
                ...visibleAbsentMembers.map((member) => ({ name: member.studentName, identifier: member.studentIdentifier, status: 'Tidak hadir tanpa izin' }))].map((item, index) => (
                <View key={`${item.identifier}-${item.status}`} style={[styles.recordRow, index > 0 && styles.lastRecordRow]}>
                  <View style={styles.studentInfo}>
                    <Text style={styles.studentName}>{item.name}</Text>
                    <Text style={styles.studentId}>NIM {item.identifier}</Text>
                  </View>
                  <Text style={styles.timeValue}>{item.status}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <EmptyState
                icon="time"
                title={filter === 'hadir' ? 'Belum ada praktikan hadir' : filter === 'izin' ? 'Belum ada izin disetujui' : 'Belum ada status lainnya'}
                message={filter === 'hadir' ? 'Presensi praktikan pada sesi ini akan ditampilkan di sini.' : 'Belum ada praktikan dengan status ini pada sesi tersebut.'}
              />
            </View>
          )}

        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingBottom: Spacing.six,
    gap: Spacing.three,
  },
  heading: {
    marginBottom: Spacing.two,
  },
  eyebrow: {
    color: AppColors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginBottom: Spacing.one,
  },
  title: {
    color: AppColors.text,
    fontSize: 24,
    fontWeight: '800',
  },
  subtitle: {
    color: AppColors.textMuted,
    fontSize: 13,
    marginTop: Spacing.one,
    lineHeight: 18,
  },
  filterRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  searchWrap: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  searchInput: {
    flex: 1,
    minHeight: 46,
    color: AppColors.text,
  },
  filterChip: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  filterChipSelected: {
    backgroundColor: AppColors.primary,
    borderColor: AppColors.primary,
  },
  filterText: {
    color: AppColors.neutral,
    fontSize: 13,
    fontWeight: '600',
  },
  filterTextSelected: {
    color: AppColors.textOnPrimary,
    fontWeight: '700',
  },
  sectionLabel: {
    color: AppColors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  sessionPicker: {
    gap: Spacing.two,
    paddingBottom: Spacing.two,
  },
  sessionChoice: {
    width: 180,
    padding: Spacing.three,
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: Radius.lg,
    backgroundColor: AppColors.surface,
  },
  sessionChoiceSelected: {
    backgroundColor: AppColors.primary,
    borderColor: AppColors.primary,
  },
  choiceHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  choiceClass: {
    color: AppColors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  choiceBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: AppColors.textMuted,
    backgroundColor: AppColors.background,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  choiceBadgeSelected: {
    color: AppColors.textOnPrimary,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  choiceName: {
    color: AppColors.text,
    fontSize: 13,
    fontWeight: '700',
    marginTop: Spacing.one,
  },
  choiceDate: {
    color: AppColors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  choiceTextSelected: {
    color: AppColors.textOnPrimary,
  },
  sessionCard: {
    padding: Spacing.three + 2,
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: Radius.lg,
    backgroundColor: AppColors.surface,
    ...CardShadow,
  },
  sessionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  sessionText: {
    flex: 1,
  },
  sessionName: {
    color: AppColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  sessionMeta: {
    color: AppColors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  sessionTopic: {
    color: AppColors.primary,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  sessionLabMeta: {
    color: AppColors.primaryDark,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
    ...CardShadow,
  },
  totalLabel: {
    color: AppColors.textMuted,
    fontSize: 12,
  },
  totalValue: {
    color: AppColors.primary,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 2,
  },
  totalUnit: {
    color: AppColors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  locationSummary: {
    color: AppColors.success,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  totalIcon: {
    width: 40,
    height: 40,
    overflow: 'hidden',
    borderRadius: Radius.pill,
    backgroundColor: AppColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalIconWarning: {
    backgroundColor: AppColors.warning,
  },
  totalIconText: {
    color: AppColors.success,
    fontSize: 18,
    fontWeight: '800',
  },
  listHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.two,
  },
  listTitle: {
    color: AppColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  listCount: {
    color: AppColors.textMuted,
    fontSize: 12,
  },
  recordsCard: {
    paddingHorizontal: Spacing.three,
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: Radius.lg,
    backgroundColor: AppColors.surface,
    ...CardShadow,
  },
  recordRow: {
    minHeight: 72,
    paddingVertical: Spacing.two + 4,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two + 4,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.border,
  },
  lastRecordRow: {
    borderBottomWidth: 0,
  },
  indexBadge: {
    width: 32,
    height: 32,
    borderRadius: Radius.md,
    backgroundColor: AppColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  indexText: {
    color: AppColors.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    color: AppColors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  studentId: {
    color: AppColors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  statusLabel: {
    color: AppColors.success,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  statusLabelLate: {
    color: AppColors.warning,
  },
  recordLocationBox: {
    marginTop: 6,
    gap: 4,
  },
  recordLocationBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  distanceBadge: {
    backgroundColor: AppColors.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  distanceBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: AppColors.primaryDark,
  },
  validBadge: {
    backgroundColor: AppColors.successSoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  validBadgeWarning: {
    backgroundColor: AppColors.warningSoft,
  },
  validBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: AppColors.success,
  },
  validBadgeTextWarning: {
    color: AppColors.warning,
  },
  coordText: {
    fontSize: 10,
    color: AppColors.textMuted,
  },
  noLocationText: {
    fontSize: 11,
    color: AppColors.textMuted,
    fontStyle: 'italic',
    marginTop: 4,
  },
  timeColumn: {
    alignItems: 'flex-end',
  },
  timeValue: {
    color: AppColors.success,
    fontSize: 13,
    fontWeight: '800',
  },
  timeLabel: {
    color: AppColors.textMuted,
    fontSize: 10,
    marginTop: 2,
    textAlign: 'right',
  },
  emptyCard: {
    borderWidth: 1,
    borderColor: AppColors.border,
    borderRadius: Radius.lg,
    backgroundColor: AppColors.surface,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    marginTop: Spacing.two,
    backgroundColor: AppColors.primarySoft,
    borderRadius: Radius.md,
  },
  noteIcon: {
    fontSize: 16,
  },
  noteText: {
    flex: 1,
    color: AppColors.primaryDark,
    fontSize: 11,
    lineHeight: 16,
  },
});
