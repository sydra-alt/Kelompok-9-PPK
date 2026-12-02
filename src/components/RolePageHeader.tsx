import { Image, Pressable, StyleSheet, View } from "react-native";

import { AppText as Text } from "@/components/app-text";
import { AppIcon } from "@/components/AppIcon";
import { AppColors, Radius } from "@/constants/app-theme";
import { Spacing } from "@/constants/theme";
import { navigateTo } from "@/navigation/AppNavigator";

export function RolePageHeader({
  title,
  brand = false,
}: {
  title: string;
  brand?: boolean;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.titleGroup}>
        {brand ? (
          <Image
            source={require("@/assets/images/logo-TAKTIS.png")}
            style={styles.brandLogo}
            resizeMode="contain"
            accessibilityLabel="Logo TAKTIS"
          />
        ) : null}
        <View>
          {!brand ? <Text style={styles.eyebrow}>TAKTIS</Text> : null}
          <Text style={styles.title}>{title}</Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Kotak masuk notifikasi"
        onPress={navigateTo.notificationInbox}
        style={styles.notificationButton}
      >
        <AppIcon name="notifications" size={20} color={AppColors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
    backgroundColor: AppColors.background,
  },
  titleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  brandLogo: { width: 76, height: 42 },
  eyebrow: {
    color: AppColors.textMuted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  title: {
    marginTop: 1,
    color: AppColors.text,
    fontSize: 18,
    fontWeight: "800",
  },
  notificationButton: {
    position: "relative",
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
});
