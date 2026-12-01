import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Notification } from 'expo-notifications';

export interface InboxNotification {
  id: string;
  title: string;
  body: string;
  receivedAt: number;
  data: Record<string, unknown>;
}

const STORAGE_PREFIX = '@taktis/notification-inbox/';
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const writeQueues = new Map<string, Promise<void>>();

function isInboxNotification(value: unknown): value is InboxNotification {
  if (!value || typeof value !== 'object') return false;
  const notification = value as Partial<InboxNotification>;
  return (
    typeof notification.id === 'string' &&
    typeof notification.title === 'string' &&
    typeof notification.body === 'string' &&
    typeof notification.receivedAt === 'number' &&
    Number.isFinite(notification.receivedAt) &&
    Boolean(notification.data) &&
    typeof notification.data === 'object' &&
    !Array.isArray(notification.data)
  );
}

function toInboxNotification(notification: Notification): InboxNotification {
  const { request } = notification;
  const data = request.content.data;
  return {
    id: request.identifier,
    title: request.content.title?.trim() || 'Notifikasi TAKTIS',
    body: request.content.body?.trim() || '',
    receivedAt: Number.isFinite(notification.date) ? notification.date : Date.now(),
    data: data && typeof data === 'object' && !Array.isArray(data) ? data : {},
  };
}

function readStoredNotifications(raw: string | null): InboxNotification[] {
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(isInboxNotification);
}

async function updateInbox(
  userId: string,
  update: (notifications: InboxNotification[]) => InboxNotification[],
): Promise<InboxNotification[]> {
  const key = `${STORAGE_PREFIX}${userId}`;
  const previous = writeQueues.get(key) ?? Promise.resolve();
  const write = async () => {
    const current = readStoredNotifications(await AsyncStorage.getItem(key));
    const cutoff = Date.now() - RETENTION_MS;
    const retained = current.filter((item) => item.receivedAt >= cutoff);
    const updated = update(retained)
      .filter((item) => item.receivedAt >= cutoff)
      .sort((left, right) => right.receivedAt - left.receivedAt);
    await AsyncStorage.setItem(key, JSON.stringify(updated));
    return updated;
  };
  const operation = previous.then(write, write);
  const queuedOperation = operation.then(() => undefined);
  writeQueues.set(key, queuedOperation);
  try {
    return await operation;
  } finally {
    if (writeQueues.get(key) === queuedOperation) writeQueues.delete(key);
  }
}

export async function getNotificationInbox(userId: string): Promise<InboxNotification[]> {
  return updateInbox(userId, (notifications) => notifications);
}

export async function saveReceivedNotification(
  userId: string,
  notification: Notification,
): Promise<InboxNotification[]> {
  const incoming = toInboxNotification(notification);
  return updateInbox(userId, (notifications) => [
    incoming,
    ...notifications.filter((item) => item.id !== incoming.id),
  ]);
}

export async function syncPresentedNotifications(
  userId: string,
  notifications: Notification[],
): Promise<InboxNotification[]> {
  const incoming = notifications.map(toInboxNotification);
  return updateInbox(userId, (stored) => {
    const byId = new Map(stored.map((item) => [item.id, item]));
    for (const notification of incoming) {
      byId.set(notification.id, notification);
    }
    return [...byId.values()];
  });
}
