import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/errors';
import { hasPushPermission, registerPushToken } from '@/services/notification-service';

export default function NotificationSettingsScreen() {
  const { profile } = useAuth();
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [openingSettings, setOpeningSettings] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: FeedbackType;
    title: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void hasPushPermission()
      .then((granted) => {
        if (active) setPermissionGranted(granted);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setFeedback({
          type: 'error',
          title: 'Status notifikasi tidak tersedia',
          message: getErrorMessage(error, 'Izin notifikasi perangkat tidak dapat diperiksa.'),
        });
        setPermissionGranted(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleEnable = async () => {
    if (!profile || permissionGranted === null || openingSettings) return;
    setOpeningSettings(true);
    setFeedback(null);
    try {
      const token = await registerPushToken(profile.uid);
      if (token) {
        setPermissionGranted(true);
        setFeedback({
          type: 'success',
          title: 'Notifikasi aktif',
          message: 'Notifikasi praktikum aktif di perangkat ini.',
        });
      } else {
        setFeedback({
          type: 'warning',
          title: 'Izin notifikasi belum diberikan',
          message: 'Izinkan notifikasi pada pengaturan perangkat untuk mengaktifkannya.',
        });
      }
    } catch (error: unknown) {
      const message = getErrorMessage(error, 'Notifikasi gagal diaktifkan. Coba lagi.');
      setFeedback({ type: 'error', title: 'Notifikasi gagal diaktifkan', message });
    } finally {
      setOpeningSettings(false);
    }
  };

  const handleOpenSettings = async () => {
    setOpeningSettings(true);
    setFeedback(null);
    try {
      await Linking.openSettings();
    } catch (error: unknown) {
      setFeedback({
        type: 'error',
        title: 'Pengaturan tidak dapat dibuka',
        message: getErrorMessage(error, 'Buka pengaturan notifikasi perangkat secara manual.'),
      });
    } finally {
      setOpeningSettings(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.content}>
        {feedback ? <FeedbackBanner {...feedback} onClose={() => setFeedback(null)} /> : null}
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <AppIcon
              name={permissionGranted ? 'success' : 'notifications'}
              size={22}
              color={permissionGranted ? AppColors.success : AppColors.primary}
            />
          </View>
          <Text style={styles.title}>
            {permissionGranted ? 'Notifikasi aktif' : 'Aktifkan notifikasi praktikum'}
          </Text>
          <Text style={styles.message}>
            Terima pemberitahuan saat sesi dibuka, jadwal berubah, atau pengajuan izin diputuskan.
          </Text>
          <AppButton
            title={permissionGranted ? 'Buka Pengaturan Perangkat' : openingSettings ? 'Memproses...' : 'Aktifkan Notifikasi'}
            variant={permissionGranted ? 'secondary' : 'primary'}
            disabled={openingSettings || permissionGranted === null}
            onPress={() => void (permissionGranted ? handleOpenSettings() : handleEnable())}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: Spacing.three, gap: Spacing.three },
  card: { alignItems: 'center', gap: Spacing.two, padding: Spacing.four, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, ...CardShadow },
  iconWrap: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: AppColors.primarySoft },
  title: { color: AppColors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  message: { color: AppColors.textMuted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginBottom: Spacing.two },
});
