import {
  useState } from 'react';
import { CameraView,
  useCameraPermissions } from 'expo-camera';
import { router,
  useLocalSearchParams } from 'expo-router';
import { Linking,
  Modal,
  Pressable,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppIcon } from '@/components/AppIcon';
import { CheckCircleBadge } from '@/components/CheckCircleBadge';
import { AppColors, Radius } from '@/constants/app-theme';
import { AppButton } from '@/components/AppButton';
import { Spacing } from '@/constants/theme';
import { submitAttendance } from '@/services/attendance-service';
import { getErrorMessage } from '@/services/errors';
import type { AttendanceSubmissionResult } from '@/types/attendance-api';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function StudentQrScannerScreen() {
  const { sessionId: sourceSessionId } = useLocalSearchParams<{ sessionId?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [handled, setHandled] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [attendanceResult, setAttendanceResult] = useState<AttendanceSubmissionResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const handleScan = async ({ data }: { data: string }) => {
    if (handled) return;
    const match = /^ppk-attendance:([A-Za-z0-9_-]+)$/.exec(data.trim());
    if (!match) return;
    setHandled(true);

    if (sourceSessionId && match[1] !== sourceSessionId) {
      setScanError('QR ini bukan milik sesi presensi yang sedang dibuka. Kembali dan buka sesi yang sesuai.');
      return;
    }

    setSubmitting(true);
    setScanError(null);
    try {
      const result = await submitAttendance(match[1]);
      setAttendanceResult(result);
    } catch (error) {
      setScanError(getErrorMessage(error, 'Presensi gagal. Periksa koneksi, lokasi, dan status sesi.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!permission) return <SafeAreaView style={styles.center} edges={['top', 'bottom']}><Text style={styles.message}>Memeriksa izin kamera…</Text></SafeAreaView>;
  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.center} edges={['top', 'bottom']}>
        <Text style={styles.title}>Izin kamera diperlukan</Text>
        <Text style={styles.message}>Izinkan kamera agar aplikasi dapat membaca QR presensi. Kamera hanya digunakan saat halaman pemindai dibuka.</Text>
        <AppButton title="Izinkan Kamera" onPress={() => void requestPermission()} />
        {!permission.canAskAgain ? <AppButton title="Buka Pengaturan" variant="secondary" onPress={() => void Linking.openSettings()} /> : null}
        <AppButton title="Kembali" variant="ghost" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  if (submitting || scanError) {
    return (
      <SafeAreaView style={styles.center} edges={['top', 'bottom']}>
        <Text style={styles.title}>
          {submitting ? 'Mengirim presensi…' : 'Presensi Gagal'}
        </Text>
        <Text style={styles.message}>
          {submitting
            ? 'Memeriksa lokasi perangkat dan memvalidasi sesi. Tunggu sebentar.'
            : scanError}
        </Text>
        {!submitting ? (
          <AppButton
            title="Coba Scan Lagi"
            onPress={() => {
              setHandled(false);
              setScanError(null);
            }}
          />
        ) : null}
      </SafeAreaView>
    );
  }

  const successMessage = attendanceResult
    ? attendanceResult.attendanceStatus === 'late'
      ? `Tercatat terlambat ${attendanceResult.lateMinutes} menit.${attendanceResult.fineAmount ? ` Tagihan denda Rp ${attendanceResult.fineAmount.toLocaleString('id-ID')} akan muncul di halaman Tagihan.` : ''}`
      : 'Kehadiranmu sudah berhasil dicatat.'
    : '';

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torchEnabled}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={handleScan}
      />
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Tutup pemindai" onPress={() => router.back()} style={styles.close}>
          <AppIcon name="close" size={20} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>Arahkan kamera ke QR sesi</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={torchEnabled ? 'Matikan senter' : 'Nyalakan senter'}
          accessibilityState={{ selected: torchEnabled }}
          onPress={() => setTorchEnabled((enabled) => !enabled)}
          style={({ pressed }) => [styles.close, torchEnabled && styles.torchActive, pressed && styles.torchPressed]}>
          <AppIcon name={torchEnabled ? 'flashOn' : 'flashOff'} size={20} color="#FFFFFF" />
        </Pressable>
      </View>
      <View pointerEvents="none" style={styles.frameWrap}><View style={styles.frame} /></View>
      <View style={styles.bottom}>
        <Text style={styles.hint}>Setelah QR sesi terbaca, aplikasi akan memeriksa lokasi dan langsung mengirim presensi.</Text>
      </View>
      <Modal
        visible={Boolean(attendanceResult)}
        transparent
        animationType="fade"
        onRequestClose={() => router.back()}>
        <View style={styles.successBackdrop}>
          <View
            accessibilityViewIsModal
            accessibilityRole="alert"
            style={styles.successPopup}>
            <CheckCircleBadge size={64} iconSize={34} />
            <Text style={styles.successTitle}>Presensi Berhasil</Text>
            <Text style={styles.successMessage}>{successMessage}</Text>
            <AppButton
              title="Kembali"
              onPress={() => router.back()}
              style={styles.successButton}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, justifyContent: 'center', gap: Spacing.three, padding: Spacing.four, backgroundColor: AppColors.background },
  title: { fontSize: 21, fontWeight: '800', color: AppColors.text, textAlign: 'center' },
  message: { fontSize: 14, lineHeight: 21, color: AppColors.textMuted, textAlign: 'center' },
  header: { position: 'absolute', top: 56, left: Spacing.three, right: Spacing.three, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  close: { width: 44, height: 44, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  torchActive: { backgroundColor: AppColors.warning },
  closeText: { color: '#fff', fontSize: 30, lineHeight: 34 },
  headerTitle: { color: '#fff', fontSize: 16, fontWeight: '700', flex: 1 },
  frameWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  frame: { width: 260, height: 260, borderColor: '#fff', borderWidth: 3, borderRadius: 24, backgroundColor: 'transparent' },
  bottom: { position: 'absolute', bottom: 42, left: Spacing.four, right: Spacing.four, padding: Spacing.three, borderRadius: Radius.lg, gap: Spacing.two, backgroundColor: 'rgba(0,0,0,0.68)' },
  torchButton: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, borderRadius: Radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' },
  torchPressed: { opacity: 0.75 },
  torchIcon: { color: '#fff', fontSize: 16 },
  torchText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  hint: { color: '#fff', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  successBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
    backgroundColor: AppColors.overlay,
  },
  successPopup: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.four,
    borderRadius: Radius.xl,
    backgroundColor: AppColors.modalSurface,
    elevation: 18,
  },
  successIcon: {
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
    borderRadius: Radius.pill,
    backgroundColor: AppColors.successSoft,
  },
  successTitle: {
    color: AppColors.text,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  successMessage: {
    color: AppColors.textMuted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  successButton: {
    width: '100%',
    marginTop: Spacing.two,
  },
});
