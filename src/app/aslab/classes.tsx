import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import AslabClassesScreen from '@/screens/AslabClassesScreen';

export default function AslabClassesRoute() {
  return (
    <SafeAreaScreen edges={['top', 'left', 'right']}>
      <AslabClassesScreen />
    </SafeAreaScreen>
  );
}
