import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { AppState } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import {
  saveReceivedNotification,
  syncPresentedNotifications,
} from '@/services/notification-inbox-service';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** Listener global untuk notifikasi masuk dan respons saat notifikasi ditekan. */
export function NotificationRuntime() {
  const { profile } = useAuth();

  useEffect(() => {
    const handledResponseIds = new Set<string>();

    const persistNotification = (notification: Notifications.Notification) => {
      if (!profile?.uid) return;
      void saveReceivedNotification(profile.uid, notification).catch((error: unknown) => {
        console.error('Gagal menyimpan notifikasi ke kotak masuk.', error);
      });
    };

    const handleResponse = (response: Notifications.NotificationResponse) => {
      const request = response.notification.request;
      if (handledResponseIds.has(request.identifier)) return;
      handledResponseIds.add(request.identifier);
      persistNotification(response.notification);

      const data = request.content.data ?? {};
      const type = typeof data.type === 'string' ? data.type : '';
      const sessionId = typeof data.sessionId === 'string' ? data.sessionId : null;
      const fineId = typeof data.fineId === 'string' ? data.fineId : null;
      const orderId = typeof data.orderId === 'string' ? data.orderId : null;

      if (type === 'fine_created') {
        router.push({ pathname: '/student/fines' as any, params: fineId ? { fineId } : undefined });
      } else if (type === 'payment_success' || type === 'payment_failed') {
        router.push({
          pathname: '/student/payments' as any,
          params: {
            ...(orderId ? { orderId } : {}),
            ...(fineId ? { fineId } : {}),
          },
        });
      } else if (type.startsWith('permission')) {
        router.push('/student/permissions' as any);
      } else if (sessionId && type === 'session_opened') {
        router.push({
          pathname: '/student/attendance/[sessionId]' as any,
          params: { sessionId },
        });
      } else if (
        sessionId &&
        (type === 'attendance_grace_reminder' || type === 'attendance_late_started')
      ) {
        router.push({
          pathname: '/student/attendance/[sessionId]' as any,
          params: { sessionId },
        });
      } else if (sessionId) {
        router.push({ pathname: '/student/session/[sessionId]', params: { sessionId } });
      }

      Notifications.clearLastNotificationResponse();
    };

    const responseSubscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    const receivedSubscription = Notifications.addNotificationReceivedListener((notification) => {
      persistNotification(notification);
    });

    if (profile?.uid) {
      void Notifications.getPresentedNotificationsAsync()
        .then((notifications) => syncPresentedNotifications(profile.uid, notifications))
        .catch((error: unknown) => {
          console.error('Gagal memuat notifikasi perangkat ke kotak masuk.', error);
        });
    }
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !profile?.uid) return;
      void Notifications.getPresentedNotificationsAsync()
        .then((notifications) => syncPresentedNotifications(profile.uid, notifications))
        .catch((error: unknown) => {
          console.error('Gagal menyinkronkan notifikasi perangkat.', error);
        });
    });

    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) handleResponse(response);
    }).catch((error: unknown) => {
      console.error('Gagal memeriksa respons notifikasi terakhir.', error);
    });

    return () => {
      responseSubscription.remove();
      receivedSubscription.remove();
      appStateSubscription.remove();
    };
  }, [profile?.uid]);

  return null;
}
