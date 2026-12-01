import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { RolePageHeader } from '@/components/RolePageHeader';
import { SessionCard } from '@/components/SessionCard';
import { AppIcon } from '@/components/AppIcon';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useStudentData } from '@/context/StudentDataContext';
import { navigateTo } from '@/navigation/AppNavigator';
import type { SessionStatus } from '@/types';

type Filter = 'all' | SessionStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'scheduled', label: 'Akan Datang' },
  { value: 'open', label: 'Berlangsung' },
  { value: 'closed', label: 'Selesai' },
];

export default function StudentPraktikumScreen() {
  const { profile } = useAuth();
  const {
    memberships,
    classes,
    sessions,
    attendance,
    permissionRequests,
    loading,
    error,
    fromCache,
    isOffline,
    retry,
  } = useStudentData();
  const [selectedClassId, setSelectedClassId] = useState('all');
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');

  const attendedIds = useMemo(() => new Set(attendance.map((item) => item.sessionId)), [attendance]);
  const permissionBySession = useMemo(
    () => new Map(permissionRequests.map((item) => [item.sessionId, item.status])),
    [permissionRequests],
  );
  const filteredSessions = useMemo(() => {
    const normalizedQuery = search.trim().toLocaleLowerCase();
    return sessions
      .filter((session) => selectedClassId === 'all' || session.classId === selectedClassId)
      .filter((session) => filter === 'all' || session.status === filter)
      .filter((session) =>
        !normalizedQuery ||
        `${session.practicalName} ${session.className} ${session.labName ?? ''}`
          .toLocaleLowerCase()
          .includes(normalizedQuery),
      )
      .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`));
  }, [sessions, selectedClassId, filter, search]);

  return (
    <View style={styles.root}>
      <RolePageHeader title="Praktikum" />
      <FlatList
        data={filteredSessions}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={{ height: Spacing.two }} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <ConnectionBanner isOffline={isOffline} fromCache={fromCache} error={error} onRetry={retry} />
            <View style={styles.intro}>
              <View style={styles.introIcon}><AppIcon name="book" size={22} color={AppColors.primary} /></View>
              <View style={styles.introCopy}>
                <Text style={styles.title}>Kelas & jadwal praktikum</Text>
                <Text style={styles.subtitle}>Pilih kelas untuk melihat sesi dan status kehadiranmu.</Text>
              </View>
            </View>

            <View style={styles.summaryCard}>
              <SummaryItem label="Kelas diikuti" value={memberships.length} />
              <SummaryItem label="Total sesi" value={sessions.length} />
              <SummaryItem label="Hadir" value={attendance.length} />
            </View>

            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Kelas Saya</Text>
              <Text style={styles.muted}>{memberships.length} kelas</Text>
            </View>
            <View style={styles.classList}>
              {memberships.map((membership) => {
                const classInfo = classes.find((item) => item.id === membership.classId);
                const active = selectedClassId === membership.classId;
                return (
                  <Pressable
                    key={membership.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setSelectedClassId(active ? 'all' : membership.classId)}
                    style={[styles.classCard, active && styles.classCardSelected]}>
                    <View style={[styles.classIcon, active && styles.classIconSelected]}>
                      <AppIcon name="school" size={18} color={active ? AppColors.textOnPrimary : AppColors.primary} />
                    </View>
                    <View style={styles.classCopy}>
                      <Text style={styles.className}>{membership.className}</Text>
                      <Text style={styles.classMeta}>{classInfo?.practicalName ?? 'Kelas praktikum'}</Text>
                    </View>
                    <AppIcon name="arrowRight" size={17} color={active ? AppColors.primary : AppColors.textMuted} />
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => navigateTo.studentHistory(profile?.uid)}
              style={({ pressed }) => [styles.historyLink, pressed && styles.pressed]}>
              <AppIcon name="history" size={18} color={AppColors.primary} />
              <Text style={styles.historyLinkText}>Lihat semua riwayat presensi</Text>
              <AppIcon name="arrowRight" size={16} color={AppColors.primary} />
            </Pressable>

            <View style={styles.sectionHeading}>
              <View>
                <Text style={styles.sectionTitle}>Jadwal & presensi</Text>
                <Text style={styles.muted}>Ketuk sesi untuk melihat detail.</Text>
              </View>
              <Text style={styles.muted}>{filteredSessions.length} sesi</Text>
            </View>
            <TextInput
              accessibilityLabel="Cari praktikum, kelas, atau laboratorium"
              placeholder="Cari praktikum atau laboratorium"
              placeholderTextColor={AppColors.textMuted}
              value={search}
              onChangeText={setSearch}
              style={styles.search}
            />
            <View style={styles.filterRow}>
              {FILTERS.map((item) => {
                const active = filter === item.value;
                return (
                  <Pressable
                    key={item.value}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setFilter(item.value)}
                    style={[styles.filterChip, active && styles.filterChipActive]}>
                    <Text style={[styles.filterText, active && styles.filterTextActive]}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <SessionCard
            session={item}
            attended={attendedIds.has(item.id)}
            permissionStatus={permissionBySession.get(item.id)}
            onPress={() => profile && navigateTo.studentSessionDetail(profile.uid, item.id)}
          />
        )}
        ListEmptyComponent={
          loading ? (
            <LoadingState title="Memuat jadwal praktikum..." />
          ) : (
            <EmptyState
              icon="schedule"
              title={sessions.length === 0 ? 'Belum ada jadwal praktikum' : 'Tidak ada sesi yang cocok'}
              message={
                sessions.length === 0
                  ? 'Jadwal sesi akan tampil di sini setelah kelasmu memiliki sesi praktikum.'
                  : 'Coba ubah kelas, kata pencarian, atau filter status.'
              }
              actionLabel={sessions.length === 0 ? 'Muat Ulang' : 'Tampilkan Semua'}
              onAction={sessions.length === 0 ? retry : () => {
                setSelectedClassId('all');
                setFilter('all');
                setSearch('');
              }}
            />
          )
        }
      />
    </View>
  );
}

function SummaryItem({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.summaryItem}>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.three, paddingBottom: 28 },
  header: { gap: Spacing.three },
  intro: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  introIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, backgroundColor: AppColors.primarySoft },
  introCopy: { flex: 1, gap: 3 },
  title: { color: AppColors.text, fontSize: 18, fontWeight: '800' },
  subtitle: { color: AppColors.textMuted, fontSize: 12, lineHeight: 18 },
  summaryCard: { flexDirection: 'row', padding: Spacing.three, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, ...CardShadow },
  summaryItem: { flex: 1, alignItems: 'center', gap: 3 },
  summaryValue: { color: AppColors.primary, fontSize: 20, fontWeight: '800' },
  summaryLabel: { color: AppColors.textMuted, fontSize: 11, textAlign: 'center' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  sectionTitle: { color: AppColors.text, fontSize: 16, fontWeight: '800' },
  muted: { color: AppColors.textMuted, fontSize: 12 },
  classList: { gap: Spacing.two },
  classCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two + 4, borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  classCardSelected: { borderColor: AppColors.primary, backgroundColor: AppColors.primarySoft },
  classIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, backgroundColor: AppColors.primarySoft },
  classIconSelected: { backgroundColor: AppColors.primary },
  classCopy: { flex: 1, gap: 3 },
  className: { color: AppColors.text, fontSize: 14, fontWeight: '700' },
  classMeta: { color: AppColors.textMuted, fontSize: 12 },
  historyLink: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 48, paddingHorizontal: Spacing.three, borderRadius: Radius.md, backgroundColor: AppColors.primarySoft },
  historyLinkText: { flex: 1, color: AppColors.primaryDark, fontSize: 13, fontWeight: '700' },
  search: { minHeight: 48, paddingHorizontal: Spacing.three, borderRadius: Radius.md, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, color: AppColors.text },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  filterChip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  filterChipActive: { borderColor: AppColors.primary, backgroundColor: AppColors.primary },
  filterText: { color: AppColors.neutral, fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: AppColors.textOnPrimary },
  pressed: { opacity: 0.75 },
});
