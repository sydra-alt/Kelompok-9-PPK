import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import AslabFinanceScreen from '@/screens/AslabFinanceScreen';

export default function AslabFinanceRoute() {
  return (
    <SafeAreaScreen edges={['bottom', 'left', 'right']}>
      <AslabFinanceScreen />
    </SafeAreaScreen>
  );
}
