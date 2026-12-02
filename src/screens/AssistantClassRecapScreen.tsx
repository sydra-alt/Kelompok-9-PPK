import {
  useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppIcon } from '@/components/AppIcon';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAssistantData } from '@/context/AssistantDataContext';
import { useAuth } from '@/context/AuthContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { formatDate, formatTimeRange } from '@/utils/format';
import { getSessionMeetingNumbers, sortSessionsByLatestMeeting } from '@/utils/session-time';

export default function AssistantClassRecapScreen() {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const { profile } = useAuth();
  const { classes, sessions, attendance, loading } = useAssistantData();
  const classInfo = classes.find((item) => item.id === classId);
  const classSessions = useMemo(
    () => sortSessionsByLatestMeeting(sessions.filter((session) => session.classId === classId)),
    [sessions, classId],
  );
  const meetingNumbers = useMemo(() => getSessionMeetingNumbers(classSessions), [classSessions]);

  if (loading && !classInfo) return <LoadingState title="Memuat rekap kelas..." />;
  if (!classInfo) {
    return <EmptyState icon="school" title="Kelas tidak ditemukan" message="Kelas ini tidak tersedia pada akun asistenmu." />;
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heading}>
        <Text style={styles.title}>{classInfo.name}</Text>
        <Text style={styles.subtitle}>{classInfo.practicalName} · {classSessions.length} pertemuan</Text>
      </View>
      {classSessions.length ? classSessions.map((session) => {
        const records = attendance.filter((record) => record.sessionId === session.id);
        const onTimeCount = records.filter((record) =>
          record.attendanceStatus !== 'late' && record.attendanceStatus !== 'excused_absence',
        ).length;
        const lateCount = records.filter((record) => record.attendanceStatus === 'late').length;
        const excusedCount = records.filter((record) => record.attendanceStatus === 'excused_absence').length;
        return (
          <View key={session.id} style={styles.sessionCard}>
            <View style={styles.sessionHeader}>
              <View style={styles.sessionCopy}>
                <Text style={styles.meetingLabel}>Pertemuan {meetingNumbers.get(session.id) ?? '-'}</Text>
                <Text style={styles.date}>{formatDate(session.date)}</Text>
                <Text style={styles.meta}>{formatTimeRange(session.startTime, session.endTime)}</Text>
              </View>
            </View>
            <View style={styles.countRow}>
              <CountChip label="Hadir" value={onTimeCount} color={AppColors.success} />
              <CountChip label="Terlambat" value={lateCount} color={AppColors.warning} />
              <CountChip label="Izin" value={excusedCount} color={AppColors.info} />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => profile && navigateTo.assistantRecap(profile.uid, session.id)}
              style={({ pressed }) => [styles.detailLink, pressed && styles.pressed]}>
              <Text style={styles.detailText}>Lihat daftar praktikan</Text>
              <AppIcon name="arrowRight" size={16} color={AppColors.primary} />
            </Pressable>
          </View>
        );
      }) : (
        <EmptyState icon="schedule" title="Belum ada rekap" message="Rekap akan tampil setelah kelas memiliki pertemuan." />
      )}
    </ScrollView>
  );
}

function CountChip({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.countChip}>
      <Text style={[styles.countValue, { color }]}>{value}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.three, gap: Spacing.three },
  heading: { gap: 4 },
  title: { color: AppColors.text, fontSize: 20, fontWeight: '800' },
  subtitle: { color: AppColors.textMuted, fontSize: 12 },
  sessionCard: { padding: Spacing.three, gap: Spacing.two, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, ...CardShadow },
  sessionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sessionCopy: { gap: 3 },
  meetingLabel: { color: AppColors.primaryDark, fontSize: 14, fontWeight: '800' },
  date: { color: AppColors.text, fontSize: 13, fontWeight: '700' },
  meta: { color: AppColors.textMuted, fontSize: 11 },
  countRow: { flexDirection: 'row', gap: Spacing.two },
  countChip: { flex: 1, alignItems: 'center', paddingVertical: Spacing.two, borderRadius: Radius.md, backgroundColor: AppColors.background },
  countValue: { fontSize: 16, fontWeight: '800' },
  countLabel: { color: AppColors.textMuted, fontSize: 10, fontWeight: '600' },
  detailLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: AppColors.border },
  detailText: { color: AppColors.primary, fontSize: 12, fontWeight: '800' },
  pressed: { opacity: 0.75 },
});
