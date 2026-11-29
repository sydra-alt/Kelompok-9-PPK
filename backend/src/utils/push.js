const EXPO_PUSH_URL = process.env.EXPO_PUSH_URL || 'https://exp.host/--/api/v2/push/send';
const CHUNK_SIZE = 100;

/**
 * Mengirim push notification ke seluruh token aktif milik userId via Expo Push API.
 * Kegagalan pengiriman TIDAK pernah melempar error agar penulisan database utama
 * (presensi / denda / status pembayaran) tetap aman.
 */
async function sendPushToUser(db, userId, message) {
  try {
    const userSnap = await db.collection('users').doc(userId).get();
    const rawTokens = userSnap.exists ? userSnap.data()?.pushTokens : null;
    if (!Array.isArray(rawTokens)) return { sentCount: 0 };

    const tokens = [
      ...new Set(
        rawTokens.filter(
          (token) =>
            typeof token === 'string' &&
            (token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken[')),
        ),
      ),
    ];

    if (tokens.length === 0) return { sentCount: 0 };

    let sentCount = 0;
    for (let offset = 0; offset < tokens.length; offset += CHUNK_SIZE) {
      const batch = tokens.slice(offset, offset + CHUNK_SIZE).map((to) => ({
        to,
        sound: 'default',
        priority: 'high',
        title: message.title,
        body: message.body,
        data: message.data ?? {},
      }));

      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(batch),
      });

      if (response.ok) {
        sentCount += batch.length;
      } else {
        console.warn(`Expo push failed with HTTP ${response.status}`);
      }
    }
    return { sentCount };
  } catch (error) {
    console.warn(`Push notification error for ${userId}:`, error?.message || error);
    return { sentCount: 0 };
  }
}

module.exports = { sendPushToUser };
