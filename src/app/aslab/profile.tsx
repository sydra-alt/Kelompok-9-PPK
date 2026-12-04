import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import RoleProfileScreen from '@/screens/RoleProfileScreen';

export default function AslabProfileRoute() {
  return (
    <SafeAreaScreen edges={['top', 'left', 'right']}>
      <RoleProfileScreen />
    </SafeAreaScreen>
  );
}
