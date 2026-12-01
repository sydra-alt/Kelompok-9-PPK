import { Image, StyleSheet, View } from 'react-native';

import { AppText as Text } from '@/components/app-text';
import { AppColors, AppFonts, Radius } from '@/constants/app-theme';
import { Spacing } from '@/constants/theme';

export function AuthBrandHeader() {
  return (
    <View style={styles.container} accessibilityLabel="TAKTIS">
      <Image
        source={require('@/assets/images/logo-TAKTIS.png')}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Logo TAKTIS"
      />
      <Text style={styles.title}>TAKTIS</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    marginVertical: Spacing.two,
  },
  logo: {
    width: 52,
    height: 52,
    borderRadius: Radius.md,
  },
  title: {
    color: AppColors.text,
    fontFamily: AppFonts.extraBold,
    fontSize: 24,
    letterSpacing: 1.2,
  },
});
