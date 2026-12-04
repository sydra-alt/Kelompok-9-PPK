import {
  useMemo,
  useState } from 'react';
import { FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { ConnectionBanner } from '@/components/ConnectionBanner';
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner, type FeedbackType } from '@/components/FeedbackBanner';
import { LoadingState } from '@/components/LoadingState';
import { PermissionDecisionModal } from '@/components/PermissionDecisionModal';
import { AiSentimentChip, PermissionStatusBadge } from '@/components/PermissionStatusBadge';
import { RolePageHeader } from '@/components/RolePageHeader';
import { AppColors, CardShadow, HeroGradient, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAssistantData } from '@/context/AssistantDataContext';
import type { PermissionRequest, PermissionStatus } from '@/types';
import { buildNotificationFeedback } from '@/services/notification-dispatch-service';
import { formatActivityDateTime, formatDate } from '@/utils/format';

type Filter = 'all' | PermissionStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'pending', label: 'Menunggu' },
  { value: 'approved', label: 'Diterima' },
  { value: 'rejected', label: 'Ditolak' },
  { value: 'all', label: 'Semua' },
];

export default function AssistantPermissionsScreen() {
  const { permissionRequests, loading, error, fromCache, isOffline, retry, decidePermission } = useAssistantData();
  const [filter, setFilter] = useState<Filter>('pending');
  const [selectedRequest, setSelectedRequest] = useState<PermissionRequest | null>(null);
  const [feedback, setFeedback] = useState<{ type: FeedbackType; title: string; message: string } | null>(null);
  const filteredRequests = useMemo(() => {
    const base = filter === 'all'
      ? [...permissionRequests]
      : permissionRequests.filter((request) => request.status === filter);
    return base.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  }, [permissionRequests, filter]);
  const pendingCount = permissionRequests.filter((request) => request.status === 'pending').length;

  const onDecide = async (requestId: string, decision: PermissionStatus, note?: string) => {
    const result = await decidePermission(requestId, decision, note);
    setFeedback(buildNotificationFeedback(
      'Keputusan izin tersimpan',
      `Pengajuan izin berhasil ${decision === 'approved' ? 'diterima' : 'ditolak'}.`,
      result,
    ));
  };

  return (
    <View style={styles.root}>
      <RolePageHeader title="Pengajuan Izin" />
      <FlatList
        data={filteredRequests}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={{ height: Spacing.two }} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <ConnectionBanner isOffline={isOffline} fromCache={fromCache} error={error} onRetry={retry} />
            {feedback ? <FeedbackBanner {...feedback} onClose={() => setFeedback(null)} /> : null}
            <View style={styles.summaryCard}>
              <View style={styles.summaryIcon}><Text style={styles.summaryIconText}>!</Text></View>
              <View style={styles.summaryCopy}>
                <Text style={styles.summaryTitle}>Pemeriksaan pengajuan izin</Text>
                <Text style={styles.summarySubtitle}>Tinjau alasan dan hasil AI sebagai informasi pendukung.</Text>
              </View>
              <Text style={styles.pendingCount}>{pendingCount}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.filterRow}>
              {FILTERS.map((item) => {
                const active = filter === item.value;
                return (
                  <Pressable
                    key={item.value}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setFilter(item.value)}
                    style={[styles.filter, active && styles.filterActive]}>
                    <Text style={[styles.filterText, active && styles.filterTextActive]}>{item.label}</Text>
                  </Pressable>
                );
              })}
              </View>
            </ScrollView>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedRequest(item)}
            style={({ pressed }) => [styles.permissionCard, pressed && styles.pressed]}>
            <View style={styles.cardHeader}>
              <View style={styles.studentInfo}>
                <Text style={styles.studentName}>{item.studentName}</Text>
                <Text style={styles.meta}>NIM {item.studentIdentifier} ({item.className})</Text>
              </View>
              <PermissionStatusBadge status={item.status} />
            </View>
            <View style={styles.practiceRow}>
              <Text style={styles.practiceName}>{item.practicalName}</Text>
              <Text style={styles.meta}>{formatDate(item.sessionDate)}</Text>
            </View>
            <View style={styles.reasonBox}>
              <Text style={styles.reasonLabel}>Alasan</Text>
              <Text style={styles.reason} numberOfLines={3}>{item.reason}</Text>
            </View>
            <AiSentimentChip classification={item.aiClassification} />
            <View style={styles.cardFooter}>
              <Text style={styles.meta}>Diajukan {formatActivityDateTime(item.createdAt)}</Text>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          loading ? (
            <LoadingState title="Memuat pengajuan izin..." />
          ) : (
            <EmptyState
              icon="permission"
              title="Tidak ada pengajuan"
              message={filter === 'pending' ? 'Belum ada izin yang menunggu pemeriksaan.' : 'Tidak ada pengajuan pada status ini.'}
            />
          )
        }
      />
      <PermissionDecisionModal
        visible={Boolean(selectedRequest)}
        request={selectedRequest}
        onClose={() => setSelectedRequest(null)}
        onDecide={onDecide}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.three, paddingBottom: 28 },
  header: { gap: Spacing.three, marginBottom: Spacing.two },
  summaryCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, ...CardShadow },
  summaryIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, backgroundColor: AppColors.warningSoft },
  summaryIconText: { color: AppColors.warning, fontSize: 18, fontWeight: '900' },
  summaryCopy: { flex: 1, gap: 3 },
  summaryTitle: { color: AppColors.text, fontSize: 14, fontWeight: '800' },
  summarySubtitle: { color: AppColors.textMuted, fontSize: 11, lineHeight: 16 },
  pendingCount: { color: AppColors.warning, fontSize: 21, fontWeight: '800' },
  filterRow: { flexDirection: 'row', gap: Spacing.two },
  filter: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface },
  filterActive: { borderColor: AppColors.primary, backgroundColor: AppColors.primary, experimental_backgroundImage: HeroGradient },
  filterText: { color: AppColors.neutral, fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: AppColors.textOnPrimary },
  permissionCard: { gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.lg, borderWidth: 1, borderColor: AppColors.border, backgroundColor: AppColors.surface, ...CardShadow },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: Spacing.two },
  studentInfo: { flex: 1, gap: 3 },
  studentName: { color: AppColors.text, fontSize: 15, fontWeight: '800' },
  meta: { color: AppColors.textMuted, fontSize: 11 },
  practiceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  practiceName: { color: AppColors.primaryDark, fontSize: 12, fontWeight: '700' },
  reasonBox: { padding: Spacing.two, borderRadius: Radius.md, backgroundColor: AppColors.background },
  reasonLabel: { color: AppColors.textMuted, fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  reason: { marginTop: 4, color: AppColors.text, fontSize: 12, lineHeight: 18 },
  cardFooter: { paddingTop: Spacing.one },
  pressed: { opacity: 0.8 },
});
