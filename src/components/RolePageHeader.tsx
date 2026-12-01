import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { AppColors, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { navigateTo } from '@/navigation/AppNavigator';

export function RolePageHeader({
  title,
  brand = false,
}: {
  title: string;
  brand?: boolean;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.titleGroup}>
        {brand ? <View style={styles.brandMark}><AppIcon name="school" size={18} color={AppColors.textOnPrimary} /></View> : null}
        <View>
          <Text style={styles.eyebrow}>TAKTIS</Text>
          <Text style={styles.title}>{title}</Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Pengaturan notifikasi"
        onPress={navigateTo.notificationSettings}
        style={styles.notificationButton}>
        <AppIcon name="notifications" size={20} color={AppColors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
    backgroundColor: AppColors.background,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  brandMark: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    backgroundColor: AppColors.primary,
  },
  eyebrow: {
    color: AppColors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  title: {
    marginTop: 1,
    color: AppColors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  notificationButton: {
    position: 'relative',
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
});
