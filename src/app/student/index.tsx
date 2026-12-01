import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import StudentHomeScreen from '@/screens/StudentHomeScreen';

export default function StudentHomeRoute() {
  return (
    <SafeAreaScreen edges={['top', 'left', 'right']}>
      <StudentHomeScreen />
    </SafeAreaScreen>
  );
}
