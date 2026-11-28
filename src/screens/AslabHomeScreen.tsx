import * as DocumentPicker from 'expo-document-picker';
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { AppIcon } from '@/components/AppIcon';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { LabFormModal } from '@/components/LabFormModal';
import { LoadingState } from '@/components/LoadingState';
import { SessionCard } from '@/components/SessionCard';
import { AppColors, CardShadow, HeroGradient, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { getDb } from '@/services/firebase';
import { COLLECTIONS, toClassMembership, toPracticeClass, toPracticeSession, toUserProfile } from '@/services/firestore-schema';
import { createLab, deleteLab, subscribeAllLabs, updateLab, type LabInput } from '@/services/lab-service';
import type { ClassMembership, Lab, PracticeClass, PracticeSession, UserProfile } from '@/types';
import { formatDate, formatTimeRange, getInitials } from '@/utils/format';

type Tab = 'overview' | 'classes' | 'labs' | 'members';
type Period = 'day' | 'week' | 'month';
type ImportKind = 'classes' | 'praktikan' | 'asisten';
type ReviewRow = { id: string; values: string[]; accepted: boolean; error?: string };
type AssistantAssignment = { classItem: PracticeClass; user: UserProfile };
type AslabListItem = PracticeSession | PracticeClass | Lab | ClassMembership | AssistantAssignment;
const MAX_IMPORT_ROWS = 450;
const periods: { key: Period; label: string }[] = [{ key: 'day', label: 'Hari' }, { key: 'week', label: 'Minggu' }, { key: 'month', label: 'Bulan' }];
const templates: Record<ImportKind, string> = {
  classes: 'name\nPPK A1\nPPK A2',
  praktikan: 'identifier\n20001\n20002',
  asisten: 'identifier\nAST-01\nAST-02',
};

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

function getImportValues(text: string, target: ImportKind): string[] {
  const records = parseCsv(text);
  if (records.length < 2) throw new Error('CSV tidak memiliki baris data.');

  const headers = records[0].map((header, index) =>
    (index === 0 ? header.replace(/^\uFEFF/, '') : header).trim().toLowerCase(),
  );
  const requiredHeader = target === 'classes' ? 'name' : 'identifier';
  const columnIndex = headers.indexOf(requiredHeader);
  if (columnIndex < 0) {
    throw new Error(`Kolom "${requiredHeader}" tidak ditemukan pada template ${target}.`);
  }
  return records.slice(1).map((record) => record[columnIndex]?.trim() ?? '');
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

function isClassMembership(item: AslabListItem): item is ClassMembership {
  return 'studentId' in item;
}

function isAssistantAssignment(item: AslabListItem): item is AssistantAssignment {
  return 'user' in item;
}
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
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [fines, setFines] = useState<{ id: string; amount: number; status: string; createdAt: Date | null }[]>([]);
  const [payments, setPayments] = useState<{ id: string; amount: number; status: string; createdAt: Date | null }[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null); const [feedback, setFeedback] = useState(''); const [busy, setBusy] = useState(false);
  const [labModal, setLabModal] = useState(false); const [editingLab, setEditingLab] = useState<Lab | null>(null);
  const [classModal, setClassModal] = useState(false); const [editingClass, setEditingClass] = useState<PracticeClass | null>(null);
  const [className, setClassName] = useState(''); const [courseName, setCourseName] = useState(''); const [classLabId, setClassLabId] = useState(''); const [grace, setGrace] = useState('15');
  const [kind, setKind] = useState<ImportKind>('praktikan'); const [selectedClassId, setSelectedClassId] = useState(''); const [identifier, setIdentifier] = useState(''); const [rows, setRows] = useState<ReviewRow[]>([]); const [reviewVisible, setReviewVisible] = useState(false); const [classBulkCourse, setClassBulkCourse] = useState(''); const [classBulkLab, setClassBulkLab] = useState(''); const [classBulkGrace, setClassBulkGrace] = useState('15');

  useEffect(() => {
    if (!profile || profile.role !== 'aslab') return undefined;
    let loaded = 0; const done = () => { loaded += 1; if (loaded >= 7) setLoading(false); };
    const fail = (reason: unknown) => { setError(reason instanceof Error ? reason.message : 'Data gagal dimuat. Periksa koneksi dan Rules Firestore.'); setLoading(false); };
    const unsubs = [
      subscribeAllLabs((value) => { setLabs(value); setClassLabId((old) => old || value[0]?.id || ''); setClassBulkLab((old) => old || value[0]?.id || ''); done(); }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.classes), (snap) => { const value = snap.docs.map(toPracticeClass); setClasses(value); setSelectedClassId((old) => old || value[0]?.id || ''); done(); }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.sessions), (snap) => { setSessions(snap.docs.map(toPracticeSession)); done(); }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.classMembers), (snap) => { setMembers(snap.docs.map(toClassMembership)); done(); }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.users), (snap) => { setUsers(snap.docs.map(toUserProfile).filter((item): item is UserProfile => Boolean(item))); done(); }, fail),
      onSnapshot(collection(getDb(), 'fines'), (snap) => { setFines(snap.docs.map((item) => { const d = item.data(); return { id: item.id, amount: Number(d.amount) || 0, status: String(d.status ?? 'pending'), createdAt: d.createdAt?.toDate?.() ?? null }; })); done(); }, fail),
      onSnapshot(collection(getDb(), 'paymentTransactions'), (snap) => { setPayments(snap.docs.map((item) => { const d = item.data(); return { id: item.id, amount: Number(d.amount) || 0, status: String(d.status ?? 'pending'), createdAt: d.createdAt?.toDate?.() ?? null }; })); done(); }, fail),
    ];
    return () => unsubs.forEach((unsubscribe) => unsubscribe());
  }, [profile]);

  const selectedClass = classes.find((item) => item.id === selectedClassId);
  const selectedLab = labs.find((item) => item.id === classLabId);
  const filteredSessions = useMemo(() => sessions.filter((item) => matchesPeriod(item.date, period)).sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`)), [sessions, period]);
  const studentsCount = new Set(members.map((item) => item.studentId)).size;
  const currentPayments = payments.filter((item) => item.createdAt && matchesPeriod(dateKey(item.createdAt), period));
  const currentFines = fines.filter((item) => item.createdAt && matchesPeriod(dateKey(item.createdAt), period));
  const paid = currentPayments.filter((item) => item.status === 'success').reduce((total, item) => total + item.amount, 0);
  const unpaid = currentFines.filter((item) => item.status === 'pending').reduce((total, item) => total + item.amount, 0);
  if (!profile || profile.role !== 'aslab') return <EmptyState icon="lock" title="Akses Aslab diperlukan" message="Masuk dengan akun yang memiliki role Aslab." />;
  if (loading) return <LoadingState title="Memuat dashboard Aslab..." message="Mengambil kelas, laboratorium, jadwal, dan distribusi." />;

  const openClassForm = (item?: PracticeClass) => { setEditingClass(item ?? null); setClassName(item?.name ?? ''); setCourseName(item?.practicalName ?? ''); setClassLabId(item?.labId ?? labs[0]?.id ?? ''); setGrace(String(item?.gracePeriodMinutes ?? 15)); setClassModal(true); };
  const saveClass = async () => {
    if (!className.trim() || !courseName.trim() || !selectedLab) { setFeedback('Isi nama kelas, mata kuliah, dan pilih laboratorium.'); return; }
    if (classes.some((item) =>
      item.id !== editingClass?.id &&
      item.name.trim().toLowerCase() === className.trim().toLowerCase() &&
      item.practicalName.trim().toLowerCase() === courseName.trim().toLowerCase(),
    )) { setFeedback('Nama kelas tersebut sudah digunakan pada mata kuliah yang sama.'); return; }
    const graceValue = Number(grace);
    if (!Number.isInteger(graceValue) || graceValue < 0 || graceValue > 1440) { setFeedback('Batas toleransi harus bilangan bulat 0–1440 menit.'); return; }
    setBusy(true);
    try {
      const payload = { name: className.trim(), practicalName: courseName.trim(), labId: selectedLab.id, labName: selectedLab.name, gracePeriodMinutes: graceValue, updatedAt: serverTimestamp() };
      if (editingClass) await updateDoc(doc(getDb(), COLLECTIONS.classes, editingClass.id), payload);
      else await setDoc(doc(collection(getDb(), COLLECTIONS.classes)), { ...payload, assistantIds: [], createdAt: serverTimestamp() });
      setClassModal(false); setFeedback(editingClass ? 'Data kelas berhasil diperbarui.' : 'Kelas berhasil ditambahkan.');
    } catch (reason) { setFeedback(reason instanceof Error ? reason.message : 'Gagal menyimpan kelas.'); } finally { setBusy(false); }
  };
  const deleteClassItem = async (item: PracticeClass) => {
    if (members.some((member) => member.classId === item.id) || sessions.some((session) => session.classId === item.id) || item.assistantIds.length > 0) { setFeedback('Kelas masih memiliki praktikan, asisten, atau jadwal. Pindahkan data terkait sebelum menghapus.'); return; }
    try { await deleteDoc(doc(getDb(), COLLECTIONS.classes, item.id)); setFeedback(`Kelas ${item.name} dihapus.`); } catch (reason) { setFeedback(reason instanceof Error ? reason.message : 'Gagal menghapus kelas.'); }
  };
  const downloadTemplate = async (target: ImportKind) => {
    const filename = `template-${target}.csv`;
    if (Platform.OS === 'web') {
      const blob = new Blob([templates[target]], { type: 'text/csv;charset=utf-8' });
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
    await file.write(templates[target]);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: `Template ${target}` });
    } else {
      setFeedback('Berbagi file tidak tersedia di perangkat ini.');
    }
  };
  const safelyDownloadTemplate = (target: ImportKind) => {
    void downloadTemplate(target).catch((reason) =>
      setFeedback(reason instanceof Error ? reason.message : 'Gagal menyiapkan template CSV.'),
    );
  };
  const importFile = async (target: ImportKind) => {
    setKind(target);
    const result = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain'], copyToCacheDirectory: true });
    if (result.canceled) return;
    const asset = result.assets[0];
    let csvText: string;
    if (Platform.OS === 'web') {
      if (!asset.file) throw new Error('Browser tidak menyediakan isi file CSV yang dipilih.');
      csvText = await asset.file.text();
    } else {
      const { File } = await import('expo-file-system');
      csvText = new File(asset.uri).textSync();
    }
    const parsed = getImportValues(csvText, target);
    if (parsed.length > MAX_IMPORT_ROWS) {
      throw new Error(`Impor dibatasi maksimal ${MAX_IMPORT_ROWS} baris per berkas.`);
    }
    const next: ReviewRow[] = parsed.map((value, index) => ({
      id: String(index),
      values: [value],
      accepted: true,
    }));
    if (target !== 'classes') next.forEach((row) => { if (!users.some((user) => user.identifier.toLowerCase() === row.values[0].toLowerCase() && user.role === target)) row.error = `Akun ${target} tidak ditemukan. Pastikan akun sudah terdaftar.`; });
    if (target === 'classes') { setClassBulkCourse(''); setClassBulkLab(labs[0]?.id ?? ''); setClassBulkGrace('15'); }
    setRows(next); setReviewVisible(true);
  };
  const saveImport = async () => {
    const accepted = rows.filter((row) => row.accepted);
    if (!accepted.length) { setFeedback('Pilih minimal satu baris untuk diproses.'); return; }
    if (kind === 'classes' && (!classBulkCourse.trim() || !labs.some((lab) => lab.id === classBulkLab))) { setFeedback('Isi satu mata kuliah dan pilih lab untuk kelas-kelas ini.'); return; }
    if (kind === 'classes' && (!Number.isInteger(Number(classBulkGrace)) || Number(classBulkGrace) < 0 || Number(classBulkGrace) > 1440)) { setFeedback('Batas toleransi harus bilangan bulat antara 0 sampai 1440 menit.'); return; }
    if (kind !== 'classes' && !selectedClass) { setFeedback('Pilih kelas tujuan terlebih dahulu.'); return; }
    const normalized = accepted.map((r) => r.values[0].trim()); const seen = new Set<string>();
    const invalid = accepted.map((row, i) => {
      const value = normalized[i]; const duplicate = !value || seen.has(value.toLowerCase()); seen.add(value.toLowerCase());
      if (duplicate) return !value ? 'Kolom wajib diisi.' : 'Data duplikat di dalam file.';
      if (kind === 'classes') {
        const alreadyExists = classes.some(
          (item) =>
            item.name.trim().toLowerCase() === value.toLowerCase() &&
            item.practicalName.trim().toLowerCase() === classBulkCourse.trim().toLowerCase(),
        );
        return alreadyExists ? 'Nama kelas ini sudah terdaftar pada mata kuliah tersebut.' : undefined;
      }
      const user = users.find((u) => u.identifier.toLowerCase() === value.toLowerCase() && u.role === kind);
      if (!user) return `Akun ${kind} tidak ditemukan.`;
      if (kind === 'praktikan' && members.some((m) => m.classId === selectedClass?.id && m.studentId === user.uid)) return 'Praktikan sudah terdaftar di kelas ini.';
      if (kind === 'asisten' && selectedClass?.assistantIds.includes(user.uid)) return 'Asisten sudah ditugaskan di kelas ini.';
      return undefined;
    });
    if (invalid.some(Boolean)) { setRows((old) => old.map((row) => { const i = accepted.findIndex((candidate) => candidate.id === row.id); return i < 0 ? row : { ...row, error: invalid[i] }; })); setFeedback('Periksa baris bertanda merah atau tolak baris yang tidak ingin diimpor.'); return; }
    setBusy(true);
    try {
      const batch = writeBatch(getDb()); const now = serverTimestamp();
      accepted.forEach((row) => {
        const value = row.values[0].trim();
        if (kind === 'classes') {
          const lab = labs.find((item) => item.id === classBulkLab)!; const ref = doc(collection(getDb(), COLLECTIONS.classes));
          batch.set(ref, { name: value, practicalName: classBulkCourse.trim(), labId: lab.id, labName: lab.name, gracePeriodMinutes: Number(classBulkGrace), assistantIds: [], createdAt: now, updatedAt: now });
        } else {
          const user = users.find((item) => item.identifier.toLowerCase() === value.toLowerCase() && item.role === kind)!;
          if (kind === 'praktikan') batch.set(doc(getDb(), COLLECTIONS.classMembers, `${selectedClass!.id}_${user.uid}`), { classId: selectedClass!.id, className: selectedClass!.name, studentId: user.uid, studentName: user.name, studentIdentifier: user.identifier, createdAt: now });
        }
      });
      if (kind === 'asisten' && selectedClass) {
        const assistantUids = accepted.map((row) => users.find((item) => item.identifier.toLowerCase() === row.values[0].trim().toLowerCase() && item.role === 'asisten')!.uid);
        batch.update(doc(getDb(), COLLECTIONS.classes, selectedClass.id), { assistantIds: [...new Set([...selectedClass.assistantIds, ...assistantUids])], updatedAt: now });
      }
      await batch.commit(); setRows([]); setReviewVisible(false); setFeedback(`${accepted.length} baris berhasil disimpan.`);
    } catch (reason) { setFeedback(reason instanceof Error ? reason.message : 'Impor gagal disimpan.'); } finally { setBusy(false); }
  };
  const addSingle = async () => {
    const value = identifier.trim(); const user = users.find((item) => item.identifier.toLowerCase() === value.toLowerCase() && item.role === kind);
    if (!value || !user || !selectedClass || kind === 'classes') { setFeedback('Masukkan identitas akun yang sudah terdaftar dan pilih kelas.'); return; }
    if (kind === 'praktikan' && members.some((member) => member.classId === selectedClass.id && member.studentId === user.uid)) { setFeedback('Praktikan sudah terdaftar di kelas ini.'); return; }
    if (kind === 'asisten' && selectedClass.assistantIds.includes(user.uid)) { setFeedback('Asisten sudah ditugaskan di kelas ini.'); return; }
    setBusy(true);
    try {
      if (kind === 'praktikan') await setDoc(doc(getDb(), COLLECTIONS.classMembers, `${selectedClass.id}_${user.uid}`), { classId: selectedClass.id, className: selectedClass.name, studentId: user.uid, studentName: user.name, studentIdentifier: user.identifier, createdAt: serverTimestamp() });
      else await updateDoc(doc(getDb(), COLLECTIONS.classes, selectedClass.id), { assistantIds: [...new Set([...selectedClass.assistantIds, user.uid])], updatedAt: serverTimestamp() });
      setIdentifier(''); setFeedback(`${kind === 'praktikan' ? 'Praktikan' : 'Asisten'} ditambahkan ke ${selectedClass.name}.`);
    } catch (reason) { setFeedback(reason instanceof Error ? reason.message : 'Gagal menambahkan anggota.'); } finally { setBusy(false); }
  };
  const moveMember = async (member: ClassMembership, destinationId: string) => {
    if (destinationId === member.classId) return;
    const destination = classes.find((item) => item.id === destinationId); if (!destination) return;
    if (members.some((item) => item.classId === destination.id && item.studentId === member.studentId)) {
      setFeedback(`${member.studentName} sudah terdaftar di kelas ${destination.name}.`);
      return;
    }
    try {
      const batch = writeBatch(getDb());
      batch.set(doc(getDb(), COLLECTIONS.classMembers, `${destination.id}_${member.studentId}`), { classId: destination.id, className: destination.name, studentId: member.studentId, studentName: member.studentName, studentIdentifier: member.studentIdentifier, createdAt: serverTimestamp() });
      batch.delete(doc(getDb(), COLLECTIONS.classMembers, member.id)); await batch.commit();
      setFeedback(`${member.studentName} dipindahkan ke kelas ${destination.name}. Jadwal kelas tidak diubah.`);
    } catch (reason) { setFeedback(reason instanceof Error ? reason.message : 'Gagal memindahkan praktikan.'); }
  };
  const moveAssistant = async (assistantUid: string, fromClass: PracticeClass, destinationId: string) => {
    if (destinationId === fromClass.id) return;
    const destination = classes.find((item) => item.id === destinationId); if (!destination) return;
    if (destination.assistantIds.includes(assistantUid)) {
      setFeedback('Asisten sudah ditugaskan di kelas tujuan.');
      return;
    }
    try {
      const batch = writeBatch(getDb());
      batch.update(doc(getDb(), COLLECTIONS.classes, fromClass.id), { assistantIds: fromClass.assistantIds.filter((id) => id !== assistantUid), updatedAt: serverTimestamp() });
      batch.update(doc(getDb(), COLLECTIONS.classes, destination.id), { assistantIds: [...new Set([...destination.assistantIds, assistantUid])], updatedAt: serverTimestamp() });
      await batch.commit(); setFeedback(`Asisten dipindahkan dari ${fromClass.name} ke ${destination.name}. Jadwal tidak diubah.`);
    } catch (reason) { setFeedback(reason instanceof Error ? reason.message : 'Gagal memindahkan asisten.'); }
  };
  const membersForClass = members.filter((item) => item.classId === selectedClassId);
  const assistantAssignments: AssistantAssignment[] = classes.flatMap((item) => item.assistantIds.map((uid) => ({ classItem: item, user: users.find((u) => u.uid === uid) })).filter((x): x is AssistantAssignment => Boolean(x.user)));
  const listData: AslabListItem[] = tab === 'overview'
    ? filteredSessions
    : tab === 'classes'
      ? classes
      : tab === 'labs'
        ? labs
        : kind === 'praktikan'
          ? membersForClass
          : assistantAssignments;

  return <View style={styles.root}><FlatList<AslabListItem>
    data={listData}
    keyExtractor={(item, index) => isAssistantAssignment(item) ? `${item.classItem.id}-${item.user.uid}-${index}` : item.id}
    contentContainerStyle={styles.listContent} ItemSeparatorComponent={() => <View style={{ height: Spacing.two }} />}
    ListHeaderComponent={<View style={styles.header}>
      <ConnectionBanner isOffline={false} error={error} onRetry={() => setError(null)} />
      {feedback ? <Pressable style={styles.feedback} onPress={() => setFeedback('')}><AppIcon name="info" size={18} color={AppColors.primary} /><Text style={styles.feedbackText}>{feedback}</Text></Pressable> : null}
      <View style={styles.profileCard}><View style={styles.profileRow}><View style={styles.avatar}><Text style={styles.avatarText}>{getInitials(profile.name)}</Text></View><View style={{ flex: 1 }}><Text style={styles.greeting}>Halo, Aslab</Text><Text style={styles.name}>{profile.name}</Text><Text style={styles.meta}>{profile.identifier} · Pengelola kelas dan laboratorium</Text></View><Pressable onPress={() => void logout()} style={styles.logout}><Text style={styles.logoutText}>Keluar</Text></Pressable></View><View style={styles.statsRow}><Stat icon="school" label="Kelas" value={classes.length} /><Stat icon="person" label="Praktikan" value={studentsCount} /><Stat icon="schedule" label="Sesi dibuka" value={sessions.filter((x) => x.status === 'open').length} /></View></View>
      <AppButton title="Peta Laboratorium Interaktif" icon="map" variant="secondary" onPress={navigateTo.labsMap} />
      <View style={styles.tabBar}>{([['overview', 'Ringkasan', 'home'], ['classes', 'Kelas', 'school'], ['labs', 'Laboratorium', 'location_on'], ['members', 'Distribusi', 'group']] as const).map(([key, label, icon]) => <TabButton key={key} title={label} icon={icon} active={tab === key} onPress={() => setTab(key)} />)}</View>
      {tab === 'overview' ? <><View style={styles.sectionHead}><View><Text style={styles.sectionTitle}>Kegiatan Laboratorium</Text><Text style={styles.muted}>Jadwal dan status sesi dari Firestore</Text></View></View>{labs.map((lab) => { const now = sessions.find((s) => s.labId === lab.id && s.status === 'open'); const next = sessions.filter((s) => s.labId === lab.id && s.status === 'scheduled').sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))[0]; return <View key={lab.id} style={styles.card}><Text style={styles.itemTitle}>{lab.name} · {lab.building ?? 'Gedung belum diisi'}</Text><Text style={styles.muted}>{now ? `Berlangsung: ${now.className}, ${now.startTime}–${now.endTime}` : next ? `Berikutnya: ${next.className}, ${formatDate(next.date)} · ${formatTimeRange(next.startTime, next.endTime)}` : 'Tidak ada sesi berlangsung atau berikutnya.'}</Text></View>; })}<View style={styles.segment}>{periods.map((p) => <Chip key={p.key} label={p.label} active={period === p.key} onPress={() => setPeriod(p.key)} />)}</View><View style={styles.card}><Text style={styles.itemTitle}>Ringkasan keuangan</Text><Text style={styles.muted}>Pembayaran berhasil: {rupiah(paid)}</Text><Text style={styles.muted}>Tagihan belum dibayar: {rupiah(unpaid)}</Text><Text style={styles.muted}>Transaksi pada periode: {currentPayments.length}</Text></View><Text style={styles.sectionTitle}>Jadwal ({filteredSessions.length})</Text></> : null}
      {tab === 'classes' ? <><View style={styles.sectionHead}><View style={{ flex: 1 }}><Text style={styles.sectionTitle}>Kelola Kelas</Text><Text style={styles.muted}>Satu mata kuliah dapat memiliki beberapa kelas.</Text></View><Pressable style={styles.addButton} onPress={() => openClassForm()}><AppIcon name="add" color={AppColors.textOnPrimary} /></Pressable></View><AppButton title="Unduh template kelas CSV" variant="secondary" onPress={() => safelyDownloadTemplate('classes')} /><AppButton title="Impor kelas dari CSV" onPress={() => void importFile('classes').catch((e) => setFeedback(String(e)))} /><Text style={styles.sectionTitle}>Daftar Kelas ({classes.length})</Text></> : null}
      {tab === 'labs' ? <><View style={styles.sectionHead}><View style={{ flex: 1 }}><Text style={styles.sectionTitle}>Kelola Laboratorium</Text><Text style={styles.muted}>Data lokasi, gedung, koordinat, dan radius presensi.</Text></View><Pressable style={styles.addButton} onPress={() => { setEditingLab(null); setLabModal(true); }}><AppIcon name="add" color={AppColors.textOnPrimary} /></Pressable></View><Text style={styles.sectionTitle}>Daftar Lab ({labs.length})</Text></> : null}
      {tab === 'members' ? <><Text style={styles.sectionTitle}>Distribusi Anggota Kelas</Text><Text style={styles.muted}>Pilih satu jenis anggota. Import praktikan dan asisten memakai template terpisah.</Text><View style={styles.segment}><Chip label="Praktikan" active={kind === 'praktikan'} onPress={() => setKind('praktikan')} /><Chip label="Asisten" active={kind === 'asisten'} onPress={() => setKind('asisten')} /></View><Text style={styles.label}>Kelas tujuan</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontal}>{classes.map((item) => <Chip key={item.id} label={`${item.name} · ${item.practicalName}`} active={selectedClassId === item.id} onPress={() => setSelectedClassId(item.id)} />)}</ScrollView><View style={styles.inline}><TextInput value={identifier} onChangeText={setIdentifier} placeholder={kind === 'praktikan' ? 'NIM praktikan' : 'ID asisten'} placeholderTextColor={AppColors.textMuted} style={[styles.input, { flex: 1 }]} /><AppButton title="Tambahkan" disabled={busy || !selectedClass} onPress={() => void addSingle()} /></View><View style={styles.inline}><AppButton title="Unduh template CSV" variant="secondary" onPress={() => safelyDownloadTemplate(kind)} /><AppButton title="Pilih CSV" variant="secondary" onPress={() => void importFile(kind).catch((e) => setFeedback(String(e)))} /></View><Text style={styles.sectionTitle}>{kind === 'praktikan' ? `Praktikan di ${selectedClass?.name ?? 'kelas'}` : 'Penugasan asisten'}</Text></> : null}
    </View>}
    renderItem={({ item }) => {
      if (tab === 'overview' && isPracticeSession(item)) {
        return <View><Text style={styles.muted}>{item.className} · {item.labName ?? 'Lab'} · {item.status === 'open' ? 'Berlangsung' : item.status === 'closed' ? 'Selesai' : 'Akan datang'}</Text><SessionCard session={item} onPress={() => undefined} /></View>;
      }
      if (tab === 'classes' && isPracticeClass(item)) {
        const lab = labs.find((candidate) => candidate.id === item.labId);
        return <View style={styles.card}><View style={styles.row}><View style={{ flex: 1 }}><Text style={styles.itemTitle}>{item.name}</Text><Text style={styles.muted}>{item.practicalName}</Text></View><Pressable onPress={() => openClassForm(item)}><AppIcon name="edit" color={AppColors.primary} /></Pressable><Pressable onPress={() => void deleteClassItem(item)}><AppIcon name="delete" color={AppColors.danger} /></Pressable></View><Text style={styles.muted}>Tempat: {item.labName ?? lab?.name ?? 'Belum dipilih'} · Radius presensi: {lab?.radiusMeters ?? '—'} m</Text><Text style={styles.muted}>Batas keterlambatan: {item.gracePeriodMinutes ?? 15} menit · Validasi lokasi diwajibkan</Text><Text style={styles.muted}>Praktikan: {members.filter((member) => member.classId === item.id).length} · Asisten: {item.assistantIds.length}</Text></View>;
      }
      if (tab === 'labs' && isLab(item)) {
        return <View style={styles.card}><View style={styles.row}><View style={{ flex: 1 }}><Text style={styles.itemTitle}>{item.name}</Text><Text style={styles.muted}>{item.building ?? 'Gedung belum diisi'}</Text></View><Pressable onPress={() => { setEditingLab(item); setLabModal(true); }}><AppIcon name="edit" color={AppColors.primary} /></Pressable><Pressable onPress={() => { if (classes.some((candidate) => candidate.labId === item.id) || sessions.some((session) => session.labId === item.id)) { setFeedback('Lab masih digunakan kelas atau sesi, sehingga tidak dapat dihapus.'); return; } void deleteLab(item.id).then(() => setFeedback('Laboratorium dihapus.')).catch((reason) => setFeedback(String(reason))); }}><AppIcon name="delete" color={AppColors.danger} /></Pressable></View><Text style={styles.muted}>Koordinat {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)} · Radius {item.radiusMeters} m</Text></View>;
      }
      if (tab === 'members' && kind === 'praktikan' && isClassMembership(item)) {
        return <View style={styles.card}><Text style={styles.itemTitle}>{item.studentName}</Text><Text style={styles.muted}>{item.studentIdentifier} · {item.className}</Text><View style={styles.inline}><Text style={styles.label}>Pindahkan ke</Text><ScrollView horizontal contentContainerStyle={styles.horizontal}>{classes.filter((candidate) => candidate.id !== item.classId).map((candidate) => <Chip key={candidate.id} label={candidate.name} active={false} onPress={() => void moveMember(item, candidate.id)} />)}</ScrollView></View></View>;
      }
      if (tab === 'members' && kind === 'asisten' && isAssistantAssignment(item)) {
        return <View style={styles.card}><Text style={styles.itemTitle}>{item.user.name}</Text><Text style={styles.muted}>{item.user.identifier} · Asisten kelas {item.classItem.name}</Text><View style={styles.inline}><Text style={styles.label}>Pindahkan ke</Text><ScrollView horizontal contentContainerStyle={styles.horizontal}>{classes.filter((candidate) => candidate.id !== item.classItem.id).map((candidate) => <Chip key={candidate.id} label={candidate.name} active={false} onPress={() => void moveAssistant(item.user.uid, item.classItem, candidate.id)} />)}</ScrollView></View></View>;
      }
      return null;
    }}
    ListEmptyComponent={<EmptyState icon={tab === 'overview' ? 'schedule' : tab === 'labs' ? 'location_on' : 'school'} title={tab === 'overview' ? 'Belum ada jadwal' : tab === 'labs' ? 'Belum ada laboratorium' : tab === 'classes' ? 'Belum ada kelas' : 'Belum ada anggota'} message="Tambahkan data atau periksa koleksi terkait di Firestore." />}
  />
  <LabFormModal visible={labModal} initialData={editingLab} onClose={() => { setLabModal(false); setEditingLab(null); }} onSubmit={async (input: LabInput) => { if (editingLab) await updateLab(editingLab.id, input); else await createLab(input); setFeedback(editingLab ? 'Laboratorium diperbarui.' : 'Laboratorium ditambahkan.'); }} />
  <Modal visible={classModal} transparent animationType="fade" onRequestClose={() => setClassModal(false)}><View style={styles.modalBackdrop}><ScrollView contentContainerStyle={styles.modalCard} keyboardShouldPersistTaps="handled"><Text style={styles.sectionTitle}>{editingClass ? 'Ubah Kelas' : 'Tambah Kelas'}</Text><Field label="Nama Kelas" value={className} onChangeText={setClassName} placeholder="Contoh: PPK A1" /><Field label="Mata Kuliah" value={courseName} onChangeText={setCourseName} placeholder="Contoh: Pengembangan Platform Khusus" /><Text style={styles.label}>Laboratorium / Tempat</Text><ScrollView horizontal contentContainerStyle={styles.horizontal}>{labs.map((lab) => <Chip key={lab.id} label={lab.name} active={lab.id === classLabId} onPress={() => setClassLabId(lab.id)} />)}</ScrollView><Field label="Batas toleransi keterlambatan (menit)" value={grace} onChangeText={setGrace} keyboardType="numeric" placeholder="15" /><View style={styles.inline}><AppButton title="Batal" variant="secondary" onPress={() => setClassModal(false)} /><AppButton title={busy ? 'Menyimpan...' : 'Simpan Kelas'} disabled={busy} onPress={() => void saveClass()} /></View></ScrollView></View></Modal>
  <Modal visible={reviewVisible} transparent animationType="slide" onRequestClose={() => setReviewVisible(false)}><View style={styles.modalBackdrop}><View style={styles.reviewModal}><View style={styles.row}><Text style={styles.sectionTitle}>Tinjau {rows.length} baris</Text><Pressable onPress={() => setReviewVisible(false)}><AppIcon name="close" color={AppColors.text} /></Pressable></View>{kind === 'classes' ? <><Field label="Mata kuliah untuk semua kelas" value={classBulkCourse} onChangeText={setClassBulkCourse} placeholder="Nama mata kuliah" /><Text style={styles.label}>Laboratorium</Text><ScrollView horizontal contentContainerStyle={styles.horizontal}>{labs.map((lab) => <Chip key={lab.id} label={lab.name} active={lab.id === classBulkLab} onPress={() => setClassBulkLab(lab.id)} />)}</ScrollView><Field label="Batas toleransi (menit)" value={classBulkGrace} onChangeText={setClassBulkGrace} keyboardType="numeric" placeholder="15" /></> : <><Text style={styles.label}>Kelas tujuan: {selectedClass?.name ?? 'Pilih kelas pada tab Distribusi'}</Text><Text style={styles.muted}>Identitas akun divalidasi dari profil pengguna. Anda dapat mengoreksi kolom sebelum menerima baris.</Text></> }<ScrollView style={{ maxHeight: '54%' }} nestedScrollEnabled>{rows.map((row) => <View key={row.id} style={styles.reviewRow}><Pressable onPress={() => setRows((old) => old.map((x) => x.id === row.id ? { ...x, accepted: !x.accepted } : x))}><AppIcon name={row.accepted ? 'check_circle' : 'cancel'} color={row.accepted ? AppColors.success : AppColors.danger} /></Pressable><View style={{ flex: 1 }}><TextInput value={row.values[0]} onChangeText={(value) => setRows((old) => old.map((x) => x.id === row.id ? { ...x, values: [value], error: undefined } : x))} style={[styles.input, row.error ? styles.invalid : null]} placeholder={kind === 'classes' ? 'Nama kelas' : 'NIM / ID asisten'} /><Text style={[styles.muted, row.error ? { color: AppColors.danger } : null]}>{row.error ?? (row.accepted ? 'Akan diimpor' : 'Baris ditolak')}</Text></View></View>)}</ScrollView><AppButton title={busy ? 'Menyimpan...' : `Terima ${rows.filter((r) => r.accepted).length} baris terpilih`} disabled={busy} onPress={() => void saveImport()} /></View></View></Modal>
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
  card: { backgroundColor: AppColors.surface, borderWidth: 1, borderColor: AppColors.border, borderRadius: Radius.lg, padding: Spacing.three, gap: 8, ...CardShadow }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, itemTitle: { color: AppColors.text, fontSize: 15, fontWeight: '800' }, segment: { flexDirection: 'row', gap: 8 }, chip: { borderRadius: Radius.pill, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface }, chipActive: { backgroundColor: AppColors.primary, borderColor: AppColors.primary }, chipText: { color: AppColors.text, fontSize: 12, fontWeight: '700' }, chipTextActive: { color: AppColors.textOnPrimary }, horizontal: { gap: 8, paddingVertical: 2 }, inline: { flexDirection: 'row', alignItems: 'center', gap: 8 }, input: { minHeight: 46, paddingHorizontal: 12, borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.background, color: AppColors.text, fontSize: 13 }, invalid: { borderColor: AppColors.danger }, addButton: { width: 44, height: 44, borderRadius: Radius.pill, backgroundColor: AppColors.primary, alignItems: 'center', justifyContent: 'center' }, feedback: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: AppColors.primarySoft, padding: Spacing.three, borderRadius: Radius.md }, feedbackText: { color: AppColors.primaryDark, flex: 1, fontSize: 13, fontWeight: '600' }, switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }, modalBackdrop: { flex: 1, justifyContent: 'center', padding: Spacing.three, backgroundColor: AppColors.overlay }, modalCard: { backgroundColor: AppColors.surface, borderRadius: Radius.xl, padding: Spacing.four, gap: Spacing.three }, reviewModal: { maxHeight: '90%', backgroundColor: AppColors.surface, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, padding: Spacing.four, paddingBottom: Spacing.six, gap: Spacing.three, marginTop: 'auto' }, reviewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: AppColors.border },
});
