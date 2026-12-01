import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { AppButton } from '@/components/AppButton';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { RolePageHeader } from '@/components/RolePageHeader';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/errors';
import { hasPushPermission, registerPushToken } from '@/services/notification-service';
import { getInitials } from '@/utils/format';

export default function RoleProfileScreen() {
  const { profile, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [registeringNotifications, setRegisteringNotifications] = useState(false);
  const [notificationPermissionGranted, setNotificationPermissionGranted] = useState<boolean | null>(null);
  const [notificationSettingsAvailable, setNotificationSettingsAvailable] = useState(false);
  const [feedback, setFeedback] = useState<{ type: FeedbackType; title: string; message: string } | null>(null);

  useEffect(() => {
    void hasPushPermission()
      .then(setNotificationPermissionGranted)
      .catch(() => setNotificationPermissionGranted(false));
  }, []);

  const handleLogout = () => {
    if (loggingOut) return;
    Alert.alert('Keluar dari akun?', 'Kamu perlu masuk kembali untuk mengakses data praktikum.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Keluar',
        style: 'destructive',
        onPress: () => {
          setLoggingOut(true);
          void logout()
            .catch((error: unknown) => {
              const message = error instanceof Error ? error.message : 'Silakan coba lagi.';
              Alert.alert('Tidak dapat keluar', message);
            })
            .finally(() => setLoggingOut(false));
        },
      },
    ]);
  };

  const handleNotificationSetup = async () => {
    if (!profile || registeringNotifications) return;
    if (notificationSettingsAvailable) {
      try {
        await Linking.openSettings();
      } catch (error) {
        setFeedback({
          type: 'error',
          title: 'Pengaturan tidak dapat dibuka',
          message: getErrorMessage(error, 'Buka pengaturan notifikasi perangkat secara manual.'),
        });
      }
      return;
    }
    if (notificationPermissionGranted) {
      try {
        await Linking.openSettings();
      } catch (error) {
        setFeedback({
          type: 'error',
          title: 'Pengaturan tidak dapat dibuka',
          message: getErrorMessage(error, 'Buka pengaturan notifikasi perangkat secara manual.'),
        });
      }
      return;
    }

    setRegisteringNotifications(true);
    setFeedback(null);
    try {
      const token = await registerPushToken(profile.uid);
      if (token) {
        setNotificationPermissionGranted(true);
        setFeedback({ type: 'success', title: 'Notifikasi aktif', message: 'Notifikasi praktikum aktif di perangkat ini.' });
      } else {
        setFeedback({ type: 'info', title: 'Notifikasi belum aktif', message: 'Izin notifikasi perangkat belum diberikan.' });
      }
    } catch (error) {
      const message = getErrorMessage(error, 'Notifikasi gagal diaktifkan. Coba lagi.');
      setFeedback({ type: 'error', title: 'Notifikasi gagal diaktifkan', message });
      setNotificationSettingsAvailable(message.includes('Pengaturan'));
    } finally {
      setRegisteringNotifications(false);
    }
  };

  if (!profile) return null;
  const roleLabel = profile.role === 'praktikan' ? 'Praktikan' : profile.role === 'asisten' ? 'Asisten' : 'Aslab';

  return (
    <View style={styles.root}>
      <RolePageHeader title="Profil" />
      <ScrollView contentContainerStyle={styles.content}>
        {feedback ? (
          <FeedbackBanner
            type={feedback.type}
            title={feedback.title}
            message={feedback.message}
            onClose={() => setFeedback(null)}
          />
        ) : null}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(profile.name)}</Text>
          </View>
          <Text style={styles.name}>{profile.name}</Text>
          <Text style={styles.role}>{roleLabel}</Text>
          <Text style={styles.identifier}>{profile.identifier}</Text>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Informasi akun</Text>
          <InfoRow icon="person" label="Nama" value={profile.name} />
          <InfoRow icon="receipt" label="Identitas" value={profile.identifier} />
          <InfoRow icon="info" label="Email" value={profile.email} />
          <InfoRow icon="assistant" label="Peran" value={roleLabel} />
        </View>

        <View style={styles.actionCard}>
          <View style={styles.actionIcon}><AppIcon name="notifications" size={20} color={AppColors.primary} /></View>
          <View style={styles.actionCopy}>
            <Text style={styles.actionTitle}>Pengaturan notifikasi</Text>
            <Text style={styles.actionHint}>
              {notificationPermissionGranted
                ? 'Notifikasi praktikum aktif di perangkat ini.'
                : 'Aktifkan notifikasi praktikum untuk menerima informasi sesi dan pengajuan izin.'}
            </Text>
          </View>
          <AppIcon
            name={notificationPermissionGranted ? 'success' : 'pending'}
            size={18}
            color={notificationPermissionGranted ? AppColors.success : AppColors.warning}
          />
        </View>
        <AppButton
          title={notificationSettingsAvailable
            ? 'Buka Pengaturan Perangkat'
            : registeringNotifications
              ? 'Mengaktifkan Notifikasi'
              : notificationPermissionGranted
                ? 'Kelola Notifikasi'
                : 'Aktifkan Notifikasi'}
          variant="secondary"
          disabled={registeringNotifications || notificationPermissionGranted === null}
          onPress={() => void handleNotificationSetup()}
        />

        <Pressable
          accessibilityRole="button"
          disabled={loggingOut}
          onPress={handleLogout}
          style={({ pressed }) => [styles.logoutButton, pressed && styles.pressed]}>
          <AppIcon name="close" size={18} color={AppColors.danger} />
          <Text style={styles.logoutText}>{loggingOut ? 'Keluar...' : 'Keluar dari akun'}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function InfoRow({ icon, label, value }: { icon: 'person' | 'receipt' | 'info' | 'assistant'; label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <AppIcon name={icon} size={17} color={AppColors.textMuted} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.three, gap: Spacing.three, paddingBottom: 36 },
  profileCard: { alignItems: 'center', padding: Spacing.four, borderRadius: Radius.lg, backgroundColor: AppColors.surface, borderWidth: 1, borderColor: AppColors.border, ...CardShadow },
  avatar: { width: 76, height: 76, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: AppColors.primarySoft },
  avatarText: { color: AppColors.primary, fontSize: 26, fontWeight: '800' },
  name: { marginTop: Spacing.two, color: AppColors.text, fontSize: 20, fontWeight: '800' },
  role: { marginTop: 4, paddingHorizontal: 12, paddingVertical: 5, borderRadius: Radius.pill, color: AppColors.primaryDark, backgroundColor: AppColors.primarySoft, fontSize: 12, fontWeight: '700' },
  identifier: { marginTop: Spacing.two, color: AppColors.textMuted, fontSize: 13 },
  sectionCard: { padding: Spacing.three, gap: Spacing.three, borderRadius: Radius.lg, backgroundColor: AppColors.surface, borderWidth: 1, borderColor: AppColors.border },
  sectionTitle: { color: AppColors.text, fontSize: 15, fontWeight: '800' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  infoLabel: { width: 76, color: AppColors.textMuted, fontSize: 13 },
  infoValue: { flex: 1, color: AppColors.text, fontSize: 13, fontWeight: '600' },
  actionCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.lg, backgroundColor: AppColors.surface, borderWidth: 1, borderColor: AppColors.border },
  actionIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, backgroundColor: AppColors.primarySoft },
  actionCopy: { flex: 1, gap: 3 },
  actionTitle: { color: AppColors.text, fontSize: 14, fontWeight: '700' },
  actionHint: { color: AppColors.textMuted, fontSize: 12, lineHeight: 17 },
  logoutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two, minHeight: 48, borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.dangerSoft, backgroundColor: AppColors.surface },
  logoutText: { color: AppColors.danger, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.75 },
});
