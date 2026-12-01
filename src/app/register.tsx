import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import RegisterScreen from '@/screens/RegisterScreen';

export default function RegisterRoute() {
  return (
    <SafeAreaScreen edges={['top', 'bottom', 'left', 'right']}>
      <RegisterScreen />
    </SafeAreaScreen>
  );
}
