import { Timestamp, type DocumentData, type DocumentSnapshot } from 'firebase/firestore';

import type {
  AiClassification,
  AiClassificationStatus,
  AttendanceRecord,
  AttendanceStatus,
  ClassMembership,
  Lab,
  PermissionRequest,
  PermissionStatus,
  PracticeClass,
  PracticeSession,
  SessionStatus,
  UserProfile,
  UserRole,
} from '@/types';
import { nowLocalDateTime } from '@/utils/format';

/**
 * Kontrak nama koleksi & pembentuk ID dokumen Firestore.
 * Dipakai bersama oleh layanan data praktikan dan asisten.
 * Detail field: `docs/Firestore Schema.md`.
 */
export const COLLECTIONS = {
  users: 'users',
  classes: 'classes',
  classMembers: 'classMembers',
  labMembers: 'labMembers',
  labs: 'labs',
  schedules: 'sessions',
  sessions: 'sessions',
  attendance: 'attendance',
  permissionRequests: 'permissionRequests',
} as const;

/** `classMembers/{classId}_{studentId}` */
export const classMemberId = (classId: string, studentId: string) => `${classId}_${studentId}`;

/** `attendance/{sessionId}_{studentId}` — deterministik agar presensi ganda mustahil. */
export const attendanceId = (sessionId: string, studentId: string) => `${sessionId}_${studentId}`;

/** `permissionRequests/{sessionId}_{studentId}` — satu pengajuan per sesi per praktikan. */
export const permissionRequestId = (sessionId: string, studentId: string) => `${sessionId}_${studentId}`;

// ---------------------------------------------------------------------------
// Mapper dokumen → tipe aplikasi (defensif terhadap field yang hilang)
// ---------------------------------------------------------------------------

const SESSION_STATUSES: SessionStatus[] = ['scheduled', 'open', 'closed'];
const PERMISSION_STATUSES: PermissionStatus[] = ['pending', 'approved', 'rejected'];
const AI_STATUSES: AiClassificationStatus[] = ['pending', 'success', 'failed', 'skipped'];
const ROLES: UserRole[] = ['praktikan', 'asisten', 'aslab'];

const str = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);
const optStr = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;

const finiteNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** Mapper defensif `labs/{labId}`. Nilai koordinat/radius tak valid ditolak. */
export function toLab(snap: DocumentSnapshot): Lab | null {
  if (!snap.exists()) return null;
  const d = readData(snap);
  const latitude = finiteNumber(d.latitude);
  const longitude = finiteNumber(d.longitude);
  const radiusMeters = finiteNumber(d.radiusMeters);
  if (
    latitude === undefined ||
    latitude < -90 ||
    latitude > 90 ||
    longitude === undefined ||
    longitude < -180 ||
    longitude > 180 ||
    radiusMeters === undefined ||
    radiusMeters <= 0
  ) {
    return null;
  }

  return {
    id: snap.id,
    name: str(d.name, 'Laboratorium'),
    courseName: optStr(d.courseName),
    latitude,
    longitude,
    radiusMeters,
    gracePeriodMinutes: finiteNumber(d.gracePeriodMinutes),
    lateFineAmount: finiteNumber(d.lateFineAmount),
    assistantIds: Array.isArray(d.assistantIds)
      ? d.assistantIds.filter((item): item is string => typeof item === 'string')
      : undefined,
    aslabIds: Array.isArray(d.aslabIds)
      ? d.aslabIds.filter((item): item is string => typeof item === 'string')
      : undefined,
    building: optStr(d.building),
    description: optStr(d.description),
  };
}

/** Timestamp Firestore → "YYYY-MM-DDTHH:mm:ss" waktu lokal (null bila kosong). */
export function timestampToLocal(value: unknown): string | null {
  if (value instanceof Timestamp) return nowLocalDateTime(value.toDate());
  if (value instanceof Date) return nowLocalDateTime(value);
  return null;
}

/** Timestamp Firestore → ISO UTC agar deadline konsisten lintas zona waktu perangkat. */
function timestampToIso(value: unknown): string | undefined {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return undefined;
}

/**
 * Ambil data dengan estimasi serverTimestamp agar field waktu tidak null
 * saat tulis lokal belum dikonfirmasi server.
 */
function readData(snap: DocumentSnapshot): DocumentData {
  return snap.data({ serverTimestamps: 'estimate' }) ?? {};
}

export function toUserProfile(snap: DocumentSnapshot): UserProfile | null {
  if (!snap.exists()) return null;
  const d = readData(snap);
  const role = ROLES.includes(d.role) ? (d.role as UserRole) : null;
  if (!role) return null;
  return {
    uid: snap.id,
    name: str(d.name, 'Tanpa Nama'),
    email: str(d.email),
    identifier: str(d.identifier, '-'),
    role,
    createdAt: timestampToLocal(d.createdAt),
  };
}

export function toPracticeClass(snap: DocumentSnapshot): PracticeClass {
  const d = readData(snap);
  const assistantIds = Array.isArray(d.assistantIds)
    ? d.assistantIds.filter((item): item is string => typeof item === 'string')
    : [];
  return {
    id: snap.id,
    name: str(d.name, '-'),
    practicalName: str(d.practicalName, 'Praktikum'),
    labId: optStr(d.labId),
    labName: optStr(d.labName),
    gracePeriodMinutes: finiteNumber(d.gracePeriodMinutes),
    lateFineAmount: finiteNumber(d.lateFineAmount),
    assistantIds,
  };
}

export function toClassMembership(snap: DocumentSnapshot): ClassMembership {
  const d = readData(snap);
  return {
    id: snap.id,
    classId: str(d.classId),
    className: str(d.className, '-'),
    studentId: str(d.studentId),
    studentName: str(d.studentName),
    studentIdentifier: str(d.studentIdentifier),
    labId: optStr(d.labId),
  };
}

export function toPracticeSession(snap: DocumentSnapshot): PracticeSession {
  const d = readData(snap);
  return {
    id: snap.id,
    classId: str(d.classId),
    labId: optStr(d.labId),
    labName: optStr(d.labName),
    practicalName: str(d.practicalName, 'Praktikum'),
    className: str(d.className, '-'),
    date: str(d.date),
    startTime: str(d.startTime, '--:--'),
    endTime: str(d.endTime, '--:--'),
    status: SESSION_STATUSES.includes(d.status) ? (d.status as SessionStatus) : 'scheduled',
    openedAt: timestampToIso(d.openedAt),
    closedAt: timestampToIso(d.closedAt),
    gracePeriodMinutes: finiteNumber(d.gracePeriodMinutes),
    lateFineAmount: finiteNumber(d.lateFineAmount),
    topic: optStr(d.topic),
    assistantName: optStr(d.assistantName),
  };
}

export function toAttendanceRecord(snap: DocumentSnapshot): AttendanceRecord {
  const d = readData(snap);
  const attendanceStatus = ['on_time', 'late', 'excused_absence'].includes(d.attendanceStatus)
    ? (d.attendanceStatus as AttendanceStatus)
    : undefined;
  return {
    id: snap.id,
    sessionId: str(d.sessionId),
    classId: optStr(d.classId),
    studentId: str(d.studentId),
    studentName: str(d.studentName),
    studentIdentifier: optStr(d.studentIdentifier),
    attendanceTime: timestampToLocal(d.attendedAt),
    attendanceStatus,
    lateMinutes: finiteNumber(d.lateMinutes),
    latitude: finiteNumber(d.latitude),
    longitude: finiteNumber(d.longitude),
    distanceMeters: finiteNumber(d.distanceMeters),
  };
}

function toAiClassification(value: unknown): AiClassification {
  const d = (value ?? {}) as Record<string, unknown>;
  return {
    status: AI_STATUSES.includes(d.status as AiClassificationStatus)
      ? (d.status as AiClassificationStatus)
      : 'pending',
    sentiment: optStr(d.sentiment) ?? null,
    confidence: typeof d.confidence === 'number' ? d.confidence : null,
    error: optStr(d.error) ?? null,
  };
}

export function toPermissionRequest(snap: DocumentSnapshot): PermissionRequest {
  const d = readData(snap);
  return {
    id: snap.id,
    sessionId: str(d.sessionId),
    classId: str(d.classId),
    studentId: str(d.studentId),
    studentName: str(d.studentName),
    studentIdentifier: str(d.studentIdentifier),
    practicalName: str(d.practicalName, 'Praktikum'),
    className: str(d.className, '-'),
    sessionDate: str(d.sessionDate),
    reason: str(d.reason),
    status: PERMISSION_STATUSES.includes(d.status) ? (d.status as PermissionStatus) : 'pending',
    aiClassification: toAiClassification(d.aiClassification),
    createdAt: timestampToLocal(d.createdAt),
    decidedAt: timestampToLocal(d.decidedAt),
    decidedBy: optStr(d.decidedBy) ?? null,
    decidedByName: optStr(d.decidedByName) ?? null,
    decisionNote: optStr(d.decisionNote) ?? null,
  };
}
