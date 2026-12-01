import {
  useLocalSearchParams } from 'expo-router';
import { useEffect,
  useState } from 'react';
import { ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { EmptyState } from '@/components/EmptyState';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { LoadingState } from '@/components/LoadingState';
import { SessionDetailsCard } from '@/components/SessionDetailsCard';
import { AppColors } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/errors';
import { subscribeSession } from '@/services/assistant-data-service';
import type { PracticeSession } from '@/types';

export default function AslabSessionDetailScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { profile } = useAuth();
  const [snapshot, setSnapshot] = useState<{
    key: string;
    session: PracticeSession | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!sessionId || profile?.role !== 'aslab') return undefined;
    return subscribeSession(
      sessionId,
      (value) => {
        setSnapshot({ key: sessionId, session: value, error: null });
      },
      (reason) => {
        setSnapshot({
          key: sessionId,
          session: null,
          error: getErrorMessage(reason, 'Gagal memuat detail sesi.'),
        });
      },
    );
  }, [profile?.role, sessionId]);
  const isSnapshotReady = Boolean(sessionId && snapshot?.key === sessionId);
  const session = isSnapshotReady ? snapshot?.session ?? null : null;
  const error = isSnapshotReady ? snapshot?.error ?? null : null;
  const loading = Boolean(sessionId && !isSnapshotReady);

  if (profile?.role !== 'aslab') {
    return <EmptyState icon="lock" title="Akses Aslab diperlukan" message="Masuk dengan akun Aslab untuk melihat sesi." />;
  }
  if (loading) return <LoadingState title="Memuat detail sesi..." message="Mengambil jadwal sesi dari Firestore." />;
  if (error) {
    return (
      <View style={styles.root}>
        <FeedbackBanner type="error" title="Gagal memuat sesi" message={error} />
        <EmptyState icon="error" title="Detail sesi tidak tersedia" message={error} />
      </View>
    );
  }
  if (!session) {
    return <EmptyState icon="schedule" title="Sesi tidak ditemukan" message="Sesi ini mungkin telah dihapus." />;
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Detail jadwal praktikum</Text>
      <SessionDetailsCard
        session={session}
        place={session.labName ?? 'Belum ditentukan'}
        assistantName={session.assistantName ?? 'Belum ditentukan'}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppColors.background },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: Spacing.three, gap: Spacing.three },
  heading: { color: AppColors.text, fontSize: 20, fontWeight: '800' },
});
