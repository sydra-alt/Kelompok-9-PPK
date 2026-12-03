import * as DocumentPicker from 'expo-document-picker';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch } from 'firebase/firestore';
import { useEffect,
  useMemo,
  useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText as Text, AppTextInput as TextInput } from '@/components/app-text';
import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { FeedbackToastLayer } from '@/components/FeedbackToastProvider';
import { LabFormModal } from '@/components/LabFormModal';
import { LoadingState } from '@/components/LoadingState';
import { SessionCard } from '@/components/SessionCard';
import { AppColors, CardShadow, HeroGradient, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { navigateTo } from '@/navigation/AppNavigator';
import { getDb } from '@/services/firebase';
import {
  COLLECTIONS,
  toClassMembership,
  toPracticeClass,
  toPracticeSession,
} from '@/services/firestore-schema';
import {
  bulkCreateLabs,
  createLab,
  DEFAULT_GRACE_PERIOD_MINUTES,
  DEFAULT_LATE_FINE_AMOUNT,
  deleteLab,
  parseCoordinateInput,
  subscribeAllLabs,
  updateLab,
  validateLabInput,
  type LabInput,
} from '@/services/lab-service';
import type { ClassMembership, Lab, PracticeClass, PracticeSession } from '@/types';
import { formatDate, formatJakartaDateTime, formatTimeRange, getInitials } from '@/utils/format';
import { getEffectiveSessionStatus } from '@/utils/session-time';

type Tab = 'overview' | 'classes' | 'labs';
type Period = 'day' | 'week' | 'month';
type ReviewRow = { id: string; values: string[]; accepted: boolean; error?: string };
type AslabListItem = PracticeSession | PracticeClass | Lab;
type FeedbackState = { type: FeedbackType; title: string; message: string } | null;
type DeleteConfirmState = {
  kind: 'lab';
  item: Lab;
  classCount: number;
  sessionCount: number;
  step: 'review' | 'final';
} | null;

interface FineSummaryItem {
  id: string;
  studentName: string;
  studentIdentifier: string;
  practicalName: string;
  sessionDate: string;
  amount: number;
  lateMinutes: number;
  status: string;
  createdAt: Date | null;
  paidAt: Date | null;
}

interface PaymentSummaryItem {
  id: string;
  orderId: string;
  fineId: string;
  amount: number;
  status: string;
  paymentType: string | null;
  createdAt: Date | null;
  paidAt: Date | null;
}

interface FinanceHistoryItem {
  key: string;
  title: string;
  subtitle: string;
  amount: number;
  status: 'success' | 'pending' | 'failed';
  timestamp: Date;
}

const MAX_IMPORT_ROWS = 450;
const PERIODS: { key: Period; label: string }[] = [
  { key: 'day', label: 'Hari' },
  { key: 'week', label: 'Minggu' },
  { key: 'month', label: 'Bulan' },
];

const CLASS_TEMPLATE = [
  'Nama,Mata Kuliah,Laboratorium/Tempat,Batas toleransi keterlambatan',
  'PPK A1,Pengembangan Platform Khusus,Lab Komputer,15',
  'PPK A2,Pengembangan Platform Khusus,Lab Komputer,15',
].join('\n');

const LAB_TEMPLATE = [
  'Nama,Mata Kuliah,Gedung,Latitude,Longitude,Radius (meter),Toleransi (menit),Nominal Denda (Rp)',
  'Lab Komputer 1,Pengembangan Platform Khusus,Gedung FSM Lt. 2,-7.049000,110.438004,100,15,10000',
  'Lab Jaringan,Pengembangan Platform Khusus,Gedung FSM Lt. 3,-7.049120,110.438250,100,15,10000',
].join('\n');

const CLASS_HEADER_ALIASES: [string, string[]][] = [
  ['Nama', ['nama', 'name']],
  ['Mata Kuliah', ['mata kuliah', 'practicalname']],
  ['Laboratorium/Tempat', ['laboratorium/tempat', 'laboratorium', 'tempat', 'labname']],
  [
    'Batas toleransi keterlambatan',
    ['batas toleransi keterlambatan', 'batas toleransi', 'graceperiodminutes'],
  ],
];

const LAB_HEADER_ALIASES: [string, string[]][] = [
  ['Nama', ['nama', 'name']],
  ['Mata Kuliah', ['mata kuliah', 'coursename', 'course']],
  ['Gedung', ['gedung', 'building', 'lokasi']],
  ['Latitude', ['latitude', 'lat']],
  ['Longitude', ['longitude', 'lng', 'lon']],
  ['Radius (meter)', ['radius (meter)', 'radius', 'radiusmeters']],
  ['Toleransi (menit)', ['toleransi (menit)', 'toleransi', 'graceperiodminutes']],
  ['Nominal Denda (Rp)', ['nominal denda (rp)', 'denda', 'latefineamount']],
];

const LAB_REVIEW_FIELDS: {
  label: string;
  placeholder: string;
  keyboardType: 'default' | 'numbers-and-punctuation' | 'number-pad';
}[] = [
  { label: 'Nama Laboratorium', placeholder: 'Lab Komputer 1', keyboardType: 'default' },
  { label: 'Mata Kuliah', placeholder: 'Pengembangan Platform Khusus', keyboardType: 'default' },
  { label: 'Gedung', placeholder: 'Gedung FSM Lt. 2', keyboardType: 'default' },
  { label: 'Latitude', placeholder: '-7.049000', keyboardType: 'numbers-and-punctuation' },
  { label: 'Longitude', placeholder: '110.438004', keyboardType: 'numbers-and-punctuation' },
  { label: 'Radius (meter)', placeholder: '100', keyboardType: 'number-pad' },
  { label: 'Toleransi (menit)', placeholder: '15', keyboardType: 'number-pad' },
  { label: 'Nominal Denda (Rp)', placeholder: '10000', keyboardType: 'number-pad' },
];

function parseCsv(text: string) {
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(field);
      if (row.some((cell) => cell.trim())) records.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error('CSV memiliki tanda kutip yang belum ditutup.');
  row.push(field);
  if (row.some((cell) => cell.trim())) records.push(row);
  return records;
}

function getMappedImportRows(
  text: string,
  headerAliases: [string, string[]][],
  templateLabel: string,
): string[][] {
  const records = parseCsv(text);
  if (records.length < 2) throw new Error('CSV tidak memiliki baris data.');

  const headers = records[0].map((header, index) =>
    (index === 0 ? header.replace(/^\uFEFF/, '') : header).trim().toLowerCase(),
  );
  if (headers.length !== headerAliases.length || new Set(headers).size !== headers.length) {
    throw new Error(
      `Template ${templateLabel} harus memiliki tepat ${headerAliases.length} kolom: ${headerAliases
        .map(([label]) => label)
        .join(', ')}.`,
    );
  }
  const columnIndexes = headerAliases.map(([, aliases]) =>
    headers.findIndex((h) => aliases.includes(h)),
  );
  const missingEntry = headerAliases.find((_, index) => columnIndexes[index] < 0);
  if (missingEntry) {
    throw new Error(`Kolom "${missingEntry[0]}" tidak ditemukan pada template ${templateLabel}.`);
  }
  if (records.slice(1).some((record) => record.length > headers.length)) {
    throw new Error(`Setiap baris ${templateLabel} maksimal ${headers.length} kolom.`);
  }
  return records.slice(1).map((record) => columnIndexes.map((index) => record[index]?.trim() ?? ''));
}

function buildLabInputFromRow(values: string[]): LabInput {
  const [name, courseName, building, latRaw, lngRaw, radiusRaw, graceRaw, fineRaw] = values.map(
    (value) => value.trim(),
  );
  return {
    name,
    courseName: courseName || undefined,
    building: building || undefined,
    latitude: parseCoordinateInput(latRaw),
    longitude: parseCoordinateInput(lngRaw),
    radiusMeters: parseCoordinateInput(radiusRaw),
    gracePeriodMinutes: graceRaw
      ? parseCoordinateInput(graceRaw)
      : DEFAULT_GRACE_PERIOD_MINUTES,
    lateFineAmount: fineRaw ? parseCoordinateInput(fineRaw) : DEFAULT_LATE_FINE_AMOUNT,
  };
}

async function downloadCsvTemplate(
  filename: string,
  content: string,
  dialogTitle: string,
): Promise<boolean> {
  if (Platform.OS === 'web') {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }

  const [{ File, Paths }, Sharing] = await Promise.all([
    import('expo-file-system'),
    import('expo-sharing'),
  ]);
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle });
    return true;
  }
  return false;
}

async function pickAndReadCsvText(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/csv', 'text/comma-separated-values', 'text/plain'],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) throw new Error('Berkas CSV tidak dapat dibaca.');
  if (Platform.OS === 'web') {
    if (!asset.file) throw new Error('Browser tidak menyediakan isi file CSV yang dipilih.');
    return asset.file.text();
  }
  const { File } = await import('expo-file-system');
  return new File(asset.uri).textSync();
}

function isPracticeSession(item: AslabListItem): item is PracticeSession {
  return 'date' in item && 'status' in item;
}

function isPracticeClass(item: AslabListItem): item is PracticeClass {
  return 'assistantIds' in item;
}

function isLab(item: AslabListItem): item is Lab {
  return 'radiusMeters' in item;
}

type ClassActivityStatus = 'ongoing' | 'upcoming' | 'finished' | 'none';

function getClassActivityStatus(
  classSessions: PracticeSession[],
  now: Date,
): ClassActivityStatus {
  const statuses = classSessions.map((session) => getEffectiveSessionStatus(session, now));
  if (statuses.includes('open')) return 'ongoing';
  if (statuses.includes('scheduled')) return 'upcoming';
  if (statuses.includes('closed')) return 'finished';
  return 'none';
}

const CLASS_ACTIVITY_META: Record<
  ClassActivityStatus,
  { label: string; color: string; background: string }
> = {
  ongoing: {
    label: 'Sedang berlangsung',
    color: AppColors.success,
    background: AppColors.successSoft,
  },
  upcoming: { label: 'Akan datang', color: AppColors.info, background: AppColors.infoSoft },
  finished: { label: 'Selesai', color: AppColors.textMuted, background: AppColors.background },
  none: { label: 'Belum ada sesi', color: AppColors.textMuted, background: AppColors.background },
};

const FINANCE_STATUS_META: Record<
  FinanceHistoryItem['status'],
  { label: string; color: string; background: string }
> = {
  success: { label: 'Terbayar', color: AppColors.success, background: AppColors.successSoft },
  pending: { label: 'Tertunda', color: AppColors.warning, background: AppColors.warningSoft },
  failed: { label: 'Gagal', color: AppColors.danger, background: AppColors.dangerSoft },
};

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function matchesPeriod(date: string, period: Period) {
  const now = new Date();
  const target = new Date(`${date}T00:00:00`);
  if (period === 'day') return date === dateKey(now);
  if (period === 'month') {
    return target.getMonth() === now.getMonth() && target.getFullYear() === now.getFullYear();
  }
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  monday.setHours(0, 0, 0, 0);
  const nextMonday = new Date(monday);
  nextMonday.setDate(monday.getDate() + 7);
  return target >= monday && target < nextMonday;
}

function rupiah(amount: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function AslabHomeScreen() {
  const { profile, logout } = useAuth();
  const { isOffline } = useNetworkStatus();
  const [tab, setTab] = useState<Tab>('overview');
  const [period, setPeriod] = useState<Period>('week');
  const [labs, setLabs] = useState<Lab[]>([]);
  const [classes, setClasses] = useState<PracticeClass[]>([]);
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [members, setMembers] = useState<ClassMembership[]>([]);
  const [fines, setFines] = useState<FineSummaryItem[]>([]);
  const [payments, setPayments] = useState<PaymentSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [busy, setBusy] = useState(false);

  const [labModal, setLabModal] = useState(false);
  const [editingLab, setEditingLab] = useState<Lab | null>(null);
  const [labRows, setLabRows] = useState<ReviewRow[]>([]);
  const [labReviewVisible, setLabReviewVisible] = useState(false);

  const [classModal, setClassModal] = useState(false);
  const [className, setClassName] = useState('');
  const [courseName, setCourseName] = useState('');
  const [classLabId, setClassLabId] = useState('');
  const [grace, setGrace] = useState(String(DEFAULT_GRACE_PERIOD_MINUTES));
  const [classFineAmount, setClassFineAmount] = useState(String(DEFAULT_LATE_FINE_AMOUNT));
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [reviewVisible, setReviewVisible] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState>(null);
  const [statusClock, setStatusClock] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setStatusClock(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!profile || profile.role !== 'aslab') return undefined;
    let loaded = 0;
    const done = () => {
      loaded += 1;
      if (loaded >= 6) setLoading(false);
    };
    const fail = (reason: unknown) => {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Data gagal dimuat. Periksa koneksi dan Rules Firestore.',
      );
      setLoading(false);
    };
    const unsubs = [
      subscribeAllLabs((value) => {
        setLabs(value);
        setClassLabId((old) => old || value[0]?.id || '');
        done();
      }, fail),
      onSnapshot(
        collection(getDb(), COLLECTIONS.classes),
        (snap) => {
          setClasses(snap.docs.map(toPracticeClass));
          done();
        },
        fail,
      ),
      onSnapshot(
        collection(getDb(), COLLECTIONS.sessions),
        (snap) => {
          setSessions(snap.docs.map(toPracticeSession));
          done();
        },
        fail,
      ),
      onSnapshot(
        collection(getDb(), COLLECTIONS.classMembers),
        (snap) => {
          setMembers(snap.docs.map(toClassMembership));
          done();
        },
        fail,
      ),
      onSnapshot(
        collection(getDb(), 'fines'),
        (snap) => {
          setFines(
            snap.docs.map((item) => {
              const d = item.data();
              return {
                id: item.id,
                studentName: String(d.studentName ?? 'Praktikan'),
                studentIdentifier: String(d.studentIdentifier ?? ''),
                practicalName: String(d.practicalName ?? 'Denda Praktikum'),
                sessionDate: String(d.sessionDate ?? ''),
                amount: Number(d.amount) || 0,
                lateMinutes: Number(d.lateMinutes) || 0,
                status: String(d.status ?? 'pending'),
                createdAt: d.createdAt?.toDate?.() ?? null,
                paidAt: d.paidAt?.toDate?.() ?? null,
              };
            }),
          );
          done();
        },
        fail,
      ),
      onSnapshot(
        collection(getDb(), 'paymentTransactions'),
        (snap) => {
          setPayments(
            snap.docs.map((item) => {
              const d = item.data();
              return {
                id: item.id,
                orderId: String(d.orderId ?? item.id),
                fineId: String(d.fineId ?? ''),
                amount: Number(d.amount) || 0,
                status: String(d.status ?? 'pending'),
                paymentType: typeof d.paymentType === 'string' ? d.paymentType : null,
                createdAt: d.createdAt?.toDate?.() ?? null,
                paidAt: d.paidAt?.toDate?.() ?? null,
              };
            }),
          );
          done();
        },
        fail,
      ),
    ];
    return () => unsubs.forEach((unsubscribe) => unsubscribe());
  }, [profile]);

  const selectedLab = labs.find((item) => item.id === classLabId);
  const filteredSessions = useMemo(
    () =>
      sessions
        .filter((item) => matchesPeriod(item.date, period))
        .sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`)),
    [sessions, period],
  );

  const recentLabActivities = useMemo(() => {
    const now = new Date(statusClock);
    return labs
      .map((lab) => {
        const labSessions = sessions.filter((session) => session.labId === lab.id);
        const periodSessions = labSessions.filter((session) => matchesPeriod(session.date, period));
        const activeSession = labSessions.find(
          (session) => getEffectiveSessionStatus(session, now) === 'open',
        );
        const nextSession = labSessions
          .filter((session) => getEffectiveSessionStatus(session, now) === 'scheduled')
          .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))[0];
        const latestActivity = labSessions
          .slice()
          .sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`))[0];
        const runningCount = periodSessions.filter(
          (session) => getEffectiveSessionStatus(session, now) === 'open',
        ).length;
        const scheduledCount = periodSessions.filter(
          (session) => getEffectiveSessionStatus(session, now) === 'scheduled',
        ).length;
        const closedCount = periodSessions.filter(
          (session) => getEffectiveSessionStatus(session, now) === 'closed',
        ).length;
        const sortStamp = activeSession
          ? `2_${activeSession.date}T${activeSession.startTime}`
          : nextSession
            ? `1_${nextSession.date}T${nextSession.startTime}`
            : latestActivity
              ? `0_${latestActivity.date}T${latestActivity.startTime}`
              : '';
        return {
          lab,
          activeSession,
          nextSession,
          runningCount,
          scheduledCount,
          closedCount,
          sortStamp,
        };
      })
      .sort((a, b) => b.sortStamp.localeCompare(a.sortStamp));
  }, [labs, sessions, period, statusClock]);

  const studentsCount = useMemo(
    () => new Set(members.map((item) => item.studentId)).size,
    [members],
  );

  const currentPayments = useMemo(
    () =>
      payments.filter((item) => {
        const refDate = item.paidAt ?? item.createdAt;
        return refDate ? matchesPeriod(dateKey(refDate), period) : false;
      }),
    [payments, period],
  );
  const currentFines = useMemo(
    () => fines.filter((item) => item.createdAt && matchesPeriod(dateKey(item.createdAt), period)),
    [fines, period],
  );

  const paidPayments = useMemo(
    () => currentPayments.filter((item) => item.status === 'success'),
    [currentPayments],
  );
  const failedPayments = useMemo(
    () => currentPayments.filter((item) => item.status === 'failed'),
    [currentPayments],
  );
  const pendingFines = useMemo(
    () => currentFines.filter((item) => item.status === 'pending'),
    [currentFines],
  );

  const paidAmount = paidPayments.reduce((total, item) => total + item.amount, 0);
  const unpaidAmount = pendingFines.reduce((total, item) => total + item.amount, 0);
  const failedAmount = failedPayments.reduce((total, item) => total + item.amount, 0);

  const financeHistory = useMemo<FinanceHistoryItem[]>(() => {
    const fineById = new Map(fines.map((item) => [item.id, item]));
    const items: FinanceHistoryItem[] = [];

    for (const payment of currentPayments) {
      const fine = fineById.get(payment.fineId);
      const status: FinanceHistoryItem['status'] =
        payment.status === 'success'
          ? 'success'
          : payment.status === 'failed'
            ? 'failed'
            : 'pending';
      const timestamp = payment.paidAt ?? payment.createdAt;
      if (!timestamp) continue;
      items.push({
        key: `tx-${payment.id}`,
        title: fine
          ? `${fine.studentName} · ${fine.practicalName}`
          : `Order ${payment.orderId}`,
        subtitle: fine
          ? `Order ${payment.orderId}${payment.paymentType ? ` · ${payment.paymentType}` : ''}`
          : payment.paymentType ?? 'Transaksi Midtrans',
        amount: payment.amount,
        status,
        timestamp,
      });
    }

    const paymentFineIds = new Set(currentPayments.map((payment) => payment.fineId));
    for (const fine of pendingFines) {
      if (paymentFineIds.has(fine.id) || !fine.createdAt) continue;
      items.push({
        key: `fine-${fine.id}`,
        title: `${fine.studentName} · ${fine.practicalName}`,
        subtitle: `Terlambat ${fine.lateMinutes} menit · Belum checkout`,
        amount: fine.amount,
        status: 'pending',
        timestamp: fine.createdAt,
      });
    }

    return items.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, 15);
  }, [fines, currentPayments, pendingFines]);

  if (!profile || profile.role !== 'aslab') {
    return (
      <EmptyState
        icon="lock"
        title="Akses Aslab diperlukan"
        message="Masuk dengan akun yang memiliki role Aslab."
      />
    );
  }
  if (loading) {
    return (
      <LoadingState
        title="Memuat dashboard Aslab..."
        message="Mengambil kelas, laboratorium, jadwal, dan riwayat keuangan."
      />
    );
  }

  const openClassForm = () => {
    const defaultLab = labs[0];
    setClassName('');
    setCourseName('');
    setClassLabId(defaultLab?.id ?? '');
    setGrace(String(defaultLab?.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES));
    setClassFineAmount(String(defaultLab?.lateFineAmount ?? DEFAULT_LATE_FINE_AMOUNT));
    setClassModal(true);
  };

  const handleSelectClassLab = (lab: Lab) => {
    setClassLabId(lab.id);
    if (lab.gracePeriodMinutes !== undefined) setGrace(String(lab.gracePeriodMinutes));
    if (lab.lateFineAmount !== undefined) setClassFineAmount(String(lab.lateFineAmount));
  };

  const saveClass = async () => {
    if (!className.trim() || !courseName.trim() || !selectedLab) {
      setFeedback({
        type: 'warning',
        title: 'Data belum lengkap',
        message: 'Isi nama kelas, mata kuliah, dan pilih laboratorium.',
      });
      return;
    }
    if (
      classes.some(
        (item) =>
          item.name.trim().toLowerCase() === className.trim().toLowerCase() &&
          item.practicalName.trim().toLowerCase() === courseName.trim().toLowerCase(),
      )
    ) {
      setFeedback({
        type: 'warning',
        title: 'Kelas duplikat',
        message: 'Nama kelas tersebut sudah digunakan pada mata kuliah yang sama.',
      });
      return;
    }
    const graceValue = Number(grace);
    if (!Number.isInteger(graceValue) || graceValue < 0 || graceValue > 1440) {
      setFeedback({
        type: 'warning',
        title: 'Nilai tidak valid',
        message: 'Batas toleransi harus bilangan bulat 0–1440 menit.',
      });
      return;
    }
    const fineValue = parseCoordinateInput(classFineAmount);
    if (!Number.isInteger(fineValue) || fineValue < 0 || fineValue > 10_000_000) {
      setFeedback({
        type: 'warning',
        title: 'Nilai tidak valid',
        message: 'Nominal denda harus bilangan bulat 0–10.000.000.',
      });
      return;
    }
    setBusy(true);
    try {
      await setDoc(doc(collection(getDb(), COLLECTIONS.classes)), {
        name: className.trim(),
        practicalName: courseName.trim(),
        labId: selectedLab.id,
        labName: selectedLab.name,
        gracePeriodMinutes: graceValue,
        lateFineAmount: fineValue,
        assistantIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setClassModal(false);
      setFeedback({ type: 'success', title: 'Berhasil', message: 'Kelas berhasil ditambahkan.' });
    } catch (reason) {
      setFeedback({
        type: 'error',
        title: 'Gagal menyimpan kelas',
        message: reason instanceof Error ? reason.message : 'Gagal menyimpan kelas.',
      });
    } finally {
      setBusy(false);
    }
  };

  const requestDeleteLab = (item: Lab) => {
    const relatedClasses = classes.filter((candidate) => candidate.labId === item.id);
    const relatedClassIds = new Set(relatedClasses.map((candidate) => candidate.id));
    const relatedSessionIds = new Set(
      sessions
        .filter((session) => session.labId === item.id || relatedClassIds.has(session.classId ?? ''))
        .map((session) => session.id),
    );
    setDeleteConfirm({
      kind: 'lab',
      item,
      classCount: relatedClasses.length,
      sessionCount: relatedSessionIds.size,
      step: 'review',
    });
  };

  const confirmDelete = async () => {
    if (!deleteConfirm) return;
    if (deleteConfirm.step === 'review') {
      setDeleteConfirm({ ...deleteConfirm, step: 'final' });
      return;
    }
    setBusy(true);
    try {
      await deleteLab(deleteConfirm.item.id);
      setFeedback({
        type: 'success',
        title: 'Berhasil',
        message: `Laboratorium ${deleteConfirm.item.name} (${deleteConfirm.classCount} kelas, ${deleteConfirm.sessionCount} sesi) berhasil dihapus.`,
      });
      setDeleteConfirm(null);
    } catch (reason) {
      setFeedback({
        type: 'error',
        title: 'Gagal menghapus',
        message: reason instanceof Error ? reason.message : 'Gagal menghapus data.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadTemplate = async (
    filename: string,
    content: string,
    dialogTitle: string,
  ) => {
    try {
      const shared = await downloadCsvTemplate(filename, content, dialogTitle);
      if (shared && Platform.OS !== 'web') {
        setFeedback({
          type: 'info',
          title: 'Template siap',
          message: `${dialogTitle} berhasil disiapkan untuk dibagikan/disimpan.`,
        });
      } else if (!shared) {
        setFeedback({
          type: 'warning',
          title: 'Tidak tersedia',
          message: 'Berbagi file tidak tersedia di perangkat ini.',
        });
      }
    } catch (reason) {
      setFeedback({
        type: 'error',
        title: 'Gagal menyiapkan template',
        message: reason instanceof Error ? reason.message : 'Gagal menyiapkan template CSV.',
      });
    }
  };

  const importClassFile = async () => {
    const csvText = await pickAndReadCsvText();
    if (csvText === null) return;
    const parsed = getMappedImportRows(csvText, CLASS_HEADER_ALIASES, 'kelas');
    if (parsed.length > MAX_IMPORT_ROWS) {
      throw new Error(`Impor dibatasi maksimal ${MAX_IMPORT_ROWS} baris per berkas.`);
    }
    setRows(parsed.map((values, index) => ({ id: String(index), values, accepted: true })));
    setReviewVisible(true);
  };

  const saveClassImport = async () => {
    const accepted = rows.filter((row) => row.accepted);
    if (!accepted.length) {
      setFeedback({
        type: 'warning',
        title: 'Belum ada pilihan',
        message: 'Pilih minimal satu baris untuk diproses.',
      });
      return;
    }
    const seen = new Set<string>();
    const invalid = accepted.map((row) => {
      const [name, practicalName, labName, graceValue] = row.values.map((value) => value.trim());
      const lab = labs.find((item) => item.name.toLowerCase() === labName.toLowerCase());
      const classKey = `${name.toLowerCase()}|${practicalName.toLowerCase()}`;
      const duplicate = !name || !practicalName || seen.has(classKey);
      seen.add(classKey);
      if (duplicate) {
        return !name || !practicalName
          ? 'Nama dan mata kuliah wajib diisi.'
          : 'Kelas duplikat di dalam berkas.';
      }
      if (!lab) return `Laboratorium "${labName || '(kosong)'}" tidak ditemukan.`;
      if (!Number.isInteger(Number(graceValue)) || Number(graceValue) < 0 || Number(graceValue) > 1440) {
        return 'Batas toleransi harus bilangan bulat 0–1440 menit.';
      }
      if (
        classes.some(
          (item) =>
            item.name.trim().toLowerCase() === name.toLowerCase() &&
            item.practicalName.trim().toLowerCase() === practicalName.toLowerCase(),
        )
      ) {
        return 'Nama kelas ini sudah terdaftar pada mata kuliah tersebut.';
      }
      return undefined;
    });
    if (invalid.some(Boolean)) {
      setRows((current) => {
        let acceptedIndex = 0;
        return current.map((row) => {
          if (!row.accepted) return row;
          const rowError = invalid[acceptedIndex++];
          return { ...row, error: rowError };
        });
      });
      setFeedback({
        type: 'warning',
        title: 'Perlu diperbaiki',
        message: 'Perbaiki baris bertanda merah atau tolak baris yang tidak ingin diimpor.',
      });
      return;
    }
    setBusy(true);
    try {
      const batch = writeBatch(getDb());
      const now = serverTimestamp();
      accepted.forEach((row) => {
        const [name, practicalName, labName, graceValue] = row.values.map((value) => value.trim());
        const lab = labs.find((item) => item.name.toLowerCase() === labName.toLowerCase());
        if (!lab) throw new Error(`Laboratorium "${labName}" tidak ditemukan.`);
        const ref = doc(collection(getDb(), COLLECTIONS.classes));
        batch.set(ref, {
          name,
          practicalName,
          labId: lab.id,
          labName: lab.name,
          gracePeriodMinutes: Number(graceValue),
          lateFineAmount: lab.lateFineAmount ?? DEFAULT_LATE_FINE_AMOUNT,
          assistantIds: [],
          createdAt: now,
          updatedAt: now,
        });
      });
      await batch.commit();
      setRows([]);
      setReviewVisible(false);
      setFeedback({
        type: 'success',
        title: 'Impor berhasil',
        message: `${accepted.length} kelas berhasil disimpan.`,
      });
    } catch (reason) {
      setFeedback({
        type: 'error',
        title: 'Impor gagal',
        message: reason instanceof Error ? reason.message : 'Impor gagal disimpan.',
      });
    } finally {
      setBusy(false);
    }
  };

  const importLabFile = async () => {
    const csvText = await pickAndReadCsvText();
    if (csvText === null) return;
    const parsed = getMappedImportRows(csvText, LAB_HEADER_ALIASES, 'laboratorium');
    if (parsed.length > MAX_IMPORT_ROWS) {
      throw new Error(`Impor dibatasi maksimal ${MAX_IMPORT_ROWS} baris per berkas.`);
    }
    setLabRows(parsed.map((values, index) => ({ id: String(index), values, accepted: true })));
    setLabReviewVisible(true);
  };

  const saveLabImport = async () => {
    const accepted = labRows.filter((row) => row.accepted);
    if (!accepted.length) {
      setFeedback({
        type: 'warning',
        title: 'Belum ada pilihan',
        message: 'Pilih minimal satu baris laboratorium untuk diproses.',
      });
      return;
    }

    const seenNames = new Set<string>();
    const inputs: LabInput[] = [];
    const invalid = accepted.map((row) => {
      const payload = buildLabInputFromRow(row.values);
      const validation = validateLabInput(payload);
      if (validation) return validation;
      const key = payload.name.toLowerCase();
      if (seenNames.has(key)) return 'Nama laboratorium duplikat di dalam berkas.';
      seenNames.add(key);
      if (labs.some((existing) => existing.name.trim().toLowerCase() === key)) {
        return `Laboratorium "${payload.name}" sudah terdaftar.`;
      }
      inputs.push(payload);
      return undefined;
    });

    if (invalid.some(Boolean)) {
      setLabRows((current) => {
        let acceptedIndex = 0;
        return current.map((row) => {
          if (!row.accepted) return row;
          const rowError = invalid[acceptedIndex++];
          return { ...row, error: rowError };
        });
      });
      setFeedback({
        type: 'warning',
        title: 'Perlu diperbaiki',
        message: 'Perbaiki baris laboratorium bertanda merah atau tolak sebelum menyimpan.',
      });
      return;
    }

    setBusy(true);
    try {
      const count = await bulkCreateLabs(inputs);
      setLabRows([]);
      setLabReviewVisible(false);
      setFeedback({
        type: 'success',
        title: 'Impor laboratorium berhasil',
        message: `${count} laboratorium berhasil ditambahkan.`,
      });
    } catch (reason) {
      setFeedback({
        type: 'error',
        title: 'Impor laboratorium gagal',
        message: reason instanceof Error ? reason.message : 'Gagal menyimpan impor laboratorium.',
      });
    } finally {
      setBusy(false);
    }
  };

  const listData: AslabListItem[] =
    tab === 'overview' ? filteredSessions : tab === 'classes' ? classes : labs;

  return (
    <View style={styles.root}>
      <FlatList<AslabListItem>
        data={listData}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={{ height: Spacing.two }} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <ConnectionBanner
              isOffline={isOffline}
              error={error}
              onRetry={() => setError(null)}
            />
            {feedback ? (
              <FeedbackBanner
                type={feedback.type}
                title={feedback.title}
                message={feedback.message}
                onClose={() => setFeedback(null)}
              />
            ) : null}
            <View style={styles.profileCard}>
              <View style={styles.profileRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{getInitials(profile.name)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.greeting}>Halo, Aslab</Text>
                  <Text style={styles.name}>{profile.name}</Text>
                  <Text style={styles.meta}>
                    {profile.identifier} · Pengelola lab & operasional
                  </Text>
                </View>
                <Pressable onPress={() => void logout()} style={styles.logout}>
                  <View pointerEvents="none" style={styles.logoutGradient} />
                  <AppIcon name="logout" size={14} color={AppColors.textOnPrimary} />
                  <Text style={styles.logoutText}>Keluar</Text>
                </Pressable>
              </View>
              <View style={styles.statsRow}>
                <Stat icon="location_on" label="Lab" value={labs.length} />
                <Stat icon="school" label="Kelas" value={classes.length} />
                <Stat icon="person" label="Praktikan" value={studentsCount} />
                <Stat
                  icon="schedule"
                  label="Sesi dibuka"
                  value={sessions.filter((x) => x.status === 'open').length}
                />
              </View>
            </View>

            <AppButton
              title="Peta Laboratorium Interaktif"
              icon="map"
              variant="secondary"
              onPress={navigateTo.labsMap}
            />

            <View style={styles.tabBar}>
              {(
                [
                  ['overview', 'Ringkasan', 'home'],
                  ['classes', 'Kelas', 'school'],
                  ['labs', 'Laboratorium', 'location_on'],
                ] as const
              ).map(([key, label, icon]) => (
                <TabButton
                  key={key}
                  title={label}
                  icon={icon}
                  active={tab === key}
                  onPress={() => setTab(key)}
                />
              ))}
            </View>

            {tab === 'overview' ? (
              <>
                <View style={styles.segment}>
                  {PERIODS.map((p) => (
                    <Chip
                      key={p.key}
                      label={p.label}
                      active={period === p.key}
                      onPress={() => setPeriod(p.key)}
                    />
                  ))}
                </View>

                <View style={styles.sectionHead}>
                  <View>
                    <Text style={styles.sectionTitle}>Keberlangsungan Laboratorium</Text>
                    <Text style={styles.muted}>
                      Status sesi aktif, jadwal berikutnya, dan ringkasan periode
                    </Text>
                  </View>
                </View>

                {recentLabActivities.map(
                  ({
                    lab,
                    activeSession,
                    nextSession,
                    runningCount,
                    scheduledCount,
                    closedCount,
                  }) => (
                    <View key={lab.id} style={styles.card}>
                      <Text style={styles.itemTitle}>
                        {lab.name} · {lab.building ?? 'Gedung belum diisi'}
                      </Text>
                      <Text style={styles.muted}>
                        {lab.courseName ? `${lab.courseName} · ` : ''}
                        Radius {lab.radiusMeters} m · Toleransi {lab.gracePeriodMinutes ?? 15} menit
                      </Text>
                      <Text style={styles.muted}>
                        {activeSession
                          ? `Sedang berlangsung: ${activeSession.className} (${formatTimeRange(
                              activeSession.startTime,
                              activeSession.endTime,
                            )})`
                          : 'Sedang berlangsung: Tidak ada'}
                      </Text>
                      <Text style={styles.muted}>
                        {nextSession
                          ? `Berikutnya: ${nextSession.className}, ${formatDate(
                              nextSession.date,
                            )} · ${formatTimeRange(nextSession.startTime, nextSession.endTime)}`
                          : 'Berikutnya: Belum terjadwal'}
                      </Text>
                      <View style={styles.periodCountsRow}>
                        <Text style={styles.periodPill}>Berjalan: {runningCount}</Text>
                        <Text style={styles.periodPill}>Terjadwal: {scheduledCount}</Text>
                        <Text style={styles.periodPill}>Selesai: {closedCount}</Text>
                      </View>
                    </View>
                  ),
                )}

                <View style={styles.card}>
                  <Text style={styles.itemTitle}>Riwayat Keuangan Denda</Text>
                  <View style={styles.financeGrid}>
                    <FinanceStat
                      label={`Terbayar (${paidPayments.length})`}
                      value={rupiah(paidAmount)}
                      color={AppColors.success}
                    />
                    <FinanceStat
                      label={`Tertunda (${pendingFines.length})`}
                      value={rupiah(unpaidAmount)}
                      color={AppColors.warning}
                    />
                    <FinanceStat
                      label={`Gagal (${failedPayments.length})`}
                      value={rupiah(failedAmount)}
                      color={AppColors.danger}
                    />
                  </View>
                  {financeHistory.length > 0 ? (
                    <View style={styles.financeList}>
                      {financeHistory.map((item) => {
                        const badge = FINANCE_STATUS_META[item.status];
                        return (
                          <View key={item.key} style={styles.financeRow}>
                            <View style={{ flex: 1, gap: 2 }}>
                              <Text style={styles.financeTitle} numberOfLines={1}>
                                {item.title}
                              </Text>
                              <Text style={styles.muted} numberOfLines={1}>
                                {item.subtitle}
                              </Text>
                              <Text style={styles.muted}>
                                {formatJakartaDateTime(item.timestamp)}
                              </Text>
                            </View>
                            <View style={styles.financeRight}>
                              <Text style={styles.financeAmount}>{rupiah(item.amount)}</Text>
                              <View
                                style={[styles.financeBadge, { backgroundColor: badge.background }]}>
                                <Text style={[styles.financeBadgeText, { color: badge.color }]}>
                                  {badge.label}
                                </Text>
                              </View>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={styles.muted}>
                      Belum ada transaksi atau tagihan denda pada periode ini.
                    </Text>
                  )}
                </View>

                <Text style={styles.sectionTitle}>Riwayat & Jadwal Sesi ({filteredSessions.length})</Text>
              </>
            ) : null}

            {tab === 'classes' ? (
              <>
                <View style={styles.sectionHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionTitle}>Kelola Kelas</Text>
                    <Text style={styles.muted}>
                      Satu mata kuliah dapat memiliki beberapa kelas.
                    </Text>
                  </View>
                  <Pressable style={styles.addButton} onPress={openClassForm}>
                    <AppIcon name="add" color={AppColors.textOnPrimary} />
                  </Pressable>
                </View>
                <AppButton
                  title="Unduh template kelas CSV"
                  variant="secondary"
                  onPress={() =>
                    void handleDownloadTemplate(
                      'template-classes.csv',
                      CLASS_TEMPLATE,
                      'Template kelas CSV',
                    )
                  }
                />
                <AppButton
                  title="Impor kelas dari CSV"
                  onPress={() =>
                    void importClassFile().catch((e) =>
                      setFeedback({
                        type: 'error',
                        title: 'Gagal membaca CSV',
                        message: e instanceof Error ? e.message : String(e),
                      }),
                    )
                  }
                />
                <Text style={styles.sectionTitle}>Daftar Kelas ({classes.length})</Text>
              </>
            ) : null}

            {tab === 'labs' ? (
              <>
                <View style={styles.sectionHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionTitle}>Kelola Laboratorium</Text>
                    <Text style={styles.muted}>
                      Data lokasi, koordinat, radius, toleransi, dan denda keterlambatan.
                    </Text>
                  </View>
                  <Pressable
                    style={styles.addButton}
                    onPress={() => {
                      setEditingLab(null);
                      setLabModal(true);
                    }}>
                    <AppIcon name="add" color={AppColors.textOnPrimary} />
                  </Pressable>
                </View>
                <AppButton
                  title="Unduh template laboratorium CSV"
                  variant="secondary"
                  onPress={() =>
                    void handleDownloadTemplate(
                      'template-laboratorium.csv',
                      LAB_TEMPLATE,
                      'Template laboratorium CSV',
                    )
                  }
                />
                <AppButton
                  title="Impor laboratorium dari CSV"
                  onPress={() =>
                    void importLabFile().catch((e) =>
                      setFeedback({
                        type: 'error',
                        title: 'Gagal membaca CSV',
                        message: e instanceof Error ? e.message : String(e),
                      }),
                    )
                  }
                />
                <Text style={styles.sectionTitle}>Daftar Lab ({labs.length})</Text>
              </>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          if (tab === 'overview' && isPracticeSession(item)) {
            return (
              <View style={{ gap: 4 }}>
                <Text style={styles.muted}>
                  {item.className} · {item.labName ?? 'Lab'} ·{' '}
                  {item.status === 'open'
                    ? 'Berlangsung'
                    : item.status === 'closed'
                      ? 'Selesai'
                      : 'Akan datang'}
                </Text>
                <SessionCard session={item} onPress={() => navigateTo.aslabSession(item.id)} />
              </View>
            );
          }
          if (tab === 'classes' && isPracticeClass(item)) {
            const lab = labs.find((candidate) => candidate.id === item.labId);
            const activity =
              CLASS_ACTIVITY_META[
                getClassActivityStatus(
                  sessions.filter((session) => session.classId === item.id),
                  new Date(statusClock),
                )
              ];
            const classFine =
              item.lateFineAmount ?? lab?.lateFineAmount ?? DEFAULT_LATE_FINE_AMOUNT;
            return (
              <Pressable
                onPress={() => navigateTo.aslabClass(item.id)}
                accessibilityRole="button"
                style={styles.card}>
                <View style={styles.classCardHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{item.name}</Text>
                    <Text style={styles.muted}>{item.practicalName}</Text>
                  </View>
                  <View style={[styles.activityStatus, { backgroundColor: activity.background }]}>
                    <View
                      style={[styles.activityStatusDot, { backgroundColor: activity.color }]}
                    />
                    <Text style={[styles.activityStatusText, { color: activity.color }]}>
                      {activity.label}
                    </Text>
                  </View>
                </View>
                <Text style={styles.muted}>
                  Tempat: {item.labName ?? lab?.name ?? 'Belum dipilih'} · Radius presensi:{' '}
                  {lab?.radiusMeters ?? '—'} m
                </Text>
                <Text style={styles.muted}>
                  Batas keterlambatan: {item.gracePeriodMinutes ?? 15} menit · Denda:{' '}
                  {rupiah(classFine)}
                </Text>
                <Text style={styles.muted}>
                  Praktikan: {members.filter((member) => member.classId === item.id).length} ·
                  Asisten: {item.assistantIds.length}
                </Text>
              </Pressable>
            );
          }
          if (tab === 'labs' && isLab(item)) {
            return (
              <View style={styles.card}>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{item.name}</Text>
                    <Text style={styles.muted}>
                      {item.courseName ? `${item.courseName} · ` : ''}
                      {item.building ?? 'Gedung belum diisi'}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setEditingLab(item);
                      setLabModal(true);
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Ubah lab ${item.name}`}>
                    <AppIcon name="edit" color={AppColors.primary} />
                  </Pressable>
                  <Pressable
                    onPress={() => requestDeleteLab(item)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Hapus lab ${item.name}`}>
                    <AppIcon name="delete" color={AppColors.danger} />
                  </Pressable>
                </View>
                <Text style={styles.muted}>
                  Koordinat {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)} · Radius{' '}
                  {item.radiusMeters} m
                </Text>
                <Text style={styles.muted}>
                  Toleransi {item.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES} menit · Denda{' '}
                  {rupiah(item.lateFineAmount ?? DEFAULT_LATE_FINE_AMOUNT)}
                </Text>
              </View>
            );
          }
          return null;
        }}
        ListEmptyComponent={
          <EmptyState
            icon={tab === 'overview' ? 'schedule' : tab === 'labs' ? 'location_on' : 'school'}
            title={
              tab === 'overview'
                ? 'Belum ada jadwal'
                : tab === 'labs'
                  ? 'Belum ada laboratorium'
                  : 'Belum ada kelas'
            }
            message="Tambahkan data atau periksa koleksi terkait di Firestore."
          />
        }
      />

      <LabFormModal
        visible={labModal}
        initialData={editingLab}
        onClose={() => {
          setLabModal(false);
          setEditingLab(null);
        }}
        onSubmit={async (input: LabInput) => {
          if (editingLab) await updateLab(editingLab.id, input);
          else await createLab(input);
          setFeedback({
            type: 'success',
            title: 'Berhasil',
            message: editingLab ? 'Laboratorium diperbarui.' : 'Laboratorium ditambahkan.',
          });
        }}
      />

      <ConfirmDeleteModal
        visible={Boolean(deleteConfirm)}
        title={
          deleteConfirm?.step === 'final' ? 'Konfirmasi penghapusan permanen' : 'Hapus laboratorium?'
        }
        message={
          deleteConfirm
            ? deleteConfirm.step === 'final'
              ? `Konfirmasi terakhir: hapus ${deleteConfirm.item.name}, ${deleteConfirm.classCount} kelas, ${deleteConfirm.sessionCount} sesi, serta anggota kelas, presensi, dan permintaan izin terkait? Akun Firebase pengguna tidak akan dihapus.`
              : `Penghapusan ${deleteConfirm.item.name} juga akan menghapus ${deleteConfirm.classCount} kelas dan ${deleteConfirm.sessionCount} sesi yang terkait, beserta anggota kelas, presensi, dan permintaan izin. Akun Firebase pengguna tetap dipertahankan. Tindakan ini permanen.`
            : ''
        }
        loading={busy}
        onCancel={() => setDeleteConfirm(null)}
        onConfirm={() => void confirmDelete()}
      />

      <Modal
        visible={classModal}
        transparent
        animationType="fade"
        onRequestClose={() => setClassModal(false)}>
        <SafeAreaView style={styles.modalBackdrop} edges={['top', 'bottom', 'left', 'right']}>
          <KeyboardAvoidingView
            style={styles.modalKeyboard}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={styles.modalCard} accessibilityViewIsModal>
              <Text style={styles.sectionTitle}>Tambah Kelas</Text>
              <Field
                label="Nama Kelas"
                value={className}
                onChangeText={setClassName}
                placeholder="Contoh: PPK A1"
              />
              <Field
                label="Mata Kuliah"
                value={courseName}
                onChangeText={setCourseName}
                placeholder="Contoh: Pengembangan Platform Khusus"
              />
              <Text style={styles.label}>Laboratorium / Tempat</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontal}>
                {labs.map((lab) => (
                  <Chip
                    key={lab.id}
                    label={lab.name}
                    active={lab.id === classLabId}
                    onPress={() => handleSelectClassLab(lab)}
                  />
                ))}
              </ScrollView>
              <Field
                label="Batas toleransi keterlambatan (menit)"
                value={grace}
                onChangeText={setGrace}
                keyboardType="number-pad"
                placeholder="15"
              />
              <Field
                label="Nominal denda keterlambatan (Rp)"
                value={classFineAmount}
                onChangeText={setClassFineAmount}
                keyboardType="number-pad"
                placeholder="10000"
              />
              <View style={styles.inline}>
                <AppButton
                  title="Batal"
                  variant="secondary"
                  onPress={() => setClassModal(false)}
                  style={{ flex: 1 }}
                />
                <AppButton
                  title={busy ? 'Menyimpan...' : 'Simpan Kelas'}
                  disabled={busy}
                  onPress={() => void saveClass()}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </KeyboardAvoidingView>
          {classModal ? <FeedbackToastLayer safeAreaTop={false} /> : null}
        </SafeAreaView>
      </Modal>

      {/* Staging Review Modal: Bulk Insert Kelas */}
      <Modal
        visible={reviewVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setReviewVisible(false)}>
        <SafeAreaView
          style={[styles.modalBackdrop, styles.reviewBackdrop]}
          edges={['top', 'bottom', 'left', 'right']}>
          <KeyboardAvoidingView
            style={[styles.modalKeyboard, styles.reviewKeyboard]}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={styles.reviewModal}>
              <View style={styles.row}>
                <Text style={styles.sectionTitle}>Tinjau {rows.length} kelas</Text>
                <Pressable onPress={() => setReviewVisible(false)} accessibilityRole="button">
                  <AppIcon name="close" color={AppColors.text} />
                </Pressable>
              </View>
              <Text style={styles.muted}>
                Setiap baris berisi nama, mata kuliah, laboratorium, dan batas toleransi yang dapat
                diubah sebelum diterima.
              </Text>
              <ScrollView style={styles.reviewRows} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {rows.map((row) => (
                  <View key={row.id} style={styles.reviewRow}>
                    <Pressable
                      onPress={() =>
                        setRows((old) =>
                          old.map((item) =>
                            item.id === row.id
                              ? { ...item, accepted: !item.accepted, error: undefined }
                              : item,
                          ),
                        )
                      }
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: row.accepted }}>
                      <AppIcon
                        name={row.accepted ? 'check' : 'close'}
                        color={row.accepted ? AppColors.success : AppColors.danger}
                      />
                    </Pressable>
                    <View style={{ flex: 1, gap: Spacing.two }}>
                      {['Nama', 'Mata Kuliah', 'Laboratorium / Tempat', 'Batas toleransi (menit)'].map(
                        (label, index) => (
                          <Field
                            key={label}
                            label={label}
                            value={row.values[index] ?? ''}
                            onChangeText={(value) =>
                              setRows((old) =>
                                old.map((item) =>
                                  item.id === row.id
                                    ? {
                                        ...item,
                                        values: item.values.map((cell, cellIndex) =>
                                          cellIndex === index ? value : cell,
                                        ),
                                        error: undefined,
                                      }
                                    : item,
                                ),
                              )
                            }
                            placeholder={
                              ['Nama kelas', 'Nama mata kuliah', 'Nama lab yang sudah terdaftar', '15'][
                                index
                              ]
                            }
                            keyboardType={index === 3 ? 'number-pad' : 'default'}
                          />
                        ),
                      )}
                      <Text style={[styles.muted, row.error ? styles.errorText : null]}>
                        {row.error ?? (row.accepted ? 'Akan diimpor' : 'Baris ditolak')}
                      </Text>
                    </View>
                  </View>
                ))}
              </ScrollView>
              <AppButton
                title={
                  busy
                    ? 'Menyimpan...'
                    : `Terima ${rows.filter((row) => row.accepted).length} baris terpilih`
                }
                disabled={busy}
                onPress={() => void saveClassImport()}
              />
            </View>
          </KeyboardAvoidingView>
          {reviewVisible ? <FeedbackToastLayer safeAreaTop={false} /> : null}
        </SafeAreaView>
      </Modal>

      {/* Staging Review Modal: Bulk Insert Laboratorium */}
      <Modal
        visible={labReviewVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setLabReviewVisible(false)}>
        <SafeAreaView
          style={[styles.modalBackdrop, styles.reviewBackdrop]}
          edges={['top', 'bottom', 'left', 'right']}>
          <KeyboardAvoidingView
            style={[styles.modalKeyboard, styles.reviewKeyboard]}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={styles.reviewModal}>
              <View style={styles.row}>
                <Text style={styles.sectionTitle}>Tinjau {labRows.length} laboratorium</Text>
                <Pressable onPress={() => setLabReviewVisible(false)} accessibilityRole="button">
                  <AppIcon name="close" color={AppColors.text} />
                </Pressable>
              </View>
              <Text style={styles.muted}>
                Tinjau, terima/tolak, atau lengkapi data laboratorium per baris sebelum disimpan ke
                Firestore.
              </Text>
              <ScrollView style={styles.reviewRows} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {labRows.map((row) => (
                  <View key={row.id} style={styles.reviewRow}>
                    <Pressable
                      onPress={() =>
                        setLabRows((old) =>
                          old.map((item) =>
                            item.id === row.id
                              ? { ...item, accepted: !item.accepted, error: undefined }
                              : item,
                          ),
                        )
                      }
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: row.accepted }}>
                      <AppIcon
                        name={row.accepted ? 'check' : 'close'}
                        color={row.accepted ? AppColors.success : AppColors.danger}
                      />
                    </Pressable>
                    <View style={{ flex: 1, gap: Spacing.two }}>
                      {LAB_REVIEW_FIELDS.map((field, index) => (
                        <Field
                          key={field.label}
                          label={field.label}
                          value={row.values[index] ?? ''}
                          onChangeText={(value) =>
                            setLabRows((old) =>
                              old.map((item) =>
                                item.id === row.id
                                  ? {
                                      ...item,
                                      values: item.values.map((cell, cellIndex) =>
                                        cellIndex === index ? value : cell,
                                      ),
                                      error: undefined,
                                    }
                                  : item,
                              ),
                            )
                          }
                          placeholder={field.placeholder}
                          keyboardType={field.keyboardType}
                        />
                      ))}
                      <Text style={[styles.muted, row.error ? styles.errorText : null]}>
                        {row.error ?? (row.accepted ? 'Akan diimpor' : 'Baris ditolak')}
                      </Text>
                    </View>
                  </View>
                ))}
              </ScrollView>
              <AppButton
                title={
                  busy
                    ? 'Menyimpan...'
                    : `Terima ${labRows.filter((row) => row.accepted).length} lab terpilih`
                }
                disabled={busy}
                onPress={() => void saveLabImport()}
              />
            </View>
          </KeyboardAvoidingView>
          {labReviewVisible ? <FeedbackToastLayer safeAreaTop={false} /> : null}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'number-pad' | 'numbers-and-punctuation';
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={AppColors.textMuted}
        keyboardType={keyboardType}
        style={styles.input}
      />
    </View>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: 'school' | 'person' | 'schedule' | 'location_on';
  label: string;
  value: number;
}) {
  return (
    <View style={styles.stat}>
      <AppIcon name={icon} size={17} color={AppColors.textOnPrimary} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function FinanceStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.financeStat}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={[styles.financeStatValue, { color }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function TabButton({
  title,
  icon,
  active,
  onPress,
}: {
  title: string;
  icon: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={[styles.tab, active && styles.tabActive]}>
      <AppIcon name={icon as any} size={17} color={active ? AppColors.primary : AppColors.textMuted} />
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{title}</Text>
    </Pressable>
  );
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background },
  listContent: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: Spacing.three, paddingBottom: Spacing.six },
  header: { gap: Spacing.three, marginBottom: Spacing.three },
  profileCard: { backgroundColor: AppColors.primary, experimental_backgroundImage: HeroGradient, borderRadius: Radius.xl, padding: Spacing.four, gap: Spacing.four },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  avatar: { width: 52, height: 52, borderRadius: Radius.pill, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: AppColors.textOnPrimary, fontSize: 18, fontWeight: '800' },
  greeting: { color: 'rgba(255,255,255,.8)', fontSize: 12 },
  name: { color: AppColors.textOnPrimary, fontSize: 19, fontWeight: '800' },
  meta: { color: 'rgba(255,255,255,.85)', fontSize: 12 },
  logout: { position: 'relative', overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 9, borderRadius: Radius.pill },
  logoutGradient: { ...StyleSheet.absoluteFill, experimental_backgroundImage: `linear-gradient(135deg, ${AppColors.dangerGradientStart} 0%, ${AppColors.dangerGradientEnd} 100%)` },
  logoutText: { color: AppColors.textOnPrimary, fontWeight: '700' },
  statsRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, minHeight: 72, backgroundColor: 'rgba(255,255,255,.16)', borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', gap: 2 },
  statValue: { color: AppColors.textOnPrimary, fontSize: 18, fontWeight: '800' },
  statLabel: { color: AppColors.textOnPrimary, fontSize: 10 },
  tabBar: { flexDirection: 'row', backgroundColor: AppColors.surface, padding: 4, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, gap: 2 },
  tab: { flex: 1, minHeight: 48, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabActive: { backgroundColor: AppColors.primarySoft },
  tabText: { fontSize: 10, fontWeight: '700', color: AppColors.textMuted },
  tabTextActive: { color: AppColors.primaryDark },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionTitle: { color: AppColors.text, fontSize: 18, fontWeight: '800' },
  muted: { color: AppColors.textMuted, fontSize: 12, lineHeight: 18 },
  label: { color: AppColors.text, fontSize: 13, fontWeight: '700' },
  card: { backgroundColor: AppColors.surface, borderWidth: 1, borderColor: AppColors.border, borderRadius: Radius.lg, padding: Spacing.three, gap: 8, ...CardShadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  classCardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: Spacing.two },
  itemTitle: { color: AppColors.text, fontSize: 15, fontWeight: '800' },
  activityStatus: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill },
  activityStatusDot: { width: 7, height: 7, borderRadius: Radius.pill },
  activityStatusText: { fontSize: 12, fontWeight: '700' },
  periodCountsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  periodPill: { fontSize: 11, fontWeight: '700', color: AppColors.primaryDark, backgroundColor: AppColors.primarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.pill },
  financeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  financeStat: { flexGrow: 1, flexBasis: 100, backgroundColor: AppColors.background, borderRadius: Radius.md, padding: Spacing.two + 2, gap: 2 },
  financeStatValue: { fontSize: 14, fontWeight: '800' },
  financeList: { borderTopWidth: 1, borderTopColor: AppColors.border, paddingTop: Spacing.two, gap: Spacing.two },
  financeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  financeTitle: { color: AppColors.text, fontSize: 13, fontWeight: '700' },
  financeRight: { alignItems: 'flex-end', gap: 4 },
  financeAmount: { color: AppColors.text, fontSize: 13, fontWeight: '800' },
  financeBadge: { borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  financeBadgeText: { fontSize: 10, fontWeight: '700' },
  segment: { flexDirection: 'row', gap: 8 },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  chipActive: { backgroundColor: AppColors.primary, experimental_backgroundImage: HeroGradient, borderColor: AppColors.primary },
  chipText: { color: AppColors.text, fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: AppColors.textOnPrimary },
  horizontal: { gap: 8, paddingVertical: 2 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { minHeight: 46, paddingHorizontal: 12, borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.background, color: AppColors.text, fontSize: 13 },
  invalid: { borderColor: AppColors.danger },
  errorText: { color: AppColors.danger },
  addButton: { width: 44, height: 44, borderRadius: Radius.pill, backgroundColor: AppColors.primary, experimental_backgroundImage: HeroGradient, alignItems: 'center', justifyContent: 'center' },
  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.three, backgroundColor: AppColors.overlay },
  modalKeyboard: { width: '100%', maxWidth: 560, justifyContent: 'center', alignItems: 'center' },
  modalCard: { width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: AppColors.modalSurface, borderRadius: Radius.xl, padding: Spacing.four, gap: Spacing.three },
  reviewBackdrop: { justifyContent: 'flex-end', padding: 0 },
  reviewKeyboard: { flex: 1, justifyContent: 'flex-end' },
  reviewModal: { width: '100%', maxWidth: 760, maxHeight: '92%', alignSelf: 'center', backgroundColor: AppColors.modalSurface, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, padding: Spacing.four, paddingBottom: Spacing.four, gap: Spacing.three, marginTop: 'auto' },
  reviewRows: { maxHeight: '55%' },
  reviewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: AppColors.border },
});
