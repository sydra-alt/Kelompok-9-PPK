import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import RegisterScreen from '@/screens/RegisterScreen';

export default function RegisterAssistantRoute() {
  return (
    <SafeAreaScreen edges={['top', 'bottom', 'left', 'right']}>
      <RegisterScreen role="asisten" />
    </SafeAreaScreen>
  );
}
