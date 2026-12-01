import {
  useState } from 'react';
import { Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppIcon } from '@/components/AppIcon';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { RolePageHeader } from '@/components/RolePageHeader';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { getInitials } from '@/utils/format';

export default function RoleProfileScreen() {
  const { profile, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutConfirmationVisible, setLogoutConfirmationVisible] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Silakan coba lagi.';
      Alert.alert('Tidak dapat keluar', message);
    } finally {
      setLoggingOut(false);
      setLogoutConfirmationVisible(false);
    }
  };

  if (!profile) return null;
  const roleLabel = profile.role === 'praktikan' ? 'Praktikan' : profile.role === 'asisten' ? 'Asisten' : 'Aslab';

  return (
    <View style={styles.root}>
      <RolePageHeader title="Profil" />
      <ScrollView contentContainerStyle={styles.content}>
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

        <Pressable
          accessibilityRole="button"
          disabled={loggingOut}
          onPress={() => setLogoutConfirmationVisible(true)}
          style={({ pressed }) => [styles.logoutButton, pressed && styles.pressed]}>
          <View pointerEvents="none" style={styles.logoutGradient} />
          <AppIcon name="logout" size={18} color={AppColors.textOnPrimary} />
          <Text style={styles.logoutText}>{loggingOut ? 'Keluar...' : 'Keluar dari akun'}</Text>
        </Pressable>
      </ScrollView>
      <ConfirmDeleteModal
        visible={logoutConfirmationVisible}
        title="Keluar dari akun?"
        message="Kamu perlu masuk kembali untuk mengakses data praktikum."
        confirmLabel="Keluar"
        loadingLabel="Keluar..."
        icon="logout"
        loading={loggingOut}
        onCancel={() => setLogoutConfirmationVisible(false)}
        onConfirm={() => void handleLogout()}
      />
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
  logoutButton: { position: 'relative', overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two, minHeight: 48, borderRadius: Radius.md },
  logoutGradient: { ...StyleSheet.absoluteFill, experimental_backgroundImage: `linear-gradient(135deg, ${AppColors.dangerGradientStart} 0%, ${AppColors.dangerGradientEnd} 100%)` },
  logoutText: { color: AppColors.textOnPrimary, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.75 },
});
