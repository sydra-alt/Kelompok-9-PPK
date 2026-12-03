import * as Notifications from 'expo-notifications';
import {
  useFocusEffect } from 'expo-router';
import { useCallback,
  useState } from 'react';
import { FlatList,
  Platform,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { CheckCircleBadge } from '@/components/CheckCircleBadge';
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/errors';
import {
  getNotificationInbox,
  syncPresentedNotifications,
  type InboxNotification,
} from '@/services/notification-inbox-service';
import { hasRegisteredPushToken, registerPushToken } from '@/services/notification-service';

export default function NotificationInboxScreen() {
  const { profile } = useAuth();
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [tokenRegistered, setTokenRegistered] = useState<boolean | null>(null);
  const [checkingRegistration, setCheckingRegistration] = useState(true);
  const [activating, setActivating] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: FeedbackType;
    title: string;
    message: string;
  } | null>(null);

  useFocusEffect(
    useCallback(() => {
      const userId = profile?.uid;
      if (!userId) return undefined;
      let active = true;
      setCheckingRegistration(true);

      void (async () => {
        try {
          const storedInbox = await getNotificationInbox(userId);
          if (active) setNotifications(storedInbox);
        } catch (error: unknown) {
          if (active) {
            setFeedback({
              type: 'error',
              title: 'Kotak masuk gagal dimuat',
              message: getErrorMessage(error, 'Periksa penyimpanan perangkat lalu coba lagi.'),
            });
          }
        }

        try {
          const presented = Platform.OS === 'web'
            ? []
            : await Notifications.getPresentedNotificationsAsync();
          const inbox = await syncPresentedNotifications(userId, presented);
          if (active) setNotifications(inbox);
        } catch (error: unknown) {
          if (active) {
            setFeedback({
              type: 'error',
              title: 'Kotak masuk gagal dimuat',
              message: getErrorMessage(error, 'Periksa penyimpanan perangkat lalu coba lagi.'),
            });
          }
        }

        try {
          const registered = await hasRegisteredPushToken(userId);
          if (active) setTokenRegistered(registered);
        } catch (error: unknown) {
          if (active) {
            setTokenRegistered(false);
            setFeedback({
              type: 'error',
              title: 'Status notifikasi tidak tersedia',
              message: getErrorMessage(error, 'Status token perangkat tidak dapat diperiksa.'),
            });
          }
        } finally {
          if (active) setCheckingRegistration(false);
        }
      })();

      return () => {
        active = false;
      };
    }, [profile?.uid]),
  );

  const handleEnable = async () => {
    if (!profile || activating || checkingRegistration) return;
    setActivating(true);
    setFeedback(null);
    try {
      const token = await registerPushToken(profile.uid);
      if (!token) {
        setFeedback({
          type: 'warning',
          title: 'Izin notifikasi belum diberikan',
          message: 'Izinkan notifikasi pada pengaturan perangkat, lalu buka kembali halaman ini.',
        });
        return;
      }
      setTokenRegistered(true);
      setFeedback({
        type: 'success',
        title: 'Notifikasi aktif',
        message: 'Notifikasi aktif di perangkat ini.',
      });
    } catch (error: unknown) {
      setFeedback({
        type: 'error',
        title: 'Notifikasi gagal diaktifkan',
        message: getErrorMessage(error, 'Periksa izin notifikasi dan koneksi, lalu coba lagi.'),
      });
    } finally {
      setActivating(false);
    }
  };

  return (
    <View style={styles.root}>
      {feedback ? <FeedbackBanner {...feedback} onClose={() => setFeedback(null)} /> : null}
      {tokenRegistered === false ? (
        <View style={styles.activationCard}>
          <View style={styles.activationCopy}>
            <AppIcon name="notifications" size={20} color={AppColors.primary} />
            <View style={styles.activationText}>
              <Text style={styles.activationTitle}>Aktifkan notifikasi</Text>
              <Text style={styles.activationMessage}>
                Dapatkan kabar sesi, perubahan jadwal, dan keputusan izin di perangkat ini.
              </Text>
            </View>
          </View>
          <AppButton
            title={activating ? 'Mengaktifkan...' : 'Aktifkan Notifikasi'}
            icon="notifications"
            disabled={activating || checkingRegistration}
            onPress={() => void handleEnable()}
          />
        </View>
      ) : null}
      {tokenRegistered === true ? (
        <View style={styles.statusRow}>
          <CheckCircleBadge size={20} iconSize={12} />
          <Text style={styles.statusText}>Notifikasi aktif di perangkat ini</Text>
        </View>
      ) : null}

      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          notifications.length === 0 && styles.emptyContent,
        ]}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          notifications.length > 0 ? () => (
            <Text style={styles.retentionNote}>Notifikasi disimpan selama 7 hari.</Text>
          ) : undefined
        }
        ListEmptyComponent={
          <EmptyState
            icon="notifications"
            title="Belum ada notifikasi"
            message="Notifikasi yang masuk akan tersimpan di sini selama 7 hari."
          />
        }
        renderItem={({ item }) => <NotificationCard notification={item} />}
      />
    </View>
  );
}

function NotificationCard({ notification }: { notification: InboxNotification }) {
  const date = new Date(notification.receivedAt);
  const receivedLabel = Number.isNaN(date.getTime())
    ? 'Waktu tidak tersedia'
    : new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);

  return (
    <View style={styles.notificationCard}>
      <View style={styles.notificationIcon}>
        <AppIcon name="notifications" size={18} color={AppColors.primary} />
      </View>
      <View style={styles.notificationContent}>
        <Text style={styles.notificationTitle}>{notification.title}</Text>
        {notification.body ? <Text style={styles.notificationBody}>{notification.body}</Text> : null}
        <Text style={styles.receivedAt}>{receivedLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background },
  activationCard: {
    gap: Spacing.two,
    marginHorizontal: Spacing.three,
    marginTop: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
    ...CardShadow,
  },
  activationCopy: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  activationText: { flex: 1, gap: 3 },
  activationTitle: { color: AppColors.text, fontSize: 15, fontWeight: '800' },
  activationMessage: { color: AppColors.textMuted, fontSize: 12, lineHeight: 18 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
  },
  statusText: { color: AppColors.success, fontSize: 12, fontWeight: '700' },
  listContent: { padding: Spacing.three, paddingTop: Spacing.two },
  emptyContent: { flexGrow: 1, justifyContent: 'center' },
  retentionNote: { color: AppColors.textMuted, fontSize: 12, marginBottom: Spacing.two },
  separator: { height: Spacing.two },
  notificationCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
    ...CardShadow,
  },
  notificationIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    backgroundColor: AppColors.primarySoft,
  },
  notificationContent: { flex: 1, gap: 5 },
  notificationTitle: { color: AppColors.text, fontSize: 14, fontWeight: '800' },
  notificationBody: { color: AppColors.text, fontSize: 13, lineHeight: 19 },
  receivedAt: { color: AppColors.textMuted, fontSize: 11 },
});
