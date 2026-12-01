import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { AppColors, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';

type Role = 'praktikan' | 'asisten';
type TabRoute =
  | '/student'
  | '/student/praktikum'
  | '/student/permissions'
  | '/student/profile'
  | '/assistant'
  | '/assistant/sessions'
  | '/assistant/permissions'
  | '/assistant/profile';

interface TabItem {
  label: string;
  icon: AppIconName;
  route: TabRoute;
}

const STUDENT_TABS: TabItem[] = [
  { label: 'Beranda', icon: 'home', route: '/student' },
  { label: 'Praktikum', icon: 'book', route: '/student/praktikum' },
  { label: 'Izin', icon: 'permission', route: '/student/permissions' },
  { label: 'Profil', icon: 'person', route: '/student/profile' },
];

const ASSISTANT_TABS: TabItem[] = [
  { label: 'Beranda', icon: 'home', route: '/assistant' },
  { label: 'Sesi', icon: 'schedule', route: '/assistant/sessions' },
  { label: 'Izin', icon: 'permission', route: '/assistant/permissions' },
  { label: 'Profil', icon: 'person', route: '/assistant/profile' },
];

export function RoleBottomNavigation({
  role,
  pathname,
}: {
  role: Role;
  pathname: string;
}) {
  const insets = useSafeAreaInsets();
  const tabs = role === 'praktikan' ? STUDENT_TABS : ASSISTANT_TABS;

  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, Spacing.two) }]}>
      {tabs.map((tab) => {
        const selected = pathname === tab.route;
        return (
          <Pressable
            key={tab.route}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) router.replace(tab.route);
            }}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
            <View style={[styles.iconWrap, selected && styles.iconWrapSelected]}>
              <AppIcon
                name={tab.icon}
                size={20}
                color={selected ? AppColors.primary : AppColors.textMuted}
              />
            </View>
            <Text style={[styles.label, selected && styles.labelSelected]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.two,
    backgroundColor: AppColors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AppColors.border,
  },
  tab: {
    minWidth: 68,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: Radius.md,
  },
  iconWrap: {
    minWidth: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  iconWrapSelected: {
    backgroundColor: AppColors.primarySoft,
  },
  label: {
    color: AppColors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  labelSelected: {
    color: AppColors.primary,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.72,
  },
});
