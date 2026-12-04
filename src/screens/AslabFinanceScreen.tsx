import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { EmptyState } from '@/components/EmptyState';
import { GradientFill } from '@/components/GradientFill';
import { LoadingState } from '@/components/LoadingState';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import {
  aslabDateKey,
  formatRupiah,
  matchesAslabPeriod,
  useAslabData,
  type AslabPeriod,
  type FinanceHistoryItem,
} from '@/context/AslabDataContext';
import { formatJakartaDateTime } from '@/utils/format';

const PERIODS: { key: AslabPeriod; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'day', label: 'Hari' },
  { key: 'week', label: 'Minggu' },
  { key: 'month', label: 'Bulan' },
];

const FINANCE_STATUS_META: Record<
  FinanceHistoryItem['status'],
  { label: string; color: string; background: string }
> = {
  success: { label: 'Terbayar', color: AppColors.success, background: AppColors.successSoft },
  pending: { label: 'Tertunda', color: AppColors.warning, background: AppColors.warningSoft },
  failed: { label: 'Gagal', color: AppColors.danger, background: AppColors.dangerSoft },
};

export default function AslabFinanceScreen() {
  const { fines, payments, financeItems, loading } = useAslabData();
  const [period, setPeriod] = useState<AslabPeriod>('all');

  const filteredItems = useMemo(
    () =>
      financeItems.filter((item) => matchesAslabPeriod(aslabDateKey(item.timestamp), period)),
    [financeItems, period],
  );

  const paidAmount = useMemo(
    () =>
      payments
        .filter((item) => {
          const refDate = item.paidAt ?? item.createdAt;
          return item.status === 'success' && refDate && matchesAslabPeriod(aslabDateKey(refDate), period);
        })
        .reduce((total, item) => total + item.amount, 0),
    [payments, period],
  );

  const unpaidAmount = useMemo(
    () =>
      fines
        .filter((item) => item.status === 'pending' && item.createdAt && matchesAslabPeriod(aslabDateKey(item.createdAt), period))
        .reduce((total, item) => total + item.amount, 0),
    [fines, period],
  );

  const failedAmount = useMemo(
    () =>
      payments
        .filter((item) => {
          const refDate = item.paidAt ?? item.createdAt;
          return item.status === 'failed' && refDate && matchesAslabPeriod(aslabDateKey(refDate), period);
        })
        .reduce((total, item) => total + item.amount, 0),
    [payments, period],
  );

  if (loading && financeItems.length === 0) {
    return <LoadingState title="Memuat keuangan denda..." />;
  }

  return (
    <FlatList
      data={filteredItems}
      keyExtractor={(item) => item.key}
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

          <View style={styles.financeGrid}>
            <FinanceStat label="Terbayar" value={formatRupiah(paidAmount)} color={AppColors.success} />
            <FinanceStat label="Tertunda" value={formatRupiah(unpaidAmount)} color={AppColors.warning} />
            <FinanceStat label="Gagal" value={formatRupiah(failedAmount)} color={AppColors.danger} />
          </View>
        </View>
      }
      renderItem={({ item }) => {
        const meta = FINANCE_STATUS_META[item.status];
        return (
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.copy}>
                <Text style={styles.title} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.subtitle} numberOfLines={1}>
                  {item.subtitle}
                </Text>
                <Text style={styles.date}>{formatJakartaDateTime(item.timestamp)}</Text>
              </View>
              <View style={styles.right}>
                <Text style={styles.amount}>{formatRupiah(item.amount)}</Text>
                <View style={[styles.badge, { backgroundColor: meta.background }]}>
                  <Text style={[styles.badgeText, { color: meta.color }]}>{meta.label}</Text>
                </View>
              </View>
            </View>
          </View>
        );
      }}
      ListEmptyComponent={
        <EmptyState
          icon="receipt"
          title="Belum ada transaksi denda"
          message="Tidak ada catatan denda atau pembayaran pada periode yang dipilih."
        />
      }
    />
  );
}

function FinanceStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.financeStat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, { color }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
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
  header: { gap: Spacing.three, marginBottom: Spacing.three },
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
  financeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  financeStat: {
    flexGrow: 1,
    flexBasis: 100,
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
    gap: 4,
    ...CardShadow,
  },
  statLabel: { color: AppColors.textMuted, fontSize: 11, fontWeight: '700' },
  statValue: { fontSize: 15, fontWeight: '800' },
  card: {
    padding: Spacing.three,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
    ...CardShadow,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  copy: { flex: 1, gap: 3 },
  title: { color: AppColors.text, fontSize: 14, fontWeight: '700' },
  subtitle: { color: AppColors.textMuted, fontSize: 12 },
  date: { color: AppColors.textMuted, fontSize: 11 },
  right: { alignItems: 'flex-end', gap: 6 },
  amount: { color: AppColors.text, fontSize: 14, fontWeight: '800' },
  badge: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  separator: { height: Spacing.two },
});
