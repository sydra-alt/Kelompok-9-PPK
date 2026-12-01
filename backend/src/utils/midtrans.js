const crypto = require('node:crypto');

function getMidtransSnapUrl(isProduction) {
  return isProduction
    ? 'https://app.midtrans.com/snap/v1/transactions'
    : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
}

function computeMidtransSignature({ orderId, statusCode, grossAmount, secretKey }) {
  return crypto
    .createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${secretKey}`)
    .digest('hex');
}

function verifyMidtransSignature({ orderId, statusCode, grossAmount, signatureKey, secretKey }) {
  if (
    typeof orderId !== 'string' ||
    typeof statusCode !== 'string' ||
    (typeof grossAmount !== 'string' && typeof grossAmount !== 'number') ||
    typeof signatureKey !== 'string' ||
    typeof secretKey !== 'string' ||
    !secretKey
  ) {
    return false;
  }

  const expected = computeMidtransSignature({
    orderId,
    statusCode,
    grossAmount: String(grossAmount),
    secretKey,
  });

  const expectedBuf = Buffer.from(expected.toLowerCase(), 'utf8');
  const receivedBuf = Buffer.from(signatureKey.trim().toLowerCase(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Memetakan status Midtrans ke status kontrak Sprint 4 (`pending` | `success` | `failed`).
 */
function mapMidtransStatus(transactionStatus, fraudStatus) {
  const tx = String(transactionStatus ?? '').toLowerCase();
  const fraud = String(fraudStatus ?? '').toLowerCase();

  if (tx === 'settlement') return 'success';
  if (tx === 'capture') {
    if (fraud === 'deny') return 'failed';
    if (fraud === 'challenge') return 'pending';
    return 'success';
  }
  if (tx === 'pending') return 'pending';
  if (['deny', 'cancel', 'expire', 'failure'].includes(tx)) return 'failed';
  return 'pending';
}

async function createSnapTransaction({
  orderId,
  amount,
  studentName,
  studentEmail,
  itemName,
  serverKey,
  isProduction = false,
}) {
  if (!serverKey) {
    throw new Error('MIDTRANS_SERVER_KEY belum dikonfigurasi di server.');
  }

  const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;
  const response = await fetch(getMidtransSnapUrl(isProduction), {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: orderId,
        gross_amount: amount,
      },
      item_details: [
        {
          id: orderId,
          price: amount,
          quantity: 1,
          name: String(itemName || 'Denda Keterlambatan Praktikum').slice(0, 50),
        },
      ],
      customer_details: {
        first_name: String(studentName || 'Praktikan').slice(0, 50),
        ...(studentEmail ? { email: studentEmail } : {}),
      },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.token !== 'string' || typeof data.redirect_url !== 'string') {
    const reason = Array.isArray(data.error_messages)
      ? data.error_messages.join(', ')
      : `Midtrans merespons status ${response.status}`;
    throw new Error(reason);
  }

  return {
    snapToken: data.token,
    redirectUrl: data.redirect_url,
  };
}

module.exports = {
  computeMidtransSignature,
  createSnapTransaction,
  getMidtransSnapUrl,
  mapMidtransStatus,
  verifyMidtransSignature,
};
