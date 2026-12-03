import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { AppText as Text } from '@/components/app-text';
import { PERMISSION_STATUS_META } from '@/components/PermissionStatusBadge';
import { AppIcon } from '@/components/AppIcon';
import { StatusBadge } from '@/components/StatusBadge';
import { GradientFill } from '@/components/GradientFill';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import type { AttendanceStatus, PermissionStatus, PracticeSession } from '@/types';
import { formatDate, formatTimeRange } from '@/utils/format';
import { getEffectiveSessionStatus } from '@/utils/session-time';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface SessionCardProps {
  session: PracticeSession;
  onPress?: () => void;
  /** Tampilkan penanda "Sudah presensi" (alur praktikan). */
  attended?: boolean;
  attendanceStatus?: AttendanceStatus;
  meetingLabel?: string;
  highlighted?: boolean;
  /** Status pengajuan izin pada sesi ini bila ada (alur praktikan). */
  permissionStatus?: PermissionStatus;
  /** Slot tambahan di bagian bawah kartu (mis. aksi asisten). */
  footer?: ReactNode;
  testID?: string;
}

/** Kartu jadwal sesi praktikum — dipakai di daftar jadwal praktikan maupun asisten. */
export function SessionCard({
  session,
  onPress,
  attended,
  attendanceStatus,
  meetingLabel,
  highlighted = false,
  permissionStatus,
  footer,
  testID,
}: SessionCardProps) {
  const effectiveStatus = getEffectiveSessionStatus(session);
  const permissionMeta = permissionStatus ? PERMISSION_STATUS_META[permissionStatus] : null;
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      testID={testID}
      onPress={onPress}
      onPressIn={() => {
        if (onPress) scale.set(withSpring(0.985, { damping: 16, stiffness: 280 }));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, { damping: 14, stiffness: 240 }));
      }}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${session.className}, ${session.practicalName}`}
      entering={FadeInDown.springify().damping(18).mass(0.8)}
      style={[
        styles.card,
        (highlighted || effectiveStatus === 'open') && styles.cardHighlighted,
        pressStyle,
      ]}>
      <View style={[styles.accentBar, (highlighted || effectiveStatus === 'open') && styles.accentBarOpen]}>
        {(highlighted || effectiveStatus === 'open') ? <GradientFill variant="primary" /> : null}
      </View>
      <View style={styles.body}>
        <View style={styles.headerRow}>
          <View style={styles.titleBlock}>
            {meetingLabel ? <Text style={styles.meetingLabel}>{meetingLabel}</Text> : null}
            <Text style={styles.title} numberOfLines={1}>
              {session.className}
            </Text>
            <Text style={styles.topic} numberOfLines={1}>
              {session.practicalName}
            </Text>
            {session.topic ? (
              <Text style={styles.topic} numberOfLines={1}>
                Topik: {session.topic}
              </Text>
            ) : null}
          </View>
          <StatusBadge status={effectiveStatus} />
        </View>

        <View style={styles.metaRow}>
          <MetaChip icon="calendar" text={formatDate(session.date)} />
          <MetaChip icon="time" text={formatTimeRange(session.startTime, session.endTime)} />
          {session.labName ? (
            <MetaChip icon="location" text={session.labName} />
          ) : null}
        </View>

        {attendanceStatus === 'late' ? (
          <View style={[styles.attendedPill, styles.latePill]}>
            <Text style={[styles.attendedText, styles.lateText]}>Terlambat</Text>
          </View>
        ) : attendanceStatus === 'excused_absence' ? (
          <View style={[styles.attendedPill, styles.excusedPill]}>
            <Text style={[styles.attendedText, styles.excusedText]}>Izin Disetujui</Text>
          </View>
        ) : attended ? (
          <View style={styles.attendedPill}>
            <Text style={styles.attendedText}>✓ Sudah presensi</Text>
          </View>
        ) : permissionMeta ? (
          <View style={[styles.attendedPill, { backgroundColor: permissionMeta.background }]}>
            <Text style={[styles.attendedText, { color: permissionMeta.color }]}>
              {permissionMeta.icon} Izin: {permissionMeta.label}
            </Text>
          </View>
        ) : null}

        {footer}
      </View>
    </AnimatedPressable>
  );
}

function MetaChip({ icon, text }: { icon: string; text: string }) {
  return (
    <View style={styles.metaChip}>
      <AppIcon name={icon} size={14} color={AppColors.textMuted} />
      <Text style={styles.metaText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    overflow: 'hidden',
    ...CardShadow,
  },
  cardHighlighted: {
    borderColor: AppColors.primary,
  },
  accentBar: {
    width: 5,
    backgroundColor: AppColors.border,
  },
  accentBarOpen: {
    backgroundColor: AppColors.primary,
  },
  body: {
    flex: 1,
    padding: Spacing.three,
    gap: Spacing.two + 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: AppColors.text,
  },
  meetingLabel: {
    alignSelf: 'flex-start',
    color: AppColors.primaryDark,
    backgroundColor: AppColors.primarySoft,
    borderRadius: Radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
    fontSize: 10,
    fontWeight: '800',
  },
  topic: {
    fontSize: 13,
    color: AppColors.textMuted,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    backgroundColor: AppColors.background,
  },
  metaIcon: {
    fontSize: 11,
  },
  metaText: {
    fontSize: 12,
    color: AppColors.neutral,
    fontWeight: '500',
  },
  attendedPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    backgroundColor: AppColors.primarySoft,
  },
  attendedText: {
    fontSize: 12,
    fontWeight: '700',
    color: AppColors.primary,
  },
  latePill: { backgroundColor: AppColors.warningSoft },
  lateText: { color: AppColors.warning },
  excusedPill: { backgroundColor: AppColors.primarySoft },
  excusedText: { color: AppColors.primaryDark },
});
