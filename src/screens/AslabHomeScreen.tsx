import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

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
import { formatRupiah, useAslabData } from '@/context/AslabDataContext';
import { useAuth } from '@/context/AuthContext';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { navigateTo } from '@/navigation/AppNavigator';
import { formatDate, formatTimeRange, getInitials } from '@/utils/format';
import {
  getEffectiveSessionStatus,
  getTimeBasedGreeting,
  sortSessionsByLatestMeeting,
} from '@/utils/session-time';

export default function AslabHomeScreen() {
  const { profile } = useAuth();
  const { isOffline } = useNetworkStatus();
  const { labs, classes, sessions, fines, payments, studentsCount, loading, error } = useAslabData();
  const [clockNow, setClockNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setClockNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const ongoingSessions = useMemo(
    () =>
      sortSessionsByLatestMeeting(
        sessions.filter((session) => getEffectiveSessionStatus(session, clockNow) === 'open'),
      ),
    [sessions, clockNow],
  );

  const recentActivities = useMemo(
    () => sortSessionsByLatestMeeting(sessions).slice(0, 3),
    [sessions],
  );

  const totalPaid = useMemo(
    () =>
      payments
        .filter((item) => item.status === 'success')
        .reduce((sum, item) => sum + item.amount, 0),
    [payments],
  );

  const pendingAmount = useMemo(
    () => fines.filter((item) => item.status === 'pending').reduce((sum, item) => sum + item.amount, 0),
    [fines],
  );

  if (!profile || profile.role !== 'aslab') {
    return (
      <EmptyState
        icon="lock"
        title="Akses Aslab diperlukan"
        message="Masuk dengan akun yang memiliki role Aslab."
      />
    );
  }

  if (loading && labs.length === 0 && classes.length === 0) {
    return (
      <View style={styles.root}>
        <RolePageHeader title="Beranda" />
        <LoadingState title="Memuat beranda aslab..." message="Menyiapkan data lab, kelas, dan keuangan." />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <RolePageHeader title="Beranda" />
      <ScrollView contentContainerStyle={styles.content}>
        <ConnectionBanner isOffline={isOffline} fromCache={false} error={error} />

        <View style={styles.greetingCard}>
          <GradientFill variant="primary" />
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(profile.name)}</Text>
          </View>
          <View style={styles.greetingCopy}>
            <Text style={styles.greeting}>{getTimeBasedGreeting(clockNow)}</Text>
            <Text style={styles.name}>{profile.name}</Text>
            <Text style={styles.identity}>NIM {profile.identifier}</Text>
          </View>
        </View>

        <View style={styles.summaryCard}>
          <SummaryItem icon="location" label="Lab" value={labs.length} />
          <View style={styles.divider} />
          <SummaryItem icon="school" label="Kelas" value={classes.length} />
          <View style={styles.divider} />
          <SummaryItem icon="person" label="Praktikan" value={studentsCount} />
          <View style={styles.divider} />
          <SummaryItem icon="time" label="Dibuka" value={ongoingSessions.length} />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Buka detail riwayat keuangan"
          onPress={navigateTo.aslabFinance}
          style={({ pressed }) => [styles.financeCard, pressed && styles.pressed]}>
          <View style={styles.financeTopRow}>
            <View style={styles.financeIcon}>
              <AppIcon name="receipt" size={18} color={AppColors.primary} />
            </View>
            <View style={styles.financeCopy}>
              <Text style={styles.financeTitle}>Riwayat Keuangan</Text>
              <Text style={styles.financeActionHint}>Ketuk untuk lihat detail</Text>
            </View>
            <AppIcon name="arrowRight" size={16} color={AppColors.textMuted} />
          </View>
          <View style={styles.financeSubGrid}>
            <View style={styles.financeSubCard}>
              <Text style={styles.financeSubLabel}>Terbayar</Text>
              <Text style={[styles.financeSubValue, { color: AppColors.success }]} numberOfLines={1}>
                {formatRupiah(totalPaid)}
              </Text>
            </View>
            <View style={styles.financeSubCard}>
              <Text style={styles.financeSubLabel}>Tertunda</Text>
              <Text style={[styles.financeSubValue, { color: AppColors.warning }]} numberOfLines={1}>
                {formatRupiah(pendingAmount)}
              </Text>
            </View>
          </View>
        </Pressable>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Kelas yang Berlangsung</Text>
          {ongoingSessions.length > 0 ? (
            <View style={styles.openPill}>
              <Text style={styles.openText}>{ongoingSessions.length} berlangsung</Text>
            </View>
          ) : null}
        </View>

        {ongoingSessions.length > 0 ? (
          <View style={styles.sessionList}>
            {ongoingSessions.slice(0, 3).map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                highlighted
                onPress={() => navigateTo.aslabSession(session.id)}
              />
            ))}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <EmptyState
              icon="schedule"
              title="Belum ada kelas berlangsung"
              message="Sesi praktikum yang sedang dibuka asisten akan tampil di sini."
            />
          </View>
        )}

        <View style={styles.activityCard}>
          <View style={styles.activityHeader}>
            <Text style={styles.sectionTitle}>Riwayat Aktivitas</Text>
            <Pressable
              accessibilityRole="button"
              onPress={navigateTo.aslabHistory}
              style={styles.historyLink}>
              <Text style={styles.historyLinkText}>Riwayat</Text>
              <AppIcon name="arrowRight" size={15} color={AppColors.primary} />
            </Pressable>
          </View>
          {recentActivities.length > 0 ? (
            recentActivities.map((session) => {
              const effectiveStatus = getEffectiveSessionStatus(session, clockNow);
              const isFinished = effectiveStatus === 'closed';
              const statusLabel =
                effectiveStatus === 'open'
                  ? 'Berlangsung'
                  : effectiveStatus === 'closed'
                    ? 'Selesai'
                    : 'Terjadwal';
              return (
                <Pressable
                  key={session.id}
                  accessibilityRole="button"
                  onPress={() => navigateTo.aslabSession(session.id)}
                  style={({ pressed }) => [styles.activityRow, pressed && styles.pressed]}>
                  {isFinished ? (
                    <CheckCircleBadge size={34} iconSize={16} />
                  ) : (
                    <View style={styles.activityIcon}>
                      <GradientFill variant={effectiveStatus === 'open' ? 'primary' : 'warning'} />
                      <AppIcon
                        name={effectiveStatus === 'open' ? 'schedule' : 'time'}
                        size={16}
                        color={AppColors.textOnPrimary}
                      />
                    </View>
                  )}
                  <View style={styles.activityCopy}>
                    <Text style={styles.activityTitle} numberOfLines={1}>
                      {session.className}
                    </Text>
                    <Text style={styles.activityMeta}>
                      {formatDate(session.date, { shortMonth: true })}, {formatTimeRange(session.startTime, session.endTime)}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.activityStatusLabel,
                      effectiveStatus === 'open' && styles.activityOpenLabel,
                      effectiveStatus === 'scheduled' && styles.activityScheduledLabel,
                    ]}>
                    {statusLabel}
                  </Text>
                </Pressable>
              );
            })
          ) : (
            <Text style={styles.emptyActivity}>Riwayat aktivitas kelas akan muncul di sini.</Text>
          )}
        </View>

        <View style={styles.mapCard}>
          <View style={styles.mapIcon}>
            <AppIcon name="map" size={18} color={AppColors.primary} />
          </View>
          <View style={styles.mapCopy}>
            <Text style={styles.mapTitle}>Peta Laboratorium</Text>
            <Text style={styles.mapHint}>Lihat lokasi dan aktivitas laboratorium.</Text>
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
  icon: 'location' | 'school' | 'person' | 'time';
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
    paddingBottom: 40,
    gap: Spacing.three,
  },
  greetingCard: {
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    backgroundColor: AppColors.primary,
    ...CardShadow,
  },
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
  avatarText: {
    color: AppColors.textOnPrimary,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    includeFontPadding: false,
  },
  greetingCopy: { flex: 1, gap: 3 },
  greeting: { color: 'rgba(255,255,255,0.82)', fontSize: 12, fontWeight: '700' },
  name: { color: AppColors.textOnPrimary, fontSize: 21, fontWeight: '800' },
  identity: { color: 'rgba(255,255,255,0.85)', fontSize: 12 },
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
  financeCard: {
    gap: Spacing.two + 2,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
    ...CardShadow,
  },
  financeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
  },
  financeIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    backgroundColor: AppColors.primarySoft,
  },
  financeCopy: { flex: 1, gap: 2 },
  financeTitle: { color: AppColors.text, fontSize: 14, fontWeight: '800' },
  financeActionHint: { color: AppColors.primary, fontSize: 11, fontWeight: '700' },
  financeSubGrid: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  financeSubCard: {
    flex: 1,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.two,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.modalSurface,
    gap: 2,
  },
  financeSubLabel: { color: AppColors.textMuted, fontSize: 11, fontWeight: '700' },
  financeSubValue: { fontSize: 14, fontWeight: '800' },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  sectionTitle: { color: AppColors.text, fontSize: 16, fontWeight: '800' },
  openPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: AppColors.successSoft,
  },
  openText: { color: AppColors.success, fontSize: 11, fontWeight: '800' },
  sessionList: { gap: Spacing.two },
  emptyCard: {
    padding: Spacing.two,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  activityCard: {
    padding: Spacing.three,
    gap: Spacing.two + 4,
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
    borderRadius: Radius.pill,
    backgroundColor: AppColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityCopy: { flex: 1, gap: 2 },
  activityTitle: { color: AppColors.text, fontSize: 13, fontWeight: '700' },
  activityMeta: { color: AppColors.textMuted, fontSize: 11 },
  activityStatusLabel: { color: AppColors.success, fontSize: 11, fontWeight: '800' },
  activityOpenLabel: { color: AppColors.primaryDark },
  activityScheduledLabel: { color: AppColors.warning },
  emptyActivity: { color: AppColors.textMuted, fontSize: 12 },
  mapCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
    ...CardShadow,
  },
  mapIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    backgroundColor: AppColors.primarySoft,
  },
  mapCopy: { flex: 1, gap: 2 },
  mapTitle: { color: AppColors.text, fontSize: 14, fontWeight: '800' },
  mapHint: { color: AppColors.textMuted, fontSize: 11 },
  mapAction: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.primarySoft,
  },
  pressed: { opacity: 0.82 },
});
