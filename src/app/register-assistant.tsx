import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import RegisterScreen from '@/screens/RegisterScreen';

export default function AssistantRegistrationRoute() {
  return (
    <SafeAreaScreen>
      <RegisterScreen accountRole="asisten" />
    </SafeAreaScreen>
  );
}
