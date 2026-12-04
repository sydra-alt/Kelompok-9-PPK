import * as DocumentPicker from 'expo-document-picker';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  query,
  writeBatch,
  } from 'firebase/firestore';
import { router,
  useLocalSearchParams } from 'expo-router';
import { useEffect,
  useMemo,
  useState } from 'react';
import {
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
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { FeedbackToastLayer } from '@/components/FeedbackToastProvider';
import { GradientFill } from '@/components/GradientFill';
import { LoadingState } from '@/components/LoadingState';
import { AppColors, CardShadow, HeroGradient, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { getDb } from '@/services/firebase';
import { COLLECTIONS, toClassMembership, toPracticeClass, toUserProfile } from '@/services/firestore-schema';
import {
  DEFAULT_LATE_FINE_AMOUNT,
  parseCoordinateInput,
  subscribeAllLabs,
} from '@/services/lab-service';
import { deleteClassWithRelatedData } from '@/services/aslab-class-service';
import type { ClassMembership, Lab, PracticeClass, UserProfile } from '@/types';

type MemberType = 'praktikan' | 'asisten';
type ReviewRow = { id: string; identifier: string; accepted: boolean; error?: string };
type MoveTarget =
  | { type: 'praktikan'; member: ClassMembership }
  | { type: 'asisten'; user: UserProfile };
type DeleteTarget =
  | { type: 'praktikan'; member: ClassMembership }
  | { type: 'asisten'; user: UserProfile };
type Feedback = { type: FeedbackType; message: string };

const MAX_IMPORT_ROWS = 450;
const STUDENT_TEMPLATE = 'NIM\n2211102001\n2211102002';
const ASSISTANT_TEMPLATE = 'NIM\nAST-01\nAST-02';

function parseIdentifiers(text: string): string[] {
  const rows: string[][] = [];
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
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error('CSV memiliki tanda kutip yang belum ditutup.');
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  if (rows.length < 2) throw new Error('CSV tidak memiliki baris data.');
  const header = (rows[0][0] ?? '').replace(/^\uFEFF/, '').trim().toLowerCase();
  if (header !== 'nim' && header !== 'identifier') {
    throw new Error('Template harus memiliki satu kolom bernama "NIM".');
  }
  if (rows.some((record) => record.length !== 1)) {
    throw new Error('Setiap baris template praktikan/asisten hanya boleh memiliki satu kolom NIM.');
  }
  return rows.slice(1).map(([identifier]) => identifier.trim());
}

async function downloadTemplate(memberType: MemberType): Promise<void> {
  const filename =
    memberType === 'praktikan' ? 'template-praktikan.csv' : 'template-asisten.csv';
  const content = memberType === 'praktikan' ? STUDENT_TEMPLATE : ASSISTANT_TEMPLATE;
  const dialogTitle =
    memberType === 'praktikan' ? 'Template praktikan CSV' : 'Template asisten CSV';

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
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
  await file.write(content);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle });
  } else {
    throw new Error('Fitur berbagi file tidak tersedia di perangkat ini.');
  }
}

async function readCsvFile(): Promise<string | null> {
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

export default function AslabClassDetailScreen() {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const { profile } = useAuth();
  const [classItem, setClassItem] = useState<PracticeClass | null>(null);
  const [labs, setLabs] = useState<Lab[]>([]);
  const [members, setMembers] = useState<ClassMembership[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeType, setActiveType] = useState<MemberType>('praktikan');
  const [identifier, setIdentifier] = useState('');
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [reviewVisible, setReviewVisible] = useState(false);
  const [moveTarget, setMoveTarget] = useState<MoveTarget | null>(null);
  const [moveSearch, setMoveSearch] = useState('');
  const [selectedDestinationId, setSelectedDestinationId] = useState('');
  const [classes, setClasses] = useState<PracticeClass[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [classDeleteStep, setClassDeleteStep] = useState<1 | 2 | null>(null);
  const [editClassVisible, setEditClassVisible] = useState(false);
  const [className, setClassName] = useState('');
  const [practicalName, setPracticalName] = useState('');
  const [labId, setLabId] = useState('');
  const [gracePeriod, setGracePeriod] = useState('15');
  const [lateFineAmount, setLateFineAmount] = useState(String(DEFAULT_LATE_FINE_AMOUNT));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  useEffect(() => {
    if (!classId || profile?.role !== 'aslab') return undefined;
    let loaded = 0;
    const markLoaded = () => {
      loaded += 1;
      if (loaded === 5) setLoading(false);
    };
    const reportError = (error: unknown) => {
      setLoading(false);
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Gagal memuat detail kelas.',
      });
    };
    const unsubscribers = [
      onSnapshot(doc(getDb(), COLLECTIONS.classes, classId), (snapshot) => {
        setClassItem(snapshot.exists() ? toPracticeClass(snapshot) : null);
        markLoaded();
      }, reportError),
      onSnapshot(query(collection(getDb(), COLLECTIONS.classMembers), where('classId', '==', classId)), (snapshot) => {
        setMembers(snapshot.docs.map(toClassMembership));
        markLoaded();
      }, reportError),
      onSnapshot(collection(getDb(), COLLECTIONS.users), (snapshot) => {
        setUsers(snapshot.docs.map(toUserProfile).filter((user): user is UserProfile => Boolean(user)));
        markLoaded();
      }, reportError),
      onSnapshot(collection(getDb(), COLLECTIONS.classes), (snapshot) => {
        setClasses(snapshot.docs.map(toPracticeClass));
        markLoaded();
      }, reportError),
      subscribeAllLabs(
        (data) => {
          setLabs(data);
          markLoaded();
        },
        reportError,
      ),
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [classId, profile?.role]);

  const assistants = useMemo(
    () => (classItem?.assistantIds ?? [])
      .map((uid) => users.find((user) => user.uid === uid))
      .filter((user): user is UserProfile => Boolean(user)),
    [classItem?.assistantIds, users],
  );
  const destinations = useMemo(() => {
    const search = moveSearch.trim().toLowerCase();
    return classes.filter((item) =>
      item.id !== classId &&
      (!search ||
        `${item.name} ${item.practicalName} ${item.labName ?? ''}`.toLowerCase().includes(search)),
    );
  }, [classId, classes, moveSearch]);

  const openClassEditor = () => {
    if (!classItem) return;
    setClassName(classItem.name);
    setPracticalName(classItem.practicalName);
    setLabId(classItem.labId ?? '');
    setGracePeriod(String(classItem.gracePeriodMinutes ?? 15));
    const currentLab = labs.find((lab) => lab.id === classItem.labId);
    setLateFineAmount(
      String(classItem.lateFineAmount ?? currentLab?.lateFineAmount ?? DEFAULT_LATE_FINE_AMOUNT),
    );
    setEditClassVisible(true);
  };

  const saveClassDetails = async () => {
    if (!classItem) return;
    const name = className.trim();
    const course = practicalName.trim();
    const selectedLab = labs.find((lab) => lab.id === labId);
    const grace = Number(gracePeriod);
    const fineAmount = parseCoordinateInput(lateFineAmount);
    if (!name || !course || !selectedLab) {
      setFeedback({ type: 'error', message: 'Nama kelas, mata kuliah, dan laboratorium wajib dipilih.' });
      return;
    }
    if (!Number.isInteger(grace) || grace < 0 || grace > 1440) {
      setFeedback({ type: 'error', message: 'Batas toleransi harus berupa bilangan bulat 0–1440 menit.' });
      return;
    }
    if (!Number.isInteger(fineAmount) || fineAmount < 0 || fineAmount > 10_000_000) {
      setFeedback({ type: 'error', message: 'Nominal denda harus bilangan bulat 0–10.000.000.' });
      return;
    }
    if (classes.some((item) =>
      item.id !== classItem.id &&
      item.name.trim().toLowerCase() === name.toLowerCase() &&
      item.practicalName.trim().toLowerCase() === course.toLowerCase(),
    )) {
      setFeedback({ type: 'error', message: 'Nama kelas tersebut sudah digunakan pada mata kuliah yang sama.' });
      return;
    }

    setBusy(true);
    try {
      await updateDoc(doc(getDb(), COLLECTIONS.classes, classItem.id), {
        name,
        practicalName: course,
        labId: selectedLab.id,
        labName: selectedLab.name,
        gracePeriodMinutes: grace,
        lateFineAmount: fineAmount,
        updatedAt: serverTimestamp(),
      });
      setEditClassVisible(false);
      setFeedback({ type: 'success', message: 'Informasi kelas berhasil diperbarui.' });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Gagal memperbarui kelas.' });
    } finally {
      setBusy(false);
    }
  };

  const confirmClassDeletion = async () => {
    if (!classItem) return;
    setBusy(true);
    try {
      await deleteClassWithRelatedData(classItem.id);
      setClassDeleteStep(null);
      router.replace('/aslab');
    } catch (error) {
      setClassDeleteStep(null);
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Gagal menghapus kelas.' });
    } finally {
      setBusy(false);
    }
  };

  const addUser = async (value: string) => {
    if (!classItem) return;
    const normalized = value.trim().toLowerCase();
    const user = users.find((item) => item.identifier.trim().toLowerCase() === normalized && item.role === activeType);
    if (!normalized || !user) {
      throw new Error(`Akun ${activeType} dengan NIM tersebut tidak ditemukan. Pastikan sudah registrasi.`);
    }
    if (activeType === 'praktikan') {
      if (members.some((item) => item.studentId === user.uid)) {
        throw new Error('Praktikan sudah terdaftar di kelas ini.');
      }
      const membershipRef = doc(getDb(), COLLECTIONS.classMembers, `${classItem.id}_${user.uid}`);
      if ((await getDoc(membershipRef)).exists()) {
        throw new Error('Praktikan sudah terdaftar di kelas ini.');
      }
      await setDoc(membershipRef, {
        classId: classItem.id,
        className: classItem.name,
        studentId: user.uid,
        studentName: user.name,
        studentIdentifier: user.identifier,
        createdAt: serverTimestamp(),
      });
    } else {
      if (classItem.assistantIds.includes(user.uid)) {
        throw new Error('Asisten sudah ditugaskan di kelas ini.');
      }
      await updateDoc(doc(getDb(), COLLECTIONS.classes, classItem.id), {
        assistantIds: [...classItem.assistantIds, user.uid],
        updatedAt: serverTimestamp(),
      });
    }
    setFeedback({ type: 'success', message: `${activeType === 'praktikan' ? 'Praktikan' : 'Asisten'} berhasil ditambahkan.` });
  };

  const saveSingle = async () => {
    setBusy(true);
    try {
      await addUser(identifier);
      setIdentifier('');
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Gagal menambahkan anggota.' });
    } finally {
      setBusy(false);
    }
  };

  const importCsv = async () => {
    const csv = await readCsvFile();
    if (csv === null) return;
    const identifiers = parseIdentifiers(csv);
    if (identifiers.length > MAX_IMPORT_ROWS) {
      throw new Error(`Impor dibatasi maksimal ${MAX_IMPORT_ROWS} baris per berkas.`);
    }
    setRows(identifiers.map((item, index) => ({ id: String(index), identifier: item, accepted: true })));
    setReviewVisible(true);
  };

  const saveImport = async () => {
    if (!classItem) return;
    const accepted = rows.filter((row) => row.accepted);
    if (accepted.length === 0) {
      setFeedback({ type: 'error', message: 'Pilih minimal satu baris untuk diproses.' });
      return;
    }
    const seen = new Set<string>();
    const errors = accepted.map((row) => {
      const key = row.identifier.trim().toLowerCase();
      if (!key || seen.has(key)) return key ? 'NIM duplikat di dalam berkas.' : 'NIM wajib diisi.';
      seen.add(key);
      const user = users.find((item) => item.identifier.trim().toLowerCase() === key && item.role === activeType);
      if (!user) return `Akun ${activeType} dengan NIM ${row.identifier || '(kosong)'} tidak ditemukan.`;
      if (activeType === 'praktikan' && members.some((item) => item.studentId === user.uid)) {
        return 'Praktikan sudah terdaftar di kelas ini.';
      }
      if (activeType === 'asisten' && classItem.assistantIds.includes(user.uid)) {
        return 'Asisten sudah ditugaskan di kelas ini.';
      }
      return undefined;
    });
    if (errors.some(Boolean)) {
      setRows((current) => {
        let acceptedIndex = 0;
        return current.map((row) => {
          if (!row.accepted) return row;
          return { ...row, error: errors[acceptedIndex++] };
        });
      });
      setFeedback({ type: 'error', message: 'Perbaiki atau tolak baris bertanda merah sebelum menyimpan.' });
      return;
    }

    setBusy(true);
    try {
      const batch = writeBatch(getDb());
      const now = serverTimestamp();
      if (activeType === 'praktikan') {
        for (const row of accepted) {
          const user = users.find((item) => item.identifier.trim().toLowerCase() === row.identifier.trim().toLowerCase() && item.role === activeType);
          if (!user) throw new Error(`Akun dengan NIM ${row.identifier} tidak ditemukan.`);
          batch.set(doc(getDb(), COLLECTIONS.classMembers, `${classItem.id}_${user.uid}`), {
            classId: classItem.id,
            className: classItem.name,
            studentId: user.uid,
            studentName: user.name,
            studentIdentifier: user.identifier,
            createdAt: now,
          });
        }
      } else {
        const assistantIds = accepted.map((row) => {
          const user = users.find((item) => item.identifier.trim().toLowerCase() === row.identifier.trim().toLowerCase() && item.role === activeType);
          if (!user) throw new Error(`Akun dengan NIM ${row.identifier} tidak ditemukan.`);
          return user.uid;
        });
        batch.update(doc(getDb(), COLLECTIONS.classes, classItem.id), {
          assistantIds: [...new Set([...classItem.assistantIds, ...assistantIds])],
          updatedAt: now,
        });
      }
      await batch.commit();
      setRows([]);
      setReviewVisible(false);
      setFeedback({ type: 'success', message: `${accepted.length} ${activeType === 'praktikan' ? 'praktikan' : 'asisten'} berhasil ditambahkan.` });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Impor anggota gagal.' });
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async () => {
    if (!classItem || !deleteTarget) return;
    setBusy(true);
    try {
      if (deleteTarget.type === 'praktikan') {
        await deleteDoc(doc(getDb(), COLLECTIONS.classMembers, deleteTarget.member.id));
      } else {
        await updateDoc(doc(getDb(), COLLECTIONS.classes, classItem.id), {
          assistantIds: classItem.assistantIds.filter((uid) => uid !== deleteTarget.user.uid),
          updatedAt: serverTimestamp(),
        });
      }
      setDeleteTarget(null);
      setFeedback({ type: 'success', message: 'Anggota berhasil dihapus dari kelas.' });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Gagal menghapus anggota.' });
    } finally {
      setBusy(false);
    }
  };

  const moveMember = async () => {
    if (!classItem || !moveTarget || !selectedDestinationId) return;
    const destination = classes.find((item) => item.id === selectedDestinationId);
    if (!destination) return;
    setBusy(true);
    try {
      const batch = writeBatch(getDb());
      const now = serverTimestamp();
      if (moveTarget.type === 'praktikan') {
        const destinationMemberRef = doc(getDb(), COLLECTIONS.classMembers, `${destination.id}_${moveTarget.member.studentId}`);
        const existingMembership = await getDoc(destinationMemberRef);
        if (existingMembership.exists()) {
          throw new Error('Praktikan sudah terdaftar di kelas tujuan.');
        }
        batch.set(destinationMemberRef, {
          classId: destination.id,
          className: destination.name,
          studentId: moveTarget.member.studentId,
          studentName: moveTarget.member.studentName,
          studentIdentifier: moveTarget.member.studentIdentifier,
          createdAt: now,
        });
        batch.delete(doc(getDb(), COLLECTIONS.classMembers, moveTarget.member.id));
      } else {
        if (destination.assistantIds.includes(moveTarget.user.uid)) {
          throw new Error('Asisten sudah ditugaskan di kelas tujuan.');
        }
        batch.update(doc(getDb(), COLLECTIONS.classes, classItem.id), {
          assistantIds: classItem.assistantIds.filter((uid) => uid !== moveTarget.user.uid),
          updatedAt: now,
        });
        batch.update(doc(getDb(), COLLECTIONS.classes, destination.id), {
          assistantIds: [...destination.assistantIds, moveTarget.user.uid],
          updatedAt: now,
        });
      }
      await batch.commit();
      setMoveTarget(null);
      setSelectedDestinationId('');
      setMoveSearch('');
      setFeedback({ type: 'success', message: `Anggota dipindahkan ke kelas ${destination.name}.` });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Gagal memindahkan anggota.' });
    } finally {
      setBusy(false);
    }
  };

  if (profile?.role !== 'aslab') {
    return <EmptyState icon="lock" title="Akses Aslab diperlukan" message="Masuk dengan akun yang memiliki role Aslab." />;
  }
  if (loading) return <LoadingState title="Memuat detail kelas..." message="Mengambil daftar praktikan dan asisten." />;
  if (!classItem) {
    return (
      <View style={styles.root}>
        {feedback ? <FeedbackBanner type={feedback.type} title="Gagal memuat kelas" message={feedback.message} onClose={() => setFeedback(null)} /> : null}
        <EmptyState icon="school" title="Kelas tidak ditemukan" message="Kelas mungkin sudah dihapus atau aksesnya tidak tersedia." />
      </View>
    );
  }

  const displayedMembers = members;
  const titleToDelete = deleteTarget?.type === 'praktikan'
    ? deleteTarget.member.studentName
    : deleteTarget?.type === 'asisten'
      ? deleteTarget.user.name
      : '';

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {feedback ? (
        <FeedbackBanner
          type={feedback.type}
          title={feedback.type === 'error' ? 'Aksi belum selesai' : 'Berhasil'}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      ) : null}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.classCard}>
          <GradientFill variant="primary" />
          <View style={styles.classCardHeader}>
            <Text style={styles.className}>{classItem.name}</Text>
            <Pressable
              onPress={openClassEditor}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Edit informasi kelas ${classItem.name}`}
              style={styles.classEditIconBtn}>
              <AppIcon name="edit" size={18} color={AppColors.textOnPrimary} />
            </Pressable>
          </View>
          <Text style={styles.course}>{classItem.practicalName}</Text>
          <Text style={styles.meta}>Tempat: {classItem.labName ?? 'Belum ditentukan'}</Text>
          <Text style={styles.meta}>Batas keterlambatan: {classItem.gracePeriodMinutes ?? 15} menit</Text>
          <Text style={styles.meta}>
            Nominal denda: Rp {Number(classItem.lateFineAmount ?? DEFAULT_LATE_FINE_AMOUNT).toLocaleString('id-ID')}
          </Text>
        </View>

        <View style={styles.sectionHeader}>
          <View style={styles.segment}>
            <Pressable onPress={() => setActiveType('praktikan')} style={[styles.typeButton, activeType === 'praktikan' && styles.typeButtonActive]}>
              <Text style={[styles.typeButtonText, activeType === 'praktikan' && styles.typeButtonTextActive]}>Praktikan</Text>
            </Pressable>
            <Pressable onPress={() => setActiveType('asisten')} style={[styles.typeButton, activeType === 'asisten' && styles.typeButtonActive]}>
              <Text style={[styles.typeButtonText, activeType === 'asisten' && styles.typeButtonTextActive]}>Asisten</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.addCard}>
          <Text style={styles.sectionTitle}>Tambah {activeType}</Text>
          <Text style={styles.helper}>Akun harus sudah terdaftar. Masukkan NIM untuk menambahkan satu anggota.</Text>
          <View style={styles.singleRow}>
            <TextInput
              value={identifier}
              onChangeText={setIdentifier}
              placeholder="NIM"
              placeholderTextColor={AppColors.textMuted}
              keyboardType="number-pad"
              style={[styles.input, { flex: 1 }]}
              returnKeyType="done"
              onSubmitEditing={() => void saveSingle()}
            />
            <AppButton title="Tambah" disabled={busy || !identifier.trim()} onPress={() => void saveSingle()} />
          </View>
          <AppButton
            title={`Unduh template ${activeType} CSV`}
            variant="secondary"
            onPress={() =>
              void downloadTemplate(activeType).catch((error) =>
                setFeedback({
                  type: 'error',
                  message: error instanceof Error ? error.message : 'Gagal membuat template.',
                }),
              )
            }
          />
          <AppButton
            title={`Impor ${activeType} dari CSV`}
            onPress={() =>
              void importCsv().catch((error) =>
                setFeedback({
                  type: 'error',
                  message: error instanceof Error ? error.message : 'Gagal membaca CSV.',
                }),
              )
            }
          />
        </View>

        <Text style={styles.sectionTitle}>
          {activeType === 'praktikan' ? `Daftar Praktikan (${displayedMembers.length})` : `Daftar Asisten (${assistants.length})`}
        </Text>
        {activeType === 'praktikan' ? displayedMembers.map((member) => (
          <MemberCard
            key={member.id}
            name={member.studentName}
            identifier={member.studentIdentifier}
            onMove={() => { setMoveTarget({ type: 'praktikan', member }); setSelectedDestinationId(''); }}
            onDelete={() => setDeleteTarget({ type: 'praktikan', member })}
          />
        )) : assistants.map((user) => (
          <MemberCard
            key={user.uid}
            name={user.name}
            identifier={user.identifier}
            onMove={() => { setMoveTarget({ type: 'asisten', user }); setSelectedDestinationId(''); }}
            onDelete={() => setDeleteTarget({ type: 'asisten', user })}
          />
        ))}
        {(activeType === 'praktikan' ? displayedMembers.length : assistants.length) === 0 ? (
          <EmptyState icon="person" title={`Belum ada ${activeType}`} message={`Tambahkan ${activeType} satu per satu atau melalui template CSV.`} />
        ) : null}

        <View style={styles.deleteClassFooter}>
          <Pressable
            onPress={() => setClassDeleteStep(1)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Hapus kelas ${classItem.name}`}
            style={({ pressed }) => [styles.deleteClassTextOnlyButton, pressed && { opacity: 0.7 }]}>
            <Text style={styles.deleteClassText}>Hapus Kelas</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={editClassVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditClassVisible(false)}>
        <SafeAreaView style={styles.modalBackdrop} edges={['top', 'bottom', 'left', 'right']}>
          <KeyboardAvoidingView
            style={styles.modalKeyboard}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView
              contentContainerStyle={styles.classEditCard}
              keyboardShouldPersistTaps="handled">
              <View style={styles.cardHeader}>
                <Text style={styles.sectionTitle}>Edit informasi kelas</Text>
                <Pressable
                  onPress={() => setEditClassVisible(false)}
                  disabled={busy}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Tutup"
                  style={styles.modalCloseButton}>
                  <AppIcon name="close" size={20} color={AppColors.textMuted} />
                </Pressable>
              </View>
              <Text style={styles.helper}>
                Perubahan tempat, batas toleransi, dan nominal denda akan berlaku untuk penggunaan kelas
                selanjutnya.
              </Text>
              <Text style={styles.fieldLabel}>Nama kelas</Text>
              <TextInput
                value={className}
                onChangeText={setClassName}
                placeholder="Contoh: PPK A1"
                placeholderTextColor={AppColors.textMuted}
                style={styles.input}
              />
              <Text style={styles.fieldLabel}>Mata kuliah</Text>
              <TextInput
                value={practicalName}
                onChangeText={setPracticalName}
                placeholder="Contoh: Pengembangan Platform Khusus"
                placeholderTextColor={AppColors.textMuted}
                style={styles.input}
              />
              <Text style={styles.fieldLabel}>Tempat</Text>
              <View style={styles.labOptions}>
                {labs.map((lab) => {
                  const selected = lab.id === labId;
                  return (
                    <Pressable
                      key={lab.id}
                      onPress={() => setLabId(lab.id)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      style={[styles.labOption, selected && styles.labOptionSelected]}>
                      <Text style={[styles.labOptionText, selected && styles.labOptionTextSelected]}>
                        {lab.name}
                      </Text>
                    </Pressable>
                  );
                })}
                {labs.length === 0 ? (
                  <Text style={styles.helper}>Tambahkan laboratorium sebelum mengedit kelas.</Text>
                ) : null}
              </View>
              <View style={styles.twoColumnRow}>
                <View style={styles.twoColumnField}>
                  <Text style={styles.fieldLabel}>Batas toleransi (menit)</Text>
                  <TextInput
                    value={gracePeriod}
                    onChangeText={setGracePeriod}
                    keyboardType="number-pad"
                    placeholder="15"
                    placeholderTextColor={AppColors.textMuted}
                    style={styles.input}
                  />
                </View>
                <View style={styles.twoColumnField}>
                  <Text style={styles.fieldLabel}>Nominal denda (Rp)</Text>
                  <TextInput
                    value={lateFineAmount}
                    onChangeText={setLateFineAmount}
                    keyboardType="number-pad"
                    placeholder="10000"
                    placeholderTextColor={AppColors.textMuted}
                    style={styles.input}
                  />
                </View>
              </View>
              <View style={styles.classEditActions}>
                <AppButton
                  title={busy ? 'Menyimpan...' : 'Simpan Perubahan'}
                  icon={null}
                  disabled={busy}
                  onPress={() => void saveClassDetails()}
                  style={styles.classActionButton}
                />
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
          {editClassVisible ? <FeedbackToastLayer safeAreaTop={false} /> : null}
        </SafeAreaView>
      </Modal>

      <ConfirmDeleteModal
        visible={classDeleteStep === 1}
        title="Hapus kelas?"
        message={`Kelas ${classItem.name} tetap dapat dihapus walaupun memiliki asisten atau praktikan. Data anggota, sesi, presensi, dan pengajuan izin yang terkait juga akan dihapus.`}
        loading={busy}
        onCancel={() => setClassDeleteStep(null)}
        onConfirm={() => setClassDeleteStep(2)}
      />
      <ConfirmDeleteModal
        visible={classDeleteStep === 2}
        title="Konfirmasi kedua: hapus permanen?"
        message={`Ini adalah langkah terakhir. Kelas ${classItem.name} beserta data terkait akan dihapus permanen dan tidak dapat dipulihkan.`}
        loading={busy}
        onCancel={() => setClassDeleteStep(null)}
        onConfirm={() => void confirmClassDeletion()}
      />

      <Modal visible={reviewVisible} transparent animationType="slide" onRequestClose={() => setReviewVisible(false)}>
        <SafeAreaView style={[styles.modalBackdrop, styles.bottomSheetBackdrop]} edges={['top', 'bottom', 'left', 'right']}>
          <KeyboardAvoidingView style={[styles.modalKeyboard, styles.bottomSheetKeyboard]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={styles.moveSheet}>
              <View style={styles.cardHeader}>
                <Text style={styles.sectionTitle}>Tinjau {rows.length} baris NIM</Text>
                <Pressable onPress={() => setReviewVisible(false)} accessibilityRole="button"><AppIcon name="close" color={AppColors.text} /></Pressable>
              </View>
              <Text style={styles.helper}>Tolak baris yang tidak ingin diimpor. Perbaiki NIM yang salah sebelum menyimpan.</Text>
              <ScrollView style={styles.reviewList} keyboardShouldPersistTaps="handled">
                {rows.map((row) => {
                  const matchedUser = users.find(
                    (user) =>
                      user.identifier.trim().toLowerCase() === row.identifier.trim().toLowerCase() &&
                      user.role === activeType,
                  );
                  return (
                    <View key={row.id} style={styles.reviewRow}>
                      <Pressable
                        onPress={() => setRows((current) => current.map((item) => item.id === row.id ? { ...item, accepted: !item.accepted, error: undefined } : item))}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: row.accepted }}>
                        <AppIcon name={row.accepted ? 'check' : 'close'} color={row.accepted ? AppColors.success : AppColors.danger} />
                      </Pressable>
                      <View style={{ flex: 1 }}>
                        <TextInput
                          value={row.identifier}
                          onChangeText={(value) => setRows((current) => current.map((item) => item.id === row.id ? { ...item, identifier: value, error: undefined } : item))}
                          placeholder="NIM"
                          placeholderTextColor={AppColors.textMuted}
                          keyboardType="number-pad"
                          style={[styles.input, row.error ? styles.invalid : null]}
                        />
                        <Text style={styles.memberName}>
                          {matchedUser ? `Nama: ${matchedUser.name}` : `Nama ${activeType} tidak ditemukan`}
                        </Text>
                        <Text style={[styles.helper, row.error ? styles.errorText : null]}>{row.error ?? (row.accepted ? 'Akan diimpor' : 'Baris ditolak')}</Text>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
              <AppButton title={busy ? 'Menyimpan...' : `Terima ${rows.filter((row) => row.accepted).length} baris`} disabled={busy} onPress={() => void saveImport()} />
            </View>
          </KeyboardAvoidingView>
          {reviewVisible ? <FeedbackToastLayer safeAreaTop={false} /> : null}
        </SafeAreaView>
      </Modal>

      <Modal visible={Boolean(moveTarget)} transparent animationType="slide" onRequestClose={() => setMoveTarget(null)}>
        <SafeAreaView style={[styles.modalBackdrop, styles.bottomSheetBackdrop]} edges={['top', 'bottom', 'left', 'right']}>
          <KeyboardAvoidingView style={[styles.modalKeyboard, styles.bottomSheetKeyboard]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <View style={styles.moveSheet}>
              <View style={styles.cardHeader}>
                <Text style={styles.sectionTitle}>Pindahkan {moveTarget?.type === 'praktikan' ? 'praktikan' : 'asisten'}</Text>
                <Pressable onPress={() => setMoveTarget(null)} accessibilityRole="button"><AppIcon name="close" color={AppColors.text} /></Pressable>
              </View>
              <Text style={styles.helper}>
                Perpindahan ini memindahkan penempatan anggota antar-laboratorium/kelas tanpa memindahkan jadwal sesi praktikum.
              </Text>
              <View style={styles.searchRow}>
                <AppIcon name="search" color={AppColors.textMuted} />
                <TextInput value={moveSearch} onChangeText={setMoveSearch} placeholder="Cari nama kelas, mata kuliah, atau lab" placeholderTextColor={AppColors.textMuted} style={styles.searchInput} />
              </View>
              <ScrollView style={styles.destinationList} keyboardShouldPersistTaps="handled">
                {destinations.map((destination) => (
                  <Pressable key={destination.id} onPress={() => setSelectedDestinationId(destination.id)} style={[styles.destinationCard, selectedDestinationId === destination.id && styles.destinationCardSelected]}>
                    <Text style={styles.destinationName}>{destination.name}</Text>
                    <Text style={styles.helper}>
                      {destination.practicalName} · Lab: {destination.labName ?? 'Belum dipilih'}
                    </Text>
                  </Pressable>
                ))}
                {destinations.length === 0 ? <Text style={styles.helper}>Tidak ada kelas yang cocok.</Text> : null}
              </ScrollView>
              <AppButton title="Pindahkan" disabled={busy || !selectedDestinationId} onPress={() => void moveMember()} />
            </View>
          </KeyboardAvoidingView>
          {moveTarget ? <FeedbackToastLayer safeAreaTop={false} /> : null}
        </SafeAreaView>
      </Modal>

      <ConfirmDeleteModal
        visible={Boolean(deleteTarget)}
        title="Hapus anggota dari kelas?"
        message={`${titleToDelete} akan dihapus dari kelas ini. Akun pengguna tidak akan dihapus.`}
        loading={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void removeMember()}
      />
    </KeyboardAvoidingView>
  );
}

function MemberCard({
  name,
  identifier,
  onMove,
  onDelete,
}: {
  name: string;
  identifier: string;
  onMove: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={styles.memberCard}>
      <View style={styles.memberIdentity}>
        <Text style={styles.memberName}>{name}</Text>
        <Text style={styles.helper}>NIM {identifier}</Text>
      </View>
      <Pressable onPress={onMove} accessibilityRole="button" accessibilityLabel={`Pindahkan ${name}`} style={styles.iconButton}>
        <AppIcon name="swap" color={AppColors.primary} />
      </Pressable>
      <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel={`Hapus ${name}`} style={styles.iconButton}>
        <AppIcon name="delete" color={AppColors.danger} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: Spacing.three, paddingBottom: Spacing.six, gap: Spacing.three },
  classCard: { overflow: 'hidden', backgroundColor: AppColors.primary, borderRadius: Radius.xl, padding: Spacing.four, gap: Spacing.two, ...CardShadow },
  classCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  classEditIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  classActionButton: { flex: 1 },
  deleteClassFooter: {
    alignItems: 'center',
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
  },
  deleteClassTextOnlyButton: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    backgroundColor: 'transparent',
  },
  deleteClassText: { color: AppColors.danger, fontSize: 14, fontWeight: '700' },
  className: { flex: 1, color: AppColors.textOnPrimary, fontSize: 24, fontWeight: '800' },
  course: { color: AppColors.textOnPrimary, fontSize: 16, fontWeight: '700' },
  meta: { color: 'rgba(255,255,255,.85)', fontSize: 13 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  segment: { flexDirection: 'row', gap: Spacing.two, backgroundColor: AppColors.surface, borderRadius: Radius.lg, padding: 4, borderWidth: 1, borderColor: AppColors.border },
  typeButton: { flex: 1, minHeight: 42, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  typeButtonActive: { backgroundColor: AppColors.primary, experimental_backgroundImage: HeroGradient },
  typeButtonText: { color: AppColors.textMuted, fontSize: 13, fontWeight: '700' },
  typeButtonTextActive: { color: AppColors.textOnPrimary },
  addCard: { padding: Spacing.three, gap: Spacing.two, backgroundColor: AppColors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border },
  sectionTitle: { color: AppColors.text, fontSize: 18, fontWeight: '800' },
  helper: { color: AppColors.textMuted, fontSize: 12, lineHeight: 18 },
  singleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  input: { minHeight: 46, paddingHorizontal: 12, borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.background, color: AppColors.text, fontSize: 14 },
  fieldLabel: { color: AppColors.text, fontSize: 13, fontWeight: '700', marginTop: Spacing.one },
  classEditCard: { padding: Spacing.four, gap: Spacing.two, backgroundColor: AppColors.modalSurface, borderRadius: Radius.xl },
  modalCloseButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: AppColors.neutralSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  twoColumnRow: { flexDirection: 'row', gap: Spacing.two },
  twoColumnField: { flex: 1, gap: 4 },
  classEditActions: { marginTop: Spacing.two },
  labOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  labOption: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, borderRadius: Radius.pill, borderWidth: 1, borderColor: AppColors.border },
  labOptionSelected: { borderColor: AppColors.primary, backgroundColor: AppColors.primarySoft },
  labOptionText: { color: AppColors.textMuted, fontSize: 13, fontWeight: '600' },
  labOptionTextSelected: { color: AppColors.primary, fontWeight: '800' },
  memberCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, backgroundColor: AppColors.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border },
  memberIdentity: { flex: 1, gap: 3 },
  memberName: { color: AppColors.text, fontSize: 15, fontWeight: '700' },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: AppColors.background },
  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.three, backgroundColor: AppColors.overlay },
  modalKeyboard: { width: '100%', maxWidth: 560, justifyContent: 'center' },
  reviewCard: { maxHeight: '90%', backgroundColor: AppColors.modalSurface, borderRadius: Radius.xl, padding: Spacing.four, gap: Spacing.three },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  reviewList: { maxHeight: '55%' },
  reviewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two, paddingVertical: Spacing.two, borderBottomWidth: 1, borderBottomColor: AppColors.border },
  invalid: { borderColor: AppColors.danger },
  errorText: { color: AppColors.danger },
  bottomSheetBackdrop: { justifyContent: 'flex-end', padding: 0 },
  bottomSheetKeyboard: { flex: 1, justifyContent: 'flex-end' },
  moveSheet: { maxHeight: '85%', padding: Spacing.four, paddingBottom: Spacing.four, gap: Spacing.three, backgroundColor: AppColors.modalSurface, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl },
  searchRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, borderWidth: 1, borderColor: AppColors.border, borderRadius: Radius.md },
  searchInput: { flex: 1, minHeight: 46, color: AppColors.text, fontSize: 14 },
  destinationList: { maxHeight: '60%' },
  destinationCard: { padding: Spacing.three, borderWidth: 1, borderColor: AppColors.border, borderRadius: Radius.md, marginBottom: Spacing.two },
  destinationCardSelected: { borderColor: AppColors.primary, backgroundColor: AppColors.primarySoft },
  destinationName: { color: AppColors.text, fontSize: 14, fontWeight: '700' },
});
