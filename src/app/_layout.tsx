import { DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { FeedbackToastProvider } from '@/components/FeedbackToastProvider';
import { NotificationRuntime } from '@/components/NotificationRuntime';
import { AppColors } from '@/constants/app-theme';
import { SafeAreaProvider } from 'react-native-safe-area-context';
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
  return (
    <ThemeProvider value={AppTheme}>
      <SafeAreaProvider>
        <FeedbackToastProvider>
          <AuthProvider>
            <StudentDataProvider>
              <AssistantDataProvider>
                <AssistantStoreProvider>
                  <AnimatedSplashOverlay />
                  <NotificationRuntime />
                  <AppNavigator />
                </AssistantStoreProvider>
              </AssistantDataProvider>
            </StudentDataProvider>
          </AuthProvider>
        </FeedbackToastProvider>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}
