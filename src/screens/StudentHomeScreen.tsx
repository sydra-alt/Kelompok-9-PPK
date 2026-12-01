import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { RolePageHeader } from '@/components/RolePageHeader';
import { SessionCard } from '@/components/SessionCard';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/context/StudentDataContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { getInitials } from '@/utils/format';
import { getEffectiveSessionStatus } from '@/utils/session-time';

export default function StudentHomeScreen() {
  const { profile } = useAuth();
  const {
    memberships,
    sessions,
    attendance,
    permissionRequests,
    classNamesLabel,
    loading,
    error,
    fromCache,
    isOffline,
    retry,
  } = useStudentData();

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
  const recentActivities = useMemo(
    () => [
      ...attendance.map((record) => {
        const session = sessions.find((item) => item.id === record.sessionId);
        return {
          id: `attendance-${record.id}`,
          kind: 'attendance' as const,
          title: session ? `${session.practicalName} · ${session.className}` : 'Sesi praktikum',
          detail: record.attendanceTime ?? 'Presensi tercatat',
          timestamp: record.attendanceTime ?? '',
          status: 'Hadir',
        };
      }),
      ...permissionRequests.map((request) => ({
        id: `permission-${request.id}`,
        kind: 'permission' as const,
        title: `Izin · ${request.practicalName}`,
        detail: request.createdAt ?? 'Pengajuan tersimpan',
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
    [attendance, permissionRequests, sessions],
  );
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
          <View style={styles.greetingCopy}>
            <Text style={styles.greeting}>Halo, {profile?.name?.split(' ')[0] ?? 'Praktikan'} 👋</Text>
            <Text style={styles.name}>{profile?.name ?? 'Praktikan'}</Text>
            <Text style={styles.identity}>
              {profile?.identifier ?? '-'}{classNamesLabel ? ` · ${classNamesLabel}` : ''}
            </Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(profile?.name ?? 'P')}</Text>
          </View>
        </View>

        <View style={styles.summaryCard}>
          <SummaryItem icon="schedule" label="Total sesi" value={sessions.length} />
          <View style={styles.divider} />
          <SummaryItem icon="check" label="Hadir" value={attendance.length} />
          <View style={styles.divider} />
          <SummaryItem icon="permission" label="Pengajuan izin" value={permissionCount} />
        </View>

        <View style={styles.quickAccess}>
          <AppButton
            title="Praktikum"
            icon="book"
            variant="secondary"
            onPress={navigateTo.studentPractikum}
            style={styles.quickButton}
          />
          <AppButton
            title="Ajukan Izin"
            icon="permission"
            variant="secondary"
            onPress={navigateTo.studentPermissions}
            style={styles.quickButton}
          />
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Praktikum Berikutnya</Text>
            <Text style={styles.sectionHint}>Jadwal terdekat dari kelas yang kamu ikuti.</Text>
          </View>
          {upcomingSession?.status === 'open' ? (
            <View style={styles.openPill}>
              <View style={styles.openDot} />
              <Text style={styles.openText}>Berlangsung</Text>
            </View>
          ) : null}
        </View>

        {upcomingSession && profile ? (
          <SessionCard
            session={upcomingSession}
            attended={attendance.some((record) => record.sessionId === upcomingSession.id)}
            permissionStatus={permissionRequests.find((request) => request.sessionId === upcomingSession.id)?.status}
            onPress={() => navigateTo.studentSessionDetail(profile.uid, upcomingSession.id)}
            footer={
              <AppButton
                title="Detail Sesi"
                icon="arrowRight"
                variant="secondary"
                onPress={() => navigateTo.studentSessionDetail(profile.uid, upcomingSession.id)}
              />
            }
          />
        ) : (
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
              <Text style={styles.sectionHint}>Catatan presensi dan izinmu.</Text>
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
            recentActivities.map((activity) => (
                <View key={activity.id} style={styles.activityRow}>
                  <View style={[styles.activityIcon, activity.kind === 'permission' && styles.permissionActivityIcon]}>
                    <AppIcon
                      name={activity.kind === 'permission' ? 'permission' : 'check'}
                      size={15}
                      color={activity.kind === 'permission' ? AppColors.info : AppColors.success}
                    />
                  </View>
                  <View style={styles.activityCopy}>
                    <Text style={styles.activityTitle} numberOfLines={1}>{activity.title}</Text>
                    <Text style={styles.activityMeta}>{activity.detail}</Text>
                  </View>
                  <Text style={[
                    styles.attendedLabel,
                    activity.kind === 'permission' && styles.permissionActivityLabel,
                    activity.status === 'Ditolak' && styles.rejectedActivityLabel,
                  ]}>{activity.status}</Text>
                </View>
            ))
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

      <Pressable
        testID="student-scan-qr-fab"
        accessibilityRole="button"
        accessibilityLabel="Scan QR"
        onPress={navigateTo.studentQrScanner}
        style={({ pressed }) => [styles.scanFab, pressed && styles.pressed]}>
        <AppIcon name="qr" size={19} color={AppColors.textOnPrimary} />
        <Text style={styles.scanFabText}>Scan QR</Text>
      </Pressable>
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
  root: { flex: 1, backgroundColor: AppColors.background },
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingBottom: 112,
    gap: Spacing.three,
  },
  greetingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  avatarText: { color: AppColors.textOnPrimary, fontSize: 17, fontWeight: '800' },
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
  quickAccess: { flexDirection: 'row', gap: Spacing.two },
  quickButton: { flex: 1 },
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
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: AppColors.successSoft,
  },
  openDot: { width: 6, height: 6, borderRadius: Radius.pill, backgroundColor: AppColors.success },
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
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: AppColors.successSoft,
  },
  activityCopy: { flex: 1, gap: 3 },
  activityTitle: { color: AppColors.text, fontSize: 12, fontWeight: '700' },
  activityMeta: { color: AppColors.textMuted, fontSize: 10 },
  attendedLabel: { color: AppColors.success, fontSize: 11, fontWeight: '800' },
  permissionActivityIcon: { backgroundColor: AppColors.infoSoft },
  permissionActivityLabel: { color: AppColors.info },
  rejectedActivityLabel: { color: AppColors.danger },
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
  scanFab: {
    position: 'absolute',
    right: Spacing.three,
    bottom: Spacing.three,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    backgroundColor: AppColors.primary,
    ...CardShadow,
  },
  scanFabText: { color: AppColors.textOnPrimary, fontSize: 14, fontWeight: '800' },
  pressed: { opacity: 0.78 },
});
