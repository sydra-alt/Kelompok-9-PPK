import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type DocumentSnapshot,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';

import { AppError, withTimeout } from '@/services/errors';
import { getDb } from '@/services/firebase';
import {
  COLLECTIONS,
  toAttendanceRecord,
  toClassMembership,
  toPermissionRequest,
  toPracticeClass,
  toPracticeSession,
  toUserProfile,
} from '@/services/firestore-schema';
import type {
  AttendanceRecord,
  ClassMembership,
  PermissionRequest,
  PermissionStatus,
  PracticeClass,
  PracticeSession,
  UserProfile,
} from '@/types';
import { getEffectiveSessionStatus, getJakartaNowParts, isSessionDateAllowed, isWithinSessionWindow } from '@/utils/session-time';

/**
 * Layanan data dan operasi praktikum untuk asisten.
 *
 * Semua query memakai listener real-time `onSnapshot`. Penulisan data
 * (CRUD kelas, sesi, keputusan izin) dijaga dengan timeout agar tidak
 * menggantung saat offline.
 *
 * Query difilter berdasarkan `assistantIds` (kelas yang diampu) sehingga
 * cocok dengan Security Rules yang akan membatasi akses asisten.
 */

export interface SnapshotMeta {
  fromCache: boolean;
}

export type OnData<T> = (data: T, meta: SnapshotMeta) => void;
export type OnError = (error: unknown) => void;

const WRITE_TIMEOUT_MS = 15000;
const CASCADE_DELETE_TIMEOUT_MS = 60000;
const MAX_BATCH_WRITES = 450;
const MAX_IN_VALUES = 30;

const bySchedule = (a: PracticeSession, b: PracticeSession) => {
  const now = getJakartaNowParts();
  const nowKey = `${now.date}T${now.time}`;
  const aKey = `${a.date}T${a.startTime}`;
  const bKey = `${b.date}T${b.startTime}`;
  const aUpcoming = (a.status === 'open' && isWithinSessionWindow(a)) || aKey >= nowKey;
  const bUpcoming = (b.status === 'open' && isWithinSessionWindow(b)) || bKey >= nowKey;
  if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
  return aUpcoming ? aKey.localeCompare(bKey) : bKey.localeCompare(aKey);
};

// ---------------------------------------------------------------------------
// Kelas (classes) — Read & CRUD
// ---------------------------------------------------------------------------

/** Kelas yang diampu oleh asisten: `classes` where assistantIds array-contains uid. */
export function subscribeAssistantClasses(
  assistantUid: string,
  onData: OnData<PracticeClass[]>,
  onError: OnError,
): Unsubscribe {
  const q = query(
    collection(getDb(), COLLECTIONS.classes),
    where('assistantIds', 'array-contains', assistantUid),
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap: QuerySnapshot) =>
      onData(
        snap.docs
          .map(toPracticeClass)
          .sort((a: PracticeClass, b: PracticeClass) => a.name.localeCompare(b.name)),
        { fromCache: snap.metadata.fromCache },
      ),
    onError,
  );
}

/** Seluruh kelas praktikum (untuk asisten). */
export function subscribeAllClasses(
  onData: OnData<PracticeClass[]>,
  onError: OnError,
): Unsubscribe {
  const q = collection(getDb(), COLLECTIONS.classes);
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap: QuerySnapshot) =>
      onData(
        snap.docs
          .map(toPracticeClass)
          .sort((a: PracticeClass, b: PracticeClass) => a.name.localeCompare(b.name)),
        { fromCache: snap.metadata.fromCache },
      ),
    onError,
  );
}

export interface CreateClassInput {
  name: string;
  practicalName: string;
}

export async function createClass(
  assistantUid: string,
  input: CreateClassInput,
): Promise<string> {
  const name = input.name.trim();
  const practicalName = input.practicalName.trim();
  if (!name) throw new AppError('invalid-input', 'Nama kelas wajib diisi.');
  if (!practicalName) throw new AppError('invalid-input', 'Nama mata kuliah wajib diisi.');

  const ref = await withTimeout<DocumentReference>(
    addDoc(collection(getDb(), COLLECTIONS.classes), {
      name,
      practicalName,
      assistantIds: [assistantUid],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    WRITE_TIMEOUT_MS,
    'Gagal membuat kelas: koneksi ke server terlalu lama.',
  );
  return ref.id;
}

export async function updateClass(
  classId: string,
  input: Partial<CreateClassInput>,
): Promise<void> {
  const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) throw new AppError('invalid-input', 'Nama kelas wajib diisi.');
    updates.name = name;
  }
  if (input.practicalName !== undefined) {
    const practicalName = input.practicalName.trim();
    if (!practicalName) throw new AppError('invalid-input', 'Nama mata kuliah wajib diisi.');
    updates.practicalName = practicalName;
  }
  await withTimeout(
    updateDoc(doc(getDb(), COLLECTIONS.classes, classId), updates),
    WRITE_TIMEOUT_MS,
    'Gagal memperbarui kelas: koneksi ke server terlalu lama.',
  );
}

export async function deleteClass(classId: string): Promise<void> {
  await withTimeout(
    deleteDoc(doc(getDb(), COLLECTIONS.classes, classId)),
    WRITE_TIMEOUT_MS,
    'Gagal menghapus kelas: koneksi ke server terlalu lama.',
  );
}

// ---------------------------------------------------------------------------
// Peserta (classMembers) — Read & CRUD
// ---------------------------------------------------------------------------

/** Peserta pada kelas-kelas yang diampu asisten. */
export function subscribeClassMembers(
  classIds: string[],
  onData: OnData<ClassMembership[]>,
  onError: OnError,
): Unsubscribe {
  const ids = [...new Set(classIds)].slice(0, MAX_IN_VALUES);
  if (ids.length === 0) {
    onData([], { fromCache: false });
    return () => undefined;
  }
  const q = query(collection(getDb(), COLLECTIONS.classMembers), where('classId', 'in', ids));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap: QuerySnapshot) =>
      onData(
        snap.docs
          .map(toClassMembership)
          .sort((a: ClassMembership, b: ClassMembership) =>
            a.studentName.localeCompare(b.studentName),
          ),
        { fromCache: snap.metadata.fromCache },
      ),
    onError,
  );
}

export interface AddMemberInput {
  classId: string;
  className: string;
  studentId: string;
  studentName: string;
  studentIdentifier: string;
}

/** Cari akun praktikan terdaftar berdasarkan NIM tanpa meminta asisten memasukkan UID. */
export async function findStudentByIdentifier(identifier: string): Promise<UserProfile | null> {
  const nim = identifier.trim();
  if (!nim) throw new AppError('invalid-input', 'Masukkan NIM praktikan terlebih dahulu.');

  const snapshot = await getDocs(
    query(collection(getDb(), COLLECTIONS.users), where('identifier', '==', nim)),
  );
  const students = snapshot.docs
    .map(toUserProfile)
    .filter((profile): profile is UserProfile => profile?.role === 'praktikan');

  if (students.length > 1) {
    throw new AppError(
      'duplicate-student-identifier',
      'NIM ini terdaftar pada lebih dari satu akun praktikan. Periksa data pengguna di Firebase.',
    );
  }

  return students[0] ?? null;
}

export async function addClassMember(input: AddMemberInput): Promise<string> {
  if (!input.studentId.trim()) throw new AppError('invalid-input', 'UID praktikan wajib diisi.');
  if (!input.studentName.trim()) throw new AppError('invalid-input', 'Nama praktikan wajib diisi.');
  if (!input.studentIdentifier.trim()) {
    throw new AppError('invalid-input', 'NIM praktikan wajib diisi.');
  }

  const memberId = `${input.classId}_${input.studentId.trim()}`;
  const ref = doc(getDb(), COLLECTIONS.classMembers, memberId);
  await withTimeout(
    setDoc(ref, {
      classId: input.classId,
      className: input.className.trim(),
      studentId: input.studentId.trim(),
      studentName: input.studentName.trim(),
      studentIdentifier: input.studentIdentifier.trim(),
      createdAt: serverTimestamp(),
    }),
    WRITE_TIMEOUT_MS,
    'Gagal menambahkan peserta: koneksi ke server terlalu lama.',
  );
  return memberId;
}

export async function removeClassMember(memberId: string): Promise<void> {
  await withTimeout(
    deleteDoc(doc(getDb(), COLLECTIONS.classMembers, memberId)),
    WRITE_TIMEOUT_MS,
    'Gagal menghapus peserta: koneksi ke server terlalu lama.',
  );
}

// ---------------------------------------------------------------------------
// Sesi (sessions) — Read & CRUD & Manajemen Status
// ---------------------------------------------------------------------------

/** Sesi pada kelas-kelas yang diampu asisten, terurut berdasarkan jadwal. */
export function subscribeAssistantSessions(
  classIds: string[],
  onData: OnData<PracticeSession[]>,
  onError: OnError,
): Unsubscribe {
  const ids = [...new Set(classIds)].slice(0, MAX_IN_VALUES);
  if (ids.length === 0) {
    onData([], { fromCache: false });
    return () => undefined;
  }
  const q = query(collection(getDb(), COLLECTIONS.sessions), where('classId', 'in', ids));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap: QuerySnapshot) =>
      onData(snap.docs.map(toPracticeSession).sort(bySchedule), {
        fromCache: snap.metadata.fromCache,
      }),
    onError,
  );
}

/** Satu sesi (real-time). */
export function subscribeSession(
  sessionId: string,
  onData: OnData<PracticeSession | null>,
  onError: OnError,
): Unsubscribe {
  return onSnapshot(
    doc(getDb(), COLLECTIONS.sessions, sessionId),
    { includeMetadataChanges: true },
    (snap: DocumentSnapshot) =>
      onData(snap.exists() ? toPracticeSession(snap) : null, {
        fromCache: snap.metadata.fromCache,
      }),
    onError,
  );
}

export interface CreateSessionInput {
  classId: string;
  practicalName: string;
  className: string;
  labId?: string;
  labName?: string;
  gracePeriodMinutes?: number;
  date: string;
  startTime: string;
  endTime: string;
  topic?: string;
  assistantName?: string;
}

export type UpdateSessionInput = Partial<Omit<CreateSessionInput, 'classId'>>;

export interface SessionLabChoice {
  id: string;
  name: string;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateSessionInput(input: CreateSessionInput): string | null {
  if (!input.classId) return 'Kelas wajib dipilih.';
  if (!input.labId?.trim()) {
    return 'Laboratorium wajib dipilih agar presensi lokasi dan peta aktif.';
  }
  const date = input.date.trim();
  const startTime = input.startTime.trim();
  const endTime = input.endTime.trim();
  if (!date) return 'Tanggal wajib diisi.';
  if (!DATE_PATTERN.test(date)) return 'Format tanggal harus YYYY-MM-DD (mis. 2026-11-25).';
  if (!startTime) return 'Waktu mulai wajib diisi.';
  if (!TIME_PATTERN.test(startTime)) return 'Format waktu mulai harus HH:mm (mis. 08:00).';
  if (!endTime) return 'Waktu selesai wajib diisi.';
  if (!TIME_PATTERN.test(endTime)) return 'Format waktu selesai harus HH:mm (mis. 10:00).';
  if (startTime >= endTime) return 'Waktu mulai harus sebelum waktu selesai.';
  if (
    input.gracePeriodMinutes !== undefined &&
    (!Number.isInteger(input.gracePeriodMinutes) ||
      input.gracePeriodMinutes < 0 ||
      input.gracePeriodMinutes > 1440)
  ) {
    return 'Batas toleransi harus berupa bilangan bulat 0–1440 menit.';
  }
  if (!isSessionDateAllowed(date)) {
    return 'Tanggal sesi baru tidak boleh sebelum hari ini.';
  }
  return null;
}

function sessionsOverlap(a: PracticeSession, b: PracticeSession): boolean {
  return a.date === b.date && a.startTime < b.endTime && a.endTime > b.startTime;
}

async function ensureLabTimeIsAvailable(
  candidate: PracticeSession,
  excludedSessionId?: string,
): Promise<void> {
  if (!candidate.labId) throw new AppError('lab-required', 'Pilih tempat praktikum terlebih dahulu.');
  const snapshot = await withTimeout(
    getDocs(query(collection(getDb(), COLLECTIONS.sessions), where('labId', '==', candidate.labId))),
    WRITE_TIMEOUT_MS,
    'Gagal memeriksa jadwal laboratorium. Periksa koneksi lalu coba lagi.',
  );
  const conflicting = snapshot.docs
    .map(toPracticeSession)
    .find((session) =>
      session.id !== excludedSessionId &&
      session.status !== 'closed' &&
      sessionsOverlap(candidate, session),
    );
  if (conflicting) {
    throw new AppError(
      'lab-schedule-conflict',
      `Jadwal bertabrakan dengan ${conflicting.className} di ${candidate.labName ?? 'laboratorium ini'} (${conflicting.startTime}–${conflicting.endTime}). Pilih waktu setelah sesi tersebut selesai.`,
    );
  }
}

export async function createSession(input: CreateSessionInput): Promise<string> {
  const error = validateSessionInput(input);
  if (error) throw new AppError('invalid-input', error);

  const classSnapshot = await withTimeout(
    getDoc(doc(getDb(), COLLECTIONS.classes, input.classId)),
    WRITE_TIMEOUT_MS,
    'Gagal memuat kebijakan kelas. Periksa koneksi lalu coba lagi.',
  );
  if (!classSnapshot.exists()) {
    throw new AppError('class-not-found', 'Kelas sesi tidak ditemukan.');
  }
  const configuredGracePeriod = classSnapshot.data().gracePeriodMinutes;
  const classGracePeriodMinutes =
    typeof configuredGracePeriod === 'number' &&
    Number.isInteger(configuredGracePeriod) &&
    configuredGracePeriod >= 0 &&
    configuredGracePeriod <= 1440
      ? configuredGracePeriod
      : 15;
  const labId = input.labId?.trim() || null;
  const labName = input.labName?.trim() || null;
  const candidate: PracticeSession = {
    id: '',
    classId: input.classId,
    labId: labId ?? undefined,
    labName: labName ?? undefined,
    practicalName: input.practicalName.trim(),
    className: input.className.trim(),
    date: input.date.trim(),
    startTime: input.startTime.trim(),
    endTime: input.endTime.trim(),
    status: 'scheduled',
  };
  await ensureLabTimeIsAvailable(candidate);
  const ref = await withTimeout<DocumentReference>(
    addDoc(collection(getDb(), COLLECTIONS.sessions), {
      classId: input.classId,
      labId,
      labName,
      gracePeriodMinutes: input.gracePeriodMinutes ?? classGracePeriodMinutes,
      practicalName: input.practicalName.trim(),
      className: input.className.trim(),
      date: input.date.trim(),
      startTime: input.startTime.trim(),
      endTime: input.endTime.trim(),
      status: 'scheduled',
      topic: input.topic?.trim() || null,
      assistantName: input.assistantName?.trim() || null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    WRITE_TIMEOUT_MS,
    'Gagal membuat sesi: koneksi ke server terlalu lama.',
  );
  return ref.id;
}

export async function updateSession(
  sessionId: string,
  updates: UpdateSessionInput,
): Promise<void> {
  if (
    updates.gracePeriodMinutes !== undefined &&
    (!Number.isInteger(updates.gracePeriodMinutes) ||
      updates.gracePeriodMinutes < 0 ||
      updates.gracePeriodMinutes > 1440)
  ) {
    throw new AppError('invalid-input', 'Batas toleransi harus berupa bilangan bulat 0–1440 menit.');
  }
  const currentSnapshot = await getDoc(doc(getDb(), COLLECTIONS.sessions, sessionId));
  if (!currentSnapshot.exists()) {
    throw new AppError('session-not-found', 'Sesi tidak ditemukan atau sudah dihapus.');
  }
  const currentSession = toPracticeSession(currentSnapshot);
  if (getEffectiveSessionStatus(currentSession) === 'closed') {
    throw new AppError('session-closed', 'Sesi yang sudah selesai tidak dapat diedit.');
  }
  if (
    updates.gracePeriodMinutes !== undefined &&
    currentSession.status !== 'scheduled' &&
    currentSession.gracePeriodMinutes !== updates.gracePeriodMinutes
  ) {
    throw new AppError('session-already-opened', 'Batas toleransi hanya dapat diubah sebelum sesi dibuka.');
  }
  if (updates.labId !== undefined || updates.date !== undefined || updates.startTime !== undefined || updates.endTime !== undefined) {
    const candidate: PracticeSession = {
      ...currentSession,
      labId: updates.labId ?? currentSession.labId,
      labName: updates.labName ?? currentSession.labName,
      date: updates.date ?? currentSession.date,
      startTime: updates.startTime ?? currentSession.startTime,
      endTime: updates.endTime ?? currentSession.endTime,
    };
    await ensureLabTimeIsAvailable(candidate, sessionId);
  }
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.practicalName !== undefined) data.practicalName = updates.practicalName.trim();
  if (updates.className !== undefined) data.className = updates.className.trim();
  if (updates.labId !== undefined) {
    const labId = updates.labId.trim();
    if (!labId) throw new AppError('invalid-input', 'Laboratorium wajib dipilih.');
    data.labId = labId;
  }
  if (updates.labName !== undefined) data.labName = updates.labName.trim() || null;
  if (updates.date !== undefined) {
    const date = updates.date.trim();
    if (!DATE_PATTERN.test(date)) {
      throw new AppError('invalid-input', 'Format tanggal harus YYYY-MM-DD (mis. 2026-11-25).');
    }
    data.date = date;
  }
  if (updates.startTime !== undefined) {
    const startTime = updates.startTime.trim();
    if (!TIME_PATTERN.test(startTime)) {
      throw new AppError('invalid-input', 'Format waktu mulai harus HH:mm (mis. 08:00).');
    }
    data.startTime = startTime;
  }
  if (updates.endTime !== undefined) {
    const endTime = updates.endTime.trim();
    if (!TIME_PATTERN.test(endTime)) {
      throw new AppError('invalid-input', 'Format waktu selesai harus HH:mm (mis. 10:00).');
    }
    data.endTime = endTime;
  }
  if (
    typeof data.startTime === 'string' &&
    typeof data.endTime === 'string' &&
    data.startTime >= data.endTime
  ) {
    throw new AppError('invalid-input', 'Waktu mulai harus sebelum waktu selesai.');
  }
  if (updates.topic !== undefined) data.topic = updates.topic?.trim() || null;
  if (updates.gracePeriodMinutes !== undefined) {
    data.gracePeriodMinutes = updates.gracePeriodMinutes;
  }
  if (updates.assistantName !== undefined) {
    data.assistantName = updates.assistantName?.trim() || null;
  }

  await withTimeout(
    updateDoc(doc(getDb(), COLLECTIONS.sessions, sessionId), data),
    WRITE_TIMEOUT_MS,
    'Gagal memperbarui sesi: koneksi ke server terlalu lama.',
  );
}

/** Membaca satu sesi secara langsung sebagai fallback saat daftar belum termuat penuh. */
export async function getSessionById(sessionId: string): Promise<PracticeSession | null> {
  const snap = await withTimeout(
    getDoc(doc(getDb(), COLLECTIONS.sessions, sessionId)),
    WRITE_TIMEOUT_MS,
    'Waktu pembacaan detail sesi habis.',
  );
  return snap.exists() ? toPracticeSession(snap) : null;
}

export async function deleteSession(sessionId: string): Promise<void> {
  await withTimeout(
    (async () => {
      const db = getDb();
      const sessionRef = doc(db, COLLECTIONS.sessions, sessionId);
      const sessionSnapshot = await getDoc(sessionRef);
      if (!sessionSnapshot.exists()) {
        throw new AppError('session-not-found', 'Sesi tidak ditemukan atau sudah dihapus.');
      }
      const classId = sessionSnapshot.data().classId;
      if (typeof classId !== 'string' || !classId) {
        throw new AppError('invalid-session-class', 'Kelas sesi tidak valid; sesi tidak dapat dihapus.');
      }

      // Close first so the Rules reject new permission requests during the cleanup.
      await updateDoc(sessionRef, { status: 'closed', updatedAt: serverTimestamp() });

      const permissionRequests = await getDocs(
        query(
          collection(db, COLLECTIONS.permissionRequests),
          where('sessionId', '==', sessionId),
          where('classId', '==', classId),
        ),
      );
      const attendance = await getDocs(
        query(
          collection(db, COLLECTIONS.attendance),
          where('sessionId', '==', sessionId),
          where('classId', '==', classId),
        ),
      );

      const relatedReferences = [
        ...permissionRequests.docs.map((snapshot) => snapshot.ref),
        ...attendance.docs.map((snapshot) => snapshot.ref),
      ];
      for (let offset = 0; offset < relatedReferences.length; offset += MAX_BATCH_WRITES) {
        const batch = writeBatch(db);
        for (const reference of relatedReferences.slice(offset, offset + MAX_BATCH_WRITES)) {
          batch.delete(reference);
        }
        await batch.commit();
      }

      await deleteDoc(sessionRef);
    })(),
    CASCADE_DELETE_TIMEOUT_MS,
    'Gagal menghapus sesi dan riwayat izinnya: koneksi ke server terlalu lama.',
  );
}

/** Buka atau tutup sesi. Hanya asisten berwenang yang memanggil fungsi ini. */
export async function updateSessionStatus(
  sessionId: string,
  status: 'open' | 'closed',
  gracePeriodMinutes?: number,
  selectedLab?: SessionLabChoice,
): Promise<void> {
  if (
    gracePeriodMinutes !== undefined &&
    (!Number.isInteger(gracePeriodMinutes) || gracePeriodMinutes < 0 || gracePeriodMinutes > 1440)
  ) {
    throw new AppError('invalid-input', 'Batas toleransi harus berupa bilangan bulat 0–1440 menit.');
  }
  let openedGracePeriodMinutes: number | undefined;
  let openedLateFineAmount: number | undefined;
  let openedLab: SessionLabChoice | undefined;
  let session: PracticeSession | undefined;
  if (status === 'open') {
    const snapshot = await withTimeout(
      getDoc(doc(getDb(), COLLECTIONS.sessions, sessionId)),
      WRITE_TIMEOUT_MS,
      'Gagal memeriksa jadwal sesi. Periksa koneksi lalu coba lagi.',
    );
    if (!snapshot.exists() || !isWithinSessionWindow(toPracticeSession(snapshot))) {
      throw new AppError('outside-session-window', 'Sesi hanya dapat dibuka pada tanggal dan jam praktikum yang dijadwalkan.');
    }
    session = toPracticeSession(snapshot);
    if (session.status !== 'scheduled') {
      throw new AppError('invalid-session-status', 'Hanya sesi terjadwal yang dapat dibuka.');
    }
    const labId = selectedLab?.id ?? session.labId;
    if (!labId) {
      throw new AppError(
        'lab-required',
        'Pilih laboratorium sebelum membuka sesi.',
      );
    }
    const labSnapshot = await withTimeout(
      getDoc(doc(getDb(), COLLECTIONS.labs, labId)),
      WRITE_TIMEOUT_MS,
      'Gagal memuat laboratorium yang dipilih. Periksa koneksi lalu coba lagi.',
    );
    const labData = labSnapshot.data();
    if (!labSnapshot.exists() || typeof labData?.name !== 'string' || !labData.name.trim()) {
      throw new AppError('lab-not-found', 'Lokasi laboratorium pada sesi tidak ditemukan atau tidak valid.');
    }

    const lab = { id: labId, name: labData.name };
    openedLab = lab;
    await ensureLabTimeIsAvailable(
      { ...session, labId: lab.id, labName: lab.name },
      sessionId,
    );
    const classSnapshot = session.classId
      ? await withTimeout(
          getDoc(doc(getDb(), COLLECTIONS.classes, session.classId)),
          WRITE_TIMEOUT_MS,
          'Gagal memuat kebijakan kelas. Periksa koneksi lalu coba lagi.',
        )
      : null;
    const classData = classSnapshot?.exists() ? classSnapshot.data() : undefined;

    if (gracePeriodMinutes !== undefined) {
      openedGracePeriodMinutes = gracePeriodMinutes;
    } else if (session.gracePeriodMinutes !== undefined) {
      openedGracePeriodMinutes = session.gracePeriodMinutes;
    } else {
      const classGracePeriodMinutes = classData?.gracePeriodMinutes;
      openedGracePeriodMinutes =
        typeof classGracePeriodMinutes === 'number' &&
        Number.isInteger(classGracePeriodMinutes) &&
        classGracePeriodMinutes >= 0 &&
        classGracePeriodMinutes <= 1440
          ? classGracePeriodMinutes
          : typeof labData.gracePeriodMinutes === 'number' &&
              Number.isInteger(labData.gracePeriodMinutes) &&
              labData.gracePeriodMinutes >= 0 &&
              labData.gracePeriodMinutes <= 1440
            ? labData.gracePeriodMinutes
            : 15;
    }

    if (session.lateFineAmount !== undefined) {
      openedLateFineAmount = session.lateFineAmount;
    } else if (
      typeof classData?.lateFineAmount === 'number' &&
      Number.isFinite(classData.lateFineAmount)
    ) {
      openedLateFineAmount = classData.lateFineAmount;
    } else {
      const labFineAmount = labData?.lateFineAmount;
      openedLateFineAmount =
        typeof labFineAmount === 'number' && Number.isFinite(labFineAmount)
          ? labFineAmount
          : 10000;
    }
  }

  await withTimeout(
    updateDoc(doc(getDb(), COLLECTIONS.sessions, sessionId), {
      status,
      ...(status === 'open'
        ? {
            labId: openedLab?.id ?? session?.labId,
            labName: openedLab?.name ?? session?.labName,
            openedAt: serverTimestamp(),
            gracePeriodMinutes: openedGracePeriodMinutes ?? 15,
            lateFineAmount: openedLateFineAmount ?? 10000,
          }
        : {}),
      updatedAt: serverTimestamp(),
    }),
    WRITE_TIMEOUT_MS,
    `Gagal ${status === 'open' ? 'membuka' : 'menutup'} sesi: koneksi ke server terlalu lama.`,
  );
}

// ---------------------------------------------------------------------------
// Presensi (attendance) — Read
// ---------------------------------------------------------------------------

/** Seluruh presensi pada kelas-kelas yang diampu asisten. */
export function subscribeAttendanceForClasses(
  classIds: string[],
  onData: OnData<AttendanceRecord[]>,
  onError: OnError,
): Unsubscribe {
  const ids = [...new Set(classIds)].slice(0, MAX_IN_VALUES);
  if (ids.length === 0) {
    onData([], { fromCache: false });
    return () => undefined;
  }
  const q = query(collection(getDb(), COLLECTIONS.attendance), where('classId', 'in', ids));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap: QuerySnapshot) =>
      onData(
        snap.docs
          .map(toAttendanceRecord)
          .sort((a: AttendanceRecord, b: AttendanceRecord) =>
            (b.attendanceTime ?? '').localeCompare(a.attendanceTime ?? ''),
          ),
        { fromCache: snap.metadata.fromCache },
      ),
    onError,
  );
}

// ---------------------------------------------------------------------------
// Pengajuan izin (permissionRequests) — Read & Keputusan
// ---------------------------------------------------------------------------

/** Semua pengajuan izin dari kelas-kelas yang diampu asisten. */
export function subscribePermissionRequestsForClasses(
  classIds: string[],
  onData: OnData<PermissionRequest[]>,
  onError: OnError,
): Unsubscribe {
  const ids = [...new Set(classIds)].slice(0, MAX_IN_VALUES);
  if (ids.length === 0) {
    onData([], { fromCache: false });
    return () => undefined;
  }
  const q = query(
    collection(getDb(), COLLECTIONS.permissionRequests),
    where('classId', 'in', ids),
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap: QuerySnapshot) =>
      onData(
        snap.docs
          .map(toPermissionRequest)
          .sort((a: PermissionRequest, b: PermissionRequest) =>
            (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
          ),
        { fromCache: snap.metadata.fromCache },
      ),
    onError,
  );
}

/**
 * Keputusan asisten atas pengajuan izin.
 * Menyimpan status baru, identitas pengambil keputusan, dan catatan opsional.
 * Keputusan AI TIDAK menentukan hasil akhir — hanya asisten yang memutuskan.
 */
export async function decidePermissionRequest(
  requestId: string,
  decision: PermissionStatus,
  assistant: UserProfile,
  note?: string,
): Promise<void> {
  if (decision === 'pending') {
    throw new AppError('invalid-input', 'Status keputusan tidak valid.');
  }

  await withTimeout(
    updateDoc(doc(getDb(), COLLECTIONS.permissionRequests, requestId), {
      status: decision,
      decidedBy: assistant.uid,
      decidedByName: assistant.name,
      decidedAt: serverTimestamp(),
      decisionNote: note?.trim() || null,
      updatedAt: serverTimestamp(),
    }),
    WRITE_TIMEOUT_MS,
    'Gagal menyimpan keputusan izin: koneksi ke server terlalu lama.',
  );
}

/** Membaca satu pengajuan izin secara langsung sebagai fallback pengiriman notifikasi. */
export async function getPermissionRequestById(
  requestId: string,
): Promise<PermissionRequest | null> {
  const snap = await withTimeout(
    getDoc(doc(getDb(), COLLECTIONS.permissionRequests, requestId)),
    WRITE_TIMEOUT_MS,
    'Waktu pembacaan data izin habis.',
  );
  return snap.exists() ? toPermissionRequest(snap) : null;
}
