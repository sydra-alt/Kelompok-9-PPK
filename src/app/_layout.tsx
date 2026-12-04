import { DefaultTheme, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import {
  PlusJakartaSans_200ExtraLight,
  PlusJakartaSans_300Light,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { FeedbackToastProvider } from '@/components/FeedbackToastProvider';
import { NotificationRuntime } from '@/components/NotificationRuntime';
import { AppColors } from '@/constants/app-theme';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AslabDataProvider } from '@/context/AslabDataContext';
import { AssistantDataProvider } from '@/context/AssistantDataContext';
import { AuthProvider } from '@/context/AuthContext';
import { StudentDataProvider } from '@/context/StudentDataContext';
import { AssistantStoreProvider } from '@/data/assistant-store';
import AppNavigator from '@/navigation/AppNavigator';

SplashScreen.preventAutoHideAsync();

const AppTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: AppColors.primary,
    background: AppColors.background,
    card: AppColors.surface,
    text: AppColors.text,
    border: AppColors.border,
  },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_200ExtraLight,
    PlusJakartaSans_300Light,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  if (fontError) throw fontError;
  if (!fontsLoaded) return null;

  return (
    <ThemeProvider value={AppTheme}>
      <SafeAreaProvider>
        <FeedbackToastProvider>
          <AuthProvider>
            <StudentDataProvider>
              <AssistantDataProvider>
                <AslabDataProvider>
                  <AssistantStoreProvider>
                    <AnimatedSplashOverlay />
                    <NotificationRuntime />
                    <AppNavigator />
                  </AssistantStoreProvider>
                </AslabDataProvider>
              </AssistantDataProvider>
            </StudentDataProvider>
          </AuthProvider>
        </FeedbackToastProvider>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}
