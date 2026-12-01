import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import RoleProfileScreen from '@/screens/RoleProfileScreen';

export default function AssistantProfileRoute() {
  return (
    <SafeAreaScreen edges={['top', 'left', 'right']}>
      <RoleProfileScreen />
    </SafeAreaScreen>
  );
}
