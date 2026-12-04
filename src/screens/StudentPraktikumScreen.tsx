import {
  useMemo,
  useState } from 'react';
import { FlatList,
  Pressable,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text, AppTextInput as TextInput } from '@/components/app-text';
import { AppIcon } from '@/components/AppIcon';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { RolePageHeader } from '@/components/RolePageHeader';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useStudentData } from '@/context/StudentDataContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { sortSessionsByLatestMeeting } from '@/utils/session-time';

export default function StudentPraktikumScreen() {
  const {
    memberships,
    classes,
    labs,
    sessions,
    attendance,
    loading,
    error,
    fromCache,
    isOffline,
    retry,
  } = useStudentData();

  const [search, setSearch] = useState('');

  const classesWithDetails = useMemo(
    () => memberships
      .map((membership) => {
        const classInfo = classes.find((item) => item.id === membership.classId);
        const classSessions = sortSessionsByLatestMeeting(
          sessions.filter((session) => session.classId === membership.classId),
        );
        const place = classInfo?.labName
          ?? labs.find((lab) => lab.id === classInfo?.labId)?.name
          ?? classSessions[0]?.labName
          ?? 'Lokasi belum ditentukan';
        return {
          membership,
          classInfo,
          classSessions,
          place,
          assistantName: classSessions.find((session) => session.assistantName)?.assistantName ?? 'Belum ditentukan',
        };
      })
      .filter((item) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          item.membership.className.toLowerCase().includes(q) ||
          (item.classInfo?.practicalName ?? '').toLowerCase().includes(q)
        );
      }),
    [memberships, classes, sessions, labs, search],
  );
  const sessionIds = new Set(sessions.map((session) => session.id));
  const presentCount = attendance.filter((record) =>
    sessionIds.has(record.sessionId) &&
    record.attendanceStatus !== 'late' &&
    record.attendanceStatus !== 'excused_absence',
  ).length;

  return (
    <View style={styles.root}>
      <RolePageHeader title="Praktikum" />
      <FlatList
        data={classesWithDetails}
        keyExtractor={(item) => item.membership.classId}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <ConnectionBanner isOffline={isOffline} fromCache={fromCache} error={error} onRetry={retry} />
            <View style={styles.summaryCard}>
              <SummaryItem label="Kelas saya" value={memberships.length} />
              <SummaryItem label="Total pertemuan" value={sessions.length} />
              <SummaryItem label="Hadir" value={presentCount} />
            </View>
            <View style={styles.searchWrap}>
              <AppIcon name="search" size={18} color={AppColors.textMuted} />
              <TextInput
                accessibilityLabel="Cari kelas praktikum"
                placeholder="Cari nama kelas atau praktikum"
                placeholderTextColor={AppColors.textMuted}
                value={search}
                onChangeText={setSearch}
                style={styles.searchInput}
              />
            </View>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Kelas Saya</Text>
              <Text style={styles.muted}>{classesWithDetails.length} kelas</Text>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            testID={`student-class-${item.membership.classId}`}
            accessibilityRole="button"
            onPress={() => navigateTo.studentClass(item.membership.classId)}
            style={({ pressed }) => [styles.classCard, pressed && styles.pressed]}>
            <View style={styles.classHeader}>
              <View style={styles.classIcon}>
                <AppIcon name="school" size={20} color={AppColors.primary} />
              </View>
              <View style={styles.classTitleBlock}>
                <Text style={styles.className}>{item.membership.className}</Text>
                <Text style={styles.classMeta}>{item.classInfo?.practicalName ?? 'Kelas praktikum'}</Text>
              </View>
              <View style={styles.sessionCount}>
                <Text style={styles.sessionCountValue}>{item.classSessions.length}</Text>
                <Text style={styles.sessionCountLabel}>pertemuan</Text>
              </View>
            </View>
            <InfoRow icon="location" label="Tempat" value={item.place} />
            <InfoRow icon="assistant" label="Asisten" value={item.assistantName} />
            <View style={styles.cardFooter}>
              <Text style={styles.detailText}>Lihat jadwal kelas</Text>
              <AppIcon name="arrowRight" size={17} color={AppColors.primary} />
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          loading ? (
            <LoadingState title="Memuat kelas praktikum..." />
          ) : (
            <EmptyState
              icon="school"
              title={error ? 'Kelas belum tersedia' : 'Belum terdaftar di kelas'}
              message={error ?? 'Kelas yang terdaftar untuk akunmu akan tampil di sini.'}
              actionLabel={error ? 'Coba Lagi' : undefined}
              onAction={error ? retry : undefined}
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

function InfoRow({ icon, label, value }: { icon: 'location' | 'assistant'; label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <AppIcon name={icon} size={16} color={AppColors.textMuted} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.three, paddingBottom: 32 },
  header: { gap: Spacing.three, marginBottom: Spacing.three },
  summaryCard: { flexDirection: 'row', padding: Spacing.three, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, ...CardShadow },
  summaryItem: { flex: 1, alignItems: 'center', gap: 3 },
  summaryValue: { color: AppColors.primary, fontSize: 20, fontWeight: '800' },
  summaryLabel: { color: AppColors.textMuted, fontSize: 11, textAlign: 'center' },
  searchWrap: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  searchInput: {
    flex: 1,
    minHeight: 46,
    color: AppColors.text,
  },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: AppColors.text, fontSize: 17, fontWeight: '800' },
  muted: { color: AppColors.textMuted, fontSize: 12 },
  separator: { height: Spacing.three },
  classCard: { gap: Spacing.two + 2, padding: Spacing.three + 2, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, ...CardShadow },
  classHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  classIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, backgroundColor: AppColors.primarySoft },
  classTitleBlock: { flex: 1, gap: 3 },
  className: { color: AppColors.text, fontSize: 16, fontWeight: '800' },
  classMeta: { color: AppColors.textMuted, fontSize: 12 },
  sessionCount: { alignItems: 'center', paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, borderRadius: Radius.md, backgroundColor: AppColors.background },
  sessionCountValue: { color: AppColors.primary, fontSize: 17, fontWeight: '800' },
  sessionCountLabel: { color: AppColors.textMuted, fontSize: 9, fontWeight: '700' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  infoLabel: { width: 56, color: AppColors.textMuted, fontSize: 12 },
  infoValue: { flex: 1, color: AppColors.text, fontSize: 12, fontWeight: '600' },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: AppColors.border },
  detailText: { color: AppColors.primary, fontSize: 12, fontWeight: '800' },
  pressed: { opacity: 0.8 },
});
