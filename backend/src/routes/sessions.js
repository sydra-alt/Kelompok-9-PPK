const express = require('express');
const { Timestamp, getAdminDb } = require('../firebase');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

class SessionHttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

router.post('/:sessionId/close', requireAuth, async (req, res) => {
  const { uid, profile } = req.auth;
  const sessionId = typeof req.params.sessionId === 'string' ? req.params.sessionId.trim() : '';
  if (!sessionId) {
    return res.status(400).json({ code: 'INVALID_SESSION_ID', message: 'ID sesi tidak valid.' });
  }

  const db = getAdminDb();

  try {
    const closeOutcome = await db.runTransaction(async (tx) => {
      const sessionRef = db.collection('sessions').doc(sessionId);
      const sessionSnap = await tx.get(sessionRef);
      if (!sessionSnap.exists) {
        throw new SessionHttpError(404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan atau sudah dihapus.');
      }

      const session = sessionSnap.data();
      const classId = typeof session.classId === 'string' ? session.classId : '';
      const classSnap = classId ? await tx.get(db.collection('classes').doc(classId)) : null;
      const classData = classSnap?.exists ? classSnap.data() : null;

      const isAslab = profile?.role === 'aslab';
      const isClassAssistant =
        profile?.role === 'asisten' &&
        Array.isArray(classData?.assistantIds) &&
        classData.assistantIds.includes(uid);

      if (!isAslab && !isClassAssistant) {
        throw new SessionHttpError(
          403,
          'FORBIDDEN_CLASS_ASSISTANT',
          'Akun ini tidak berwenang menutup sesi pada kelas ini.',
        );
      }

      const now = Timestamp.now();
      const alreadyClosed = session.status === 'closed';
      const closedAt = alreadyClosed && session.closedAt ? session.closedAt : now;

      if (!alreadyClosed || !session.closedAt) {
        tx.update(sessionRef, {
          status: 'closed',
          closedAt,
          updatedAt: now,
        });
      }

      return {
        classId,
        alreadyClosed,
        closedAt,
      };
    });

    // Idempotent excused_absence finalization:
    // enrolled members without attendance who have an approved permission get excused_absence (no fine).
    let excusedCount = 0;
    if (closeOutcome.classId) {
      const [membersSnap, attendanceSnap, approvedPermissionsSnap] = await Promise.all([
        db.collection('classMembers').where('classId', '==', closeOutcome.classId).get(),
        db.collection('attendance').where('sessionId', '==', sessionId).get(),
        db
          .collection('permissionRequests')
          .where('sessionId', '==', sessionId)
          .where('status', '==', 'approved')
          .get(),
      ]);

      const attendedIds = new Set(
        attendanceSnap.docs.map((docSnap) => String(docSnap.data().studentId ?? '')),
      );
      const approvedStudentIds = new Set(
        approvedPermissionsSnap.docs.map((docSnap) => String(docSnap.data().studentId ?? '')),
      );

      for (const memberDoc of membersSnap.docs) {
        const member = memberDoc.data();
        const studentId = String(member.studentId ?? '');
        if (!studentId || attendedIds.has(studentId) || !approvedStudentIds.has(studentId)) {
          continue;
        }

        const excusedRef = db.collection('attendance').doc(`${sessionId}_${studentId}`);
        const created = await db.runTransaction(async (tx) => {
          const existing = await tx.get(excusedRef);
          if (existing.exists) return false;
          tx.set(excusedRef, {
            sessionId,
            classId: closeOutcome.classId,
            studentId,
            studentName: member.studentName ?? 'Praktikan',
            studentIdentifier: member.studentIdentifier ?? '-',
            attendanceStatus: 'excused_absence',
            lateMinutes: 0,
            latitude: null,
            longitude: null,
            distanceMeters: null,
            attendedAt: null,
            createdAt: Timestamp.now(),
          });
          return true;
        });

        if (created) excusedCount += 1;
      }
    }

    return res.status(200).json({
      sessionId,
      status: 'closed',
      closedAt: closeOutcome.closedAt.toDate().toISOString(),
      excusedCount,
      alreadyClosed: closeOutcome.alreadyClosed,
    });
  } catch (error) {
    if (error instanceof SessionHttpError) {
      return res.status(error.status).json({
        code: error.code,
        message: error.message,
      });
    }
    console.error('Close session error:', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Gagal menutup sesi di server.',
    });
  }
});

module.exports = router;
