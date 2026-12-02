import { Pressable, StyleSheet, View } from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { StatusBadge } from '@/components/StatusBadge';
import { AppColors, CardShadow, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import type { PracticeSession } from '@/types';
import { formatDate, formatJakartaDateTime, formatTimeRange } from '@/utils/format';
import { getAttendanceDeadline, getEffectiveSessionStatus } from '@/utils/session-time';

interface SessionDetailsCardProps {
  session: PracticeSession;
  place: string;
  assistantName: string;
  meetingLabel?: string;
  onEdit?: () => void;
}

const DETAILS: { key: 'practicalName' | 'date' | 'time' | 'place' | 'topic' | 'assistantName'; label: string; icon: AppIconName }[] = [
  { key: 'practicalName', label: 'Mata Kuliah', icon: 'book' },
  { key: 'date', label: 'Tanggal', icon: 'calendar' },
  { key: 'time', label: 'Waktu', icon: 'time' },
  { key: 'place', label: 'Tempat', icon: 'location' },
  { key: 'topic', label: 'Topik', icon: 'topic' },
  { key: 'assistantName', label: 'Asisten', icon: 'assistant' },
];

export function SessionDetailsCard({ session, place, assistantName, meetingLabel, onEdit }: SessionDetailsCardProps) {
  const effectiveStatus = getEffectiveSessionStatus(session);
  const deadline = getAttendanceDeadline(session);
  const deadlineLabel = deadline ? formatJakartaDateTime(deadline) : null;
  const gracePeriodMinutes = session.gracePeriodMinutes ?? 15;
  const values = {
    practicalName: session.practicalName,
    date: formatDate(session.date),
    time: formatTimeRange(session.startTime, session.endTime),
    place,
    topic: session.topic?.trim() || 'Belum ditentukan',
    assistantName: assistantName.trim() || 'Belum ditentukan',
  };

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>{session.className}</Text>
          {meetingLabel ? <Text style={styles.meetingLabel}>{meetingLabel}</Text> : null}
        </View>
        <View style={styles.actions}>
          <StatusBadge status={effectiveStatus} />
          {onEdit ? (
            <Pressable onPress={onEdit} style={styles.editButton} accessibilityRole="button">
              <Text style={styles.editButtonText}>Edit Sesi</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <View style={styles.divider} />
      {DETAILS.map((detail, index) => (
        <InfoRow
          key={detail.key}
          icon={detail.icon}
          label={detail.label}
          value={values[detail.key]}
          last={index === DETAILS.length - 1}
        />
      ))}
      <View style={styles.deadlineNotice}>
        <AppIcon name="time" size={18} color={AppColors.primary} />
        <View style={styles.deadlineText}>
          <Text style={styles.deadlineTitle}>Batas presensi tepat waktu</Text>
          <Text style={styles.deadlineDescription}>
            {deadlineLabel
              ? `Sampai ${deadlineLabel}. Setelah itu, presensi tercatat terlambat.`
              : effectiveStatus === 'scheduled'
                ? `Dihitung ${gracePeriodMinutes} menit sejak asisten membuka sesi.`
                : 'Waktu pembukaan sesi belum tercatat. Batas waktu belum dapat ditampilkan.'}
          </Text>
        </View>
      </View>
    </View>
  );
}

function InfoRow({
  icon,
  label,
  value,
  last,
}: {
  icon: AppIconName;
  label: string;
  value: string;
  last: boolean;
}) {
  return (
    <View style={[styles.row, last && styles.lastRow]}>
      <AppIcon name={icon} size={18} color={AppColors.primary} />
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: AppColors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppColors.border,
    padding: Spacing.four,
    ...CardShadow,
  },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  title: { flex: 1, fontSize: 22, fontWeight: '800', color: AppColors.text },
  titleBlock: { flex: 1, gap: 4 },
  meetingLabel: { color: AppColors.primaryDark, fontSize: 12, fontWeight: '800' },
  actions: { alignItems: 'flex-end', gap: Spacing.two },
  editButton: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill, backgroundColor: AppColors.primarySoft },
  editButtonText: { color: AppColors.primary, fontSize: 12, fontWeight: '700' },
  divider: { height: 1, backgroundColor: AppColors.border, marginVertical: Spacing.three },
  row: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: AppColors.border,
  },
  lastRow: { borderBottomWidth: 0, paddingBottom: 0 },
  deadlineNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    marginTop: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: AppColors.primarySoft,
  },
  deadlineText: { flex: 1, gap: 3 },
  deadlineTitle: { color: AppColors.primaryDark, fontSize: 13, fontWeight: '800' },
  deadlineDescription: { color: AppColors.text, fontSize: 12, lineHeight: 17 },
  label: { width: 94, fontSize: 14, color: AppColors.textMuted },
  value: { flex: 1, fontSize: 14, fontWeight: '600', color: AppColors.text },
});
