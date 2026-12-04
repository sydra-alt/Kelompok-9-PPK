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
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';

import { deleteClassWithRelatedData } from '@/services/aslab-class-service';
import { AppError, withTimeout } from '@/services/errors';
import { getDb } from '@/services/firebase';
import { COLLECTIONS, toLab } from '@/services/firestore-schema';
import type { Lab } from '@/types';

/**
 * Layanan pengelolaan data laboratorium.
 *
 * Menyediakan listener real-time dan CRUD koleksi `labs` di Firestore sebagai
 * acuan marker peta dan validasi radius presensi praktikan.
 */

export interface SnapshotMeta {
  fromCache: boolean;
}

export type OnData<T> = (data: T, meta: SnapshotMeta) => void;
export type OnError = (error: unknown) => void;

export interface LabInput {
  name: string;
  courseName?: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  gracePeriodMinutes?: number;
  lateFineAmount?: number;
  building?: string;
  description?: string;
}

export type LabInputField =
  | 'name'
  | 'building'
  | 'latitude'
  | 'longitude'
  | 'radiusMeters'
  | 'gracePeriodMinutes'
  | 'lateFineAmount';

export interface LabInputValidationError {
  field: LabInputField;
  message: string;
}

const WRITE_TIMEOUT_MS = 15000;
const CASCADE_TIMEOUT_MS = 60000;
const MAX_BATCH_WRITES = 450;
const MAX_QUERY_IDS = 30;
const MAX_LAB_NAME_LENGTH = 120;
const MAX_RADIUS_METERS = 10000;
const MAX_GRACE_PERIOD_MINUTES = 1440;
const MAX_LATE_FINE_AMOUNT = 10_000_000;
export const DEFAULT_GRACE_PERIOD_MINUTES = 15;
export const DEFAULT_LATE_FINE_AMOUNT = 10000;

async function deleteReferences(references: DocumentReference[]): Promise<void> {
  for (let offset = 0; offset < references.length; offset += MAX_BATCH_WRITES) {
    const batch = writeBatch(getDb());
    for (const reference of references.slice(offset, offset + MAX_BATCH_WRITES)) {
      batch.delete(reference);
    }
    await withTimeout(
      batch.commit(),
      CASCADE_TIMEOUT_MS,
      'Penghapusan data terkait lab terlalu lama. Periksa koneksi lalu coba lagi.',
    );
  }
}

/** Mengubah input angka koordinat/radius (menerima koma maupun titik desimal). */
export function parseCoordinateInput(raw: string): number {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return Number.NaN;
  return Number(normalized);
}

/** Validasi data laboratorium sebelum disimpan ke Firestore. */
export function getLabInputValidationError(input: LabInput): LabInputValidationError | null {
  const name = input.name.trim();
  if (!name) return { field: 'name', message: 'Nama laboratorium wajib diisi.' };
  if (name.length > MAX_LAB_NAME_LENGTH) {
    return {
      field: 'name',
      message: `Nama laboratorium maksimal ${MAX_LAB_NAME_LENGTH} karakter.`,
    };
  }
  if (!input.building?.trim()) {
    return { field: 'building', message: 'Gedung / lokasi wajib diisi.' };
  }
  if (!Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90) {
    return { field: 'latitude', message: 'Latitude harus berupa angka valid antara -90 sampai 90.' };
  }
  if (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
    return { field: 'longitude', message: 'Longitude harus berupa angka valid antara -180 sampai 180.' };
  }
  if (
    !Number.isFinite(input.radiusMeters) ||
    input.radiusMeters <= 0 ||
    input.radiusMeters > MAX_RADIUS_METERS
  ) {
    return {
      field: 'radiusMeters',
      message: `Radius presensi harus antara 1 sampai ${MAX_RADIUS_METERS} meter.`,
    };
  }
  if (
    input.gracePeriodMinutes !== undefined &&
    (!Number.isInteger(input.gracePeriodMinutes) ||
      input.gracePeriodMinutes < 0 ||
      input.gracePeriodMinutes > MAX_GRACE_PERIOD_MINUTES)
  ) {
    return {
      field: 'gracePeriodMinutes',
      message: `Batas toleransi keterlambatan harus bilangan bulat 0 sampai ${MAX_GRACE_PERIOD_MINUTES} menit.`,
    };
  }
  if (
    input.lateFineAmount !== undefined &&
    (!Number.isInteger(input.lateFineAmount) ||
      input.lateFineAmount < 0 ||
      input.lateFineAmount > MAX_LATE_FINE_AMOUNT)
  ) {
    return {
      field: 'lateFineAmount',
      message: `Nominal denda harus bilangan bulat 0 sampai Rp ${MAX_LATE_FINE_AMOUNT.toLocaleString('id-ID')}.`,
    };
  }
  return null;
}

export function validateLabInput(input: LabInput): string | null {
  return getLabInputValidationError(input)?.message ?? null;
}

/** Seluruh laboratorium dari Firestore secara real-time, diurutkan berdasarkan nama. */
export function subscribeAllLabs(onData: OnData<Lab[]>, onError: OnError): Unsubscribe {
  return onSnapshot(
    collection(getDb(), COLLECTIONS.labs),
    { includeMetadataChanges: true },
    (snap: QuerySnapshot) =>
      onData(
        snap.docs
          .map(toLab)
          .filter((lab): lab is Lab => lab !== null)
          .sort((a, b) => a.name.localeCompare(b.name)),
        { fromCache: snap.metadata.fromCache },
      ),
    onError,
  );
}

function toLabWritePayload(input: LabInput) {
  return {
    name: input.name.trim(),
    courseName: input.courseName?.trim() || null,
    latitude: input.latitude,
    longitude: input.longitude,
    radiusMeters: Math.round(input.radiusMeters),
    gracePeriodMinutes: input.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES,
    lateFineAmount: input.lateFineAmount ?? DEFAULT_LATE_FINE_AMOUNT,
    building: input.building?.trim() || null,
    description: input.description?.trim() || null,
  };
}

export async function createLab(input: LabInput): Promise<string> {
  const error = validateLabInput(input);
  if (error) throw new AppError('invalid-input', error);

  const ref = await withTimeout<DocumentReference>(
    addDoc(collection(getDb(), COLLECTIONS.labs), {
      ...toLabWritePayload(input),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    WRITE_TIMEOUT_MS,
    'Gagal menambahkan laboratorium: koneksi ke server terlalu lama.',
  );
  return ref.id;
}

export async function bulkCreateLabs(inputs: LabInput[]): Promise<number> {
  if (inputs.length === 0) return 0;
  for (const input of inputs) {
    const error = validateLabInput(input);
    if (error) throw new AppError('invalid-input', error);
  }

  const db = getDb();
  const labsCollection = collection(db, COLLECTIONS.labs);
  for (let offset = 0; offset < inputs.length; offset += MAX_BATCH_WRITES) {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    for (const input of inputs.slice(offset, offset + MAX_BATCH_WRITES)) {
      const ref = doc(labsCollection);
      batch.set(ref, {
        ...toLabWritePayload(input),
        createdAt: now,
        updatedAt: now,
      });
    }
    await withTimeout(
      batch.commit(),
      CASCADE_TIMEOUT_MS,
      'Gagal mengimpor data laboratorium: koneksi ke server terlalu lama.',
    );
  }
  return inputs.length;
}

export async function updateLab(labId: string, input: LabInput): Promise<void> {
  const error = validateLabInput(input);
  if (error) throw new AppError('invalid-input', error);

  await withTimeout(
    updateDoc(doc(getDb(), COLLECTIONS.labs, labId), {
      ...toLabWritePayload(input),
      updatedAt: serverTimestamp(),
    }),
    WRITE_TIMEOUT_MS,
    'Gagal memperbarui laboratorium: koneksi ke server terlalu lama.',
  );
}

export async function deleteLab(labId: string): Promise<void> {
  const db = getDb();
  const labRef = doc(db, COLLECTIONS.labs, labId);
  const labSnapshot = await withTimeout(
    getDoc(labRef),
    CASCADE_TIMEOUT_MS,
    'Gagal memuat laboratorium yang akan dihapus. Periksa koneksi lalu coba lagi.',
  );
  if (!labSnapshot.exists()) {
    throw new AppError('lab-not-found', 'Laboratorium tidak ditemukan atau sudah dihapus.');
  }

  const classSnapshots = await withTimeout(
    getDocs(query(collection(db, COLLECTIONS.classes), where('labId', '==', labId))),
    CASCADE_TIMEOUT_MS,
    'Gagal memuat data yang terkait dengan laboratorium. Periksa koneksi lalu coba lagi.',
  );

  const classIds = new Set(classSnapshots.docs.map((snapshot) => snapshot.id));
  for (const classId of classIds) {
    await deleteClassWithRelatedData(classId);
  }

  const sessionSnapshots = await withTimeout(
    getDocs(query(collection(db, COLLECTIONS.sessions), where('labId', '==', labId))),
    CASCADE_TIMEOUT_MS,
    'Gagal memuat sesi terkait laboratorium. Periksa koneksi lalu coba lagi.',
  );
  const orphanSessions = sessionSnapshots.docs.filter(
    (snapshot) => !classIds.has(String(snapshot.data().classId ?? '')),
  );
  for (let offset = 0; offset < orphanSessions.length; offset += MAX_QUERY_IDS) {
    const sessionBatch = orphanSessions.slice(offset, offset + MAX_QUERY_IDS);
    const sessionIds = sessionBatch.map((snapshot) => snapshot.id);
    const [permissionSnapshots, attendanceSnapshots] = await withTimeout(
      Promise.all([
        getDocs(
          query(
            collection(db, COLLECTIONS.permissionRequests),
            where('sessionId', 'in', sessionIds),
          ),
        ),
        getDocs(
          query(collection(db, COLLECTIONS.attendance), where('sessionId', 'in', sessionIds)),
        ),
      ]),
      CASCADE_TIMEOUT_MS,
      'Gagal memuat presensi atau permintaan izin terkait sesi. Periksa koneksi lalu coba lagi.',
    );

    await deleteReferences([
      ...permissionSnapshots.docs.map((snapshot) => snapshot.ref),
      ...attendanceSnapshots.docs.map((snapshot) => snapshot.ref),
      ...sessionBatch.map((snapshot) => snapshot.ref),
    ]);
  }

  await withTimeout(
    deleteDoc(labRef),
    CASCADE_TIMEOUT_MS,
    'Gagal menghapus laboratorium: koneksi ke server terlalu lama.',
  );
}
