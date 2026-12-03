import {
  useLocalSearchParams } from 'expo-router';
import { useEffect,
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
import { GradientFill } from '@/components/GradientFill';
import { ConfirmActionModal } from '@/components/ConfirmActionModal';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { LoadingState } from '@/components/LoadingState';
import { SessionDetailsCard } from '@/components/SessionDetailsCard';
import { SessionFormModal } from '@/components/SessionFormModal';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAssistantData } from '@/context/AssistantDataContext';
import { useAuth } from '@/context/AuthContext';
import { getUserById } from '@/data/users';
import { navigateTo } from '@/navigation/AppNavigator';
import { subscribeSession } from '@/services/assistant-data-service';
import { getErrorMessage } from '@/services/errors';
import { buildNotificationFeedback } from '@/services/notification-dispatch-service';
import type { PracticeSession, SessionStatus } from '@/types';
import { formatClock } from '@/utils/format';
import { getEffectiveSessionStatus, getSessionMeetingNumbers, isWithinSessionWindow } from '@/utils/session-time';

type PendingAction = 'open' | 'close';

/**
 * Layar manajemen sesi praktikum oleh asisten.
 * Menampilkan detail sesi, rekap kehadiran sementara secara real-time dari Firestore,
 * dan kontrol membuka/menutup sesi dengan validasi otoritas asisten.
 */
export default function AssistantSessionManagementScreen() {
  const { assistantId, sessionId } = useLocalSearchParams<{
    assistantId: string;
    sessionId: string;
  }>();

  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const dummyAssistant = getUserById(assistantId);
  const assistantName = profile?.name ?? dummyAssistant?.name ?? 'Asisten';

  const {
    classes,
    labs,
    sessions,
    attendance,
    setSessionStatus,
    updateSession,
    deleteSession,
  } = useAssistantData();

  // Ambil sesi dari context jika ada, atau dengarkan langsung lewat Firestore
  const contextSession = sessions.find((item) => item.id === sessionId);
  const [directSession, setDirectSession] = useState<PracticeSession | null>(null);
  const [loadingSession, setLoadingSession] = useState(!contextSession);

  useEffect(() => {
    if (!sessionId) return undefined;
    const unsub = subscribeSession(
      sessionId,
      (data) => {
        setDirectSession(data);
        setLoadingSession(false);
      },
      () => {
        setLoadingSession(false);
      },
    );
    return unsub;
  }, [sessionId]);

  const session = contextSession ?? directSession;
  const linkedLab = session?.labId ? labs.find((item) => item.id === session.labId) : undefined;
  const sessionClass = classes.find((item) => item.id === session?.classId);
  const classGracePeriodMinutes = sessionClass?.gracePeriodMinutes ?? 15;
  const defaultGracePeriodMinutes =
    session?.gracePeriodMinutes ?? classGracePeriodMinutes;

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [feedback, setFeedback] = useState<{
    type: FeedbackType;
    title: string;
    message: string;
  } | null>(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [clockNow, setClockNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setClockNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  // Rekap kehadiran untuk sesi ini dari Firestore real-time
  const records = attendance.filter((record) => record.sessionId === sessionId);

  if (loadingSession) {
    return <LoadingState title="Memuat detail sesi praktikum..." />;
  }

  if (!session) {
    return (
      <EmptyState
        icon="🔎"
        title="Sesi tidak ditemukan"
        message="Sesi ini tidak ditemukan atau sudah dihapus dari sistem."
        actionLabel="Kembali ke Dashboard"
        onAction={() => navigateTo.assistantHome(assistantId)}
      />
    );
  }

  const effectiveStatus = getEffectiveSessionStatus(session, clockNow);
  const action = effectiveStatus === 'open' ? 'close' : 'open';
  const isInsideScheduledWindow = isWithinSessionWindow(session, clockNow);
  const canChangeStatus = effectiveStatus === 'open' || (effectiveStatus === 'scheduled' && isInsideScheduledWindow);

  async function confirmAction(gracePeriodMinutes?: number) {
    if (!session || !pendingAction) return;
    const nextStatus: SessionStatus = pendingAction === 'open' ? 'open' : 'closed';
    try {
      const notifResult = await setSessionStatus(
        session.id,
        nextStatus,
        gracePeriodMinutes,
      );
      const baseMessage =
        pendingAction === 'open'
          ? 'Sesi dibuka. Praktikan sudah dapat melakukan presensi.'
          : 'Sesi ditutup.';
      setFeedback(
        buildNotificationFeedback(
          pendingAction === 'open' ? 'Sesi Dibuka' : 'Sesi Ditutup',
          baseMessage,
          notifResult,
        ),
      );
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        title: 'Terjadi Kesalahan',
        message: getErrorMessage(err, 'Gagal mengubah status sesi.'),
      });
    } finally {
      setPendingAction(null);
    }
  }

  async function handleDelete() {
    if (!session) return;
    setDeleting(true);
    try {
      await deleteSession(session.id);
      navigateTo.assistantHome(assistantId);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        title: 'Terjadi Kesalahan',
        message: getErrorMessage(err, 'Gagal menghapus sesi.'),
      });
      setDeleteModalVisible(false);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 126 + insets.bottom }]}>
        {feedback ? (
          <FeedbackBanner
            type={feedback.type}
            title={feedback.title}
            message={feedback.message}
            onClose={() => setFeedback(null)}
            testID="session-status-feedback"
          />
        ) : null}

        <SessionDetailsCard
          session={session}
          meetingLabel={`Pertemuan ${getSessionMeetingNumbers(sessions).get(session.id) ?? '-'}`}
          place={linkedLab
            ? `${linkedLab.name}${linkedLab.building ? ` (${linkedLab.building})` : ''}`
            : session.labName ?? 'Belum ditautkan'}
          assistantName={session.assistantName ?? assistantName}
          onEdit={getEffectiveSessionStatus(session) === 'closed' ? undefined : () => setEditModalVisible(true)}
        />
        {/* Rekap Kehadiran Real-Time */}
        <View style={styles.attendanceCard}>
          <View style={styles.attendanceHeader}>
            <View>
              <Text style={styles.cardTitle}>Presensi Sesi</Text>
              <Text style={styles.muted}>Daftar praktikan dan status presensi</Text>
            </View>
            <View style={styles.countBadge}>
              <Text style={styles.count}>{records.filter((record) =>
                record.attendanceStatus !== 'late' && record.attendanceStatus !== 'excused_absence',
              ).length}</Text>
              <Text style={styles.countLabel}>hadir</Text>
            </View>
          </View>

          {records.length > 0 ? (
            records.map((record) => {
              const hasCoords =
                record.latitude !== undefined &&
                record.longitude !== undefined &&
                record.distanceMeters !== undefined;
              const isInsideRadius =
                hasCoords && (!linkedLab || record.distanceMeters! <= linkedLab.radiusMeters);

              return (
                <View key={record.id} style={styles.attendanceRow}>
                  <View style={styles.studentAvatar}>
                    <Text style={styles.studentInitial}>
                      {record.studentName
                        .split(' ')
                        .map((part) => part[0])
                        .slice(0, 2)
                        .join('')}
                    </Text>
                  </View>
                  <View style={styles.studentInfo}>
                    <Text style={styles.studentName}>{record.studentName}</Text>
                    <Text style={styles.studentId}>
                      {record.studentIdentifier ? `NIM ${record.studentIdentifier}` : record.studentId}
                    </Text>
                    {record.attendanceStatus === 'late' ? (
                      <Text style={styles.lateStatus}>Terlambat · tidak dihitung sebagai hadir</Text>
                    ) : record.attendanceStatus === 'excused_absence' ? (
                      <Text style={styles.excusedStatus}>Izin disetujui</Text>
                    ) : null}
                    {hasCoords ? (
                      <Text
                        style={[
                          styles.locationMeta,
                          !isInsideRadius && styles.locationMetaWarning,
                        ]}>
                        📍 {Math.round(record.distanceMeters!)} m (
                        {isInsideRadius ? '✓ Dalam radius' : '⚠️ Di luar radius saat ini'}) •{' '}
                        {record.latitude!.toFixed(5)}, {record.longitude!.toFixed(5)}
                      </Text>
                    ) : (
                      <Text style={styles.locationMetaMuted}>
                        Lokasi tidak tercatat (data sebelum Sprint 3)
                      </Text>
                    )}
                  </View>
                  <Text style={styles.time}>
                    {record.attendanceTime ? `${formatClock(record.attendanceTime)} WIB` : '—'}
                  </Text>
                </View>
              );
            })
          ) : (
            <Text style={styles.emptyAttendance}>
              Belum ada praktikan yang tercatat hadir pada sesi ini.
            </Text>
          )}

          <AppButton
            title="Buka Rekap Kehadiran"
            variant="primary"
            onPress={() => navigateTo.assistantRecap(assistantId, session.id)}
            style={styles.recapButton}
          />
        </View>

        {/* Kontrol Buka / Tutup Sesi */}
        <View style={styles.actionArea}>
          <Text style={styles.actionTitle}>Status & Kontrol Sesi</Text>
          <Text style={styles.actionDescription}>
            {getEffectiveSessionStatus(session) === 'open'
              ? 'Sesi saat ini sedang DIBUKA. Praktikan di kelas dapat melakukan presensi mandiri. Asisten dapat menutup sesi lebih awal; sesi juga akan ditutup otomatis setelah waktu berakhir selama aplikasi asisten aktif.'
              : getEffectiveSessionStatus(session) === 'closed'
                ? 'Sesi sudah SELESAI DITUTUP. Presensi untuk sesi ini telah dinonaktifkan secara permanen.'
                : isInsideScheduledWindow
                  ? 'Waktu praktikum sudah dimulai. Kamu dapat membuka sesi sekarang.'
                  : 'Sesi hanya dapat dibuka pada tanggal dan jam praktikum yang dijadwalkan.'}
          </Text>

          <Pressable
            onPress={() => setDeleteModalVisible(true)}
            style={styles.deleteDangerButton}
            accessibilityRole="button">
            <Text style={styles.deleteDangerText}>Hapus Sesi Praktikum Ini</Text>
          </Pressable>
        </View>
      </ScrollView>

      <View style={[styles.bottomActions, { bottom: insets.bottom + Spacing.four }]}>
        <View style={styles.statusActionShadow}>
          <AppButton
            testID="assistant-session-action"
            title={
              effectiveStatus === 'open'
                ? 'Tutup Sesi'
                : effectiveStatus === 'closed'
                  ? 'Sesi Ditutup'
                  : isInsideScheduledWindow
                    ? 'Buka Sesi'
                    : 'Buka saat jam sesi'
            }
            onPress={() => setPendingAction(action)}
            disabled={!canChangeStatus}
            variant={effectiveStatus === 'open' ? 'danger' : 'primary'}
            style={styles.statusAction}
          />
        </View>
        <Pressable
          testID="session-qr-fab"
          accessibilityRole="button"
          accessibilityLabel="Tampilkan QR presensi sesi ini"
          accessibilityState={{ disabled: effectiveStatus !== 'open' }}
          disabled={effectiveStatus !== 'open'}
          onPress={() => navigateTo.assistantQr(session.id)}
          style={({ pressed }) => [
            styles.qrAction,
            effectiveStatus !== 'open' && styles.qrActionDisabled,
            pressed && styles.qrFabPressed,
          ]}>
          <GradientFill variant="primary" />
          <AppIcon name="qr" size={20} color={AppColors.textOnPrimary} />
          <Text style={styles.qrFabText}>QR</Text>
        </Pressable>
      </View>

      {/* MODALS */}
      <ConfirmActionModal
        key={`${session.id}:${pendingAction ?? 'hidden'}:${defaultGracePeriodMinutes}`}
        visible={pendingAction !== null}
        action={pendingAction ?? 'open'}
        sessionName={`${session.className} · ${session.practicalName}`}
        defaultGracePeriodMinutes={defaultGracePeriodMinutes}
        classGracePeriodMinutes={classGracePeriodMinutes}
        onCancel={() => setPendingAction(null)}
        onConfirm={(gracePeriodMinutes) => void confirmAction(gracePeriodMinutes)}
      />

      <SessionFormModal
        visible={editModalVisible && getEffectiveSessionStatus(session) !== 'closed'}
        classes={classes}
        labs={labs}
        initialData={session}
        defaultAssistantName={assistantName}
        onClose={() => setEditModalVisible(false)}
        onSubmit={async (data) => {
          const notifResult = await updateSession(session.id, {
            date: data.date,
            startTime: data.startTime,
            endTime: data.endTime,
            labId: data.labId,
            labName: data.labName,
            gracePeriodMinutes: data.gracePeriodMinutes,
            topic: data.topic,
            assistantName: data.assistantName,
            practicalName: data.practicalName,
            className: data.className,
          });
          setFeedback(buildNotificationFeedback('Informasi sesi diperbarui', 'Perubahan jadwal dan lokasi sesi berhasil disimpan.', notifResult));
        }}
      />

      <ConfirmDeleteModal
        visible={deleteModalVisible}
        title="Hapus Sesi Praktikum?"
        message={`Apakah Anda yakin ingin menghapus sesi "${session.className} (${session.practicalName})"? Praktikan tidak akan dapat mengakses sesi ini lagi.`}
        loading={deleting}
        onCancel={() => setDeleteModalVisible(false)}
        onConfirm={() => void handleDelete()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  bottomActions: {
    position: 'absolute',
    right: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  statusActionShadow: { flex: 1, borderRadius: Radius.pill, elevation: 8, ...CardShadow },
  statusAction: { flex: 1 },
  qrAction: {
    minHeight: 48, overflow: 'hidden', borderRadius: Radius.pill, paddingHorizontal: Spacing.three,
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: AppColors.primary,
    borderWidth: 1.5,
    borderColor: AppColors.modalSurface,
    elevation: 8,
    shadowColor: '#16274B',
    shadowOpacity: 0.24,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  qrActionDisabled: { opacity: 0.45 },
  qrFabPressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  qrFabIcon: { color: AppColors.textOnPrimary, fontSize: 22, fontWeight: '800' },
  qrFabText: { color: AppColors.textOnPrimary, fontSize: 14, fontWeight: '800' },
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingBottom: 126,
    gap: Spacing.three,
  },
  card: {
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: AppColors.border,
    ...CardShadow,
  },
  cardTitle: {
    color: AppColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  attendanceCard: {
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: AppColors.border,
    ...CardShadow,
  },
  attendanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.two,
  },
  muted: {
    color: AppColors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  countBadge: {
    minWidth: 56,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: Radius.md,
    backgroundColor: AppColors.primarySoft,
    alignItems: 'center',
  },
  count: {
    color: AppColors.primary,
    fontSize: 17,
    fontWeight: '800',
  },
  countLabel: {
    color: AppColors.primary,
    fontSize: 10,
    fontWeight: '700',
  },
  attendanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.two + 2,
    borderTopWidth: 1,
    borderTopColor: AppColors.border,
    gap: Spacing.two + 4,
  },
  studentAvatar: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppColors.primarySoft,
  },
  studentInitial: {
    color: AppColors.primary,
    fontSize: 12,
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
  lateStatus: { marginTop: 3, color: AppColors.warning, fontSize: 11, fontWeight: '700' },
  excusedStatus: { marginTop: 3, color: AppColors.info, fontSize: 11, fontWeight: '700' },
  locationMeta: {
    color: AppColors.primaryDark,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
  },
  locationMetaWarning: {
    color: AppColors.warning,
  },
  locationMetaMuted: {
    color: AppColors.textMuted,
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 3,
  },
  time: {
    color: AppColors.success,
    fontSize: 13,
    fontWeight: '700',
  },
  emptyAttendance: {
    color: AppColors.textMuted,
    borderTopWidth: 1,
    borderTopColor: AppColors.border,
    paddingTop: Spacing.three,
    fontSize: 13,
  },
  recapButton: {
    marginTop: Spacing.three,
  },
  actionArea: {
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.four,
    borderWidth: 1,
    borderColor: AppColors.border,
    gap: Spacing.two,
  },
  actionTitle: {
    color: AppColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  actionDescription: {
    color: AppColors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: Spacing.two,
  },
  deleteDangerButton: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
    marginTop: Spacing.one,
  },
  deleteDangerText: {
    color: AppColors.danger,
    fontSize: 13,
    fontWeight: '700',
  },
});
