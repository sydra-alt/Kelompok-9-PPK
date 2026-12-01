import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { LoadingState } from '@/components/LoadingState';
import { RolePageHeader } from '@/components/RolePageHeader';
import { SessionCard } from '@/components/SessionCard';
import { SessionFormModal, type SessionFormValues } from '@/components/SessionFormModal';
import { AppColors, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAssistantData } from '@/context/AssistantDataContext';
import { useAuth } from '@/context/AuthContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { getErrorMessage } from '@/services/errors';
import { buildNotificationFeedback } from '@/services/notification-dispatch-service';
import type { PracticeSession } from '@/types';
import { formatDate } from '@/utils/format';

type Filter = 'all' | 'upcoming' | 'open' | 'closed';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'upcoming', label: 'Akan Datang' },
  { value: 'open', label: 'Berlangsung' },
  { value: 'closed', label: 'Selesai' },
  { value: 'all', label: 'Semua' },
];

export default function AssistantSessionsScreen() {
  const { profile } = useAuth();
  const {
    classes,
    labs,
    sessions,
    attendance,
    loading,
    error,
    fromCache,
    isOffline,
    retry,
    createSession,
    updateSession,
  } = useAssistantData();
  const [filter, setFilter] = useState<Filter>('upcoming');
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingSession, setEditingSession] = useState<PracticeSession | null>(null);
  const [feedback, setFeedback] = useState<{ type: FeedbackType; title: string; message: string } | null>(null);

  const filteredSessions = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return sessions
      .filter((session) => {
        if (filter === 'upcoming') return session.status === 'scheduled';
        return filter === 'all' || session.status === filter;
      })
      .filter((session) => selectedDate === null || session.date === selectedDate)
      .filter((session) =>
        !normalizedSearch ||
        `${session.practicalName} ${session.className} ${session.labName ?? ''}`
          .toLocaleLowerCase()
          .includes(normalizedSearch),
      )
      .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`));
  }, [sessions, filter, selectedDate, search]);
  const availableDates = useMemo(
    () => [...new Set(sessions.map((session) => session.date))].sort(),
    [sessions],
  );

  const submitSession = async (data: SessionFormValues) => {
    try {
      if (editingSession) {
        const notification = await updateSession(editingSession.id, {
          practicalName: data.practicalName,
          className: data.className,
          labId: data.labId,
          labName: data.labName,
          gracePeriodMinutes: data.gracePeriodMinutes,
          date: data.date,
          startTime: data.startTime,
          endTime: data.endTime,
          topic: data.topic,
          assistantName: data.assistantName,
        });
        setFeedback(buildNotificationFeedback('Jadwal sesi diperbarui', 'Perubahan jadwal berhasil disimpan.', notification));
      } else {
        await createSession(data);
        setFeedback({ type: 'success', title: 'Sesi berhasil ditambahkan', message: `${data.practicalName} untuk ${data.className} sudah dijadwalkan.` });
      }
    } catch (submitError) {
      setFeedback({ type: 'error', title: 'Sesi gagal disimpan', message: getErrorMessage(submitError, 'Periksa jadwal, koneksi, dan izin Firebase.') });
      throw submitError;
    }
  };

  return (
    <View style={styles.root}>
      <RolePageHeader title="Sesi" />
      <FlatList
        data={filteredSessions}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={{ height: Spacing.two }} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <ConnectionBanner isOffline={isOffline} fromCache={fromCache} error={error} onRetry={retry} />
            {feedback ? <FeedbackBanner {...feedback} onClose={() => setFeedback(null)} /> : null}
            <View style={styles.heading}>
              <View style={styles.headingCopy}>
                <Text style={styles.title}>Kelola sesi praktikum</Text>
                <Text style={styles.subtitle}>Cari jadwal, buka detail, atau tambahkan sesi baru.</Text>
              </View>
              <Text style={styles.total}>{sessions.length}</Text>
            </View>
            <TextInput
              accessibilityLabel="Cari sesi praktikum"
              placeholder="Cari praktikum, kelas, atau lab"
              placeholderTextColor={AppColors.textMuted}
              value={search}
              onChangeText={setSearch}
              style={styles.search}
            />
            <View style={styles.filterRow}>
              {FILTERS.map((item) => {
                const selected = filter === item.value;
                return (
                  <Pressable
                    key={item.value}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => setFilter(item.value)}
                    style={[styles.filter, selected && styles.filterSelected]}>
                    <Text style={[styles.filterLabel, selected && styles.filterLabelSelected]}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.dateFilter}>
              <Text style={styles.dateLabel}>Tanggal</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateChips}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: selectedDate === null }}
                  onPress={() => setSelectedDate(null)}
                  style={[styles.dateChip, selectedDate === null && styles.dateChipSelected]}>
                  <Text style={[styles.dateChipText, selectedDate === null && styles.dateChipTextSelected]}>Semua</Text>
                </Pressable>
                {availableDates.map((date) => (
                  <Pressable
                    key={date}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selectedDate === date }}
                    onPress={() => setSelectedDate(date)}
                    style={[styles.dateChip, selectedDate === date && styles.dateChipSelected]}>
                    <Text style={[styles.dateChipText, selectedDate === date && styles.dateChipTextSelected]}>
                      {formatDate(date)}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
            <AppButton
              title="Tambah Sesi"
              onPress={() => {
                setEditingSession(null);
                setModalVisible(true);
              }}
            />
          </View>
        }
        renderItem={({ item }) => (
          <SessionCard
            session={item}
            onPress={() => profile && navigateTo.assistantSession(profile.uid, item.id)}
            footer={
              <Text style={styles.attendanceText}>
                {attendance.filter((record) => record.sessionId === item.id).length} praktikan hadir
              </Text>
            }
          />
        )}
        ListEmptyComponent={
          loading ? (
            <LoadingState title="Memuat daftar sesi..." />
          ) : (
            <EmptyState
              icon="schedule"
              title="Belum ada sesi pada filter ini"
              message="Buat sesi praktikum baru atau pilih filter status yang berbeda."
              actionLabel="Tambah Sesi"
              onAction={() => {
                setEditingSession(null);
                setModalVisible(true);
              }}
            />
          )
        }
      />
      <SessionFormModal
        visible={modalVisible}
        classes={classes}
        labs={labs}
        initialData={editingSession}
        defaultAssistantName={profile?.name}
        onClose={() => {
          setModalVisible(false);
          setEditingSession(null);
        }}
        onSubmit={submitSession}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.three, paddingBottom: 28 },
  header: { gap: Spacing.three, marginBottom: Spacing.two },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headingCopy: { flex: 1, gap: 4 },
  title: { color: AppColors.text, fontSize: 18, fontWeight: '800' },
  subtitle: { color: AppColors.textMuted, fontSize: 12 },
  total: { color: AppColors.primary, fontSize: 20, fontWeight: '800' },
  search: { minHeight: 48, paddingHorizontal: Spacing.three, borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, color: AppColors.text },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  filter: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  filterSelected: { borderColor: AppColors.primary, backgroundColor: AppColors.primary },
  filterLabel: { color: AppColors.neutral, fontSize: 12, fontWeight: '600' },
  filterLabelSelected: { color: AppColors.textOnPrimary },
  dateFilter: { gap: Spacing.one },
  dateLabel: { color: AppColors.textMuted, fontSize: 11, fontWeight: '700' },
  dateChips: { flexDirection: 'row', gap: Spacing.two },
  dateChip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  dateChipSelected: { borderColor: AppColors.primary, backgroundColor: AppColors.primarySoft },
  dateChipText: { color: AppColors.neutral, fontSize: 11, fontWeight: '600' },
  dateChipTextSelected: { color: AppColors.primaryDark },
  attendanceText: { color: AppColors.textMuted, fontSize: 12, fontWeight: '600' },
});
