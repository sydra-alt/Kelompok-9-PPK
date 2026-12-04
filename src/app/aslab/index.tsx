import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import AslabHomeScreen from '@/screens/AslabHomeScreen';

export default function AslabHomeRoute() {
  return (
    <SafeAreaScreen edges={['top', 'left', 'right']}>
      <AslabHomeScreen />
    </SafeAreaScreen>
  );
}
