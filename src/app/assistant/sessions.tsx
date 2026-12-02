import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import AssistantSessionsScreen from '@/screens/AssistantSessionsScreen';

export default function AssistantSessionsRoute() {
  return (
    <SafeAreaScreen edges={['top', 'left', 'right']}>
      <AssistantSessionsScreen />
    </SafeAreaScreen>
  );
}
