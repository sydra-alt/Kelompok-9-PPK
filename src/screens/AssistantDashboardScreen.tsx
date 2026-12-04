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
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { RolePageHeader } from '@/components/RolePageHeader';
import { SessionCard } from '@/components/SessionCard';
import { AppIcon } from '@/components/AppIcon';
import { CheckCircleBadge } from '@/components/CheckCircleBadge';
import { GradientFill } from '@/components/GradientFill';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAssistantData } from '@/context/AssistantDataContext';
import { useAuth } from '@/context/AuthContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { formatActivityDateTime, getInitials } from '@/utils/format';
import { getEffectiveSessionStatus, getJakartaNowParts, getTimeBasedGreeting } from '@/utils/session-time';

export default function AssistantDashboardScreen() {
  const { profile } = useAuth();
  const { sessions, attendance, permissionRequests, loading, error, fromCache, isOffline, retry } = useAssistantData();
  const [clockNow, setClockNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setClockNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const today = getJakartaNowParts().date;
  const todaysSessions = useMemo(() => {
    const statusOrder = { open: 0, scheduled: 1, closed: 2 } as const;
    return sessions
      .filter((session) => session.date === today)
      .sort((a, b) => {
        const orderDiff =
          statusOrder[getEffectiveSessionStatus(a, clockNow)] -
          statusOrder[getEffectiveSessionStatus(b, clockNow)];
        if (orderDiff !== 0) return orderDiff;
        return a.startTime.localeCompare(b.startTime);
      });
  }, [sessions, today, clockNow]);
  const openCount = sessions.filter((session) => session.status === 'open').length;
  const pendingCount = permissionRequests.filter((request) => request.status === 'pending').length;
  const recentAttendance = [...attendance]
    .sort((a, b) => (b.attendanceTime ?? '').localeCompare(a.attendanceTime ?? ''))
    .slice(0, 3);
  const recentPermissions = [...permissionRequests]
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    .slice(0, 3);

  return (
    <View style={styles.root}>
      <RolePageHeader title="Beranda" brand />
      <ScrollView contentContainerStyle={styles.content}>
        <ConnectionBanner isOffline={isOffline} fromCache={fromCache} error={error} onRetry={retry} />
        <View style={styles.greetingCard}>
          <GradientFill variant="primary" />
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(profile?.name ?? 'Asisten')}</Text>
          </View>
          <View style={styles.greetingCopy}>
            <Text style={styles.eyebrow}>{getTimeBasedGreeting(clockNow)}</Text>
            <Text style={styles.title}>{profile?.name ?? 'Asisten'}</Text>
            <Text style={styles.greetingSubtitle}>NIM {profile?.identifier ?? '-'}</Text>
          </View>
        </View>

        <View style={styles.summaryGrid}>
          <SummaryCard icon="schedule" label="Total sesi" value={sessions.length} />
          <SummaryCard icon="time" label="Berlangsung" value={openCount} accent={openCount > 0} />
          <SummaryCard icon="permission" label="Izin menunggu" value={pendingCount} accent={pendingCount > 0} />
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Sesi Hari Ini</Text>
            <Text style={styles.subtitle}>Jadwal yang perlu dipantau.</Text>
          </View>
          <Text style={styles.countText}>{todaysSessions.length}</Text>
        </View>
        {todaysSessions.length ? (
          <View style={styles.sessionList}>
            {todaysSessions.slice(0, 4).map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                onPress={() => navigateTo.assistantSession(profile?.uid ?? '', session.id)}
                footer={
                  <Text style={styles.attendanceCount}>
                    {attendance.filter((record) =>
                      record.sessionId === session.id &&
                      record.attendanceStatus !== 'late' &&
                      record.attendanceStatus !== 'excused_absence',
                    ).length} praktikan hadir
                  </Text>
                }
              />
            ))}
          </View>
        ) : (
          <EmptyState
            icon="schedule"
            title={loading ? 'Memuat sesi...' : 'Tidak ada sesi hari ini'}
            message="Sesi praktikum untuk hari ini akan tampil di bagian ini."
          />
        )}

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Aktivitas terbaru</Text>
            <Text style={styles.subtitle}>Presensi dan pengajuan izin.</Text>
          </View>
        </View>
        <View style={styles.activityCard}>
          {recentAttendance.length === 0 && recentPermissions.length === 0 ? (
            <Text style={styles.emptyActivity}>Aktivitas terbaru akan muncul di sini.</Text>
          ) : (
            <>
              {recentAttendance.map((record) => (
                <ActivityRow
                  key={`attendance-${record.id}`}
                  icon={record.attendanceStatus === 'late' ? 'time' : 'check'}
                  title={`${record.studentName} ${record.attendanceStatus === 'late' ? 'terlambat' : 'hadir'}`}
                  subtitle={formatActivityDateTime(record.attendanceTime, { shortMonth: true })}
                  color={record.attendanceStatus === 'late' ? AppColors.warning : AppColors.success}
                />
              ))}
              {recentPermissions.map((request) => (
                <ActivityRow
                  key={`permission-${request.id}`}
                  icon="permission"
                  title={`${request.studentName} mengajukan izin`}
                  subtitle={`${formatActivityDateTime(request.createdAt, { shortMonth: true })} (${
                    request.status === 'pending'
                      ? 'Menunggu keputusan'
                      : request.status === 'approved'
                        ? 'Diterima'
                        : 'Ditolak'
                  })`}
                  color={AppColors.info}
                />
              ))}
            </>
          )}
        </View>

        <View style={styles.mapCard}>
          <View style={styles.mapIcon}>
            <AppIcon name="map" size={18} color={AppColors.primary} />
          </View>
          <View style={styles.mapCopy}>
            <Text style={styles.mapTitle}>Peta Laboratorium</Text>
            <Text style={styles.subtitle}>Lihat lokasi dan aktivitas laboratorium.</Text>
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

function SummaryCard({ icon, label, value, accent = false }: { icon: 'schedule' | 'time' | 'permission'; label: string; value: number; accent?: boolean }) {
  return (
    <View style={[styles.summaryCard, accent && styles.summaryCardAccent]}>
      <AppIcon name={icon} size={17} color={accent ? AppColors.warning : AppColors.primary} />
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function ActivityRow({ icon, title, subtitle, color }: { icon: 'check' | 'time' | 'permission'; title: string; subtitle: string; color: string }) {
  return (
    <View style={styles.activityRow}>
      {icon === 'check' ? (
        <CheckCircleBadge size={34} iconSize={16} />
      ) : (
        <View style={[styles.activityIcon, { backgroundColor: color }]}>
          <GradientFill variant={icon === 'time' ? 'warning' : 'primary'} />
          <AppIcon name={icon} size={16} color={AppColors.textOnPrimary} />
        </View>
      )}
      <View style={styles.activityCopy}>
        <Text style={styles.activityTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.activitySubtitle} numberOfLines={1}>{subtitle}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.three, gap: Spacing.three, paddingBottom: 32 },
  greetingCard: { overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three, borderRadius: Radius.lg, backgroundColor: AppColors.primary, ...CardShadow },
  greetingCopy: { flex: 1 },
  eyebrow: { color: 'rgba(255,255,255,0.82)', fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  title: { marginTop: 4, color: AppColors.textOnPrimary, fontSize: 21, fontWeight: '800' },
  subtitle: { marginTop: 3, color: AppColors.textMuted, fontSize: 12 },
  greetingSubtitle: { marginTop: 3, color: 'rgba(255,255,255,0.85)', fontSize: 12 },
  avatar: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' },
  avatarText: { color: AppColors.textOnPrimary, fontSize: 17, fontWeight: '800' },
  summaryGrid: { flexDirection: 'row', gap: Spacing.two },
  summaryCard: { flex: 1, minHeight: 105, justifyContent: 'center', alignItems: 'center', gap: 6, padding: Spacing.two, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, ...CardShadow },
  summaryCardAccent: { borderColor: AppColors.warningSoft, backgroundColor: '#FFFBEB' },
  summaryValue: { color: AppColors.text, fontSize: 21, fontWeight: '800' },
  summaryLabel: { color: AppColors.textMuted, fontSize: 11, fontWeight: '600', textAlign: 'center' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, marginTop: Spacing.one },
  sectionTitle: { color: AppColors.text, fontSize: 16, fontWeight: '800' },
  countText: { minWidth: 28, paddingHorizontal: 8, paddingVertical: 5, borderRadius: Radius.pill, textAlign: 'center', backgroundColor: AppColors.primarySoft, color: AppColors.primary, fontWeight: '800' },
  sessionList: { gap: Spacing.two },
  attendanceCount: { color: AppColors.textMuted, fontSize: 12, fontWeight: '600' },
  activityCard: { padding: Spacing.three, gap: Spacing.three, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  activityIcon: { width: 34, height: 34, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill },
  activityCopy: { flex: 1, gap: 3 },
  activityTitle: { color: AppColors.text, fontSize: 12, fontWeight: '700' },
  activitySubtitle: { color: AppColors.textMuted, fontSize: 11 },
  emptyActivity: { color: AppColors.textMuted, fontSize: 13 },
  mapCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two + 4, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  mapIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, backgroundColor: AppColors.primarySoft },
  mapCopy: { flex: 1 },
  mapTitle: { color: AppColors.text, fontSize: 13, fontWeight: '800' },
  mapAction: { padding: Spacing.two },
});
