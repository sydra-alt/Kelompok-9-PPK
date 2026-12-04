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
      <View style={styles.sideLeft}>
        {brand ? (
          <Image
            source={require("@/assets/images/logo-TAKTIS.png")}
            style={styles.brandLogo}
            resizeMode="contain"
            accessibilityLabel="Logo TAKTIS"
          />
        ) : (
          <Text style={styles.eyebrow}>TAKTIS</Text>
        )}
      </View>
      <View style={styles.centerTitle}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
      </View>
      <View style={styles.sideRight}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kotak masuk notifikasi"
          onPress={navigateTo.notificationInbox}
          style={styles.notificationButton}
        >
          <AppIcon name="notifications" size={20} color={AppColors.text} />
        </Pressable>
      </View>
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
  sideLeft: {
    minWidth: 76,
    alignItems: "flex-start",
    justifyContent: "center",
  },
  centerTitle: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.one,
  },
  sideRight: {
    minWidth: 76,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  brandLogo: { width: 76, height: 42 },
  eyebrow: {
    color: AppColors.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  title: {
    color: AppColors.text,
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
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
