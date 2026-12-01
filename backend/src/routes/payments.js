const crypto = require('node:crypto');
const express = require('express');
const { Timestamp, getAdminDb } = require('../firebase');
const { requireAuth } = require('../middleware/auth');
const {
  createSnapTransaction,
  mapMidtransStatus,
  verifyMidtransSignature,
} = require('../utils/midtrans');
const { sendPushToUser } = require('../utils/push');

const router = express.Router();
const SNAP_REUSE_TTL_MS = 23 * 60 * 60 * 1000;

function generateOrderId() {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `FINE-${Date.now()}-${rand}`;
}

router.post('/create', requireAuth, async (req, res) => {
  const { uid, email, profile } = req.auth;
  const fineId = typeof req.body?.fineId === 'string' ? req.body.fineId.trim() : '';
  if (!fineId) {
    return res.status(400).json({ code: 'FINE_NOT_FOUND', message: 'ID tagihan wajib diisi.' });
  }

  const db = getAdminDb();

  try {
    const fineRef = db.collection('fines').doc(fineId);
    const fineSnap = await fineRef.get();
    if (!fineSnap.exists || fineSnap.data()?.studentId !== uid) {
      return res.status(404).json({
        code: 'FINE_NOT_FOUND',
        message: 'Tagihan tidak ditemukan atau bukan milik akun ini.',
      });
    }

    const fine = fineSnap.data();
    if (fine.status !== 'pending') {
      return res.status(409).json({
        code: 'FINE_NOT_PAYABLE',
        message: 'Tagihan ini sudah lunas atau tidak dapat dibayar.',
      });
    }
    if (typeof fine.amount !== 'number' || !Number.isInteger(fine.amount) || fine.amount <= 0) {
      return res.status(409).json({
        code: 'FINE_NOT_PAYABLE',
        message: 'Nominal tagihan tidak valid.',
      });
    }

    // Reuse an active pending checkout if still valid (< 23h) so retries do not create duplicates.
    if (typeof fine.latestTransactionId === 'string' && fine.latestTransactionId) {
      const latestSnap = await db
        .collection('paymentTransactions')
        .doc(fine.latestTransactionId)
        .get();
      if (latestSnap.exists) {
        const latest = latestSnap.data();
        const createdMs = latest.createdAt?.toMillis?.() ?? 0;
        const stillFresh = Date.now() - createdMs < SNAP_REUSE_TTL_MS;
        if (
          latest.status === 'pending' &&
          stillFresh &&
          typeof latest.snapToken === 'string' &&
          typeof latest.redirectUrl === 'string'
        ) {
          return res.status(200).json({
            orderId: latest.orderId ?? latestSnap.id,
            snapToken: latest.snapToken,
            redirectUrl: latest.redirectUrl,
          });
        }
      }
    }

    const orderId = generateOrderId();
    const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim() ?? '';
    const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';

    const snap = await createSnapTransaction({
      orderId,
      amount: fine.amount,
      studentName: fine.studentName ?? profile?.name ?? 'Praktikan',
      studentEmail: profile?.email ?? email ?? undefined,
      itemName: `Denda ${fine.practicalName ?? 'Praktikum'}`,
      serverKey,
      isProduction,
    });

    const now = Timestamp.now();
    await db.runTransaction(async (tx) => {
      const freshFineSnap = await tx.get(fineRef);
      if (!freshFineSnap.exists || freshFineSnap.data()?.status !== 'pending') {
        throw new Error('FINE_NOT_PAYABLE');
      }
      tx.set(db.collection('paymentTransactions').doc(orderId), {
        orderId,
        fineId,
        sessionId: fine.sessionId ?? '',
        studentId: uid,
        amount: fine.amount,
        paymentType: null,
        snapToken: snap.snapToken,
        redirectUrl: snap.redirectUrl,
        status: 'pending',
        midtransTransactionStatus: 'pending',
        paidAt: null,
        createdAt: now,
        updatedAt: now,
      });
      tx.update(fineRef, {
        latestTransactionId: orderId,
      });
    });

    return res.status(200).json({
      orderId,
      snapToken: snap.snapToken,
      redirectUrl: snap.redirectUrl,
    });
  } catch (error) {
    if (error?.message === 'FINE_NOT_PAYABLE') {
      return res.status(409).json({
        code: 'FINE_NOT_PAYABLE',
        message: 'Tagihan ini sudah lunas atau tidak dapat dibayar.',
      });
    }
    console.error('Create payment error:', error);
    return res.status(502).json({
      code: 'PAYMENT_GATEWAY_ERROR',
      message: error instanceof Error ? error.message : 'Gagal membuat transaksi pembayaran Midtrans.',
    });
  }
});

router.post('/webhook', async (req, res) => {
  const {
    order_id: orderId,
    status_code: statusCode,
    gross_amount: grossAmount,
    signature_key: signatureKey,
    transaction_status: transactionStatus,
    fraud_status: fraudStatus,
    payment_type: paymentType,
  } = req.body ?? {};

  const secretKey = (
    process.env.MIDTRANS_SIGNATURE_SECRET_KEY ||
    process.env.MIDTRANS_SERVER_KEY ||
    ''
  ).trim();

  if (
    !verifyMidtransSignature({
      orderId,
      statusCode,
      grossAmount,
      signatureKey,
      secretKey,
    })
  ) {
    return res.status(401).json({
      code: 'INVALID_SIGNATURE',
      message: 'Signature Midtrans tidak valid.',
    });
  }

  const nextStatus = mapMidtransStatus(transactionStatus, fraudStatus);
  const db = getAdminDb();

  try {
    const outcome = await db.runTransaction(async (tx) => {
      const txRef = db.collection('paymentTransactions').doc(orderId);
      const txSnap = await tx.get(txRef);
      if (!txSnap.exists) {
        return { found: false };
      }

      const txData = txSnap.data();
      const previousStatus = txData.status ?? 'pending';
      // Idempotency: never downgrade an already verified 'success' payment.
      if (previousStatus === 'success') {
        return {
          found: true,
          status: 'success',
          transitioned: false,
          studentId: txData.studentId,
          fineId: txData.fineId,
          amount: txData.amount,
        };
      }

      const fineRef = txData.fineId ? db.collection('fines').doc(txData.fineId) : null;
      const fineSnap = fineRef ? await tx.get(fineRef) : null;

      const now = Timestamp.now();
      const paidAt = nextStatus === 'success' ? now : null;

      tx.update(txRef, {
        status: nextStatus,
        midtransTransactionStatus: String(transactionStatus ?? ''),
        paymentType: typeof paymentType === 'string' ? paymentType : txData.paymentType ?? null,
        paidAt: paidAt ?? txData.paidAt ?? null,
        updatedAt: now,
      });

      if (nextStatus === 'success' && fineRef && fineSnap?.exists && fineSnap.data()?.status !== 'paid') {
        tx.update(fineRef, {
          status: 'paid',
          paidAt: now,
          latestTransactionId: orderId,
        });
      }

      return {
        found: true,
        status: nextStatus,
        transitioned: previousStatus !== nextStatus,
        studentId: txData.studentId,
        fineId: txData.fineId,
        amount: txData.amount,
        practicalName: fineSnap?.data()?.practicalName ?? 'Denda Praktikum',
      };
    });

    if (!outcome.found) {
      return res.status(404).json({ code: 'ORDER_NOT_FOUND', message: 'Order tidak ditemukan.' });
    }

    if (outcome.transitioned && outcome.studentId && (outcome.status === 'success' || outcome.status === 'failed')) {
      const isSuccess = outcome.status === 'success';
      void sendPushToUser(db, outcome.studentId, {
        title: isSuccess ? 'Pembayaran denda berhasil' : 'Pembayaran denda gagal',
        body: isSuccess
          ? `Pembayaran ${outcome.practicalName} sebesar Rp ${Number(outcome.amount ?? 0).toLocaleString('id-ID')} telah lunas.`
          : `Transaksi ${orderId} tidak berhasil (${String(transactionStatus ?? 'failed')}). Kamu dapat mencoba bayar ulang.`,
        data: {
          type: isSuccess ? 'payment_success' : 'payment_failed',
          orderId,
          fineId: outcome.fineId ?? '',
        },
      });
    }

    return res.status(200).json({ ok: true, orderId, status: outcome.status });
  } catch (error) {
    console.error('Midtrans webhook error:', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Gagal memproses webhook pembayaran.',
    });
  }
});

module.exports = router;
