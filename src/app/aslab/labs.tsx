import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import AslabLabsScreen from '@/screens/AslabLabsScreen';

export default function AslabLabsRoute() {
  return (
    <SafeAreaScreen edges={['top', 'left', 'right']}>
      <AslabLabsScreen />
    </SafeAreaScreen>
  );
}
