import {
  router,
  useLocalSearchParams } from 'expo-router';
import { useEffect,
  useState } from 'react';
import { Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { CheckCircleBadge } from '@/components/CheckCircleBadge';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { LoadingState } from '@/components/LoadingState';
import { PermissionRequestSheet } from '@/components/PermissionRequestSheet';
import { AiSentimentChip, PermissionStatusBadge } from '@/components/PermissionStatusBadge';
import { SessionDetailsCard } from '@/components/SessionDetailsCard';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/context/StudentDataContext';
import { useStudentBillingData } from '@/hooks/use-student-billing-data';
import { navigateTo } from '@/navigation/AppNavigator';
import { getAttendanceBlockReason } from '@/services/attendance-service';
import { getErrorMessage } from '@/services/errors';
import { classifyPermissionRequest, submitPermissionRequest } from '@/services/permission-service';
import { subscribeSession } from '@/services/student-data-service';
import type { PracticeSession } from '@/types';
import { formatDateTime } from '@/utils/format';
import { getSessionMeetingNumbers } from '@/utils/session-time';

interface Feedback {
  type: FeedbackType;
  title: string;
  message: string;
}

/**
 * FR-03, FR-05 & Pengajuan Izin (Sprint 2) — Detail sesi praktikum real-time,
 * presensi dengan transaksi anti-duplikat, serta pengajuan izin + analisis sentimen lokal.
 */
export default function StudentSessionDetailScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { profile } = useAuth();
  const {
    sessions,
    attendance,
    permissionRequests,
    loading: listLoading,
    fromCache,
    isOffline,
    retry,
  } = useStudentData();
  const { fines } = useStudentBillingData(profile?.role === 'praktikan' ? profile.uid : undefined);
  const myFine = fines.find((fine) => fine.sessionId === sessionId);

  const cachedSession = sessions.find((s) => s.id === sessionId) ?? null;
  const [retryKey, setRetryKey] = useState(0);
  const scopeKey = sessionId ? `${sessionId}:${retryKey}` : null;
  const [sessionSnap, setSessionSnap] = useState<{
    key: string;
    session: PracticeSession | null;
    error: string | null;
  } | null>(null);

  const [permissionSheetVisible, setPermissionSheetVisible] = useState(false);
  const [submittingPermission, setSubmittingPermission] = useState(false);
  const [retryingAi, setRetryingAi] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  // Listener real-time dokumen sesi agar pembukaan/penutupan oleh asisten langsung tercermin.
  useEffect(() => {
    if (!sessionId || !scopeKey) return undefined;

    const unsubscribe = subscribeSession(
      sessionId,
      (nextSession) => {
        setSessionSnap({ key: scopeKey, session: nextSession, error: null });
      },
      (err) => {
        setSessionSnap({
          key: scopeKey,
          session: null,
          error: getErrorMessage(err, 'Gagal memuat detail sesi praktikum.'),
        });
      },
    );

    return unsubscribe;
  }, [sessionId, scopeKey]);

  const isSessionSnapReady = Boolean(scopeKey && sessionSnap?.key === scopeKey);
  const liveSession = isSessionSnapReady ? (sessionSnap?.session ?? null) : null;
  const sessionError = isSessionSnapReady ? (sessionSnap?.error ?? null) : null;
  const sessionLoading = Boolean(scopeKey && !isSessionSnapReady && !cachedSession);
  const session = liveSession ?? cachedSession;

  if (!profile || profile.role !== 'praktikan') {
    return (
      <EmptyState
        icon="search"
        title="Akses Praktikan Diperlukan"
        message="Silakan masuk menggunakan akun praktikan untuk mengakses sesi ini."
        actionLabel="Kembali ke Login"
        onAction={navigateTo.roleSelection}
      />
    );
  }

  if ((sessionLoading || listLoading) && !session) {
    return (
      <LoadingState
        title="Memuat detail sesi..."
        message="Menyiapkan detail sesi praktikum."
      />
    );
  }

  if (sessionError && !session) {
    return (
      <EmptyState
        icon="warning"
        title="Gagal memuat sesi"
        message={sessionError}
        actionLabel="Coba Lagi"
        onAction={() => {
          retry();
          setRetryKey((prev) => prev + 1);
        }}
      />
    );
  }

  if (!session) {
    return (
      <EmptyState
        icon="search"
        title="Sesi tidak ditemukan"
        message="Sesi praktikum tidak ditemukan atau sudah dihapus oleh asisten."
        actionLabel="Kembali ke Beranda"
        onAction={() => router.back()}
      />
    );
  }

  const myRecord = attendance.find((r) => r.sessionId === session.id);
  const myPermission = permissionRequests.find((p) => p.sessionId === session.id);
  const blockReason = getAttendanceBlockReason(session);
  const canAttend = !myRecord && !blockReason && myPermission?.status !== 'approved';
  const canRequestPermission = !myRecord && !myPermission && session.status !== 'closed';

  const handleOpenLocationAttendance = () => {
    if (myRecord) {
      setFeedback({
        type: 'error',
        title: 'Presensi ditolak',
        message: 'Kamu sudah melakukan presensi pada sesi ini.',
      });
      return;
    }
    if (blockReason) {
      setFeedback({ type: 'error', title: 'Presensi tidak tersedia', message: blockReason });
      return;
    }
    navigateTo.studentAttendance(session.id);
  };

  const handleSubmitPermission = async (reason: string) => {
    setSubmittingPermission(true);
    setFeedback(null);
    try {
      await submitPermissionRequest(profile, session.id, reason);
      setPermissionSheetVisible(false);
      setFeedback({
        type: 'success',
        title: 'Pengajuan izin terkirim',
        message:
          'Pengajuan izin tersimpan dan menunggu keputusan asisten. Analisis sentimen EDOM tersedia sebagai informasi pendukung.',
      });
    } catch (err) {
      setPermissionSheetVisible(false);
      setFeedback({
        type: 'error',
        title: 'Pengajuan izin gagal',
        message: getErrorMessage(err, 'Gagal mengirim pengajuan izin.'),
      });
    } finally {
      setSubmittingPermission(false);
    }
  };

  const handleRetryAi = async () => {
    if (!myPermission) return;
    setRetryingAi(true);
    try {
      await classifyPermissionRequest(myPermission.id, myPermission.reason);
      setFeedback({
        type: 'success',
        title: 'Analisis selesai',
        message: 'Hasil analisis sentimen berhasil diperbarui.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        title: 'Analisis gagal disimpan',
        message: getErrorMessage(err, 'Periksa koneksi dan izin akun, lalu coba lagi.'),
      });
    } finally {
      setRetryingAi(false);
    }
  };

  const attendanceButtonTitle = myRecord
    ? '✓ Sudah Presensi'
    : myPermission?.status === 'approved'
      ? 'Izin Sudah Disetujui'
      : session.status === 'scheduled'
        ? 'Sesi Belum Dibuka'
        : session.status === 'closed'
          ? 'Sesi Sudah Ditutup'
          : 'Lanjut ke Presensi Lokasi';

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <ConnectionBanner
          isOffline={isOffline}
          fromCache={fromCache}
          error={sessionError}
          onRetry={() => {
            retry();
            setRetryKey((prev) => prev + 1);
          }}
        />

        {feedback ? (
          <FeedbackBanner
            testID="attendance-feedback"
            type={feedback.type}
            title={feedback.title}
            message={feedback.message}
            onClose={() => setFeedback(null)}
          />
        ) : null}

        <SessionDetailsCard
          session={session}
          meetingLabel={`Pertemuan ${getSessionMeetingNumbers(sessions).get(session.id) ?? '-'}`}
          place={session.labName ?? 'Belum ditautkan'}
          assistantName={session.assistantName ?? 'Belum ditentukan'}
        />

        {/* Bagian Presensi */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Presensi Kehadiran</Text>

          {myRecord ? (
            myRecord.attendanceStatus === 'late' ? (
              <View style={[styles.statusBox, styles.statusBoxWarning]}>
                <View style={styles.lateCircleIcon}>
                  <AppIcon name="time" size={13} color={AppColors.textOnPrimary} />
                </View>
                <View style={styles.statusTextBlock}>
                  <Text style={[styles.statusTitle, { color: AppColors.warning }]}>
                    {myFine && myFine.status !== 'paid'
                      ? 'Menunggu pembayaran denda'
                      : `Kehadiran terlambat (${myRecord.lateMinutes ?? 0} menit)`}
                  </Text>
                  <Text style={styles.statusMessage}>
                    {myFine && myFine.status !== 'paid'
                      ? `Presensi terlambat (${myRecord.lateMinutes ?? 0} menit) belum dianggap selesai sebelum denda dibayar.`
                      : myRecord.attendanceTime
                        ? `Tercatat pada ${formatDateTime(myRecord.attendanceTime)}. Presensi hanya dapat dilakukan satu kali per sesi.`
                        : 'Informasi waktu presensi tidak tersedia.'}
                  </Text>
                </View>
              </View>
            ) : (
              <View style={[styles.statusBox, styles.statusBoxSuccess]}>
                <CheckCircleBadge size={22} iconSize={13} />
                <View style={styles.statusTextBlock}>
                  <Text style={[styles.statusTitle, { color: AppColors.success }]}>
                    {myRecord.attendanceStatus === 'excused_absence'
                      ? 'Izin ketidakhadiran disetujui'
                      : 'Kamu sudah hadir'}
                  </Text>
                  <Text style={styles.statusMessage}>
                    {myRecord.attendanceStatus === 'excused_absence'
                      ? 'Izin disetujui setelah sesi ditutup. Kamu tidak dikenai denda.'
                      : myRecord.attendanceTime
                        ? `Tercatat pada ${formatDateTime(myRecord.attendanceTime)}. Presensi hanya dapat dilakukan satu kali per sesi.`
                        : 'Informasi waktu presensi tidak tersedia.'}
                  </Text>
                </View>
              </View>
            )
          ) : blockReason ? (
            <View
              style={[
                styles.statusBox,
                session.status === 'closed' ? styles.statusBoxNeutral : styles.statusBoxWarning,
              ]}>
              <AppIcon name={session.status === 'closed' ? 'lock' : 'pending'} size={18} color={session.status === 'closed' ? AppColors.neutral : AppColors.warning} />
              <View style={styles.statusTextBlock}>
                <Text style={styles.statusTitle}>Presensi tidak tersedia</Text>
                <Text testID="attendance-block-reason" style={styles.statusMessage}>
                  {blockReason}
                </Text>
              </View>
            </View>
          ) : (
            <View style={[styles.statusBox, styles.statusBoxPrimary]}>
              <CheckCircleBadge size={22} iconSize={13} />
              <View style={styles.statusTextBlock}>
                <Text style={[styles.statusTitle, { color: AppColors.primaryDark }]}>
                  Sesi sedang dibuka
                </Text>
                <Text style={styles.statusMessage}>
                  Lakukan presensi sebelum sesi ditutup oleh asisten. Perubahan status sesi
                  diperbarui secara real-time.
                </Text>
              </View>
            </View>
          )}

          <AppButton
            testID="attendance-button"
            title={attendanceButtonTitle}
            disabled={!canAttend}
            onPress={handleOpenLocationAttendance}
          />
        </View>

        {/* Bagian Pengajuan Izin + Klasifikasi AI */}
        <View style={styles.card}>
          <View style={styles.permissionHeader}>
            <Text style={styles.sectionTitle}>Pengajuan Izin</Text>
            {myPermission ? <PermissionStatusBadge status={myPermission.status} /> : null}
          </View>

          {myPermission ? (
            <View style={styles.permissionDetail}>
              <View style={styles.reasonBox}>
                <Text style={styles.reasonLabel}>Alasan yang diajukan:</Text>
                <Text style={styles.reasonText}>{myPermission.reason}</Text>
              </View>

              <View style={styles.aiSection}>
                <AiSentimentChip classification={myPermission.aiClassification} />
                {myPermission.aiClassification.status !== 'success' ? (
                  <Pressable
                    testID="retry-ai-button"
                    disabled={retryingAi}
                    onPress={() => void handleRetryAi()}
                    style={styles.retryAiButton}>
                    <Text style={styles.retryAiText}>
                      {retryingAi ? 'Memproses...' : 'Coba Analisis Ulang'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {myPermission.status !== 'pending' ? (
                <View
                  style={[
                    styles.statusBox,
                    myPermission.status === 'approved'
                      ? styles.statusBoxSuccess
                      : styles.statusBoxDanger,
                  ]}>
                  {myPermission.status === 'approved' ? (
                    <CheckCircleBadge size={22} iconSize={13} />
                  ) : (
                    <AppIcon name="error" size={18} color={AppColors.danger} />
                  )}
                  <View style={styles.statusTextBlock}>
                    <Text style={styles.statusTitle}>
                      Keputusan Asisten:{' '}
                      {myPermission.status === 'approved' ? 'Izin Disetujui' : 'Izin Ditolak'}
                    </Text>
                    <Text style={styles.statusMessage}>
                      {myPermission.decidedByName ? `Oleh ${myPermission.decidedByName}` : ''}
                      {myPermission.decidedAt
                        ? ` • ${formatDateTime(myPermission.decidedAt)}`
                        : ''}
                    </Text>
                    {myPermission.decisionNote ? (
                      <Text style={styles.statusMessage}>
                        Catatan: {myPermission.decisionNote}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ) : (
                <Text style={styles.permissionHint}>
                  Pengajuanmu sedang menunggu pemeriksaan asisten. Status keputusan di atas akan
                  berubah otomatis secara real-time saat asisten memberi keputusan.
                </Text>
              )}

            </View>
          ) : (
            <>
              <Text style={styles.permissionHint}>
                {myRecord
                  ? 'Kamu sudah tercatat hadir pada sesi ini sehingga tidak perlu mengajukan izin.'
                  : session.status === 'closed'
                    ? 'Sesi sudah ditutup. Pengajuan izin baru tidak dapat dikirim.'
                    : 'Berhalangan hadir karena sakit atau keperluan mendesak? Ajukan izin beserta alasan yang jelas sebelum sesi ditutup.'}
              </Text>
              <AppButton
                testID="open-permission-sheet-button"
                title="Ajukan Izin Tidak Hadir"
                variant="secondary"
                disabled={!canRequestPermission || submittingPermission}
                onPress={() => setPermissionSheetVisible(true)}
              />
            </>
          )}
        </View>
      </ScrollView>

      <PermissionRequestSheet
        visible={permissionSheetVisible}
        session={session}
        submitting={submittingPermission}
        onCancel={() => setPermissionSheetVisible(false)}
        onSubmit={(reason) => void handleSubmitPermission(reason)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  card: {
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    padding: Spacing.four,
    gap: Spacing.three,
    ...CardShadow,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: AppColors.text,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two + 4,
    padding: Spacing.three,
    borderRadius: Radius.md,
  },
  statusBoxSuccess: {
    backgroundColor: AppColors.successSoft,
  },
  statusBoxWarning: {
    backgroundColor: AppColors.warningSoft,
  },
  lateCircleIcon: {
    width: 22,
    height: 22,
    borderRadius: Radius.pill,
    backgroundColor: AppColors.warning,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBoxNeutral: {
    backgroundColor: AppColors.neutralSoft,
  },
  statusBoxPrimary: {
    backgroundColor: AppColors.primarySoft,
  },
  statusBoxDanger: {
    backgroundColor: AppColors.dangerSoft,
  },
  statusIcon: {
    fontSize: 18,
  },
  statusTextBlock: {
    flex: 1,
    gap: 2,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: AppColors.text,
  },
  statusMessage: {
    fontSize: 13,
    lineHeight: 19,
    color: AppColors.text,
  },
  permissionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  permissionDetail: {
    gap: Spacing.three,
  },
  reasonBox: {
    backgroundColor: AppColors.background,
    borderRadius: Radius.md,
    padding: Spacing.three,
    gap: 4,
  },
  reasonLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: AppColors.textMuted,
    textTransform: 'uppercase',
  },
  reasonText: {
    fontSize: 14,
    lineHeight: 20,
    color: AppColors.text,
  },
  aiSection: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  retryAiButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: AppColors.primary,
  },
  retryAiText: {
    fontSize: 12,
    fontWeight: '700',
    color: AppColors.primary,
  },
  permissionHint: {
    fontSize: 13,
    lineHeight: 19,
    color: AppColors.textMuted,
  },
});
