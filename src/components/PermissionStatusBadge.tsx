import { StyleSheet, View } from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppColors, Radius } from '@/constants/app-theme';
import { AppIcon } from '@/components/AppIcon';
import type { AiClassification, PermissionStatus } from '@/types';

export const PERMISSION_STATUS_META: Record<
  PermissionStatus,
  { label: string; color: string; background: string; icon: string }
> = {
  pending: {
    label: 'Menunggu Keputusan',
    color: AppColors.warning,
    background: AppColors.warningSoft,
    icon: 'pending',
  },
  approved: {
    label: 'Disetujui',
    color: AppColors.success,
    background: AppColors.successSoft,
    icon: 'success',
  },
  rejected: {
    label: 'Ditolak',
    color: AppColors.danger,
    background: AppColors.dangerSoft,
    icon: 'error',
  },
};

/** Badge status keputusan pengajuan izin (`pending` / `approved` / `rejected`). */
export function PermissionStatusBadge({ status }: { status: PermissionStatus }) {
  const meta = PERMISSION_STATUS_META[status];
  return (
    <View style={[styles.badge, { backgroundColor: meta.background }]}>
      <AppIcon name={meta.icon} size={14} color={meta.color} />
      <Text style={[styles.label, { color: meta.color }]}>{meta.label}</Text>
    </View>
  );
}

/**
 * Chip informasi pendukung hasil analisis sentimen lokal.
 * Ditampilkan terpisah dari status keputusan asisten.
 */
export function AiSentimentChip({ classification }: { classification: AiClassification }) {
  if (classification.status === 'success' && classification.sentiment) {
    return (
      <View style={[styles.badge, { backgroundColor: AppColors.primarySoft }]}>
        <AppIcon name="robot" size={14} color={AppColors.primaryDark} />
        <Text style={[styles.label, { color: AppColors.primaryDark }]}>
          Sentimen AI: {classification.sentiment}
        </Text>
      </View>
    );
  }

  if (classification.status === 'pending') {
    return (
      <View style={[styles.badge, { backgroundColor: AppColors.neutralSoft }]}>
        <AppIcon name="robot" size={14} color={AppColors.neutral} />
        <Text style={[styles.label, { color: AppColors.neutral }]}>Analisis sentimen lokal sedang diproses...</Text>
      </View>
    );
  }

  if (classification.status === 'failed') {
    return (
      <View style={[styles.badge, { backgroundColor: AppColors.warningSoft }]}>
        <AppIcon name="robot" size={14} color={AppColors.warning} />
        <Text style={[styles.label, { color: AppColors.warning }]}>
          Sentimen tidak tersedia (tetap diproses asisten)
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.badge, { backgroundColor: AppColors.neutralSoft }]}>
      <AppIcon name="robot" size={14} color={AppColors.neutral} />
      <Text style={[styles.label, { color: AppColors.neutral }]}>Hasil sentimen tidak tersedia</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
  },
});
