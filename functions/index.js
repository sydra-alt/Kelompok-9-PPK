const { initializeApp } = require('firebase-admin/app');
const { FieldValue, Timestamp, getFirestore } = require('firebase-admin/firestore');
const { HttpsError, onCall } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');

initializeApp();

const db = getFirestore();
const DEFAULT_GRACE_PERIOD_MINUTES = 15;
const REMINDER_LEAD_MINUTES = 5;
const CLAIM_TTL_MS = 5 * 60 * 1000;
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

exports.registerAssistantProfile = onCall({ region: 'asia-southeast2' }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Silakan masuk terlebih dahulu.');
  }

  const { name, identifier } = request.data || {};
  const email = request.auth.token.email;
  if (
    typeof name !== 'string' || name.trim().length < 3 ||
    typeof identifier !== 'string' || !/^\d{5,20}$/.test(identifier.trim()) ||
    typeof email !== 'string' || !email
  ) {
    throw new HttpsError('invalid-argument', 'Data registrasi asisten tidak valid.');
  }

  const profileRef = db.collection('users').doc(request.auth.uid);
  const existingProfile = await profileRef.get();
  if (existingProfile.exists) {
    throw new HttpsError('already-exists', 'Akun ini sudah memiliki profil.');
  }

  await profileRef.create({
    uid: request.auth.uid,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    identifier: identifier.trim(),
    role: 'asisten',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { uid: request.auth.uid };
});

exports.deleteSessionWithPermissions = onCall(
  { region: 'asia-southeast2', timeoutSeconds: 120 },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Silakan masuk terlebih dahulu.');
    }

    const { sessionId } = request.data || {};
    if (typeof sessionId !== 'string' || !sessionId.trim()) {
      throw new HttpsError('invalid-argument', 'ID sesi tidak valid.');
    }

    const uid = request.auth.uid;
    const profile = await db.collection('users').doc(uid).get();
    if (!profile.exists) {
      throw new HttpsError('permission-denied', 'Profil pengguna tidak ditemukan.');
    }

    const sessionRef = db.collection('sessions').doc(sessionId);
    const session = await sessionRef.get();
    const isLabAssistant = profile.data().role === 'aslab';
    if (session.exists) {
      const classId = session.data().classId;
      const practiceClass = typeof classId === 'string'
        ? await db.collection('classes').doc(classId).get()
        : null;
      const assistantIds = practiceClass?.exists && Array.isArray(practiceClass.data().assistantIds)
        ? practiceClass.data().assistantIds
        : [];
      if (!isLabAssistant && !assistantIds.includes(uid)) {
        throw new HttpsError('permission-denied', 'Anda tidak berwenang menghapus sesi ini.');
      }
    } else if (!isLabAssistant) {
      throw new HttpsError('permission-denied', 'Hanya Aslab yang dapat membersihkan data sesi yang sudah tidak ada.');
    }

    if (session.exists) {
      await sessionRef.update({
        status: 'closed',
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const requests = await db.collection('permissionRequests').where('sessionId', '==', sessionId).get();
    const documents = requests.docs.map((item) => item.ref);
    if (session.exists) documents.push(sessionRef);

    for (let offset = 0; offset < documents.length; offset += 450) {
      const batch = db.batch();
      for (const reference of documents.slice(offset, offset + 450)) batch.delete(reference);
      await batch.commit();
    }

    return { deletedPermissionRequests: requests.size, deletedSession: session.exists };
  },
);

exports.notifyAttendanceGraceDeadlines = onSchedule(
  {
    schedule: 'every 1 minutes',
    timeZone: 'Asia/Jakarta',
    region: 'asia-southeast2',
    maxInstances: 1,
  },
  async () => {
    const now = Date.now();
    const openSessions = await db.collection('sessions').where('status', '==', 'open').get();

    for (const sessionDoc of openSessions.docs) {
      try {
        const session = sessionDoc.data();
        const openedAt = session.openedAt;
        if (!openedAt || typeof openedAt.toMillis !== 'function') continue;

        const gracePeriodMinutes = await getGracePeriodMinutes(session);
        const deadlineMs = openedAt.toMillis() + gracePeriodMinutes * 60_000;
        const scheduledEndMs = getScheduledEndMs(session);
        if (scheduledEndMs !== null && now >= scheduledEndMs) continue;
        const kind = getDueNotificationKind(now, deadlineMs, session);
        if (!kind) continue;

        const claimed = await claimNotification(sessionDoc.ref, kind, openedAt.toMillis());
        if (!claimed) continue;

        try {
          const { tokens, eligibleCount } = await getUnattendedStudentTokens(sessionDoc.id, session);
          if (eligibleCount === 0) {
            await finishClaim(sessionDoc.ref, kind);
            continue;
          }
          if (tokens.length === 0) {
            await releaseClaim(sessionDoc.ref, kind);
            console.warn(`Belum ada token push untuk praktikan yang belum presensi di sesi ${sessionDoc.id}`);
            continue;
          }
          await sendExpoPush(tokens, createMessage(sessionDoc.id, session, kind, deadlineMs));
          await finishClaim(sessionDoc.ref, kind);
        } catch (error) {
          await releaseClaim(sessionDoc.ref, kind);
          console.error(`Gagal mengirim pengingat presensi untuk sesi ${sessionDoc.id}`, error);
        }
      } catch (error) {
        console.error(`Gagal memproses tenggat presensi untuk sesi ${sessionDoc.id}`, error);
      }
    }
  },
);

function getDueNotificationKind(now, deadlineMs, session) {
  if (
    !session.attendanceReminderSentAt &&
    now >= deadlineMs - REMINDER_LEAD_MINUTES * 60_000 &&
    now < deadlineMs
  ) {
    return 'reminder';
  }
  if (!session.attendanceLateNoticeSentAt && now >= deadlineMs) return 'late';
  return null;
}

function getScheduledEndMs(session) {
  if (typeof session.date !== 'string' || typeof session.endTime !== 'string') return null;
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(session.date);
  const timeParts = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(session.endTime);
  if (!dateParts || !timeParts) return null;
  const [, year, month, day] = dateParts;
  const [, hour, minute] = timeParts;
  return Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour) - 7, Number(minute));
}

async function getGracePeriodMinutes(session) {
  if (Number.isFinite(session.gracePeriodMinutes) && session.gracePeriodMinutes >= 0) {
    return session.gracePeriodMinutes;
  }
  if (typeof session.labId === 'string') {
    const lab = await db.collection('labs').doc(session.labId).get();
    const value = lab.data()?.gracePeriodMinutes;
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return DEFAULT_GRACE_PERIOD_MINUTES;
}

async function claimNotification(sessionRef, kind, expectedOpenedAtMs) {
  const sentField = kind === 'reminder' ? 'attendanceReminderSentAt' : 'attendanceLateNoticeSentAt';
  const claimField = kind === 'reminder' ? 'attendanceReminderClaimedAt' : 'attendanceLateNoticeClaimedAt';
  const now = Timestamp.now();

  return db.runTransaction(async (transaction) => {
    const current = await transaction.get(sessionRef);
    const data = current.data();
    if (!current.exists || data?.status !== 'open') return false;
    if (data.openedAt?.toMillis?.() !== expectedOpenedAtMs || data[sentField]) return false;
    const previousClaim = data[claimField]?.toMillis?.();
    if (previousClaim && now.toMillis() - previousClaim < CLAIM_TTL_MS) return false;
    transaction.update(sessionRef, { [claimField]: now });
    return true;
  });
}

async function finishClaim(sessionRef, kind) {
  const sentField = kind === 'reminder' ? 'attendanceReminderSentAt' : 'attendanceLateNoticeSentAt';
  const claimField = kind === 'reminder' ? 'attendanceReminderClaimedAt' : 'attendanceLateNoticeClaimedAt';
  await sessionRef.update({
    [sentField]: FieldValue.serverTimestamp(),
    [claimField]: FieldValue.delete(),
  });
}

async function releaseClaim(sessionRef, kind) {
  const claimField = kind === 'reminder' ? 'attendanceReminderClaimedAt' : 'attendanceLateNoticeClaimedAt';
  await sessionRef.update({ [claimField]: FieldValue.delete() });
}

async function getUnattendedStudentTokens(sessionId, session) {
  if (typeof session.classId !== 'string') return { tokens: [], eligibleCount: 0 };

  const [members, attendance, permissions] = await Promise.all([
    db.collection('classMembers').where('classId', '==', session.classId).get(),
    db.collection('attendance').where('sessionId', '==', sessionId).get(),
    db.collection('permissionRequests').where('sessionId', '==', sessionId).get(),
  ]);
  const attendees = new Set(attendance.docs.map((item) => item.data().studentId).filter(Boolean));
  const excused = new Set(
    permissions.docs
      .filter((item) => item.data().status === 'approved')
      .map((item) => item.data().studentId)
      .filter(Boolean),
  );
  const studentIds = [...new Set(members.docs.map((item) => item.data().studentId).filter(Boolean))]
    .filter((studentId) => !attendees.has(studentId) && !excused.has(studentId));
  if (studentIds.length === 0) return { tokens: [], eligibleCount: 0 };
  const users = await Promise.all(studentIds.map((studentId) => db.collection('users').doc(studentId).get()));
  const tokens = new Set();
  for (const user of users) {
    const values = user.data()?.pushTokens;
    if (!Array.isArray(values)) continue;
    for (const token of values) {
      if (typeof token === 'string' && /^(Expo|Exponent)PushToken\[.+\]$/.test(token)) tokens.add(token);
    }
  }
  return { tokens: [...tokens], eligibleCount: studentIds.length };
}

function createMessage(sessionId, session, kind, deadlineMs) {
  const deadline = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(deadlineMs));

  if (kind === 'reminder') {
    return {
      title: 'Batas presensi 5 menit lagi',
      body: `Kamu belum presensi untuk ${session.className ?? 'praktikum'}. Presensi sebelum pukul ${deadline} WIB agar tercatat tepat waktu.`,
      data: { type: 'attendance_grace_reminder', sessionId },
    };
  }
  return {
    title: 'Batas presensi tepat waktu berakhir',
    body: `Kamu belum presensi untuk ${session.className ?? 'praktikum'}. Batas pukul ${deadline} WIB sudah lewat; presensi berikutnya akan tercatat terlambat.`,
    data: { type: 'attendance_late_started', sessionId },
  };
}

async function sendExpoPush(tokens, payload) {
  for (let offset = 0; offset < tokens.length; offset += 100) {
    const batch = tokens.slice(offset, offset + 100);
    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(batch.map((to) => ({
        to,
        title: payload.title,
        body: payload.body,
        data: payload.data,
        sound: 'default',
        priority: 'high',
      }))),
    });
    if (!response.ok) throw new Error(`Expo Push API merespons HTTP ${response.status}.`);
    const result = await response.json();
    if (Array.isArray(result.data) && result.data.some((ticket) => ticket.status !== 'ok')) {
      throw new Error('Sebagian token tidak menerima notifikasi dari Expo Push API.');
    }
  }
}
