const express = require('express');
const { requireAuth } = require('../middleware/auth');

const EXPO_PUSH_URL = process.env.EXPO_PUSH_URL || 'https://exp.host/--/api/v2/push/send';
const EXPO_PUSH_TOKEN_PATTERN = /^(ExponentPushToken|ExpoPushToken)\[.+\]$/;

const router = express.Router();

/**
 * Proxy pengiriman Expo Push Notification untuk klien Web (menghindari CORS exp.host).
 * Hanya asisten / aslab terautentikasi yang dapat memanggil endpoint ini.
 */
router.post('/send', requireAuth, async (req, res) => {
  const role = req.auth?.profile?.role;
  if (role !== 'asisten' && role !== 'aslab') {
    return res.status(403).json({
      code: 'FORBIDDEN',
      message: 'Hanya asisten atau aslab yang dapat mengirim notifikasi.',
    });
  }

  const messages = Array.isArray(req.body?.messages) ? req.body.messages : null;
  if (!messages || messages.length === 0 || messages.length > 100) {
    return res.status(400).json({
      code: 'INVALID_MESSAGES',
      message: 'Daftar pesan notifikasi harus berisi 1 sampai 100 item.',
    });
  }

  const sanitized = messages.filter(
    (msg) =>
      msg &&
      typeof msg.to === 'string' &&
      EXPO_PUSH_TOKEN_PATTERN.test(msg.to.trim()) &&
      typeof msg.title === 'string' &&
      typeof msg.body === 'string',
  );

  if (sanitized.length === 0) {
    return res.status(400).json({
      code: 'INVALID_TOKENS',
      message: 'Tidak ada token push Expo yang valid pada permintaan.',
    });
  }

  try {
    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(sanitized),
    });

    const json = await response.json().catch(() => ({}));
    return res.status(response.status).json(json);
  } catch (error) {
    console.warn('Notification proxy error:', error?.message || error);
    return res.status(502).json({
      code: 'PUSH_UPSTREAM_ERROR',
      message: 'Gagal meneruskan notifikasi ke layanan Expo Push.',
    });
  }
});

module.exports = router;
