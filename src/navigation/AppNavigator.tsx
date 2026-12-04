import { router, Stack, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { GradientFill } from '@/components/GradientFill';
import { AppColors, AppFonts } from '@/constants/app-theme';
import { AppIcon } from '@/components/AppIcon';
import { useAuth } from '@/context/AuthContext';
import { RoleBottomNavigation } from '@/navigation/RoleBottomNavigation';

/**
 * Navigasi utama aplikasi berdasarkan status autentikasi dan peran pengguna.
 *
 * Sprint 2: rute dilindungi dengan `Stack.Protected` berdasarkan status
 * autentikasi Firebase & peran tepercaya dari `users/{uid}`:
 * - Belum login / memulihkan sesi -> `/` (LoginScreen) & `/register`
 * - Peran `praktikan`             -> `/student/*`
 * - Peran `asisten`               -> `/assistant/*` (role lama dipertahankan)
 * - Peran `aslab`                 -> `/aslab/*` (role terpisah dengan kewenangan lebih tinggi)
 */

export const navigateTo = {
  roleSelection: () => router.dismissTo('/'),
  register: () => router.push('/register' as any),
  registerAssistant: () => router.push('/register-assistant' as any),
  studentHome: (studentId?: string) =>
    router.push({ pathname: '/student', params: studentId ? { studentId } : undefined }),
  studentPractikum: () => router.push('/student/praktikum'),
  studentSessionDetail: (studentId: string, sessionId: string) =>
    router.push({ pathname: '/student/session/[sessionId]', params: { sessionId, studentId } }),
  studentAttendance: (sessionId: string) =>
    router.push({ pathname: '/student/attendance/[sessionId]' as any, params: { sessionId } }),
  labsMap: () => router.push('/maps' as any),
  studentQrScanner: () => router.push('/student/scan' as any),
  assistantQr: (sessionId: string) => router.push({ pathname: '/assistant/qr', params: { sessionId } } as any),
  studentHistory: (studentId?: string, classId?: string) =>
    router.push({
      pathname: '/student/history',
      params: { ...(studentId ? { studentId } : {}), ...(classId ? { classId } : {}) },
    }),
  studentFines: () => router.push('/student/fines' as any),
  studentPayments: () => router.push('/student/payments' as any),
  studentPermissions: () => router.push('/student/permissions' as any),
  studentProfile: () => router.push('/student/profile'),
  assistantHome: (assistantId: string) =>
    router.push({ pathname: '/assistant', params: { assistantId } }),
  assistantSessions: () => router.push('/assistant/sessions'),
  assistantPermissions: () => router.push('/assistant/permissions'),
  assistantProfile: () => router.push('/assistant/profile'),
  assistantSession: (assistantId: string, sessionId: string) =>
    router.push({ pathname: '/assistant/session/[sessionId]', params: { assistantId, sessionId } }),
  assistantRecap: (assistantId: string, sessionId: string) =>
    router.push({ pathname: '/assistant/recap', params: { assistantId, sessionId } }),
  assistantClass: (classId: string) =>
    router.push({ pathname: '/assistant/class/[classId]', params: { classId } }),
  assistantClassRecap: (classId: string) =>
    router.push({ pathname: '/assistant/class/[classId]/recap', params: { classId } }),
  studentClass: (classId: string) =>
    router.push({ pathname: '/student/class/[classId]', params: { classId } }),
  notificationInbox: () => router.push('/notifications'),
  aslabHome: () => router.push('/aslab'),
  aslabClasses: () => router.push('/aslab/classes' as any),
  aslabLabs: () => router.push('/aslab/labs' as any),
  aslabProfile: () => router.push('/aslab/profile' as any),
  aslabFinance: () => router.push('/aslab/finance' as any),
  aslabHistory: () => router.push('/aslab/history' as any),
  aslabClass: (classId: string) =>
    router.push({ pathname: '/aslab/class/[classId]', params: { classId } }),
  aslabSession: (sessionId: string) =>
    router.push({ pathname: '/aslab/session/[sessionId]', params: { sessionId } }),
};

const PAGE_TRANSITION = {
  animation: 'ios_from_right',
  animationTypeForReplace: 'push',
  contentStyle: {
    backgroundColor: '#E2F1FF',
  },
} as const;

const MAIN_NAVIGATION_CONTENT = { backgroundColor: 'transparent' } as const;

export default function AppNavigator() {
  const { status, profile } = useAuth();
  const pathname = usePathname();
  const [tabReplacementAnimation, setTabReplacementAnimation] = useState<'push' | 'pop'>('push');
  const resetAnimationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const role = profile?.role;
  const isAuthenticated = status === 'authenticated' && Boolean(role);
  const isStudent = isAuthenticated && role === 'praktikan';
  const isAssistant = isAuthenticated && role === 'asisten';
  const isLabAssistant = isAuthenticated && role === 'aslab';

  const homeRoute =
    role === 'praktikan'
      ? '/student'
      : role === 'asisten'
        ? '/assistant'
        : role === 'aslab'
          ? '/aslab'
          : '/';

  const isStudentTabRoute = isStudent && ['/student', '/student/praktikum', '/student/permissions', '/student/profile'].includes(pathname);
  const isAssistantTabRoute = isAssistant && ['/assistant', '/assistant/sessions', '/assistant/permissions', '/assistant/profile'].includes(pathname);
  const isAslabTabRoute = isLabAssistant && ['/aslab', '/aslab/classes', '/aslab/labs', '/aslab/profile'].includes(pathname);

  useEffect(() => {
    if (resetAnimationTimer.current) clearTimeout(resetAnimationTimer.current);
    resetAnimationTimer.current = setTimeout(() => setTabReplacementAnimation('push'), 620);
    return () => {
      if (resetAnimationTimer.current) clearTimeout(resetAnimationTimer.current);
    };
  }, [pathname]);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#E2F1FF',
      }}>
      <GradientFill variant="page" />
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          animation: 'simple_push',
          animationDuration: 560,
          animationTypeForReplace: tabReplacementAnimation,
          headerStyle: { backgroundColor: '#E2F1FF' },
          headerTintColor: AppColors.primary,
          headerTitleAlign: 'center',
          headerTitleStyle: { color: AppColors.text, fontFamily: AppFonts.bold, fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: PAGE_TRANSITION.contentStyle,
          headerBackTitle: 'Kembali',
          headerRight: () => pathname === '/notifications' ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kotak masuk notifikasi"
              onPress={navigateTo.notificationInbox}
              style={{ paddingRight: 8, paddingVertical: 6 }}>
              <AppIcon name="notifications" size={20} color={AppColors.text} />
            </Pressable>
          ),
        }}>
      {/* Rute autentikasi — hanya aktif sebelum profil terautentikasi penuh */}
      <Stack.Protected guard={!isAuthenticated} redirectTo={homeRoute}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="register" options={{ headerShown: false }} />
        <Stack.Screen name="register-assistant" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Peta laboratorium adalah informasi bersama dan dapat dibuka oleh semua role. */}
      <Stack.Protected guard={isAuthenticated} redirectTo="/">
        <Stack.Screen name="maps" options={{ title: 'Peta Laboratorium', ...PAGE_TRANSITION }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifikasi', ...PAGE_TRANSITION }} />
      </Stack.Protected>

      {/* Alur praktikan */}
      <Stack.Protected
        guard={isStudent}
        redirectTo={isAssistant ? '/assistant' : isLabAssistant ? '/aslab' : '/'}>
        <Stack.Screen
          name="student/index"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }}
        />
        <Stack.Screen name="student/praktikum" options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }} />
        <Stack.Screen name="student/class/[classId]" options={{ title: 'Detail Kelas', ...PAGE_TRANSITION }} />
        <Stack.Screen name="student/profile" options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }} />
        <Stack.Screen name="student/session/[sessionId]" options={{ title: 'Detail Sesi', ...PAGE_TRANSITION }} />
        <Stack.Screen name="student/attendance/[sessionId]" options={{ title: 'Presensi Lokasi', ...PAGE_TRANSITION }} />
        <Stack.Screen name="student/history" options={{ title: 'Riwayat Kehadiran', ...PAGE_TRANSITION }} />
        <Stack.Screen name="student/fines" options={{ title: 'Tagihan Denda', ...PAGE_TRANSITION }} />
        <Stack.Screen name="student/payments" options={{ title: 'Riwayat Pembayaran', ...PAGE_TRANSITION }} />
        <Stack.Screen name="student/permissions" options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }} />
        <Stack.Screen name="student/scan" options={{ title: 'Scan QR Presensi', headerShown: false, ...PAGE_TRANSITION }} />
      </Stack.Protected>

      {/* Alur asisten */}
      <Stack.Protected
        guard={isAssistant}
        redirectTo={isStudent ? '/student' : isLabAssistant ? '/aslab' : '/'}>
        <Stack.Screen
          name="assistant/index"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }}
        />
        <Stack.Screen name="assistant/sessions" options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }} />
        <Stack.Screen name="assistant/class/[classId]" options={{ title: 'Detail Kelas', ...PAGE_TRANSITION }} />
        <Stack.Screen name="assistant/class/[classId]/recap" options={{ title: 'Rekap Kelas', ...PAGE_TRANSITION }} />
        <Stack.Screen name="assistant/permissions" options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }} />
        <Stack.Screen name="assistant/profile" options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }} />
        <Stack.Screen name="assistant/session/[sessionId]" options={{ title: 'Kelola Sesi', ...PAGE_TRANSITION }} />
        <Stack.Screen name="assistant/recap" options={{ title: 'Rekap Kehadiran', ...PAGE_TRANSITION }} />
        <Stack.Screen name="assistant/qr" options={{ title: 'QR Presensi', ...PAGE_TRANSITION }} />
      </Stack.Protected>

      {/* Aslab adalah role tersendiri dan berada di atas asisten. */}
      <Stack.Protected
        guard={isLabAssistant}
        redirectTo={isStudent ? '/student' : isAssistant ? '/assistant' : '/'}>
        <Stack.Screen
          name="aslab/index"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }}
        />
        <Stack.Screen
          name="aslab/classes"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }}
        />
        <Stack.Screen
          name="aslab/labs"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }}
        />
        <Stack.Screen
          name="aslab/profile"
          options={{ headerShown: false, animation: 'slide_from_right', animationDuration: 560, contentStyle: MAIN_NAVIGATION_CONTENT }}
        />
        <Stack.Screen name="aslab/finance" options={{ title: 'Riwayat Keuangan Denda', ...PAGE_TRANSITION }} />
        <Stack.Screen name="aslab/history" options={{ title: 'Riwayat Aktivitas', ...PAGE_TRANSITION }} />
        <Stack.Screen name="aslab/class/[classId]" options={{ title: 'Detail Kelas', ...PAGE_TRANSITION }} />
        <Stack.Screen name="aslab/session/[sessionId]" options={{ title: 'Detail Sesi', ...PAGE_TRANSITION }} />
      </Stack.Protected>
      </Stack>
      {isStudentTabRoute ? (
        <RoleBottomNavigation
          role="praktikan"
          pathname={pathname}
          onNavigate={setTabReplacementAnimation}
        />
      ) : null}
      {isAssistantTabRoute ? (
        <RoleBottomNavigation
          role="asisten"
          pathname={pathname}
          onNavigate={setTabReplacementAnimation}
        />
      ) : null}
      {isAslabTabRoute ? (
        <RoleBottomNavigation
          role="aslab"
          pathname={pathname}
          onNavigate={setTabReplacementAnimation}
        />
      ) : null}
    </View>
  );
}
