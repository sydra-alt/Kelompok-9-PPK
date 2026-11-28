import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { collection, deleteDoc, doc, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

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
import { COLLECTIONS, toPracticeClass, toPracticeSession, toUserProfile } from '@/services/firestore-schema';
import { createLab, deleteLab, subscribeAllLabs, updateLab, validateLabInput, type LabInput } from '@/services/lab-service';
import type { ClassMembership, Lab, PracticeClass, PracticeSession, UserProfile } from '@/types';
import { formatDate, formatTimeRange, getInitials } from '@/utils/format';

type Tab = 'overview' | 'labs' | 'distribution';
type Period = 'day' | 'week' | 'month';
type ImportedRow = { key: string; identifier: string; accepted: boolean; error?: string };

const PERIODS: { id: Period; label: string }[] = [
  { id: 'day', label: 'Hari' },
  { id: 'week', label: 'Minggu' },
  { id: 'month', label: 'Bulan' },
];
const CSV_TEMPLATE: Record<'labs' | 'praktikan' | 'asisten', string> = {
  labs: 'name,building,latitude,longitude,radiusMeters,description,gracePeriodMinutes,lateFineAmount\nLab Komputasi,Gedung E,-7.050000,110.440000,100,Ruang praktikum,15,5000',
  praktikan: 'identifier\n20001\n20002',
  asisten: 'identifier\nAST-01\nAST-02',
};

function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"' && quoted && text[i + 1] === '"') { cell += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(cell.trim()); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = []; cell = '';
    } else cell += char;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function sessionMatchesPeriod(session: PracticeSession, period: Period) {
  const today = new Date();
  const todayKey = dateKey(today);
  if (period === 'day') return session.date === todayKey;
  const sessionDate = new Date(`${session.date}T00:00:00`);
  if (period === 'month') return sessionDate.getMonth() === today.getMonth() && sessionDate.getFullYear() === today.getFullYear();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const nextMonday = new Date(monday);
  nextMonday.setDate(monday.getDate() + 7);
  return sessionDate >= new Date(`${dateKey(monday)}T00:00:00`) && sessionDate < nextMonday;
}

function dateMatchesPeriod(date: Date | null, period: Period) {
  if (!date) return false;
  return sessionMatchesPeriod({ date: dateKey(date) } as PracticeSession, period);
}

function formatRupiah(value: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
}

export default function AslabHomeScreen() {
  const { profile, logout } = useAuth();
  const [tab, setTab] = useState<Tab>('overview');
  const [period, setPeriod] = useState<Period>('week');
  const [labs, setLabs] = useState<Lab[]>([]);
  const [classes, setClasses] = useState<PracticeClass[]>([]);
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [members, setMembers] = useState<ClassMembership[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [labMembers, setLabMembers] = useState<{ id: string; labId: string; userId: string; role: 'praktikan' | 'asisten'; identifier: string; name: string; classId?: string }[]>([]);
  const [fines, setFines] = useState<{ id: string; amount: number; status: string; createdAt: Date | null; practicalName: string }[]>([]);
  const [transactions, setTransactions] = useState<{ id: string; orderId: string; fineId: string; amount: number; status: string; createdAt: Date | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [labModal, setLabModal] = useState(false);
  const [editingLab, setEditingLab] = useState<Lab | null>(null);
  const [labImportVisible, setLabImportVisible] = useState(false);
  const [distributionRole, setDistributionRole] = useState<'praktikan' | 'asisten'>('praktikan');
  const [selectedLabId, setSelectedLabId] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [importRows, setImportRows] = useState<ImportedRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!profile || profile.role !== 'aslab') return undefined;
    let loaded = 0;
    const markLoaded = () => { loaded += 1; if (loaded >= 8) setLoading(false); };
    const fail = (reason: unknown) => { setError(reason instanceof Error ? reason.message : 'Data Aslab gagal dimuat. Periksa koneksi dan Rules Firestore.'); setLoading(false); };
    const unsubscribers = [
      subscribeAllLabs((data) => { setLabs(data); setSelectedLabId((current) => current || data[0]?.id || ''); markLoaded(); }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.classes), (snap) => { const next = snap.docs.map(toPracticeClass); setClasses(next); setSelectedClassId((current) => current || next[0]?.id || ''); markLoaded(); }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.sessions), (snap) => { setSessions(snap.docs.map(toPracticeSession)); markLoaded(); }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.classMembers), (snap) => {
        setMembers(snap.docs.map((item) => ({ id: item.id, ...item.data() }) as ClassMembership)); markLoaded();
      }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.users), (snap) => { setUsers(snap.docs.map(toUserProfile).filter((item): item is UserProfile => Boolean(item))); markLoaded(); }, fail),
      onSnapshot(collection(getDb(), COLLECTIONS.labMembers), (snap) => {
        setLabMembers(snap.docs.map((item) => ({ id: item.id, ...item.data() }) as (typeof labMembers)[number])); markLoaded();
      }, fail),
      onSnapshot(collection(getDb(), 'fines'), (snap) => {
        setFines(snap.docs.map((item) => {
          const data = item.data();
          return { id: item.id, amount: Number(data.amount) || 0, status: String(data.status ?? 'pending'), createdAt: data.createdAt?.toDate?.() ?? null, practicalName: String(data.practicalName ?? 'Denda praktikum') };
        })); markLoaded();
      }, fail),
      onSnapshot(collection(getDb(), 'paymentTransactions'), (snap) => {
        setTransactions(snap.docs.map((item) => {
          const data = item.data();
          return { id: item.id, orderId: String(data.orderId ?? item.id), fineId: String(data.fineId ?? ''), amount: Number(data.amount) || 0, status: String(data.status ?? 'pending'), createdAt: data.createdAt?.toDate?.() ?? null };
        })); markLoaded();
      }, fail),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [profile]);

  const filteredSessions = useMemo(() => sessions.filter((item) => sessionMatchesPeriod(item, period)).sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`)), [sessions, period]);
  const activeLabs = useMemo(() => new Set(sessions.filter((item) => item.status === 'open').map((item) => item.labId)), [sessions]);
  const studentCount = useMemo(() => new Set([...members.map((item) => item.studentId), ...labMembers.filter((item) => item.role === 'praktikan').map((item) => item.userId)]).size, [members, labMembers]);
  const periodTransactions = useMemo(() => transactions.filter((item) => dateMatchesPeriod(item.createdAt, period)).sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)), [transactions, period]);
  const periodFines = useMemo(() => fines.filter((item) => dateMatchesPeriod(item.createdAt, period)), [fines, period]);
  const paidAmount = useMemo(() => periodTransactions.filter((item) => item.status === 'success').reduce((sum, item) => sum + item.amount, 0), [periodTransactions]);
  const pendingAmount = useMemo(() => periodFines.filter((item) => item.status === 'pending').reduce((sum, item) => sum + item.amount, 0), [periodFines]);

  if (!profile || profile.role !== 'aslab') return <EmptyState icon="lock" title="Akses Aslab diperlukan" message="Masuk menggunakan akun dengan role Aslab untuk mengelola laboratorium." />;
  if (loading && labs.length === 0) return <LoadingState title="Memuat dashboard Aslab..." message="Mengambil data laboratorium, jadwal, dan distribusi praktikan." />;

  const selectedLab = labs.find((item) => item.id === selectedLabId);
  const selectedClass = classes.find((item) => item.id === selectedClassId);
  // Keep the full assignment list visible so Aslab can move people between labs.
  const selectedLabMembers = labMembers.filter((item) => item.role === distributionRole);
  const setErrorFeedback = (reason: unknown) => setFeedback(reason instanceof Error ? reason.message : 'Aksi tidak berhasil. Coba lagi.');

  const addMemberByIdentifier = async (value: string) => {
    if (!selectedLab || !selectedClass) throw new Error('Pilih mata kuliah dan laboratorium terlebih dahulu.');
    const user = users.find((item) => item.identifier.toLowerCase() === value.trim().toLowerCase() && item.role === distributionRole);
    if (!user) throw new Error(`Akun ${distributionRole} dengan NIM/NIP tersebut tidak ditemukan. Akun harus sudah terdaftar di Firebase.`);
    if (selectedLab.practicalName && selectedLab.practicalName !== selectedClass.practicalName) throw new Error('Laboratorium dan kelas harus memiliki mata kuliah yang sama.');
    const now = serverTimestamp();
    const membershipId = `${selectedLab.id}_${user.uid}`;
    const labMembershipRef = doc(getDb(), COLLECTIONS.labMembers, membershipId);
    const labMembership = { labId: selectedLab.id, userId: user.uid, role: distributionRole, identifier: user.identifier, name: user.name, classId: selectedClass.id, updatedAt: now };
    const previousAssignment = labMembers.find((item) => item.userId === user.uid && item.role === distributionRole && item.labId !== selectedLab.id);
    if (previousAssignment) {
      await deleteDoc(doc(getDb(), COLLECTIONS.labMembers, previousAssignment.id));
      if (distributionRole === 'asisten' && previousAssignment.classId && previousAssignment.classId !== selectedClass.id) {
        const oldClass = classes.find((item) => item.id === previousAssignment.classId);
        if (oldClass) await updateDoc(doc(getDb(), COLLECTIONS.classes, oldClass.id), { assistantIds: oldClass.assistantIds.filter((id) => id !== user.uid), updatedAt: now });
      }
    }
    if (distributionRole === 'praktikan') {
      const classMemberId = `${selectedClass.id}_${user.uid}`;
      const memberRef = doc(getDb(), COLLECTIONS.classMembers, classMemberId);
      const existing = await getDoc(memberRef);
      if (existing.exists()) await updateDoc(memberRef, { labId: selectedLab.id });
      else await setDoc(memberRef, { classId: selectedClass.id, className: selectedClass.name, studentId: user.uid, studentName: user.name, studentIdentifier: user.identifier, labId: selectedLab.id, createdAt: now });
    } else {
      const classRef = doc(getDb(), COLLECTIONS.classes, selectedClass.id);
      const currentAssistantIds = selectedClass.assistantIds ?? [];
      await updateDoc(classRef, { assistantIds: [...new Set([...currentAssistantIds, user.uid])], updatedAt: now });
    }
    await setDoc(labMembershipRef, { ...labMembership, createdAt: now });
  };

  const handleSingleAssignment = async () => {
    const value = identifier.trim();
    if (!value || busy) return;
    setBusy(true);
    try { await addMemberByIdentifier(value); setIdentifier(''); setFeedback(`${distributionRole === 'praktikan' ? 'Praktikan' : 'Asisten'} berhasil ditempatkan di ${selectedLab?.name}.`); }
    catch (reason) { setErrorFeedback(reason); }
    finally { setBusy(false); }
  };

  const importCsv = async (kind: 'labs' | 'praktikan' | 'asisten') => {
    const result = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain'], copyToCacheDirectory: true });
    if (result.canceled) return;
    const content = new File(result.assets[0].uri).textSync();
    const records = csvRows(content);
    if (records.length < 2) throw new Error('File CSV tidak berisi baris data.');
    const bodyRows = records.slice(1);
    if (kind === 'labs') {
      const parsed = bodyRows.map((cells, index) => ({
        key: String(index),
        identifier: cells.join('|'),
        accepted: true,
        error: !cells[0] || !cells[2] || !cells[3] || !cells[4]
          ? 'Nama, koordinat, dan radius wajib diisi.'
          : !Number.isFinite(Number(cells[2])) || !Number.isFinite(Number(cells[3])) || !Number.isFinite(Number(cells[4]))
            ? 'Latitude, longitude, dan radius harus berupa angka.'
            : undefined,
      }));
      setImportRows(parsed);
      setLabImportVisible(true);
    } else {
      const parsed = bodyRows.map((cells, index) => ({ key: String(index), identifier: cells[0] ?? '', accepted: true }));
      setDistributionRole(kind);
      setImportRows(parsed.map((row) => ({ ...row, error: users.some((user) => user.identifier.toLowerCase() === row.identifier.toLowerCase() && user.role === kind) ? undefined : `Akun ${kind} tidak ditemukan.` })));
    }
  };

  const saveMembershipImport = async () => {
    const rows = importRows.filter((item) => item.accepted && !item.error);
    if (rows.length === 0) { setFeedback('Tidak ada baris valid yang dipilih untuk diproses.'); return; }
    if (!selectedLab || !selectedClass || (selectedLab.practicalName && selectedLab.practicalName !== selectedClass.practicalName)) {
      setFeedback('Pilih kelas dan laboratorium dengan mata kuliah yang sama.');
      return;
    }
    const seen = new Set<string>();
    const issues = rows.map((row) => {
      const user = users.find((item) => item.identifier.toLowerCase() === row.identifier.trim().toLowerCase() && item.role === distributionRole);
      const key = user?.uid ?? row.identifier.toLowerCase();
      const duplicate = seen.has(key);
      seen.add(key);
      return !user ? `Akun ${distributionRole} tidak ditemukan.` : duplicate ? 'Identitas ini muncul lebih dari satu kali di file.' : undefined;
    });
    if (issues.some(Boolean)) {
      setImportRows((previous) => previous.map((row) => {
        const index = rows.findIndex((item) => item.key === row.key);
        return index >= 0 ? { ...row, error: issues[index] } : row;
      }));
      setFeedback('Periksa baris yang ditandai. Belum ada perubahan yang disimpan.');
      return;
    }
    setBusy(true);
    let success = 0;
    try {
      for (const row of rows) { await addMemberByIdentifier(row.identifier); success += 1; }
      setImportRows([]);
      setFeedback(`${success} baris berhasil diproses. Baris yang ditolak atau tidak valid dilewati.`);
    } catch (reason) { setErrorFeedback(reason); }
    finally { setBusy(false); }
  };

  const saveLabImport = async () => {
    if (!selectedClass) { setFeedback('Pilih kelas untuk menentukan mata kuliah lab.'); return; }
    const accepted = importRows.filter((item) => item.accepted && !item.error);
    if (!accepted.length) { setFeedback('Tidak ada baris lab valid yang dipilih.'); return; }
    const inputs = accepted.map((row) => {
      const [name, building, latitude, longitude, radiusMeters, description, gracePeriod, lateFineAmount] = row.identifier.split('|');
      return { name, practicalName: selectedClass.practicalName, building, latitude: Number(latitude), longitude: Number(longitude), radiusMeters: Number(radiusMeters), gracePeriodMinutes: Number(gracePeriod || 15), lateFineAmount: Number(lateFineAmount || 0), description } satisfies LabInput;
    });
    const validationMessages = inputs.map(validateLabInput);
    if (validationMessages.some(Boolean)) {
      setImportRows((previous) => previous.map((row) => {
        const index = accepted.findIndex((item) => item.key === row.key);
        return index >= 0 ? { ...row, error: validationMessages[index] ?? undefined } : row;
      }));
      setFeedback('Perbaiki baris yang ditandai sebelum menyimpan.');
      return;
    }
    setBusy(true);
    let success = 0;
    try {
      for (const input of inputs) { await createLab(input); success += 1; }
      setLabImportVisible(false); setImportRows([]); setFeedback(`${success} laboratorium untuk mata kuliah ${selectedClass.practicalName} berhasil ditambahkan.`);
    } catch (reason) { setErrorFeedback(reason); }
    finally { setBusy(false); }
  };

  const downloadTemplate = async (kind: 'labs' | 'praktikan' | 'asisten') => {
    const file = new File(Paths.cache, `template-${kind}.csv`);
    if (file.exists) file.delete();
    file.create();
    file.write(CSV_TEMPLATE[kind]);
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: `Template ${kind}` });
    else setFeedback('Fitur berbagi file tidak tersedia pada perangkat ini.');
  };

  const transferMember = async (membership: typeof labMembers[number]) => {
    if (!selectedLab || membership.labId === selectedLab.id) return;
    setBusy(true);
    try {
      if (selectedLab.practicalName && selectedClass?.practicalName !== selectedLab.practicalName) {
        throw new Error('Pilih kelas yang mata kuliahnya sesuai dengan laboratorium tujuan.');
      }
      if (membership.role === 'praktikan' && membership.classId && selectedClass?.id !== membership.classId) {
        throw new Error('Untuk memindahkan lab saja, pilih kembali kelas anggota tersebut.');
      }
      if (membership.role === 'praktikan' && membership.classId) {
        await updateDoc(doc(getDb(), COLLECTIONS.classMembers, `${membership.classId}_${membership.userId}`), { labId: selectedLab.id });
      } else if (membership.role === 'asisten' && membership.classId && selectedClass && membership.classId !== selectedClass.id) {
        const previousClass = classes.find((item) => item.id === membership.classId);
        if (previousClass) await updateDoc(doc(getDb(), COLLECTIONS.classes, previousClass.id), { assistantIds: previousClass.assistantIds.filter((id) => id !== membership.userId), updatedAt: serverTimestamp() });
        await updateDoc(doc(getDb(), COLLECTIONS.classes, selectedClass.id), { assistantIds: [...new Set([...selectedClass.assistantIds, membership.userId])], updatedAt: serverTimestamp() });
      }
      await deleteDoc(doc(getDb(), COLLECTIONS.labMembers, membership.id));
      const { id: _membershipId, ...membershipData } = membership;
      await setDoc(doc(getDb(), COLLECTIONS.labMembers, `${selectedLab.id}_${membership.userId}`), { ...membershipData, classId: selectedClass?.id ?? membership.classId, labId: selectedLab.id, updatedAt: serverTimestamp(), createdAt: serverTimestamp() });
      setFeedback(`${membership.name} dipindahkan ke ${selectedLab.name}.`);
    } catch (reason) { setErrorFeedback(reason); }
    finally { setBusy(false); }
  };

  return (
    <View style={styles.root}>
      <FlatList
        data={tab === 'overview' ? filteredSessions : tab === 'labs' ? labs : selectedLabMembers}
        keyExtractor={(item: any) => item.id}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <ConnectionBanner isOffline={false} error={error} onRetry={() => setError(null)} />
            {feedback ? <Pressable style={styles.feedback} onPress={() => setFeedback(null)}><AppIcon name="info" size={18} color={AppColors.primary} /><Text style={styles.feedbackText}>{feedback}</Text></Pressable> : null}
            <View style={styles.profileCard}>
              <View style={styles.profileRow}>
                <View style={styles.avatar}><Text style={styles.avatarText}>{getInitials(profile.name)}</Text></View>
                <View style={styles.profileInfo}><Text style={styles.greeting}>Halo, Aslab</Text><Text style={styles.name}>{profile.name}</Text><Text style={styles.meta}>{profile.identifier} · Pengelola Laboratorium</Text></View>
                <Pressable onPress={() => void logout()} style={styles.logoutButton}><Text style={styles.logoutText}>Keluar</Text></Pressable>
              </View>
              <View style={styles.statsRow}>
                <Stat icon="school" label="Laboratorium" value={labs.length} />
                <Stat icon="person" label="Praktikan" value={studentCount} />
                <Stat icon="schedule" label="Sesi Dibuka" value={sessions.filter((item) => item.status === 'open').length} />
              </View>
            </View>
            <AppButton title="Peta Laboratorium Interaktif" icon="map" variant="secondary" onPress={navigateTo.labsMap} />
            <View style={styles.tabBar}>
              <TabButton title="Ringkasan" icon="home" active={tab === 'overview'} onPress={() => setTab('overview')} />
              <TabButton title="Laboratorium" icon="school" active={tab === 'labs'} onPress={() => setTab('labs')} />
              <TabButton title="Distribusi" icon="assistant" active={tab === 'distribution'} onPress={() => setTab('distribution')} />
            </View>
            {tab === 'overview' ? (
              <>
                <View style={styles.sectionHeading}><View><Text style={styles.sectionTitle}>Kegiatan Laboratorium</Text><Text style={styles.muted}>Jadwal dan sesi dari Firestore · sinkron real-time</Text></View></View>
                <View style={styles.labOverviewList}>{labs.map((lab) => {
                  const current = sessions.find((item) => item.labId === lab.id && item.status === 'open');
                  const next = sessions.filter((item) => item.labId === lab.id && item.status === 'scheduled').sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))[0];
                  return <View key={lab.id} style={styles.labOverviewCard}><View style={styles.itemTop}><View style={{ flex: 1 }}><Text style={styles.itemTitle}>{lab.name}</Text><Text style={styles.muted}>{lab.building ?? lab.practicalName ?? 'Lokasi praktikum'}</Text></View><View style={[styles.statusPill, current && styles.statusPillActive]}><Text style={styles.statusPillText}>{current ? 'Berlangsung' : 'Tidak ada sesi aktif'}</Text></View></View><Text style={styles.itemMeta}>{current ? `Sedang berlangsung: ${current.className} · ${current.startTime}–${current.endTime}` : next ? `Berikutnya: ${next.className} · ${formatDate(next.date)} · ${formatTimeRange(next.startTime, next.endTime)}` : 'Belum ada sesi terjadwal.'}</Text></View>;
                })}</View>
                <View style={styles.segmentRow}>{PERIODS.map((item) => <Chip key={item.id} label={item.label} active={period === item.id} onPress={() => setPeriod(item.id)} />)}</View>
                <View style={styles.financeCard}><Text style={styles.financeTitle}>Ringkasan Keuangan</Text><View style={styles.financeRow}><Text style={styles.muted}>Dibayar pada periode ini</Text><Text style={styles.financeAmount}>{formatRupiah(paidAmount)}</Text></View><View style={styles.financeRow}><Text style={styles.muted}>Tagihan belum dibayar</Text><Text style={styles.pendingAmount}>{formatRupiah(pendingAmount)}</Text></View><Text style={styles.muted}>Riwayat transaksi</Text>{periodTransactions.length ? periodTransactions.slice(0, 5).map((item) => <View key={item.id} style={styles.financeRow}><Text style={styles.muted}>{item.createdAt ? `${dateKey(item.createdAt)} · ${item.orderId}` : item.orderId}</Text><Text style={item.status === 'success' ? styles.financeAmount : styles.pendingAmount}>{formatRupiah(item.amount)} · {item.status}</Text></View>) : <Text style={styles.muted}>Belum ada transaksi pada periode ini.</Text>}</View>
                <Text style={styles.sectionTitle}>{period === 'day' ? 'Jadwal Hari Ini' : period === 'week' ? 'Jadwal Minggu Ini' : 'Jadwal Bulan Ini'}</Text>
              </>
            ) : null}
            {tab === 'labs' ? (
              <>
                <View style={styles.sectionHeading}><View style={{ flex: 1 }}><Text style={styles.sectionTitle}>Kelola Laboratorium</Text><Text style={styles.muted}>Atur mata kuliah, lokasi, radius, toleransi, dan denda tetap.</Text></View><Pressable style={styles.iconButton} onPress={() => { setEditingLab(null); setLabModal(true); }}><AppIcon name="add" color={AppColors.textOnPrimary} /></Pressable></View>
                <AppButton title="Unduh Template Laboratorium CSV" variant="secondary" onPress={() => void downloadTemplate('labs')} />
                <Text style={styles.label}>Mata kuliah untuk lab yang diimpor</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>{classes.map((item) => <Chip key={item.id} label={`${item.name} · ${item.practicalName}`} active={selectedClassId === item.id} onPress={() => setSelectedClassId(item.id)} />)}</ScrollView>
                <AppButton title="Impor Laboratorium dari CSV" onPress={() => void importCsv('labs').catch(setErrorFeedback)} />
                <Text style={styles.sectionTitle}>Daftar Laboratorium ({labs.length})</Text>
              </>
            ) : null}
            {tab === 'distribution' ? (
              <>
                <View style={styles.sectionHeading}><View><Text style={styles.sectionTitle}>Distribusi Anggota</Text><Text style={styles.muted}>Akun harus sudah terdaftar di Firebase Authentication.</Text></View></View>
                <View style={styles.segmentRow}><Chip label="Praktikan" active={distributionRole === 'praktikan'} onPress={() => setDistributionRole('praktikan')} /><Chip label="Asprak" active={distributionRole === 'asisten'} onPress={() => setDistributionRole('asisten')} /></View>
                <Text style={styles.label}>Pilih mata kuliah / kelas</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>{classes.map((item) => <Chip key={item.id} label={`${item.name} · ${item.practicalName}`} active={selectedClassId === item.id} onPress={() => setSelectedClassId(item.id)} />)}</ScrollView>
                <Text style={styles.label}>Pilih laboratorium tujuan</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>{labs.map((item) => <Chip key={item.id} label={item.name} active={selectedLabId === item.id} onPress={() => setSelectedLabId(item.id)} />)}</ScrollView>
                <Text style={styles.label}>{distributionRole === 'praktikan' ? 'NIM praktikan' : 'NIP / ID asprak'}</Text>
                <View style={styles.singleRow}><TextInput value={identifier} onChangeText={setIdentifier} placeholder="Masukkan nomor identitas" placeholderTextColor={AppColors.textMuted} style={[styles.input, { flex: 1 }]} /><AppButton title={busy ? 'Menyimpan...' : 'Tambahkan'} onPress={() => void handleSingleAssignment()} disabled={busy || !selectedLab || !selectedClass} /></View>
                <View style={styles.templateRow}><AppButton title="Unduh CSV" variant="secondary" onPress={() => void downloadTemplate(distributionRole)} /><AppButton title="Pilih File CSV" variant="secondary" onPress={() => void importCsv(distributionRole).catch(setErrorFeedback)} /></View>
                {importRows.length ? <ReviewList rows={importRows} setRows={setImportRows} onSave={() => void saveMembershipImport()} busy={busy} /> : null}
                <Text style={styles.sectionTitle}>Semua Penempatan ({selectedLabMembers.length})</Text>
              </>
            ) : null}
          </View>
        }
        renderItem={({ item }: any) => tab === 'overview' ? (
          <View><View style={styles.labStatus}><View style={[styles.statusDot, activeLabs.has(item.labId) && styles.statusOpen]} /><Text style={styles.labStatusText}>{item.labName ?? 'Laboratorium'} · {item.status === 'open' ? 'Berlangsung' : item.status === 'closed' ? 'Selesai' : 'Akan datang'}</Text></View><SessionCard session={item} onPress={() => undefined} /></View>
        ) : tab === 'labs' ? (
          <View style={styles.itemCard}><View style={styles.itemTop}><View style={{ flex: 1 }}><Text style={styles.itemTitle}>{item.name}</Text><Text style={styles.muted}>{item.practicalName ?? 'Mata kuliah belum diatur'} · {item.building ?? 'Lokasi belum diisi'}</Text></View><View style={[styles.statusPill, activeLabs.has(item.id) && styles.statusPillActive]}><Text style={styles.statusPillText}>{activeLabs.has(item.id) ? 'Berlangsung' : 'Tersedia'}</Text></View></View><Text style={styles.itemMeta}>Radius {item.radiusMeters} m · Toleransi {item.gracePeriodMinutes ?? 15} menit · Denda {formatRupiah(item.lateFineAmount ?? 0)}</Text><Text style={styles.itemMeta}>{item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}</Text><View style={styles.templateRow}><AppButton title="Ubah" variant="secondary" onPress={() => { setEditingLab(item); setLabModal(true); }} /><AppButton title="Hapus" variant="ghost" onPress={() => { const linkedCount = sessions.filter((session) => session.labId === item.id).length; if (linkedCount) { setFeedback(`Lab masih dipakai oleh ${linkedCount} sesi. Pindahkan atau hapus sesi tersebut lebih dulu.`); return; } void deleteLab(item.id).then(() => setFeedback(`Laboratorium ${item.name} dihapus.`)).catch(setErrorFeedback); }} /></View></View>
        ) : (
          <View style={styles.itemCard}><View style={styles.itemTop}><View style={{ flex: 1 }}><Text style={styles.itemTitle}>{item.name}</Text><Text style={styles.muted}>{item.identifier} · {item.role === 'praktikan' ? 'Praktikan' : 'Asprak'}</Text></View><Pressable style={styles.transferButton} onPress={() => void transferMember(item)} disabled={busy || !selectedLabId || item.labId === selectedLabId}><Text style={styles.transferText}>{item.labId === selectedLabId ? 'Sudah di lab ini' : `Pindahkan ke ${labs.find((lab) => lab.id === selectedLabId)?.name ?? 'lab terpilih'}`}</Text></Pressable></View><Text style={styles.itemMeta}>Asal: {labs.find((lab) => lab.id === item.labId)?.name ?? 'Laboratorium tidak ditemukan'} · Mata kuliah: {classes.find((cls) => cls.id === item.classId)?.practicalName ?? '—'}</Text></View>
        )}
        ListEmptyComponent={<EmptyState icon={tab === 'overview' ? 'schedule' : tab === 'labs' ? 'school' : 'person'} title={tab === 'overview' ? 'Tidak ada kegiatan pada periode ini' : tab === 'labs' ? 'Belum ada laboratorium' : 'Belum ada anggota pada laboratorium'} message={tab === 'overview' ? 'Jadwal yang tersimpan akan muncul di sini.' : tab === 'labs' ? 'Tambahkan lab atau impor data dari template CSV.' : 'Tambahkan anggota satu per satu atau impor CSV.'} />}
      />

      <LabFormModal visible={labModal} initialData={editingLab} onClose={() => { setLabModal(false); setEditingLab(null); }} onSubmit={async (data: LabInput) => {
        try { if (editingLab) await updateLab(editingLab.id, data); else await createLab(data); setFeedback(editingLab ? 'Data laboratorium diperbarui.' : 'Laboratorium berhasil ditambahkan.'); }
        catch (reason) { setErrorFeedback(reason); throw reason; }
      }} />

      <Modal visible={labImportVisible} transparent animationType="slide" onRequestClose={() => setLabImportVisible(false)}>
        <View style={styles.modalBackdrop}><View style={styles.reviewModal}><View style={styles.modalHeader}><Text style={styles.modalTitle}>Tinjau Impor Laboratorium</Text><Pressable onPress={() => setLabImportVisible(false)}><AppIcon name="close" color={AppColors.text} /></Pressable></View><Text style={styles.muted}>Pilih baris yang diterima, edit kolom, dan lengkapi data sebelum disimpan. Mata kuliah memakai pilihan kelas yang aktif.</Text><ScrollView style={{ maxHeight: '70%' }}>{importRows.map((row) => <View key={row.key} style={styles.reviewRow}><Pressable onPress={() => setImportRows((prev) => prev.map((item) => item.key === row.key ? { ...item, accepted: !item.accepted } : item))}><AppIcon name={row.accepted ? 'check' : 'close'} color={row.accepted ? AppColors.success : AppColors.danger} /></Pressable><View style={{ flex: 1, gap: 6 }}>{row.identifier.split('|').map((value, column) => <TextInput key={column} value={value} placeholder={['Nama lab', 'Gedung', 'Latitude', 'Longitude', 'Radius (m)', 'Keterangan', 'Toleransi (menit)', 'Denda tetap'][column]} onChangeText={(next) => setImportRows((prev) => prev.map((item) => item.key === row.key ? { ...item, identifier: item.identifier.split('|').map((cell, index) => index === column ? next : cell).join('|'), error: undefined } : item))} style={styles.input} />)}<Text style={[styles.muted, row.error ? { color: AppColors.danger } : null]}>{row.error ?? 'Baris dapat diterima'}</Text></View></View>)}</ScrollView><AppButton title={busy ? 'Menyimpan...' : 'Simpan Baris Terpilih'} disabled={busy} onPress={() => void saveLabImport()} /></View></View>
      </Modal>
    </View>
  );
}

function Stat({ icon, label, value }: { icon: 'school' | 'person' | 'schedule'; label: string; value: number }) {
  return <View style={styles.stat}><AppIcon name={icon} size={17} color={AppColors.textOnPrimary} /><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

function TabButton({ title, icon, active, onPress }: { title: string; icon: 'home' | 'school' | 'assistant'; active: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: active }} style={[styles.tabItem, active && styles.tabItemActive]}><AppIcon name={icon} size={18} color={active ? AppColors.primary : AppColors.textMuted} /><Text style={[styles.tabText, active && styles.tabTextActive]}>{title}</Text></Pressable>;
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}><Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text></Pressable>;
}

function ReviewList({ rows, setRows, onSave, busy }: { rows: ImportedRow[]; setRows: (update: (previous: ImportedRow[]) => ImportedRow[]) => void; onSave: () => void; busy: boolean }) {
  return <View style={styles.reviewCard}><Text style={styles.sectionTitle}>Tinjau {rows.length} baris impor</Text><Text style={styles.muted}>Edit nomor identitas, lalu centang baris yang akan diterima. Baris tidak valid akan dilewati.</Text><ScrollView style={{ maxHeight: 230 }} nestedScrollEnabled>{rows.map((row) => <View key={row.key} style={styles.reviewRow}><Pressable onPress={() => setRows((previous) => previous.map((item) => item.key === row.key ? { ...item, accepted: !item.accepted } : item))}><AppIcon name={row.accepted ? 'check' : 'close'} color={row.accepted ? AppColors.success : AppColors.danger} /></Pressable><View style={{ flex: 1 }}><TextInput value={row.identifier} onChangeText={(value) => setRows((previous) => previous.map((item) => item.key === row.key ? { ...item, identifier: value, error: undefined } : item))} style={styles.input} /><Text style={[styles.muted, row.error ? { color: AppColors.danger } : null]}>{row.error ?? 'Siap diproses'}</Text></View></View>)}</ScrollView><AppButton title={busy ? 'Menyimpan...' : 'Simpan Baris Terpilih'} disabled={busy} onPress={onSave} /></View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background },
  listContent: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: Spacing.three, paddingBottom: Spacing.six },
  header: { gap: Spacing.three, marginBottom: Spacing.three },
  profileCard: { backgroundColor: AppColors.primary, experimental_backgroundImage: HeroGradient, borderRadius: Radius.xl, padding: Spacing.four, gap: Spacing.four },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  avatar: { width: 52, height: 52, borderRadius: Radius.pill, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: AppColors.textOnPrimary, fontSize: 18, fontWeight: '800' },
  profileInfo: { flex: 1 },
  greeting: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '600' },
  name: { color: AppColors.textOnPrimary, fontSize: 19, fontWeight: '800' },
  meta: { color: 'rgba(255,255,255,0.86)', fontSize: 12, marginTop: 2 },
  logoutButton: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, backgroundColor: 'rgba(255,255,255,0.18)' },
  logoutText: { color: AppColors.textOnPrimary, fontSize: 12, fontWeight: '700' },
  statsRow: { flexDirection: 'row', gap: Spacing.two },
  stat: { flex: 1, minHeight: 76, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: Radius.md, padding: Spacing.two, gap: 2, alignItems: 'center', justifyContent: 'center' },
  statValue: { color: AppColors.textOnPrimary, fontSize: 18, fontWeight: '800' },
  statLabel: { color: 'rgba(255,255,255,0.86)', fontSize: 10, fontWeight: '600', textAlign: 'center' },
  tabBar: { flexDirection: 'row', backgroundColor: AppColors.surface, padding: 5, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, gap: 4 },
  tabItem: { flex: 1, minHeight: 48, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  tabItemActive: { backgroundColor: AppColors.primarySoft },
  tabText: { color: AppColors.textMuted, fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: AppColors.primaryDark },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  sectionTitle: { color: AppColors.text, fontSize: 18, fontWeight: '800' },
  muted: { color: AppColors.textMuted, fontSize: 12, lineHeight: 18 },
  segmentRow: { flexDirection: 'row', gap: Spacing.two },
  chipScroll: { gap: Spacing.two, paddingVertical: 2 },
  chip: { borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  chipActive: { backgroundColor: AppColors.primary, borderColor: AppColors.primary },
  chipText: { color: AppColors.text, fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: AppColors.textOnPrimary },
  financeCard: { padding: Spacing.four, borderRadius: Radius.lg, backgroundColor: AppColors.surface, borderColor: AppColors.border, borderWidth: 1, gap: Spacing.two, ...CardShadow },
  financeTitle: { color: AppColors.text, fontSize: 16, fontWeight: '800' },
  financeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  financeAmount: { color: AppColors.success, fontSize: 14, fontWeight: '800' },
  pendingAmount: { color: AppColors.warning, fontSize: 14, fontWeight: '800' },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: AppColors.primarySoft, padding: Spacing.three, borderRadius: Radius.md },
  feedbackText: { color: AppColors.primaryDark, flex: 1, fontSize: 13, fontWeight: '600' },
  separator: { height: Spacing.two },
  labStatus: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 5, paddingBottom: 5 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: AppColors.warning },
  statusOpen: { backgroundColor: AppColors.success },
  labStatusText: { color: AppColors.textMuted, fontSize: 11, fontWeight: '700' },
  itemCard: { padding: Spacing.three, borderRadius: Radius.lg, backgroundColor: AppColors.surface, borderWidth: 1, borderColor: AppColors.border, gap: Spacing.two, ...CardShadow },
  labOverviewList: { gap: Spacing.two },
  labOverviewCard: { padding: Spacing.three, borderRadius: Radius.lg, backgroundColor: AppColors.surface, borderWidth: 1, borderColor: AppColors.border, gap: 8 },
  itemTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: Spacing.two },
  itemTitle: { color: AppColors.text, fontSize: 15, fontWeight: '800' },
  itemMeta: { color: AppColors.textMuted, fontSize: 12 },
  statusPill: { borderRadius: Radius.pill, paddingHorizontal: 9, paddingVertical: 5, backgroundColor: AppColors.neutralSoft },
  statusPillActive: { backgroundColor: AppColors.successSoft },
  statusPillText: { color: AppColors.textMuted, fontSize: 10, fontWeight: '700' },
  iconButton: { width: 44, height: 44, borderRadius: Radius.pill, backgroundColor: AppColors.primary, alignItems: 'center', justifyContent: 'center' },
  templateRow: { flexDirection: 'row', gap: Spacing.two },
  label: { color: AppColors.text, fontSize: 13, fontWeight: '700' },
  singleRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  input: { minHeight: 46, paddingHorizontal: 12, borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.background, color: AppColors.text, fontSize: 13 },
  transferButton: { backgroundColor: AppColors.primarySoft, paddingHorizontal: 10, paddingVertical: 8, borderRadius: Radius.md, maxWidth: 155 },
  transferText: { color: AppColors.primaryDark, fontSize: 11, fontWeight: '700', textAlign: 'center' },
  reviewCard: { padding: Spacing.three, borderRadius: Radius.lg, backgroundColor: AppColors.surface, borderWidth: 1, borderColor: AppColors.border, gap: Spacing.two },
  reviewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two, paddingVertical: Spacing.two, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: AppColors.overlay },
  reviewModal: { maxHeight: '90%', borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, backgroundColor: AppColors.surface, padding: Spacing.four, paddingBottom: Spacing.six, gap: Spacing.three },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: AppColors.text, fontSize: 18, fontWeight: '800' },
});
