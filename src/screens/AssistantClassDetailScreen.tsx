import {
  useLocalSearchParams } from 'expo-router';
import { useMemo,
  useState } from 'react';
import { Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText as Text } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { LoadingState } from '@/components/LoadingState';
import { SessionCard } from '@/components/SessionCard';
import { SessionFormModal, type SessionFormValues } from '@/components/SessionFormModal';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAssistantData } from '@/context/AssistantDataContext';
import { useAuth } from '@/context/AuthContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { getErrorMessage } from '@/services/errors';
import { sortSessionsByLatestMeeting, getSessionMeetingNumbers } from '@/utils/session-time';

export default function AssistantClassDetailScreen() {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const { classes, labs, sessions, attendance, loading, error, fromCache, isOffline, retry, createSession } = useAssistantData();
  const classInfo = classes.find((item) => item.id === classId);
  const classSessions = useMemo(
    () => sortSessionsByLatestMeeting(sessions.filter((session) => session.classId === classId)),
    [sessions, classId],
  );
  const meetingNumbers = useMemo(() => getSessionMeetingNumbers(classSessions), [classSessions]);
  const [formVisible, setFormVisible] = useState(false);
  const [feedback, setFeedback] = useState<{ type: FeedbackType; title: string; message: string } | null>(null);
  const place = classInfo?.labName ?? labs.find((lab) => lab.id === classInfo?.labId)?.name ?? 'Lokasi belum ditentukan';

  const submitSession = async (data: SessionFormValues) => {
    try {
      await createSession(data);
      setFeedback({
        type: 'success',
        title: 'Sesi berhasil ditambahkan',
        message: `${data.className} sudah memiliki jadwal pertemuan baru.`,
      });
    } catch (submitError: unknown) {
      throw new Error(getErrorMessage(submitError, 'Sesi gagal disimpan. Periksa koneksi dan izin Firebase.'));
    }
  };

  if (loading && !classInfo) return <LoadingState title="Memuat detail kelas..." />;
  if (!classInfo) {
    return (
      <EmptyState
        icon="school"
        title="Kelas tidak ditemukan"
        message={error ?? 'Kelas ini tidak tersedia pada akun asistenmu.'}
        actionLabel={error ? 'Coba Lagi' : undefined}
        onAction={error ? retry : undefined}
      />
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <ConnectionBanner isOffline={isOffline} fromCache={fromCache} error={error} onRetry={retry} />
        {feedback ? <FeedbackBanner {...feedback} onClose={() => setFeedback(null)} /> : null}
        <View style={styles.classCard}>
          <Text style={styles.className}>{classInfo.name}</Text>
          <Text style={styles.practicalName}>{classInfo.practicalName}</Text>
          <InfoRow label="Tempat" value={place} />
          <InfoRow label="Asisten" value={profile?.name ?? 'Asisten'} />
          <InfoRow label="Total pertemuan" value={String(classSessions.length)} />
        </View>
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Daftar Pertemuan</Text>
          <Text style={styles.count}>{classSessions.length}</Text>
        </View>
        {classSessions.length ? classSessions.map((session) => (
          <SessionCard
            key={session.id}
            session={session}
            meetingLabel={`Pertemuan ${meetingNumbers.get(session.id) ?? '-'}`}
            onPress={() => profile && navigateTo.assistantSession(profile.uid, session.id)}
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
        )) : (
          <EmptyState icon="schedule" title="Belum ada pertemuan" message="Tambahkan sesi untuk menjadwalkan pertemuan kelas ini." />
        )}
      </ScrollView>

      <View style={[styles.bottomActions, { paddingBottom: Math.max(insets.bottom, Spacing.two) }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigateTo.assistantClassRecap(classId)}
          style={({ pressed }) => [styles.recapButton, pressed && styles.pressed]}>
          <AppIcon name="history" size={18} color={AppColors.primary} />
          <Text style={styles.recapText}>Rekap Kehadiran</Text>
        </Pressable>
        <AppButton title="Tambah Sesi" onPress={() => setFormVisible(true)} style={styles.addButton} />
      </View>
      <SessionFormModal
        visible={formVisible}
        classes={classes}
        labs={labs}
        initialClassId={classId}
        defaultAssistantName={profile?.name}
        onClose={() => setFormVisible(false)}
        onSubmit={submitSession}
      />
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
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.three, paddingBottom: 130, gap: Spacing.three },
  classCard: { padding: Spacing.three, gap: Spacing.two, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, ...CardShadow },
  className: { color: AppColors.text, fontSize: 20, fontWeight: '800' },
  practicalName: { color: AppColors.textMuted, fontSize: 13, marginTop: -Spacing.one },
  infoRow: { flexDirection: 'row', gap: Spacing.two },
  infoLabel: { width: 120, color: AppColors.textMuted, fontSize: 12 },
  infoValue: { flex: 1, color: AppColors.text, fontSize: 12, fontWeight: '600' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: AppColors.text, fontSize: 17, fontWeight: '800' },
  count: { color: AppColors.primary, fontSize: 14, fontWeight: '800' },
  attendanceCount: { color: AppColors.textMuted, fontSize: 12, fontWeight: '600' },
  bottomActions: { position: 'absolute', right: 0, bottom: 0, left: 0, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, paddingTop: Spacing.two, backgroundColor: AppColors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: AppColors.border, elevation: 8 },
  recapButton: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.one, borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  recapText: { color: AppColors.primary, fontSize: 12, fontWeight: '800' },
  addButton: { flex: 1 },
  pressed: { opacity: 0.78 },
});
