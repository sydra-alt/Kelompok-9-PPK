import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import AssistantDashboardScreen from '@/screens/AssistantDashboardScreen';

export default function AssistantHomeRoute() {
  return (
    <SafeAreaScreen edges={['top', 'left', 'right']}>
      <AssistantDashboardScreen />
    </SafeAreaScreen>
  );
}
