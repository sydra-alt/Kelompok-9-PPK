import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import RegisterScreen from '@/screens/RegisterScreen';

export default function RegisterAssistantRoute() {
  return (
    <SafeAreaScreen>
      <RegisterScreen role="asisten" />
    </SafeAreaScreen>
  );
}
