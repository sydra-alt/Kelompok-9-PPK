import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import StudentPraktikumScreen from '@/screens/StudentPraktikumScreen';

export default function StudentPraktikumRoute() {
  return (
    <SafeAreaScreen edges={['top', 'left', 'right']}>
      <StudentPraktikumScreen />
    </SafeAreaScreen>
  );
}
