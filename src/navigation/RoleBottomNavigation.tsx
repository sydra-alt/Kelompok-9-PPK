import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText as Text } from '@/components/app-text';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { GradientFill } from '@/components/GradientFill';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';

type Role = 'praktikan' | 'asisten' | 'aslab';
export type TabRoute =
  | '/student'
  | '/student/praktikum'
  | '/student/permissions'
  | '/student/profile'
  | '/assistant'
  | '/assistant/sessions'
  | '/assistant/permissions'
  | '/assistant/profile'
  | '/aslab'
  | '/aslab/classes'
  | '/aslab/labs'
  | '/aslab/profile';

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
  { label: 'Praktikum', icon: 'book', route: '/assistant/sessions' },
  { label: 'Izin', icon: 'permission', route: '/assistant/permissions' },
  { label: 'Profil', icon: 'person', route: '/assistant/profile' },
];

const ASLAB_TABS: TabItem[] = [
  { label: 'Beranda', icon: 'home', route: '/aslab' },
  { label: 'Kelas', icon: 'school', route: '/aslab/classes' },
  { label: 'Laboratorium', icon: 'location', route: '/aslab/labs' },
  { label: 'Profil', icon: 'person', route: '/aslab/profile' },
];

const PILL_WIDTH = 56;
const PILL_HEIGHT = 28;

export function RoleBottomNavigation({
  role,
  pathname,
  onNavigate,
}: {
  role: Role;
  pathname: string;
  onNavigate?: (animation: 'push' | 'pop') => void;
}) {
  const insets = useSafeAreaInsets();
  const tabs = role === 'praktikan' ? STUDENT_TABS : role === 'asisten' ? ASSISTANT_TABS : ASLAB_TABS;
  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.route === pathname));
  const [rowWidth, setRowWidth] = useState(0);
  const pillX = useSharedValue(0);

  useEffect(() => {
    if (rowWidth <= 0) return;
    const tabWidth = rowWidth / tabs.length;
    const targetX = tabWidth * activeIndex + (tabWidth - PILL_WIDTH) / 2;
    pillX.set(withTiming(targetX, { duration: 260, easing: Easing.out(Easing.cubic) }));
  }, [activeIndex, pillX, rowWidth, tabs.length]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
  }));

  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, Spacing.two) }]}>
      <View
        style={styles.tabsRow}
        onLayout={(event) => {
          const width = event.nativeEvent.layout.width;
          if (width > 0 && width !== rowWidth) {
            setRowWidth(width);
            const tabWidth = width / tabs.length;
            pillX.set(tabWidth * activeIndex + (tabWidth - PILL_WIDTH) / 2);
          }
        }}>
        {rowWidth > 0 ? (
          <Animated.View pointerEvents="none" style={[styles.activePill, pillStyle]}>
            <GradientFill variant="primary" />
          </Animated.View>
        ) : null}
        {tabs.map((tab, index) => {
          const selected = pathname === tab.route;
          return (
            <Pressable
              key={tab.route}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                if (!selected) {
                  const currentIndex = tabs.findIndex((item) => item.route === pathname);
                  onNavigate?.(index < currentIndex ? 'pop' : 'push');
                  router.replace(tab.route);
                }
              }}
              style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
              <View style={styles.iconWrap}>
                <AppIcon
                  name={tab.icon}
                  size={20}
                  color={selected ? AppColors.textOnPrimary : AppColors.textMuted}
                />
              </View>
              <Text style={[styles.label, selected && styles.labelSelected]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {role === 'praktikan' ? (
        <Pressable
          testID="student-scan-qr-fab"
          accessibilityRole="button"
          accessibilityLabel="Scan QR presensi"
          onPress={() => router.push('/student/scan')}
          style={({ pressed }) => [styles.scanFab, pressed && styles.pressed]}>
          <GradientFill variant="primary" />
          <AppIcon name="qr" size={19} color={AppColors.textOnPrimary} />
          <Text style={styles.scanFabLabel}>Scan QR</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.two,
    backgroundColor: AppColors.modalSurface,
    borderTopWidth: 1,
    borderTopColor: 'rgba(22, 39, 75, 0.1)',
    ...CardShadow,
  },
  tabsRow: {
    position: 'relative',
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  activePill: {
    position: 'absolute',
    top: Spacing.one,
    left: 0,
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: Radius.pill,
    overflow: 'hidden',
    backgroundColor: AppColors.primary,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: Spacing.one,
    borderRadius: Radius.md,
  },
  iconWrap: {
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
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
  scanFab: {
    position: 'absolute',
    right: Spacing.three,
    top: -62,
    minHeight: 48,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    backgroundColor: AppColors.primary,
    borderWidth: 1.5,
    borderColor: AppColors.modalSurface,
    elevation: 6,
    shadowColor: '#16274B',
    shadowOpacity: 0.24,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  scanFabLabel: { color: AppColors.textOnPrimary, fontSize: 13, fontWeight: '800' },
});
