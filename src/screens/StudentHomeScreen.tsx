import {
  useEffect,
  useMemo,
  useState } from 'react';
import { Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppIcon } from '@/components/AppIcon';
import { CheckCircleBadge } from '@/components/CheckCircleBadge';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { GradientFill } from '@/components/GradientFill';
import { LoadingState } from '@/components/LoadingState';
import { RolePageHeader } from '@/components/RolePageHeader';
import { SessionCard } from '@/components/SessionCard';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/context/StudentDataContext';
import { useStudentBillingData } from '@/hooks/use-student-billing-data';
import { navigateTo } from '@/navigation/AppNavigator';
import { formatActivityDateTime, getInitials } from '@/utils/format';
import { getEffectiveSessionStatus, getTimeBasedGreeting } from '@/utils/session-time';

export default function StudentHomeScreen() {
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
  const studentId = profile?.role === 'praktikan' ? profile.uid : undefined;
  const { fines } = useStudentBillingData(studentId);
  const unpaidFineCount = useMemo(
    () => fines.filter((fine) => fine.status === 'pending').length,
    [fines],
  );
  const [clockNow, setClockNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setClockNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const upcomingSession = useMemo(
    () =>
      sessions
        .filter((session) => getEffectiveSessionStatus(session) !== 'closed')
        .sort((a, b) => {
          if (a.status === 'open' && b.status !== 'open') return -1;
          if (b.status === 'open' && a.status !== 'open') return 1;
          return `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`);
        })[0],
    [sessions],
  );
  const sessionIds = useMemo(() => new Set(sessions.map((session) => session.id)), [sessions]);
  const recentActivities = useMemo(
    () => [
      ...attendance.filter((record) => sessionIds.has(record.sessionId)).map((record) => {
        const session = sessions.find((item) => item.id === record.sessionId);
        const fine = fines.find((item) => item.sessionId === record.sessionId);
        const isUnpaidLate = record.attendanceStatus === 'late' && fine && fine.status !== 'paid';
        return {
          id: `attendance-${record.id}`,
          kind: 'attendance' as const,
          title: session?.className ?? 'Sesi praktikum',
          detail: formatActivityDateTime(record.attendanceTime, { shortMonth: true }),
          timestamp: record.attendanceTime ?? '',
          status: isUnpaidLate
            ? 'Belum Lunas'
            : record.attendanceStatus === 'late'
              ? 'Terlambat'
              : record.attendanceStatus === 'excused_absence'
                ? 'Izin'
                : 'Hadir',
        };
      }),
      ...permissionRequests.map((request) => ({
        id: `permission-${request.id}`,
        kind: 'permission' as const,
        title: request.className,
        detail: formatActivityDateTime(request.createdAt, { shortMonth: true }),
        timestamp: request.createdAt ?? '',
        status: request.status === 'pending'
          ? 'Menunggu'
          : request.status === 'approved'
            ? 'Diterima'
            : 'Ditolak',
      })),
    ]
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 3),
    [attendance, fines, permissionRequests, sessions, sessionIds],
  );
  const presentCount = attendance.filter((record) =>
    sessionIds.has(record.sessionId) &&
    record.attendanceStatus !== 'late' &&
    record.attendanceStatus !== 'excused_absence',
  ).length;
  const permissionCount = permissionRequests.length;

  if (loading && sessions.length === 0 && memberships.length === 0) {
    return (
      <View style={styles.root}>
        <RolePageHeader title="Beranda" brand />
        <LoadingState title="Memuat beranda praktikan..." message="Menyiapkan kelas dan jadwal praktikum." />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <RolePageHeader title="Beranda" brand />
      <ScrollView contentContainerStyle={styles.content}>
        <ConnectionBanner
          isOffline={isOffline}
          fromCache={fromCache}
          error={error}
          onRetry={retry}
        />

        <View style={styles.greetingCard}>
          <GradientFill variant="primary" />
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(profile?.name ?? 'P')}</Text>
          </View>
          <View style={styles.greetingCopy}>
            <Text style={styles.greeting}>{getTimeBasedGreeting(clockNow)}</Text>
            <Text style={styles.name}>{profile?.name ?? 'Praktikan'}</Text>
            <Text style={styles.identity}>NIM {profile?.identifier ?? '-'}</Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Buka halaman tagihan denda"
          onPress={navigateTo.studentFines}
          style={({ pressed }) => [
            styles.billingCard,
            unpaidFineCount > 0 && styles.billingCardHighlight,
            pressed && styles.billingCardPressed,
          ]}>
          <View style={[styles.billingIcon, unpaidFineCount > 0 && styles.billingIconHighlight]}>
            <AppIcon name="receipt" size={18} color={AppColors.primary} />
          </View>
          <View style={styles.billingCopy}>
            <Text style={styles.billingTitle}>Tagihan Denda</Text>
            <Text style={styles.sectionHint}>
              {unpaidFineCount > 0
                ? `${unpaidFineCount} tagihan belum dibayar`
                : 'Tidak ada tagihan yang belum dibayar'}
            </Text>
            <Text style={styles.billingActionHint}>Ketuk untuk lihat</Text>
          </View>
          {unpaidFineCount > 0 ? (
            <View style={styles.billingBadge}>
              <GradientFill variant="danger" />
              <Text style={styles.billingBadgeText}>{unpaidFineCount}</Text>
            </View>
          ) : null}
        </Pressable>

        <View style={styles.summaryCard}>
          <SummaryItem icon="schedule" label="Total sesi" value={sessions.length} />
          <View style={styles.divider} />
          <SummaryItem
            icon="check"
            label="Hadir"
            value={presentCount}
          />
          <View style={styles.divider} />
          <SummaryItem icon="permission" label="Pengajuan izin" value={permissionCount} />
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Praktikum Berikutnya</Text>
          </View>
          {upcomingSession?.status === 'open' ? (
            <View style={styles.openPill}>
              <Text style={styles.openText}>Berlangsung</Text>
            </View>
          ) : null}
        </View>

        {upcomingSession && profile ? (() => {
          const upcomingRecord = attendance.find((record) => record.sessionId === upcomingSession.id);
          const upcomingFine = fines.find((fine) => fine.sessionId === upcomingSession.id);
          const upcomingAttendanceStatus =
            upcomingRecord?.attendanceStatus === 'late' && upcomingFine && upcomingFine.status !== 'paid'
              ? undefined
              : upcomingRecord?.attendanceStatus;
          return (
            <SessionCard
              session={upcomingSession}
              highlighted
              attendanceStatus={upcomingAttendanceStatus}
              attended={attendance.some((record) =>
                record.sessionId === upcomingSession.id &&
                record.attendanceStatus !== 'late' &&
                record.attendanceStatus !== 'excused_absence',
              )}
              permissionStatus={permissionRequests.find((request) => request.sessionId === upcomingSession.id)?.status}
              onPress={() => navigateTo.studentSessionDetail(profile.uid, upcomingSession.id)}
            />
          );
        })() : (
          <View style={styles.emptyCard}>
            <EmptyState
              icon="schedule"
              title={error ? 'Jadwal belum tersedia' : memberships.length === 0 ? 'Belum terdaftar di kelas' : 'Belum ada sesi berikutnya'}
              message={error ?? (memberships.length === 0
                ? 'Kelas praktikum untuk akunmu belum terdaftar. Hubungi asisten untuk bantuan.'
                : 'Jadwal sesi praktikum berikutnya akan muncul di sini.')}
              actionLabel={error ? 'Coba Lagi' : 'Lihat Praktikum'}
              onAction={error ? retry : navigateTo.studentPractikum}
            />
          </View>
        )}

        <View style={styles.activityCard}>
          <View style={styles.activityHeader}>
            <View>
              <Text style={styles.sectionTitle}>Aktivitas Terbaru</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigateTo.studentHistory(profile?.uid)}
              style={styles.historyLink}>
              <Text style={styles.historyLinkText}>Riwayat</Text>
              <AppIcon name="arrowRight" size={15} color={AppColors.primary} />
            </Pressable>
          </View>
          {recentActivities.length ? (
            recentActivities.map((activity) => {
              const isPresentCheck =
                activity.kind !== 'permission' &&
                activity.status !== 'Terlambat' &&
                activity.status !== 'Belum Lunas' &&
                activity.status !== 'Izin';
              const iconVariant =
                activity.status === 'Terlambat' || activity.status === 'Belum Lunas'
                  ? 'warning'
                  : activity.status === 'Ditolak'
                    ? 'danger'
                    : activity.kind === 'permission' || activity.status === 'Izin'
                      ? 'primary'
                      : 'success';
              const iconName =
                activity.kind === 'permission'
                  ? 'permission'
                  : activity.status === 'Terlambat' || activity.status === 'Belum Lunas'
                    ? 'time'
                    : activity.status === 'Izin'
                      ? 'permission'
                      : 'check';
              return (
                <View key={activity.id} style={styles.activityRow}>
                  {isPresentCheck ? (
                    <CheckCircleBadge size={34} iconSize={16} />
                  ) : (
                    <View style={styles.activityIcon}>
                      <GradientFill variant={iconVariant} />
                      <AppIcon name={iconName} size={16} color={AppColors.textOnPrimary} />
                    </View>
                  )}
                  <View style={styles.activityCopy}>
                    <Text style={styles.activityTitle} numberOfLines={1}>{activity.title}</Text>
                    <Text style={styles.activityMeta}>{activity.detail}</Text>
                  </View>
                  <Text style={[
                    styles.attendedLabel,
                    (activity.status === 'Terlambat' || activity.status === 'Belum Lunas') && styles.lateActivityLabel,
                    activity.status === 'Izin' && styles.excusedActivityLabel,
                    activity.kind === 'permission' && styles.permissionActivityLabel,
                    activity.status === 'Ditolak' && styles.rejectedActivityLabel,
                  ]}>{activity.status}</Text>
                </View>
              );
            })
          ) : (
            <Text style={styles.emptyActivity}>Aktivitas presensimu akan muncul di sini.</Text>
          )}
        </View>

        <View style={styles.mapCard}>
          <View style={styles.mapIcon}>
            <AppIcon name="map" size={18} color={AppColors.primary} />
          </View>
          <View style={styles.mapCopy}>
            <Text style={styles.mapTitle}>Peta Laboratorium</Text>
            <Text style={styles.sectionHint}>Lihat lokasi dan aktivitas laboratorium.</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Buka peta laboratorium"
            onPress={navigateTo.labsMap}
            style={styles.mapAction}>
            <AppIcon name="arrowRight" size={18} color={AppColors.primary} />
          </Pressable>
        </View>
      </ScrollView>

    </View>
  );
}

function SummaryItem({
  icon,
  label,
  value,
}: {
  icon: 'schedule' | 'check' | 'permission';
  label: string;
  value: number;
}) {
  return (
    <View style={styles.summaryItem}>
      <AppIcon name={icon} size={17} color={AppColors.primary} />
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingBottom: 112,
    gap: Spacing.three,
  },
  greetingCard: {
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    backgroundColor: AppColors.primary,
    ...CardShadow,
  },
  greetingCopy: { flex: 1, gap: 3 },
  greeting: { color: 'rgba(255,255,255,0.82)', fontSize: 12, fontWeight: '700' },
  name: { color: AppColors.textOnPrimary, fontSize: 21, fontWeight: '800' },
  identity: { color: 'rgba(255,255,255,0.85)', fontSize: 12 },
  avatar: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  avatarText: { color: AppColors.textOnPrimary, fontSize: 17, fontWeight: '800', textAlign: 'center', includeFontPadding: false },
  billingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two + 4,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.modalSurface,
    ...CardShadow,
  },
  billingCardHighlight: {
    borderColor: 'rgba(255, 42, 97, 0.35)',
    backgroundColor: AppColors.modalSurface,
  },
  billingCardPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  billingActionHint: {
    marginTop: 2,
    color: AppColors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  billingIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    backgroundColor: AppColors.primarySoft,
  },
  billingIconHighlight: {
    backgroundColor: '#FFFFFF',
  },
  billingCopy: { flex: 1 },
  billingTitle: { color: AppColors.text, fontSize: 13, fontWeight: '800' },
  billingBadge: {
    overflow: 'hidden',
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: AppColors.danger,
  },
  billingBadgeText: { color: AppColors.textOnPrimary, fontSize: 11, fontWeight: '800', textAlign: 'center', includeFontPadding: false },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
    ...CardShadow,
  },
  summaryItem: { flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: Spacing.one },
  summaryValue: { color: AppColors.text, fontSize: 19, fontWeight: '800' },
  summaryLabel: { color: AppColors.textMuted, fontSize: 10, fontWeight: '600', textAlign: 'center' },
  divider: { width: StyleSheet.hairlineWidth, height: 42, backgroundColor: AppColors.border },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  sectionTitle: { color: AppColors.text, fontSize: 16, fontWeight: '800' },
  sectionHint: { marginTop: 3, color: AppColors.textMuted, fontSize: 11 },
  openPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: AppColors.successSoft,
  },
  openText: { color: AppColors.success, fontSize: 10, fontWeight: '800' },
  emptyCard: {
    padding: Spacing.two,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  activityCard: {
    gap: Spacing.two + 2,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
    ...CardShadow,
  },
  activityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  historyLinkText: { color: AppColors.primary, fontSize: 12, fontWeight: '700' },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  activityIcon: {
    overflow: 'hidden',
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: AppColors.primary,
  },
  activityCopy: { flex: 1, gap: 3 },
  activityTitle: { color: AppColors.text, fontSize: 12, fontWeight: '700' },
  activityMeta: { color: AppColors.textMuted, fontSize: 10 },
  attendedLabel: { color: AppColors.success, fontSize: 11, fontWeight: '800' },
  lateActivityLabel: { color: AppColors.warning },
  permissionActivityIcon: { backgroundColor: AppColors.infoSoft },
  lateActivityIcon: { backgroundColor: AppColors.warningSoft },
  excusedActivityIcon: { backgroundColor: AppColors.infoSoft },
  permissionActivityLabel: { color: AppColors.info },
  rejectedActivityLabel: { color: AppColors.danger },
  excusedActivityLabel: { color: AppColors.info },
  emptyActivity: { color: AppColors.textMuted, fontSize: 12 },
  mapCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two + 4,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  mapIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    backgroundColor: AppColors.primarySoft,
  },
  mapCopy: { flex: 1 },
  mapTitle: { color: AppColors.text, fontSize: 13, fontWeight: '800' },
  mapAction: { padding: Spacing.two },
});
