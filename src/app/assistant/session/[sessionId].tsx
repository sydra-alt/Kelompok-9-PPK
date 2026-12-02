import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import AssistantSessionManagementScreen from '@/screens/AssistantSessionManagementScreen';

export default function AssistantSessionRoute() {
  return (
    <SafeAreaScreen edges={['left', 'right']}>
      <AssistantSessionManagementScreen />
    </SafeAreaScreen>
  );
}
