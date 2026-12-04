import {
  router,
  useLocalSearchParams } from 'expo-router';
import { useMemo,
  useState } from 'react';
import { FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { AppIcon } from '@/components/AppIcon';
import { CheckCircleBadge } from '@/components/CheckCircleBadge';
import { EmptyState } from '@/components/EmptyState';
import { GradientFill, type GradientVariant } from '@/components/GradientFill';
import { LoadingState } from '@/components/LoadingState';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/context/StudentDataContext';
import { useStudentBillingData } from '@/hooks/use-student-billing-data';
import { navigateTo } from '@/navigation/AppNavigator';
import type { AttendanceRecord, PermissionRequest, PracticeSession } from '@/types';
import type { FineRecord } from '@/types/payments';
import { formatClock, formatDate } from '@/utils/format';
import { getJakartaNowParts } from '@/utils/session-time';

type HistoryStatus = 'present' | 'late' | 'excused' | 'absent' | 'pending';

interface HistoryEntry {
  session: PracticeSession;
  record?: AttendanceRecord;
  permission?: PermissionRequest;
  status: HistoryStatus;
}

function getHistoryStatus(
  record: AttendanceRecord | undefined,
  permission: PermissionRequest | undefined,
  session: PracticeSession,
  fine?: FineRecord,
): HistoryStatus {
  if (record?.attendanceStatus === 'excused_absence') return 'excused';
  if (record?.attendanceStatus === 'late') {
    return fine && fine.status !== 'paid' ? 'pending' : 'late';
  }
  if (record) return 'present';
  if (permission?.status === 'approved') return 'excused';
  return session.status === 'closed' ? 'absent' : 'pending';
}

const HISTORY_META: Record<
  HistoryStatus,
  { label: string; color: string; background: string; icon: string; gradient?: GradientVariant }
> = {
  present: {
    label: 'Hadir',
    color: AppColors.success,
    background: AppColors.successSoft,
    icon: 'success',
    gradient: 'success',
  },
  late: {
    label: 'Terlambat',
    color: AppColors.warning,
    background: AppColors.warningSoft,
    icon: 'time',
    gradient: 'warning',
  },
  excused: {
    label: 'Izin Disetujui',
    color: AppColors.primaryDark,
    background: AppColors.primarySoft,
    icon: 'permission',
    gradient: 'primary',
  },
  absent: {
    label: 'Tidak Hadir',
    color: AppColors.danger,
    background: AppColors.dangerSoft,
    icon: 'close',
    gradient: 'danger',
  },
  pending: {
    label: 'Belum Presensi',
    color: AppColors.warning,
    background: AppColors.warningSoft,
    icon: 'pending',
    gradient: 'warning',
  },
};

const STATUS_FILTERS: { value: HistoryStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'present', label: 'Hadir' },
  { value: 'late', label: 'Terlambat' },
  { value: 'excused', label: 'Izin' },
  { value: 'absent', label: 'Tidak Hadir' },
  { value: 'pending', label: 'Belum Presensi' },
];

const TIME_FILTERS = [
  { value: 'all', label: 'Semua' },
  { value: 'today', label: 'Hari ini' },
  { value: 'week', label: 'Minggu ini' },
  { value: 'month', label: 'Bulan ini' },
] as const;
type TimeFilter = (typeof TIME_FILTERS)[number]['value'];

/** FR-07 (Sprint 2) — Riwayat kehadiran praktikan secara real-time dari Firestore. */
export default function StudentAttendanceHistoryScreen() {
  const { classId: routeClassId } = useLocalSearchParams<{ classId?: string }>();
  const { profile } = useAuth();
  const {
    memberships,
    sessions,
    attendance,
    permissionRequests,
    loading,
    error,
    fromCache,
    isOffline,
    retry,
  } = useStudentData();
  const { fines } = useStudentBillingData(profile?.role === 'praktikan' ? profile.uid : undefined);
  const [classFilterState, setClassFilterState] = useState(() => ({
    routeClassId,
    value: routeClassId ?? 'all',
  }));
  const selectedClassId = classFilterState.routeClassId === routeClassId
    ? classFilterState.value
    : routeClassId ?? 'all';
  const setSelectedClassId = (value: string) => {
    setClassFilterState({ routeClassId, value });
  };
  const [selectedTime, setSelectedTime] = useState<TimeFilter>('all');
  const [selectedStatus, setSelectedStatus] = useState<HistoryStatus | 'all'>('all');

  const entries = useMemo<HistoryEntry[]>(() => {
    if (!profile || profile.role !== 'praktikan') return [];
    const recordBySession = new Map(attendance.map((r) => [r.sessionId, r]));
    const permissionBySession = new Map(permissionRequests.map((p) => [p.sessionId, p]));
    const fineBySession = new Map(fines.map((f) => [f.sessionId, f]));

    return sessions
      .filter(
        (session) =>
          session.status !== 'scheduled' ||
          recordBySession.has(session.id) ||
          permissionBySession.has(session.id),
      )
      .map((session) => {
        const record = recordBySession.get(session.id);
        const permission = permissionBySession.get(session.id);
        const fine = fineBySession.get(session.id);
        const status = getHistoryStatus(record, permission, session, fine);
        return { session, record, permission, status };
      })
      .sort((a, b) => {
        const aTime = a.record?.attendanceTime ?? `${a.session.date}T${a.session.startTime}:00`;
        const bTime = b.record?.attendanceTime ?? `${b.session.date}T${b.session.startTime}:00`;
        return bTime.localeCompare(aTime);
      });
  }, [profile, sessions, attendance, permissionRequests, fines]);

  const classOptions = useMemo(
    () => memberships.filter(
      (membership, index, list) =>
        list.findIndex((item) => item.classId === membership.classId) === index,
    ),
    [memberships],
  );
  const today = getJakartaNowParts().date;
  const [year, month, day] = today.split('-').map(Number);
  const todayDate = new Date(Date.UTC(year, month - 1, day));
  const weekday = todayDate.getUTCDay();
  const monday = new Date(todayDate);
  monday.setUTCDate(todayDate.getUTCDate() - (weekday === 0 ? 6 : weekday - 1));
  const mondayKey = `${monday.getUTCFullYear()}-${String(monday.getUTCMonth() + 1).padStart(2, '0')}-${String(monday.getUTCDate()).padStart(2, '0')}`;
  const visibleEntries = useMemo(
    () => entries.filter((entry) =>
      (selectedClassId === 'all' || entry.session.classId === selectedClassId) &&
      (selectedTime === 'all' ||
        (selectedTime === 'today' && entry.session.date === today) ||
        (selectedTime === 'week' && entry.session.date >= mondayKey && entry.session.date <= today) ||
        (selectedTime === 'month' &&
          entry.session.date.startsWith(today.slice(0, 7)) &&
          entry.session.date <= today)) &&
      (selectedStatus === 'all' || entry.status === selectedStatus),
    ),
    [entries, selectedClassId, selectedTime, selectedStatus, today, mondayKey],
  );

  if (!profile || profile.role !== 'praktikan') {
    return (
      <EmptyState
        icon="search"
        title="Akses Praktikan Diperlukan"
        message="Silakan masuk menggunakan akun praktikan untuk melihat riwayat kehadiran."
        actionLabel="Kembali ke Login"
        onAction={navigateTo.roleSelection}
      />
    );
  }

  if (loading && sessions.length === 0 && attendance.length === 0) {
    return (
      <LoadingState
        title="Memuat riwayat kehadiran..."
        message="Menyiapkan riwayat kehadiranmu."
      />
    );
  }

  if (error && sessions.length === 0 && attendance.length === 0) {
    return (
      <EmptyState
        icon="warning"
        title="Gagal memuat riwayat"
        message={error}
        actionLabel="Coba Lagi"
        onAction={retry}
      />
    );
  }

  const presentCount = visibleEntries.filter((e) => e.status === 'present').length;
  const excusedCount = visibleEntries.filter((e) => e.status === 'excused').length;
  const absentCount = visibleEntries.filter((e) => e.status === 'absent').length;
  const counted = visibleEntries.filter((e) =>
    e.status === 'present' || e.status === 'late' || e.status === 'excused' || e.status === 'absent',
  ).length;
  const rate = counted > 0 ? Math.round(((presentCount + excusedCount) / counted) * 100) : 0;

  return (
    <FlatList
      data={visibleEntries}
      keyExtractor={(item) => item.session.id}
      contentContainerStyle={styles.listContent}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListHeaderComponent={
        <View style={styles.headerBlock}>
          <ConnectionBanner
            isOffline={isOffline}
            fromCache={fromCache}
            error={error}
            onRetry={retry}
          />

          {entries.length > 0 ? (
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>Ringkasan Kehadiran</Text>
              <View style={styles.summaryRow}>
                <SummaryItem value={String(presentCount)} label="Hadir" color={AppColors.success} />
                <SummaryItem
                  value={String(excusedCount)}
                  label="Izin"
                  color={AppColors.primaryDark}
                />
                <SummaryItem
                  value={String(absentCount)}
                  label="Tidak Hadir"
                  color={AppColors.danger}
                />
                <SummaryItem value={`${rate}%`} label="Kehadiran" color={AppColors.primary} />
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${rate}%` }]} />
              </View>
            </View>
          ) : null}
          <View style={styles.filterSection}>
            <Text style={styles.filterTitle}>Kelas</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              <FilterChip
                label="Semua kelas"
                selected={selectedClassId === 'all'}
                onPress={() => setSelectedClassId('all')}
              />
              {classOptions.map((membership) => (
                <FilterChip
                  key={membership.classId}
                  label={membership.className}
                  selected={selectedClassId === membership.classId}
                  onPress={() => setSelectedClassId(membership.classId)}
                />
              ))}
            </ScrollView>

            <Text style={styles.filterTitle}>Waktu</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {TIME_FILTERS.map((item) => (
                <FilterChip
                  key={item.value}
                  label={item.label}
                  selected={selectedTime === item.value}
                  onPress={() => setSelectedTime(item.value)}
                />
              ))}
            </ScrollView>

            <Text style={styles.filterTitle}>Status</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.statusFilterRow}>
              {STATUS_FILTERS.map((item) => (
                <FilterChip
                  key={item.value}
                  label={item.label}
                  selected={selectedStatus === item.value}
                  onPress={() => setSelectedStatus(item.value)}
                />
              ))}
              </View>
            </ScrollView>
          </View>
        </View>
      }
      renderItem={({ item }) => (
        <HistoryItem
          entry={item}
          onPress={() => navigateTo.studentSessionDetail(profile.uid, item.session.id)}
        />
      )}
      ListEmptyComponent={
        entries.length > 0 ? (
          <EmptyState
            icon="search"
            title="Tidak ada catatan yang cocok"
            message="Ubah filter kelas, waktu, atau status untuk melihat catatan lainnya."
            actionLabel="Hapus Filter"
            onAction={() => {
              setSelectedClassId('all');
              setSelectedTime('all');
              setSelectedStatus('all');
            }}
          />
        ) : (
          <EmptyState
            icon="schedule"
            title="Belum ada riwayat"
            message="Riwayat kehadiran akan muncul setelah ada sesi praktikum yang dibuka untuk kelasmu."
            actionLabel="Kembali ke Beranda"
            onAction={() => router.back()}
          />
        )
      }
    />
  );
}

function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.filterChip, selected && styles.filterChipSelected]}>
      <Text style={[styles.filterChipText, selected && styles.filterChipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function SummaryItem({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <View style={styles.summaryItem}>
      <Text style={[styles.summaryValue, { color }]}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function HistoryItem({ entry, onPress }: { entry: HistoryEntry; onPress: () => void }) {
  const meta = HISTORY_META[entry.status];
  const detailText = entry.record
    ? entry.record.attendanceStatus === 'excused_absence'
      ? 'Izin ketidakhadiran disetujui; tidak dikenai denda'
      : entry.record.attendanceTime
        ? `${entry.record.attendanceStatus === 'late' ? `Terlambat ${entry.record.lateMinutes ?? 0} menit · ` : ''}Presensi pukul ${formatClock(entry.record.attendanceTime)} WIB`
        : 'Data waktu presensi tidak tersedia'
    : entry.status === 'excused'
      ? 'Izin ketidakhadiran disetujui asisten'
      : entry.permission?.status === 'pending'
        ? 'Pengajuan izin sedang menunggu keputusan asisten'
        : entry.status === 'pending'
          ? 'Sesi masih dibuka — segera lakukan presensi'
          : 'Tidak ada catatan presensi';

  return (
    <Pressable
      testID={`history-item-${entry.session.id}`}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
      {entry.status === 'present' ? (
        <CheckCircleBadge size={40} iconSize={18} />
      ) : (
        <View style={[styles.itemIcon, { backgroundColor: meta.color }]}>
          {meta.gradient ? <GradientFill variant={meta.gradient} /> : null}
          <AppIcon name={meta.icon} size={18} color={AppColors.textOnPrimary} />
        </View>
      )}
      <View style={styles.itemBody}>
        <Text style={styles.itemTitle}>{entry.session.className}</Text>
        <Text style={styles.itemMeta}>
          {formatDate(entry.session.date, { shortMonth: true })}
        </Text>
        <Text style={styles.itemTime}>{detailText}</Text>
      </View>
      <View style={[styles.itemBadge, { backgroundColor: meta.background }]}>
        <Text style={[styles.itemBadgeText, { color: meta.color }]}>{meta.label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  listContent: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  headerBlock: {
    gap: Spacing.three,
    marginBottom: Spacing.three,
  },
  filterSection: {
    gap: Spacing.two,
  },
  filterTitle: {
    color: AppColors.text,
    fontSize: 12,
    fontWeight: '800',
  },
  chipRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  statusFilterRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  filterChipSelected: {
    borderColor: AppColors.primary,
    backgroundColor: AppColors.primary,
  },
  filterChipText: {
    color: AppColors.neutral,
    fontSize: 11,
    fontWeight: '600',
  },
  filterChipTextSelected: {
    color: AppColors.textOnPrimary,
  },
  separator: {
    height: Spacing.two + 4,
  },
  summaryCard: {
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    padding: Spacing.four,
    gap: Spacing.two + 2,
    ...CardShadow,
  },
  summaryTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: AppColors.text,
  },
  summarySubtitle: {
    fontSize: 13,
    color: AppColors.textMuted,
    marginTop: -6,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two + 2,
    borderRadius: Radius.md,
    backgroundColor: AppColors.background,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  summaryLabel: {
    fontSize: 11,
    color: AppColors.textMuted,
    fontWeight: '600',
  },
  progressTrack: {
    height: 8,
    borderRadius: Radius.pill,
    backgroundColor: AppColors.neutralSoft,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.pill,
    backgroundColor: AppColors.primary,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
  },
  pressed: {
    opacity: 0.88,
  },
  itemIcon: {
    overflow: 'hidden',
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemIconText: {
    fontSize: 18,
    fontWeight: '800',
  },
  itemBody: {
    flex: 1,
    gap: 2,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: AppColors.text,
  },
  itemMeta: {
    fontSize: 12,
    color: AppColors.textMuted,
  },
  itemTime: {
    fontSize: 12,
    color: AppColors.neutral,
    marginTop: 2,
  },
  itemBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  itemBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
