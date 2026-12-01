import { RolePageHeader } from '@/components/RolePageHeader';
import { SafeAreaScreen } from '@/components/SafeAreaScreen';
import { View } from 'react-native';
import StudentPermissionsScreen from '@/screens/StudentPermissionsScreen';

export default function StudentPermissionsRoute() {
  return (
    <SafeAreaScreen edges={['top', 'left', 'right']}>
      <View style={{ flex: 1 }}>
        <RolePageHeader title="Pengajuan Izin" />
        <StudentPermissionsScreen />
      </View>
    </SafeAreaScreen>
  );
}
