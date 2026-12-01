import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';

import { AppError, withTimeout } from '@/services/errors';
import { getDb } from '@/services/firebase';
import { COLLECTIONS } from '@/services/firestore-schema';

const WRITE_TIMEOUT_MS = 60000;
const MAX_BATCH_WRITES = 450;
const MAX_IN_VALUES = 30;

async function deleteReferences(references: DocumentReference[]): Promise<void> {
  const uniqueReferences = [...new Map(references.map((reference) => [reference.path, reference])).values()];
  for (let offset = 0; offset < uniqueReferences.length; offset += MAX_BATCH_WRITES) {
    const batch = writeBatch(getDb());
    for (const reference of uniqueReferences.slice(offset, offset + MAX_BATCH_WRITES)) {
      batch.delete(reference);
    }
    await withTimeout(
      batch.commit(),
      WRITE_TIMEOUT_MS,
      'Penghapusan data kelas terlalu lama. Periksa koneksi lalu coba lagi.',
    );
  }
}

/** Removes a class and the operational data that depends on it. */
export async function deleteClassWithRelatedData(classId: string): Promise<void> {
  const db = getDb();
  const classRef = doc(db, COLLECTIONS.classes, classId);
  const classSnapshot = await withTimeout(
    getDoc(classRef),
    WRITE_TIMEOUT_MS,
    'Gagal memuat kelas yang akan dihapus. Periksa koneksi lalu coba lagi.',
  );
  if (!classSnapshot.exists()) {
    throw new AppError('class-not-found', 'Kelas tidak ditemukan atau sudah dihapus.');
  }

  const sessionSnapshots = await withTimeout(
    getDocs(query(collection(db, COLLECTIONS.sessions), where('classId', '==', classId))),
    WRITE_TIMEOUT_MS,
    'Gagal memuat sesi terkait kelas. Periksa koneksi lalu coba lagi.',
  );

  for (let offset = 0; offset < sessionSnapshots.docs.length; offset += MAX_BATCH_WRITES) {
    const batch = writeBatch(db);
    const sessions = sessionSnapshots.docs.slice(offset, offset + MAX_BATCH_WRITES);
    for (const session of sessions) {
      if (session.data().status !== 'closed') {
        batch.update(session.ref, { status: 'closed', updatedAt: serverTimestamp() });
      }
    }
    if (sessions.some((session) => session.data().status !== 'closed')) {
      await withTimeout(
        batch.commit(),
        WRITE_TIMEOUT_MS,
        'Gagal menutup sesi kelas sebelum menghapusnya. Periksa koneksi lalu coba lagi.',
      );
    }
  }

  const [members, permissions, attendanceByClass] = await Promise.all([
    getDocs(query(collection(db, COLLECTIONS.classMembers), where('classId', '==', classId))),
    getDocs(query(collection(db, COLLECTIONS.permissionRequests), where('classId', '==', classId))),
    getDocs(query(collection(db, COLLECTIONS.attendance), where('classId', '==', classId))),
  ]);

  const attendanceBySession: DocumentReference[] = [];
  const sessionIds = sessionSnapshots.docs.map((snapshot) => snapshot.id);
  for (let offset = 0; offset < sessionIds.length; offset += MAX_IN_VALUES) {
    const sessionIdBatch = sessionIds.slice(offset, offset + MAX_IN_VALUES);
    const attendance = await withTimeout(
      getDocs(
        query(collection(db, COLLECTIONS.attendance), where('sessionId', 'in', sessionIdBatch)),
      ),
      WRITE_TIMEOUT_MS,
      'Gagal memuat presensi sesi terkait kelas. Periksa koneksi lalu coba lagi.',
    );
    attendanceBySession.push(...attendance.docs.map((snapshot) => snapshot.ref));
  }

  await deleteReferences([
    ...permissions.docs.map((snapshot) => snapshot.ref),
    ...attendanceByClass.docs.map((snapshot) => snapshot.ref),
    ...attendanceBySession,
    ...members.docs.map((snapshot) => snapshot.ref),
    ...sessionSnapshots.docs.map((snapshot) => snapshot.ref),
  ]);

  await withTimeout(
    deleteDoc(classRef),
    WRITE_TIMEOUT_MS,
    'Gagal menghapus kelas. Periksa koneksi lalu coba lagi.',
  );
}
