import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import AslabActivityHistoryScreen from '@/screens/AslabActivityHistoryScreen';

export default function AslabHistoryRoute() {
  return (
    <SafeAreaScreen edges={['bottom', 'left', 'right']}>
      <AslabActivityHistoryScreen />
    </SafeAreaScreen>
  );
}
