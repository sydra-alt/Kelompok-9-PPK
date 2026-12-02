const express = require('express');
const { Timestamp, getAdminDb } = require('../firebase');
const { requireAuth } = require('../middleware/auth');
const { distanceInMeters, isValidCoordinates } = require('../utils/geo');
const {
  evaluateAttendanceTimeliness,
  isBeforeScheduledEnd,
  parseJakartaSessionTimestampMs,
  resolveGracePeriodMinutes,
  resolveLateFineAmount,
} = require('../utils/policy');
const { sendPushToUser } = require('../utils/push');

const router = express.Router();

class ApiHttpError extends Error {
  constructor(status, code, message, extra = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

router.post('/submit', requireAuth, async (req, res) => {
  const { uid, profile } = req.auth;
  if (profile?.role !== 'praktikan') {
    return res.status(403).json({
      code: 'FORBIDDEN_ROLE',
      message: 'Hanya akun praktikan yang dapat mengirim presensi.',
    });
  }

  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
  const latitude = Number(req.body?.latitude);
  const longitude = Number(req.body?.longitude);
  if (!sessionId || !isValidCoordinates(latitude, longitude)) {
    return res.status(400).json({
      code: 'LOCATION_INVALID',
      message: 'ID sesi atau koordinat lokasi perangkat tidak valid.',
    });
  }

  const db = getAdminDb();
  const receivedAt = Timestamp.now();
  const receivedAtMs = receivedAt.toMillis();
  const attendanceId = `${sessionId}_${uid}`;
  const fineId = `${sessionId}_${uid}`;

  const defaultGrace = Number(process.env.DEFAULT_GRACE_PERIOD_MINUTES ?? 15);
  const defaultFine = Number(process.env.DEFAULT_LATE_FINE_AMOUNT ?? 10000);

  try {
    const outcome = await db.runTransaction(async (tx) => {
      const sessionRef = db.collection('sessions').doc(sessionId);
      const attendanceRef = db.collection('attendance').doc(attendanceId);
      const fineRef = db.collection('fines').doc(fineId);

      // 1. Read session & existing attendance first
      const [sessionSnap, existingAttendanceSnap, existingFineSnap] = await Promise.all([
        tx.get(sessionRef),
        tx.get(attendanceRef),
        tx.get(fineRef),
      ]);

      if (!sessionSnap.exists) {
        throw new ApiHttpError(404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan atau sudah dihapus.');
      }
      const session = sessionSnap.data();

      if (existingAttendanceSnap.exists) {
        const existing = existingAttendanceSnap.data();
        throw new ApiHttpError(409, 'ALREADY_ATTENDED', 'Presensi untuk sesi ini sudah tercatat.', {
          attendanceId,
          attendanceStatus: existing.attendanceStatus ?? 'on_time',
          attendedAt: existing.attendedAt?.toDate?.()?.toISOString?.() ?? null,
          lateMinutes: existing.lateMinutes ?? 0,
          distanceMeters: existing.distanceMeters ?? 0,
        });
      }

      if (!session.classId || typeof session.classId !== 'string') {
        throw new ApiHttpError(409, 'SESSION_CLOSED', 'Kelas pada sesi ini tidak valid.');
      }

      // 2. Read membership, class, and lab before any writes
      const memberRef = db.collection('classMembers').doc(`${session.classId}_${uid}`);
      const classRef = db.collection('classes').doc(session.classId);
      const labRef = typeof session.labId === 'string' && session.labId
        ? db.collection('labs').doc(session.labId)
        : null;

      const [memberSnap, classSnap, labSnap] = await Promise.all([
        tx.get(memberRef),
        tx.get(classRef),
        labRef ? tx.get(labRef) : Promise.resolve(null),
      ]);

      if (!memberSnap.exists) {
        throw new ApiHttpError(
          403,
          'NOT_CLASS_MEMBER',
          'Akun kamu belum terdaftar pada kelas sesi ini.',
        );
      }

      // 3. Reconcile open/closed status using server receipt time
      if (session.status !== 'open' && session.status !== 'closed') {
        throw new ApiHttpError(
          409,
          'SESSION_CLOSED',
          'Sesi belum dibuka oleh asisten. Presensi tidak dapat dilakukan.',
        );
      }
      if (session.status === 'closed') {
        const closedAtMs = session.closedAt?.toMillis?.();
        if (typeof closedAtMs !== 'number' || receivedAtMs > closedAtMs) {
          throw new ApiHttpError(
            409,
            'SESSION_CLOSED',
            'Sesi sudah ditutup. Presensi tidak dapat dilakukan lagi.',
          );
        }
      }
      if (!isBeforeScheduledEnd(session.date, session.endTime, receivedAtMs)) {
        throw new ApiHttpError(
          409,
          'SESSION_CLOSED',
          'Waktu sesi praktikum sudah berakhir atau jadwal sesi tidak valid.',
        );
      }

      const lab = labSnap?.exists ? labSnap.data() : null;
      if (
        !lab ||
        !isValidCoordinates(lab.latitude, lab.longitude) ||
        typeof lab.radiusMeters !== 'number' ||
        lab.radiusMeters <= 0
      ) {
        throw new ApiHttpError(
          400,
          'LOCATION_INVALID',
          'Koordinat atau radius laboratorium sesi belum valid.',
        );
      }

      const rawDistance = distanceInMeters(
        { latitude, longitude },
        { latitude: lab.latitude, longitude: lab.longitude },
      );
      if (rawDistance > lab.radiusMeters) {
        throw new ApiHttpError(
          422,
          'OUTSIDE_RADIUS',
          `Kamu berada di luar radius presensi laboratorium (${Math.round(rawDistance)} m > batas ${lab.radiusMeters} m).`,
        );
      }
      const distanceMeters = Math.round(rawDistance);

      const classData = classSnap.exists ? classSnap.data() : null;
      const gracePeriodMinutes = resolveGracePeriodMinutes(session, classData, lab, defaultGrace);
      const lateFineAmount = resolveLateFineAmount(session, classData, lab, defaultFine);

      const openedAtMs =
        session.openedAt?.toMillis?.() ??
        parseJakartaSessionTimestampMs(session.date, session.startTime) ??
        receivedAtMs;

      const { attendanceStatus, lateMinutes } = evaluateAttendanceTimeliness({
        receivedAtMs,
        openedAtMs,
        gracePeriodMinutes,
      });

      tx.set(attendanceRef, {
        sessionId,
        classId: session.classId,
        studentId: uid,
        studentName: profile.name ?? 'Praktikan',
        studentIdentifier: profile.identifier ?? '-',
        attendanceStatus,
        lateMinutes,
        latitude,
        longitude,
        distanceMeters,
        attendedAt: receivedAt,
        createdAt: receivedAt,
      });

      let fineCreated = false;
      if (attendanceStatus === 'late' && lateFineAmount > 0 && !existingFineSnap.exists) {
        tx.set(fineRef, {
          studentId: uid,
          studentName: profile.name ?? 'Praktikan',
          studentIdentifier: profile.identifier ?? '-',
          sessionId,
          classId: session.classId,
          labId: session.labId ?? '',
          attendanceId,
          practicalName: session.practicalName ?? 'Praktikum',
          sessionDate: session.date ?? '',
          amount: lateFineAmount,
          lateMinutes,
          status: 'pending',
          latestTransactionId: null,
          createdAt: receivedAt,
          paidAt: null,
        });
        fineCreated = true;
      }

      return {
        attendanceId,
        attendanceStatus,
        attendedAt: receivedAt.toDate().toISOString(),
        lateMinutes,
        distanceMeters,
        fineCreated,
        fineAmount: fineCreated ? lateFineAmount : undefined,
        practicalName: session.practicalName ?? 'Praktikum',
        className: session.className ?? '',
      };
    });

    if (outcome.fineCreated) {
      void sendPushToUser(db, uid, {
        title: 'Tagihan denda keterlambatan dibuat',
        body: `${outcome.practicalName} (${outcome.className}): terlambat ${outcome.lateMinutes} menit. Tagihan Rp ${outcome.fineAmount.toLocaleString('id-ID')}.`,
        data: {
          type: 'fine_created',
          fineId,
          sessionId,
        },
      });
    }

    return res.status(200).json({
      attendanceId: outcome.attendanceId,
      attendanceStatus: outcome.attendanceStatus,
      attendedAt: outcome.attendedAt,
      lateMinutes: outcome.lateMinutes,
      distanceMeters: outcome.distanceMeters,
      ...(outcome.fineCreated ? { fineId, fineAmount: outcome.fineAmount } : {}),
    });
  } catch (error) {
    if (error instanceof ApiHttpError) {
      return res.status(error.status).json({
        code: error.code,
        message: error.message,
        ...(error.extra ?? {}),
      });
    }
    console.error('Attendance submit error:', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Gagal memproses presensi di server.',
    });
  }
});

module.exports = router;
