import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { EmptyState } from '@/components/EmptyState';
import { GradientFill } from '@/components/GradientFill';
import { LoadingState } from '@/components/LoadingState';
import { SessionCard } from '@/components/SessionCard';
import { AppColors, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { matchesAslabPeriod, useAslabData, type AslabPeriod } from '@/context/AslabDataContext';
import { navigateTo } from '@/navigation/AppNavigator';
import { sortSessionsByLatestMeeting } from '@/utils/session-time';

const PERIODS: { key: AslabPeriod; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'day', label: 'Hari' },
  { key: 'week', label: 'Minggu' },
  { key: 'month', label: 'Bulan' },
];

export default function AslabActivityHistoryScreen() {
  const { sessions, loading } = useAslabData();
  const [period, setPeriod] = useState<AslabPeriod>('all');

  const filteredSessions = useMemo(
    () =>
      sortSessionsByLatestMeeting(
        sessions.filter((item) => matchesAslabPeriod(item.date, period)),
      ),
    [sessions, period],
  );

  if (loading && sessions.length === 0) {
    return <LoadingState title="Memuat riwayat aktivitas..." />;
  }

  return (
    <FlatList
      data={filteredSessions}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.content}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.filterRow}>
              {PERIODS.map((item) => {
                const active = period === item.key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setPeriod(item.key)}
                    style={[styles.filterChip, active && styles.filterChipActive]}>
                    {active ? <GradientFill variant="primary" /> : null}
                    <Text style={[styles.filterText, active && styles.filterTextActive]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      }
      renderItem={({ item }) => (
        <SessionCard session={item} onPress={() => navigateTo.aslabSession(item.id)} />
      )}
      ListEmptyComponent={
        <EmptyState
          icon="schedule"
          title="Belum ada aktivitas"
          message="Tidak ada sesi praktikum pada periode yang dipilih."
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  header: { marginBottom: Spacing.three },
  filterRow: { flexDirection: 'row', gap: Spacing.two },
  filterChip: {
    overflow: 'hidden',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  filterChipActive: {
    backgroundColor: AppColors.primary,
    borderColor: AppColors.primary,
  },
  filterText: { color: AppColors.neutral, fontSize: 13, fontWeight: '600' },
  filterTextActive: { color: AppColors.textOnPrimary, fontWeight: '700' },
  separator: { height: Spacing.two },
});
