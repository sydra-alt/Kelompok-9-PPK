import * as DocumentPicker from 'expo-document-picker';
import { collection, doc, onSnapshot, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { LabFormModal } from '@/components/LabFormModal';
import { LoadingState } from '@/components/LoadingState';
import { SessionCard } from '@/components/SessionCard';
import { AppColors, CardShadow, HeroGradient, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { getDb } from '@/services/firebase';
import { COLLECTIONS, toClassMembership, toPracticeClass, toPracticeSession } from '@/services/firestore-schema';
import { createLab, deleteLab, subscribeAllLabs, updateLab, type LabInput } from '@/services/lab-service';
import type { ClassMembership, Lab, PracticeClass, PracticeSession } from '@/types';
import { formatDate, formatTimeRange, getInitials } from '@/utils/format';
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
const MAX_IMPORT_ROWS = 450;
const periods: { key: Period; label: string }[] = [{ key: 'day', label: 'Hari' }, { key: 'week', label: 'Minggu' }, { key: 'month', label: 'Bulan' }];
const classTemplate = [
  'Nama,Mata Kuliah,Laboratorium/Tempat,Batas toleransi keterlambatan',
  'PPK A1,Pengembangan Platform Khusus,Lab Komputer,15',
  'PPK A2,Pengembangan Platform Khusus,Lab Komputer,15',
].join('\n');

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

function getClassImportRows(text: string): string[][] {
  const records = parseCsv(text);
  if (records.length < 2) throw new Error('CSV tidak memiliki baris data.');

  const headers = records[0].map((header, index) =>
    (index === 0 ? header.replace(/^\uFEFF/, '') : header).trim().toLowerCase(),
  );
  const headerAliases: [string, string[]][] = [
    ['Nama', ['nama', 'name']],
    ['Mata Kuliah', ['mata kuliah', 'practicalname']],
    ['Laboratorium/Tempat', ['laboratorium/tempat', 'laboratorium', 'tempat', 'labname']],
    ['Batas toleransi keterlambatan', ['batas toleransi keterlambatan', 'batas toleransi', 'graceperiodminutes']],
  ];
  if (headers.length !== 4 || new Set(headers).size !== headers.length) {
    throw new Error('Template kelas harus memiliki tepat 4 kolom: Nama, Mata Kuliah, Laboratorium/Tempat, Batas toleransi keterlambatan.');
  }
  const columnIndexes = headerAliases.map(([, aliases]) => headers.findIndex((h) => aliases.includes(h)));
  const missingEntry = headerAliases.find((_, index) => columnIndexes[index] < 0);
  if (missingEntry) {
    throw new Error(`Kolom "${missingEntry[0]}" tidak ditemukan pada template kelas.`);
  }
  if (records.slice(1).some((record) => record.length > headers.length)) {
    throw new Error('Setiap baris kelas harus memiliki maksimal empat kolom.');
  }
  return records.slice(1).map((record) => columnIndexes.map((index) => record[index]?.trim() ?? ''));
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

const CLASS_ACTIVITY_META: Record<ClassActivityStatus, { label: string; color: string; background: string }> = {
  ongoing: { label: 'Sedang berlangsung', color: AppColors.success, background: AppColors.successSoft },
  upcoming: { label: 'Akan datang', color: AppColors.info, background: AppColors.infoSoft },
  finished: { label: 'Selesai', color: AppColors.textMuted, background: AppColors.background },
  none: { label: 'Belum ada sesi', color: AppColors.textMuted, background: AppColors.background },
};

function dateKey(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function matchesPeriod(date: string, period: Period) {
  const now = new Date(); const target = new Date(`${date}T00:00:00`);
  if (period === 'day') return date === dateKey(now);
  if (period === 'month') return target.getMonth() === now.getMonth() && target.getFullYear() === now.getFullYear();
  const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7)); monday.setHours(0, 0, 0, 0);
  const nextMonday = new Date(monday); nextMonday.setDate(monday.getDate() + 7);
  return target >= monday && target < nextMonday;
}
function rupiah(amount: number) { return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount); }

export default function AslabHomeScreen() {
  const { profile, logout } = useAuth();
  const [tab, setTab] = useState<Tab>('overview');
  const [period, setPeriod] = useState<Period>('week');
  const [labs, setLabs] = useState<Lab[]>([]);
  const [classes, setClasses] = useState<PracticeClass[]>([]);
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [members, setMembers] = useState<ClassMembership[]>([]);
  const [fines, setFines] = useState<{ id: string; amount: number; status: string; createdAt: Date | null }[]>([]);
  const [payments, setPayments] = useState<{ id: string; amount: number; status: string; createdAt: Date | null }[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null); const [feedback, setFeedback] = useState<FeedbackState>(null); const [busy, setBusy] = useState(false);
  const [labModal, setLabModal] = useState(false); const [editingLab, setEditingLab] = useState<Lab | null>(null);
  const [classModal, setClassModal] = useState(false);
  const [className, setClassName] = useState(''); const [courseName, setCourseName] = useState(''); const [classLabId, setClassLabId] = useState(''); const [grace, setGrace] = useState('15');
  const [rows, setRows] = useState<ReviewRow[]>([]); const [reviewVisible, setReviewVisible] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState>(null);
  const [statusClock, setStatusClock] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setStatusClock(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!profile || profile.role !== 'aslab') return undefined;
    let loaded = 0; const done = () => { loaded += 1; if (loaded >= 6) setLoading(false); };
    const fail = (reason: unknown) => { setError(reason instanceof Error ? reason.message : 'Data gagal dimuat. Periksa koneksi dan Rules Firestore.'); setLoading(false); };
    const unsubs = [
      subscribeAllLabs((value) => { setLabs(value); setClassLabId((old) => old || value[0]?.id || ''); done(); }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.classes), (snap) => { setClasses(snap.docs.map(toPracticeClass)); done(); }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.sessions), (snap) => { setSessions(snap.docs.map(toPracticeSession)); done(); }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.classMembers), (snap) => { setMembers(snap.docs.map(toClassMembership)); done(); }, fail),
      onSnapshot(collection(getDb(), 'fines'), (snap) => { setFines(snap.docs.map((item) => { const d = item.data(); return { id: item.id, amount: Number(d.amount) || 0, status: String(d.status ?? 'pending'), createdAt: d.createdAt?.toDate?.() ?? null }; })); done(); }, fail),
      onSnapshot(collection(getDb(), 'paymentTransactions'), (snap) => { setPayments(snap.docs.map((item) => { const d = item.data(); return { id: item.id, amount: Number(d.amount) || 0, status: String(d.status ?? 'pending'), createdAt: d.createdAt?.toDate?.() ?? null }; })); done(); }, fail),
    ];
    return () => unsubs.forEach((unsubscribe) => unsubscribe());
  }, [profile]);

  const selectedLab = labs.find((item) => item.id === classLabId);
  const filteredSessions = useMemo(() => sessions.filter((item) => matchesPeriod(item.date, period)).sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`)), [sessions, period]);
  const recentLabActivities = useMemo(
    () => labs
      .map((lab) => {
        const labSessions = sessions.filter((session) => session.labId === lab.id);
        const activeSession = labSessions.find((session) => session.status === 'open');
        const latestActivity = labSessions
          .slice()
          .sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`))[0];
        const sortStamp = activeSession
          ? `1_${activeSession.date}T${activeSession.startTime}`
          : latestActivity
            ? `0_${latestActivity.date}T${latestActivity.startTime}`
            : '';
        return { lab, latestActivity, sortStamp };
      })
      .sort((a, b) => b.sortStamp.localeCompare(a.sortStamp)),
    [labs, sessions],
  );
  const studentsCount = new Set(members.map((item) => item.studentId)).size;
  const currentPayments = payments.filter((item) => item.createdAt && matchesPeriod(dateKey(item.createdAt), period));
  const currentFines = fines.filter((item) => item.createdAt && matchesPeriod(dateKey(item.createdAt), period));
  const paid = currentPayments.filter((item) => item.status === 'success').reduce((total, item) => total + item.amount, 0);
  const unpaid = currentFines.filter((item) => item.status === 'pending').reduce((total, item) => total + item.amount, 0);
  if (!profile || profile.role !== 'aslab') return <EmptyState icon="lock" title="Akses Aslab diperlukan" message="Masuk dengan akun yang memiliki role Aslab." />;
  if (loading) return <LoadingState title="Memuat dashboard Aslab..." message="Mengambil kelas, laboratorium, jadwal, dan distribusi." />;

  const openClassForm = () => { setClassName(''); setCourseName(''); setClassLabId(labs[0]?.id ?? ''); setGrace('15'); setClassModal(true); };
  const saveClass = async () => {
    if (!className.trim() || !courseName.trim() || !selectedLab) {
      setFeedback({ type: 'warning', title: 'Data belum lengkap', message: 'Isi nama kelas, mata kuliah, dan pilih laboratorium.' });
      return;
    }
    if (classes.some((item) =>
      item.name.trim().toLowerCase() === className.trim().toLowerCase() &&
      item.practicalName.trim().toLowerCase() === courseName.trim().toLowerCase(),
    )) {
      setFeedback({ type: 'warning', title: 'Kelas duplikat', message: 'Nama kelas tersebut sudah digunakan pada mata kuliah yang sama.' });
      return;
    }
    const graceValue = Number(grace);
    if (!Number.isInteger(graceValue) || graceValue < 0 || graceValue > 1440) {
      setFeedback({ type: 'warning', title: 'Nilai tidak valid', message: 'Batas toleransi harus bilangan bulat 0–1440 menit.' });
      return;
    }
    setBusy(true);
    try {
      const payload = { name: className.trim(), practicalName: courseName.trim(), labId: selectedLab.id, labName: selectedLab.name, gracePeriodMinutes: graceValue, updatedAt: serverTimestamp() };
      await setDoc(doc(collection(getDb(), COLLECTIONS.classes)), { ...payload, assistantIds: [], createdAt: serverTimestamp() });
      setClassModal(false);
      setFeedback({ type: 'success', title: 'Berhasil', message: 'Kelas berhasil ditambahkan.' });
    } catch (reason) {
      setFeedback({ type: 'error', title: 'Gagal menyimpan kelas', message: reason instanceof Error ? reason.message : 'Gagal menyimpan kelas.' });
    } finally { setBusy(false); }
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
        message: `Laboratorium ${deleteConfirm.item.name}, ${deleteConfirm.classCount} kelas, dan ${deleteConfirm.sessionCount} sesi beserta data operasionalnya dihapus. Akun Firebase pengguna tetap dipertahankan.`,
      });
      setDeleteConfirm(null);
    } catch (reason) {
      setFeedback({ type: 'error', title: 'Gagal menghapus', message: reason instanceof Error ? reason.message : 'Gagal menghapus data.' });
    } finally {
      setBusy(false);
    }
  };
  const downloadTemplate = async () => {
    const filename = 'template-classes.csv';
    if (Platform.OS === 'web') {
      const blob = new Blob([classTemplate], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }

    const [{ File, Paths }, Sharing] = await Promise.all([
      import('expo-file-system'),
      import('expo-sharing'),
    ]);
    const file = new File(Paths.cache, filename);
    if (file.exists) file.delete();
    file.create();
    await file.write(classTemplate);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Template kelas' });
      setFeedback({ type: 'info', title: 'Template siap', message: 'Template CSV kelas berhasil disiapkan untuk dibagikan.' });
    } else {
      setFeedback({ type: 'warning', title: 'Tidak tersedia', message: 'Berbagi file tidak tersedia di perangkat ini.' });
    }
  };
  const safelyDownloadTemplate = () => {
    void downloadTemplate().catch((reason) =>
      setFeedback({ type: 'error', title: 'Gagal menyiapkan template', message: reason instanceof Error ? reason.message : 'Gagal menyiapkan template CSV.' }),
    );
  };
  const importFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain'], copyToCacheDirectory: true });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) throw new Error('Berkas CSV tidak dapat dibaca.');
    let csvText: string;
    if (Platform.OS === 'web') {
      if (!asset.file) throw new Error('Browser tidak menyediakan isi file CSV yang dipilih.');
      csvText = await asset.file.text();
    } else {
      const { File } = await import('expo-file-system');
      csvText = new File(asset.uri).textSync();
    }
    const parsed = getClassImportRows(csvText);
    if (parsed.length > MAX_IMPORT_ROWS) {
      throw new Error(`Impor dibatasi maksimal ${MAX_IMPORT_ROWS} baris per berkas.`);
    }
    const next: ReviewRow[] = parsed.map((values, index) => ({
      id: String(index),
      values,
      accepted: true,
    }));
    setRows(next); setReviewVisible(true);
  };
  const saveImport = async () => {
    const accepted = rows.filter((row) => row.accepted);
    if (!accepted.length) {
      setFeedback({ type: 'warning', title: 'Belum ada pilihan', message: 'Pilih minimal satu baris untuk diproses.' });
      return;
    }
    const seen = new Set<string>();
    const invalid = accepted.map((row) => {
      const [name, practicalName, labName, graceValue] = row.values.map((value) => value.trim());
      const lab = labs.find((item) => item.name.toLowerCase() === labName.toLowerCase());
      const classKey = `${name.toLowerCase()}|${practicalName.toLowerCase()}`;
      const duplicate = !name || !practicalName || seen.has(classKey);
      seen.add(classKey);
      if (duplicate) return !name || !practicalName ? 'Nama dan mata kuliah wajib diisi.' : 'Kelas duplikat di dalam berkas.';
      if (!lab) return `Laboratorium "${labName || '(kosong)'}" tidak ditemukan.`;
      if (!Number.isInteger(Number(graceValue)) || Number(graceValue) < 0 || Number(graceValue) > 1440) {
        return 'Batas toleransi harus bilangan bulat 0–1440 menit.';
      }
      if (classes.some((item) =>
        item.name.trim().toLowerCase() === name.toLowerCase() &&
        item.practicalName.trim().toLowerCase() === practicalName.toLowerCase(),
      )) return 'Nama kelas ini sudah terdaftar pada mata kuliah tersebut.';
      return undefined;
    });
    if (invalid.some(Boolean)) {
      setRows((current) => {
        let acceptedIndex = 0;
        return current.map((row) => {
          if (!row.accepted) return row;
          const error = invalid[acceptedIndex++];
          return { ...row, error };
        });
      });
      setFeedback({ type: 'warning', title: 'Perlu diperbaiki', message: 'Perbaiki baris bertanda merah atau tolak baris yang tidak ingin diimpor.' });
      return;
    }
    setBusy(true);
    try {
      const batch = writeBatch(getDb()); const now = serverTimestamp();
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
          assistantIds: [],
          createdAt: now,
          updatedAt: now,
        });
      });
      await batch.commit();
      setRows([]);
      setReviewVisible(false);
      setFeedback({ type: 'success', title: 'Impor berhasil', message: `${accepted.length} kelas berhasil disimpan.` });
    } catch (reason) {
      setFeedback({ type: 'error', title: 'Impor gagal', message: reason instanceof Error ? reason.message : 'Impor gagal disimpan.' });
    } finally { setBusy(false); }
  };
  const listData: AslabListItem[] = tab === 'overview'
    ? filteredSessions
    : tab === 'classes'
      ? classes
      : labs;

  return <View style={styles.root}><FlatList<AslabListItem>
    data={listData}
    keyExtractor={(item) => item.id}
    contentContainerStyle={styles.listContent} ItemSeparatorComponent={() => <View style={{ height: Spacing.two }} />}
    ListHeaderComponent={<View style={styles.header}>
      <ConnectionBanner isOffline={false} error={error} onRetry={() => setError(null)} />
      {feedback ? <FeedbackBanner type={feedback.type} title={feedback.title} message={feedback.message} onClose={() => setFeedback(null)} /> : null}
      <View style={styles.profileCard}><View style={styles.profileRow}><View style={styles.avatar}><Text style={styles.avatarText}>{getInitials(profile.name)}</Text></View><View style={{ flex: 1 }}><Text style={styles.greeting}>Halo, Aslab</Text><Text style={styles.name}>{profile.name}</Text><Text style={styles.meta}>{profile.identifier} · Pengelola kelas dan laboratorium</Text></View><Pressable onPress={() => void logout()} style={styles.logout}><Text style={styles.logoutText}>Keluar</Text></Pressable></View><View style={styles.statsRow}><Stat icon="school" label="Kelas" value={classes.length} /><Stat icon="person" label="Praktikan" value={studentsCount} /><Stat icon="schedule" label="Sesi dibuka" value={sessions.filter((x) => x.status === 'open').length} /></View></View>
      <AppButton title="Peta Laboratorium Interaktif" icon="map" variant="secondary" onPress={navigateTo.labsMap} />
      <View style={styles.tabBar}>{([['overview', 'Ringkasan', 'home'], ['classes', 'Kelas', 'school'], ['labs', 'Laboratorium', 'location_on']] as const).map(([key, label, icon]) => <TabButton key={key} title={label} icon={icon} active={tab === key} onPress={() => setTab(key)} />)}</View>
      {tab === 'overview' ? <><View style={styles.sectionHead}><View><Text style={styles.sectionTitle}>Kegiatan Laboratorium</Text><Text style={styles.muted}>Diurutkan dari jadwal terbaru</Text></View></View>{recentLabActivities.map(({ lab, latestActivity }) => { const now = sessions.find((s) => s.labId === lab.id && s.status === 'open'); const next = sessions.filter((s) => s.labId === lab.id && s.status === 'scheduled').sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))[0]; return <View key={lab.id} style={styles.card}><Text style={styles.itemTitle}>{lab.name} · {lab.building ?? 'Gedung belum diisi'}</Text><Text style={styles.muted}>{now ? `Berlangsung: ${now.className}, ${now.startTime}–${now.endTime}` : latestActivity ? `Terbaru: ${latestActivity.className}, ${formatDate(latestActivity.date)} · ${formatTimeRange(latestActivity.startTime, latestActivity.endTime)}` : next ? `Berikutnya: ${next.className}, ${formatDate(next.date)} · ${formatTimeRange(next.startTime, next.endTime)}` : 'Tidak ada sesi berlangsung atau berikutnya.'}</Text></View>; })}<View style={styles.segment}>{periods.map((p) => <Chip key={p.key} label={p.label} active={period === p.key} onPress={() => setPeriod(p.key)} />)}</View><View style={styles.card}><Text style={styles.itemTitle}>Ringkasan keuangan</Text><Text style={styles.muted}>Pembayaran berhasil: {rupiah(paid)}</Text><Text style={styles.muted}>Tagihan belum dibayar: {rupiah(unpaid)}</Text><Text style={styles.muted}>Transaksi pada periode: {currentPayments.length}</Text></View><Text style={styles.sectionTitle}>Jadwal ({filteredSessions.length})</Text></> : null}
      {tab === 'classes' ? <><View style={styles.sectionHead}><View style={{ flex: 1 }}><Text style={styles.sectionTitle}>Kelola Kelas</Text><Text style={styles.muted}>Satu mata kuliah dapat memiliki beberapa kelas.</Text></View><Pressable style={styles.addButton} onPress={() => openClassForm()}><AppIcon name="add" color={AppColors.textOnPrimary} /></Pressable></View><AppButton title="Unduh template kelas CSV" variant="secondary" onPress={safelyDownloadTemplate} /><AppButton title="Impor kelas dari CSV" onPress={() => void importFile().catch((e) => setFeedback({ type: 'error', title: 'Gagal membaca CSV', message: e instanceof Error ? e.message : String(e) }))} /><Text style={styles.sectionTitle}>Daftar Kelas ({classes.length})</Text></> : null}
      {tab === 'labs' ? <><View style={styles.sectionHead}><View style={{ flex: 1 }}><Text style={styles.sectionTitle}>Kelola Laboratorium</Text><Text style={styles.muted}>Data lokasi, gedung, koordinat, dan radius presensi.</Text></View><Pressable style={styles.addButton} onPress={() => { setEditingLab(null); setLabModal(true); }}><AppIcon name="add" color={AppColors.textOnPrimary} /></Pressable></View><Text style={styles.sectionTitle}>Daftar Lab ({labs.length})</Text></> : null}
    </View>}
    renderItem={({ item }) => {
      if (tab === 'overview' && isPracticeSession(item)) {
        return <View><Text style={styles.muted}>{item.className} · {item.labName ?? 'Lab'} · {item.status === 'open' ? 'Berlangsung' : item.status === 'closed' ? 'Selesai' : 'Akan datang'}</Text><SessionCard session={item} onPress={() => navigateTo.aslabSession(item.id)} /></View>;
      }
      if (tab === 'classes' && isPracticeClass(item)) {
        const lab = labs.find((candidate) => candidate.id === item.labId);
        const activity = CLASS_ACTIVITY_META[
          getClassActivityStatus(
            sessions.filter((session) => session.classId === item.id),
            new Date(statusClock),
          )
        ];
        return (
          <Pressable onPress={() => navigateTo.aslabClass(item.id)} accessibilityRole="button" style={styles.card}>
            <View style={styles.classCardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{item.name}</Text>
                <Text style={styles.muted}>{item.practicalName}</Text>
              </View>
              <View style={[styles.activityStatus, { backgroundColor: activity.background }]}>
                <View style={[styles.activityStatusDot, { backgroundColor: activity.color }]} />
                <Text style={[styles.activityStatusText, { color: activity.color }]}>
                  {activity.label}
                </Text>
              </View>
            </View>
            <Text style={styles.muted}>Tempat: {item.labName ?? lab?.name ?? 'Belum dipilih'} · Radius presensi: {lab?.radiusMeters ?? '—'} m</Text>
            <Text style={styles.muted}>Batas keterlambatan: {item.gracePeriodMinutes ?? 15} menit · Validasi lokasi diwajibkan</Text>
            <Text style={styles.muted}>Praktikan: {members.filter((member) => member.classId === item.id).length} · Asisten: {item.assistantIds.length}</Text>
          </Pressable>
        );
      }
      if (tab === 'labs' && isLab(item)) {
        return <View style={styles.card}><View style={styles.row}><View style={{ flex: 1 }}><Text style={styles.itemTitle}>{item.name}</Text><Text style={styles.muted}>{item.building ?? 'Gedung belum diisi'}</Text></View><Pressable onPress={() => { setEditingLab(item); setLabModal(true); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Ubah lab ${item.name}`}><AppIcon name="edit" color={AppColors.primary} /></Pressable><Pressable onPress={() => requestDeleteLab(item)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Hapus lab ${item.name}`}><AppIcon name="delete" color={AppColors.danger} /></Pressable></View><Text style={styles.muted}>Koordinat {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)} · Radius {item.radiusMeters} m</Text></View>;
      }
      return null;
    }}
    ListEmptyComponent={<EmptyState icon={tab === 'overview' ? 'schedule' : tab === 'labs' ? 'location_on' : 'school'} title={tab === 'overview' ? 'Belum ada jadwal' : tab === 'labs' ? 'Belum ada laboratorium' : 'Belum ada kelas'} message="Tambahkan data atau periksa koleksi terkait di Firestore." />}
  />
  <LabFormModal visible={labModal} initialData={editingLab} onClose={() => { setLabModal(false); setEditingLab(null); }} onSubmit={async (input: LabInput) => { if (editingLab) await updateLab(editingLab.id, input); else await createLab(input); setFeedback({ type: 'success', title: 'Berhasil', message: editingLab ? 'Laboratorium diperbarui.' : 'Laboratorium ditambahkan.' }); }} />
  <ConfirmDeleteModal
    visible={Boolean(deleteConfirm)}
    title={deleteConfirm?.step === 'final' ? 'Konfirmasi penghapusan permanen' : 'Hapus laboratorium?'}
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
  <Modal visible={classModal} transparent animationType="fade" onRequestClose={() => setClassModal(false)}>
    <SafeAreaView style={styles.modalBackdrop} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.modalKeyboard} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalCard} accessibilityViewIsModal>
          <Text style={styles.sectionTitle}>Tambah Kelas</Text>
          <Field label="Nama Kelas" value={className} onChangeText={setClassName} placeholder="Contoh: PPK A1" />
          <Field label="Mata Kuliah" value={courseName} onChangeText={setCourseName} placeholder="Contoh: Pengembangan Platform Khusus" />
          <Text style={styles.label}>Laboratorium / Tempat</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontal}>{labs.map((lab) => <Chip key={lab.id} label={lab.name} active={lab.id === classLabId} onPress={() => setClassLabId(lab.id)} />)}</ScrollView>
          <Field label="Batas toleransi keterlambatan (menit)" value={grace} onChangeText={setGrace} keyboardType="numeric" placeholder="15" />
          <View style={styles.inline}>
            <AppButton title="Batal" variant="secondary" onPress={() => setClassModal(false)} style={{ flex: 1 }} />
            <AppButton title={busy ? 'Menyimpan...' : 'Simpan Kelas'} disabled={busy} onPress={() => void saveClass()} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>
  <Modal visible={reviewVisible} transparent animationType="slide" onRequestClose={() => setReviewVisible(false)}>
    <SafeAreaView style={[styles.modalBackdrop, styles.reviewBackdrop]} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={[styles.modalKeyboard, styles.reviewKeyboard]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.reviewModal}>
          <View style={styles.row}>
            <Text style={styles.sectionTitle}>Tinjau {rows.length} kelas</Text>
            <Pressable onPress={() => setReviewVisible(false)} accessibilityRole="button"><AppIcon name="close" color={AppColors.text} /></Pressable>
          </View>
          <Text style={styles.muted}>Setiap baris berisi nama, mata kuliah, laboratorium, dan batas toleransi yang dapat diubah sebelum diterima.</Text>
          <ScrollView style={styles.reviewRows} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {rows.map((row) => (
              <View key={row.id} style={styles.reviewRow}>
                <Pressable onPress={() => setRows((old) => old.map((item) => item.id === row.id ? { ...item, accepted: !item.accepted, error: undefined } : item))} accessibilityRole="checkbox" accessibilityState={{ checked: row.accepted }}>
                  <AppIcon name={row.accepted ? 'check' : 'close'} color={row.accepted ? AppColors.success : AppColors.danger} />
                </Pressable>
                <View style={{ flex: 1, gap: Spacing.two }}>
                  {['Nama', 'Mata Kuliah', 'Laboratorium / Tempat', 'Batas toleransi (menit)'].map((label, index) => (
                    <Field
                      key={label}
                      label={label}
                      value={row.values[index] ?? ''}
                      onChangeText={(value) => setRows((old) => old.map((item) => item.id === row.id ? { ...item, values: item.values.map((cell, cellIndex) => cellIndex === index ? value : cell), error: undefined } : item))}
                      placeholder={['Nama kelas', 'Nama mata kuliah', 'Nama lab yang sudah terdaftar', '15'][index]}
                      keyboardType={index === 3 ? 'numeric' : 'default'}
                    />
                  ))}
                  <Text style={[styles.muted, row.error ? styles.errorText : null]}>
                    {row.error ?? (row.accepted ? 'Akan diimpor' : 'Baris ditolak')}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
          <AppButton title={busy ? 'Menyimpan...' : `Terima ${rows.filter((row) => row.accepted).length} baris terpilih`} disabled={busy} onPress={() => void saveImport()} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>
  </View>;
}

function Field({ label, value, onChangeText, placeholder, keyboardType }: { label: string; value: string; onChangeText: (text: string) => void; placeholder: string; keyboardType?: 'numeric' | 'default' }) { return <View style={{ gap: 6 }}><Text style={styles.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={AppColors.textMuted} keyboardType={keyboardType} style={styles.input} /></View>; }
function Stat({ icon, label, value }: { icon: 'school' | 'person' | 'schedule'; label: string; value: number }) { return <View style={styles.stat}><AppIcon name={icon} size={17} color={AppColors.textOnPrimary} /><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>; }
function TabButton({ title, icon, active, onPress }: { title: string; icon: string; active: boolean; onPress: () => void }) { return <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: active }} style={[styles.tab, active && styles.tabActive]}><AppIcon name={icon as any} size={17} color={active ? AppColors.primary : AppColors.textMuted} /><Text style={[styles.tabText, active && styles.tabTextActive]}>{title}</Text></Pressable>; }
function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) { return <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}><Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text></Pressable>; }

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background }, listContent: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: Spacing.three, paddingBottom: Spacing.six }, header: { gap: Spacing.three, marginBottom: Spacing.three },
  profileCard: { backgroundColor: AppColors.primary, experimental_backgroundImage: HeroGradient, borderRadius: Radius.xl, padding: Spacing.four, gap: Spacing.four }, profileRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three }, avatar: { width: 52, height: 52, borderRadius: Radius.pill, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }, avatarText: { color: AppColors.textOnPrimary, fontSize: 18, fontWeight: '800' }, greeting: { color: 'rgba(255,255,255,.8)', fontSize: 12 }, name: { color: AppColors.textOnPrimary, fontSize: 19, fontWeight: '800' }, meta: { color: 'rgba(255,255,255,.85)', fontSize: 12 }, logout: { padding: 9, borderRadius: Radius.pill, backgroundColor: 'rgba(255,255,255,.18)' }, logoutText: { color: AppColors.textOnPrimary, fontWeight: '700' }, statsRow: { flexDirection: 'row', gap: 8 }, stat: { flex: 1, minHeight: 72, backgroundColor: 'rgba(255,255,255,.16)', borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', gap: 2 }, statValue: { color: AppColors.textOnPrimary, fontSize: 18, fontWeight: '800' }, statLabel: { color: AppColors.textOnPrimary, fontSize: 10 },
  tabBar: { flexDirection: 'row', backgroundColor: AppColors.surface, padding: 4, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, gap: 2 }, tab: { flex: 1, minHeight: 48, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', gap: 2 }, tabActive: { backgroundColor: AppColors.primarySoft }, tabText: { fontSize: 10, fontWeight: '700', color: AppColors.textMuted }, tabTextActive: { color: AppColors.primaryDark }, sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }, sectionTitle: { color: AppColors.text, fontSize: 18, fontWeight: '800' }, muted: { color: AppColors.textMuted, fontSize: 12, lineHeight: 18 }, label: { color: AppColors.text, fontSize: 13, fontWeight: '700' },
  card: { backgroundColor: AppColors.surface, borderWidth: 1, borderColor: AppColors.border, borderRadius: Radius.lg, padding: Spacing.three, gap: 8, ...CardShadow }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, classCardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: Spacing.two }, itemTitle: { color: AppColors.text, fontSize: 15, fontWeight: '800' }, activityStatus: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill }, activityStatusDot: { width: 7, height: 7, borderRadius: Radius.pill }, activityStatusText: { fontSize: 12, fontWeight: '700' }, segment: { flexDirection: 'row', gap: 8 }, chip: { borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface }, chipActive: { backgroundColor: AppColors.primary, borderColor: AppColors.primary }, chipText: { color: AppColors.text, fontSize: 12, fontWeight: '700' }, chipTextActive: { color: AppColors.textOnPrimary }, horizontal: { gap: 8, paddingVertical: 2 }, inline: { flexDirection: 'row', alignItems: 'center', gap: 8 }, input: { minHeight: 46, paddingHorizontal: 12, borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.background, color: AppColors.text, fontSize: 13 }, invalid: { borderColor: AppColors.danger }, errorText: { color: AppColors.danger }, addButton: { width: 44, height: 44, borderRadius: Radius.pill, backgroundColor: AppColors.primary, alignItems: 'center', justifyContent: 'center' }, modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.three, backgroundColor: AppColors.overlay }, modalKeyboard: { width: '100%', maxWidth: 560, justifyContent: 'center', alignItems: 'center' }, modalCard: { width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: AppColors.surface, borderRadius: Radius.xl, padding: Spacing.four, gap: Spacing.three }, reviewBackdrop: { justifyContent: 'flex-end', padding: 0 }, reviewKeyboard: { flex: 1, justifyContent: 'flex-end' }, reviewModal: { width: '100%', maxWidth: 760, maxHeight: '92%', alignSelf: 'center', backgroundColor: AppColors.surface, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, padding: Spacing.four, paddingBottom: Spacing.four, gap: Spacing.three, marginTop: 'auto' }, reviewRows: { maxHeight: '55%' }, reviewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: AppColors.border },
});
