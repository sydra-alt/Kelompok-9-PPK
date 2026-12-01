import { Image, StyleSheet, View } from 'react-native';

import { Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';

export function AuthBrandHeader() {
  return (
    <View style={styles.container} accessibilityLabel="Logo TAKTIS">
      <Image
        source={require('@/assets/images/logo-TAKTIS.png')}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Logo TAKTIS"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.two,
  },
  logo: {
    width: 120,
    height: 120,
    borderRadius: Radius.lg,
  },
});
