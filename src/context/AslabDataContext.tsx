import { collection, onSnapshot } from 'firebase/firestore';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import { useAuth } from '@/context/AuthContext';
import { getDb } from '@/services/firebase';
import {
  COLLECTIONS,
  toClassMembership,
  toPracticeClass,
  toPracticeSession,
} from '@/services/firestore-schema';
import { subscribeAllLabs } from '@/services/lab-service';
import type { ClassMembership, Lab, PracticeClass, PracticeSession } from '@/types';

export type AslabPeriod = 'all' | 'day' | 'week' | 'month';

export interface FineSummaryItem {
  id: string;
  studentName: string;
  studentIdentifier: string;
  classId?: string;
  className?: string;
  practicalName: string;
  sessionDate: string;
  amount: number;
  lateMinutes: number;
  status: string;
  createdAt: Date | null;
  paidAt: Date | null;
}

export interface PaymentSummaryItem {
  id: string;
  orderId: string;
  fineId: string;
  amount: number;
  status: string;
  paymentType: string | null;
  createdAt: Date | null;
  paidAt: Date | null;
}

export interface FinanceHistoryItem {
  key: string;
  title: string;
  subtitle: string;
  amount: number;
  status: 'success' | 'pending' | 'failed';
  timestamp: Date;
}

interface AslabDataContextValue {
  labs: Lab[];
  classes: PracticeClass[];
  sessions: PracticeSession[];
  members: ClassMembership[];
  fines: FineSummaryItem[];
  payments: PaymentSummaryItem[];
  loading: boolean;
  error: string | null;
  financeItems: FinanceHistoryItem[];
  studentsCount: number;
}

const AslabDataContext = createContext<AslabDataContextValue | null>(null);

export function aslabDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

export function matchesAslabPeriod(date: string, period: AslabPeriod): boolean {
  if (period === 'all') return true;
  const now = new Date();
  const target = new Date(`${date}T00:00:00`);
  if (period === 'day') return date === aslabDateKey(now);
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

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Provider data real-time untuk seluruh layar role Aslab. */
export function AslabDataProvider({ children }: PropsWithChildren) {
  const { profile } = useAuth();
  const isAslab = profile?.role === 'aslab';
  const [labs, setLabs] = useState<Lab[]>([]);
  const [classes, setClasses] = useState<PracticeClass[]>([]);
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [members, setMembers] = useState<ClassMembership[]>([]);
  const [fines, setFines] = useState<FineSummaryItem[]>([]);
  const [payments, setPayments] = useState<PaymentSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAslab) {
      return undefined;
    }

    let loaded = 0;
    const done = () => {
      loaded += 1;
      if (loaded >= 6) {
        setLoading(false);
        setError(null);
      }
    };
    const fail = (reason: unknown) => {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Data gagal dimuat. Periksa koneksi dan izin akun.',
      );
      setLoading(false);
    };

    const unsubs = [
      subscribeAllLabs((value) => {
        setLabs(value);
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
                classId: typeof d.classId === 'string' ? d.classId : undefined,
                className: typeof d.className === 'string' ? d.className : undefined,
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
  }, [isAslab]);

  const studentsCount = useMemo(
    () => new Set(members.map((item) => item.studentId)).size,
    [members],
  );

  const financeItems = useMemo<FinanceHistoryItem[]>(() => {
    const fineById = new Map(fines.map((item) => [item.id, item]));
    const classById = new Map(classes.map((item) => [item.id, item.name]));
    const classByStudentIdentifier = new Map(
      members.map((item) => [item.studentIdentifier, item.className]),
    );
    const resolveFineClassName = (fine: FineSummaryItem) =>
      fine.className ||
      (fine.classId ? classById.get(fine.classId) : undefined) ||
      classByStudentIdentifier.get(fine.studentIdentifier) ||
      fine.practicalName;

    const items: FinanceHistoryItem[] = [];
    const paymentFineIds = new Set<string>();

    for (const payment of payments) {
      if (payment.status === 'failed') continue;
      paymentFineIds.add(payment.fineId);
      const fine = fineById.get(payment.fineId);
      const status: FinanceHistoryItem['status'] =
        payment.status === 'success' ? 'success' : 'pending';
      const timestamp = payment.paidAt ?? payment.createdAt;
      if (!timestamp) continue;
      items.push({
        key: `tx-${payment.id}`,
        title: fine
          ? `${fine.studentName} (${resolveFineClassName(fine)})`
          : `Order ${payment.orderId}`,
        subtitle: fine
          ? `Order ${payment.orderId}${payment.paymentType ? ` (${payment.paymentType})` : ''}`
          : payment.paymentType ?? 'Transaksi Midtrans',
        amount: payment.amount,
        status,
        timestamp,
      });
    }

    for (const fine of fines) {
      if (fine.status !== 'pending' || paymentFineIds.has(fine.id) || !fine.createdAt) continue;
      items.push({
        key: `fine-${fine.id}`,
        title: `${fine.studentName} (${resolveFineClassName(fine)})`,
        subtitle: `Terlambat ${fine.lateMinutes} menit`,
        amount: fine.amount,
        status: 'pending',
        timestamp: fine.createdAt,
      });
    }

    return items.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }, [classes, fines, members, payments]);

  const value = useMemo<AslabDataContextValue>(
    () =>
      isAslab
        ? {
            labs,
            classes,
            sessions,
            members,
            fines,
            payments,
            loading,
            error,
            financeItems,
            studentsCount,
          }
        : {
            labs: [],
            classes: [],
            sessions: [],
            members: [],
            fines: [],
            payments: [],
            loading: false,
            error: null,
            financeItems: [],
            studentsCount: 0,
          },
    [
      isAslab,
      labs,
      classes,
      sessions,
      members,
      fines,
      payments,
      loading,
      error,
      financeItems,
      studentsCount,
    ],
  );

  return <AslabDataContext.Provider value={value}>{children}</AslabDataContext.Provider>;
}

export function useAslabData(): AslabDataContextValue {
  const ctx = useContext(AslabDataContext);
  if (!ctx) throw new Error('useAslabData harus digunakan di dalam AslabDataProvider.');
  return ctx;
}
