import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { RolePageHeader } from '@/components/RolePageHeader';
import { SessionCard } from '@/components/SessionCard';
import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAssistantData } from '@/context/AssistantDataContext';
import { useAuth } from '@/context/AuthContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { getJakartaNowParts } from '@/utils/session-time';

export default function AssistantDashboardScreen() {
  const { profile } = useAuth();
  const { classes, sessions, attendance, permissionRequests, loading, error, fromCache, isOffline, retry } = useAssistantData();
  const today = getJakartaNowParts().date;
  const todaysSessions = useMemo(
    () => sessions
      .filter((session) => session.date === today)
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [sessions, today],
  );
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
        <View style={styles.greeting}>
          <View>
            <Text style={styles.eyebrow}>DASHBOARD ASISTEN</Text>
            <Text style={styles.title}>Halo, {profile?.name?.split(' ')[0] ?? 'Asisten'} 👋</Text>
            <Text style={styles.subtitle}>Pantau kegiatan praktikum hari ini.</Text>
          </View>
          <View style={styles.avatar}><AppIcon name="assistant" size={22} color={AppColors.primary} /></View>
        </View>

        <View style={styles.summaryGrid}>
          <SummaryCard icon="schedule" label="Total sesi" value={sessions.length} />
          <SummaryCard icon="time" label="Berlangsung" value={openCount} accent={openCount > 0} />
          <SummaryCard icon="permission" label="Izin menunggu" value={pendingCount} accent={pendingCount > 0} />
        </View>

        <View style={styles.actions}>
          <AppButton title="Tambah Sesi" onPress={navigateTo.assistantSessions} style={styles.actionButton} />
          <AppButton
            title="Lihat Rekap"
            variant="secondary"
            disabled={sessions.length === 0}
            onPress={() => {
              const session = todaysSessions[0] ?? sessions[0];
              if (session && profile) navigateTo.assistantRecap(profile.uid, session.id);
            }}
            style={styles.actionButton}
          />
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
                    {attendance.filter((record) => record.sessionId === session.id).length} praktikan hadir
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
            actionLabel="Tambah Sesi"
            onAction={navigateTo.assistantSessions}
          />
        )}

        <View style={styles.quickLinks}>
          <QuickLink label="Peta Laboratorium" onPress={navigateTo.labsMap} />
          <QuickLink label="Periksa Pengajuan Izin" onPress={navigateTo.assistantPermissions} />
        </View>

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
                  icon="check"
                  title={`${record.studentName} melakukan presensi`}
                  subtitle={`${record.studentIdentifier ?? 'Praktikan'} · ${record.attendanceTime ?? 'Waktu tidak tersedia'}`}
                  color={AppColors.success}
                />
              ))}
              {recentPermissions.map((request) => (
                <ActivityRow
                  key={`permission-${request.id}`}
                  icon="permission"
                  title={`${request.studentName} mengajukan izin`}
                  subtitle={`${request.practicalName} · ${
                    request.status === 'pending'
                      ? 'Menunggu keputusan'
                      : request.status === 'approved'
                        ? 'Diterima'
                        : 'Ditolak'
                  }`}
                  color={AppColors.info}
                />
              ))}
            </>
          )}
        </View>

        <View style={styles.classHint}>
          <AppIcon name="school" size={18} color={AppColors.primary} />
          <Text style={styles.classHintText}>{classes.length} kelas praktikum diampu</Text>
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

function QuickLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <AppButton
      title={label}
      variant="secondary"
      onPress={onPress}
      style={styles.quickButton}
    />
  );
}

function ActivityRow({ icon, title, subtitle, color }: { icon: 'check' | 'permission'; title: string; subtitle: string; color: string }) {
  return (
    <View style={styles.activityRow}>
      <View style={[styles.activityIcon, { backgroundColor: color === AppColors.success ? AppColors.successSoft : AppColors.infoSoft }]}>
        <AppIcon name={icon} size={16} color={color} />
      </View>
      <View style={styles.activityCopy}>
        <Text style={styles.activityTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.activitySubtitle} numberOfLines={1}>{subtitle}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.three, gap: Spacing.three, paddingBottom: 32 },
  greeting: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: AppColors.primary, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  title: { marginTop: 4, color: AppColors.text, fontSize: 21, fontWeight: '800' },
  subtitle: { marginTop: 3, color: AppColors.textMuted, fontSize: 12 },
  avatar: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: AppColors.primarySoft },
  summaryGrid: { flexDirection: 'row', gap: Spacing.two },
  summaryCard: { flex: 1, minHeight: 105, justifyContent: 'center', alignItems: 'center', gap: 6, padding: Spacing.two, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, ...CardShadow },
  summaryCardAccent: { borderColor: AppColors.warningSoft, backgroundColor: '#FFFBEB' },
  summaryValue: { color: AppColors.text, fontSize: 21, fontWeight: '800' },
  summaryLabel: { color: AppColors.textMuted, fontSize: 11, fontWeight: '600', textAlign: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.two },
  actionButton: { flex: 1 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, marginTop: Spacing.one },
  sectionTitle: { color: AppColors.text, fontSize: 16, fontWeight: '800' },
  countText: { minWidth: 28, paddingHorizontal: 8, paddingVertical: 5, borderRadius: Radius.pill, textAlign: 'center', backgroundColor: AppColors.primarySoft, color: AppColors.primary, fontWeight: '800' },
  sessionList: { gap: Spacing.two },
  attendanceCount: { color: AppColors.textMuted, fontSize: 12, fontWeight: '600' },
  quickLinks: { flexDirection: 'row', gap: Spacing.two },
  quickButton: { flex: 1 },
  activityCard: { padding: Spacing.three, gap: Spacing.three, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  activityIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill },
  activityCopy: { flex: 1, gap: 3 },
  activityTitle: { color: AppColors.text, fontSize: 12, fontWeight: '700' },
  activitySubtitle: { color: AppColors.textMuted, fontSize: 11 },
  emptyActivity: { color: AppColors.textMuted, fontSize: 13 },
  classHint: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.md, backgroundColor: AppColors.primarySoft },
  classHintText: { color: AppColors.primaryDark, fontSize: 13, fontWeight: '700' },
});
