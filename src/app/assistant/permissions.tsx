import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import AssistantPermissionsScreen from '@/screens/AssistantPermissionsScreen';

export default function AssistantPermissionsRoute() {
  return (
    <SafeAreaScreen edges={['top', 'left', 'right']}>
      <AssistantPermissionsScreen />
    </SafeAreaScreen>
  );
}
