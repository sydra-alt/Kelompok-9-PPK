import {
  useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { SessionCard } from '@/components/SessionCard';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/context/StudentDataContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { getSessionMeetingNumbers, sortSessionsByLatestMeeting } from '@/utils/session-time';

export default function StudentClassDetailScreen() {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const { profile } = useAuth();
  const { memberships, classes, labs, sessions, attendance, permissionRequests, loading, error, fromCache, isOffline, retry } = useStudentData();

  const membership = memberships.find((item) => item.classId === classId);
  const classInfo = classes.find((item) => item.id === classId);
  const classSessions = useMemo(
    () => sortSessionsByLatestMeeting(sessions.filter((session) => session.classId === classId)),
    [sessions, classId],
  );
  const meetingNumbers = useMemo(() => getSessionMeetingNumbers(classSessions), [classSessions]);
  const place = classInfo?.labName
    ?? labs.find((lab) => lab.id === classInfo?.labId)?.name
    ?? classSessions[0]?.labName
    ?? 'Lokasi belum ditentukan';
  const assistantName = classSessions.find((session) => session.assistantName)?.assistantName ?? 'Belum ditentukan';

  if (loading && !membership) return <LoadingState title="Memuat detail kelas..." />;
  if (!membership) {
    return (
      <EmptyState
        icon="school"
        title="Kelas tidak ditemukan"
        message={error ?? 'Kelas ini tidak tersedia pada akunmu.'}
        actionLabel={error ? 'Coba Lagi' : undefined}
        onAction={error ? retry : undefined}
      />
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <ConnectionBanner isOffline={isOffline} fromCache={fromCache} error={error} onRetry={retry} />
        <View style={styles.classCard}>
          <Text style={styles.className}>{membership.className}</Text>
          <Text style={styles.practicalName}>{classInfo?.practicalName ?? 'Kelas praktikum'}</Text>
          <InfoRow label="Tempat" value={place} />
          <InfoRow label="Asisten" value={assistantName} />
          <InfoRow label="Pertemuan" value={String(classSessions.length)} />
        </View>
        <AppButton
          title="Lihat Riwayat Presensi Kelas"
          variant="secondary"
          onPress={() => navigateTo.studentHistory(profile?.uid, classId)}
        />
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Jadwal Pertemuan</Text>
          <Text style={styles.count}>{classSessions.length}</Text>
        </View>
        {classSessions.length ? classSessions.map((session) => {
          const record = attendance.find((item) => item.sessionId === session.id);
          const permission = permissionRequests.find((item) => item.sessionId === session.id);
          return (
            <SessionCard
              key={session.id}
              session={session}
              meetingLabel={`Pertemuan ${meetingNumbers.get(session.id) ?? '-'}`}
              attendanceStatus={record?.attendanceStatus}
              attended={Boolean(record && record.attendanceStatus !== 'late' && record.attendanceStatus !== 'excused_absence')}
              permissionStatus={permission?.status}
              onPress={() => profile && navigateTo.studentSessionDetail(profile.uid, session.id)}
            />
          );
        }) : (
          <EmptyState icon="schedule" title="Belum ada jadwal" message="Jadwal sesi untuk kelas ini akan tampil di sini." />
        )}
      </ScrollView>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.three, paddingBottom: Spacing.six, gap: Spacing.three },
  classCard: { padding: Spacing.three, gap: Spacing.two, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, ...CardShadow },
  className: { color: AppColors.text, fontSize: 20, fontWeight: '800' },
  practicalName: { color: AppColors.textMuted, fontSize: 13, marginTop: -Spacing.one },
  infoRow: { flexDirection: 'row', gap: Spacing.two },
  infoLabel: { width: 82, color: AppColors.textMuted, fontSize: 12 },
  infoValue: { flex: 1, color: AppColors.text, fontSize: 12, fontWeight: '600' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: AppColors.text, fontSize: 17, fontWeight: '800' },
  count: { color: AppColors.primary, fontSize: 14, fontWeight: '800' },
});
