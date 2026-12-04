import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "@/src/components/ui";
import { colors, fonts, spacing } from "@/src/theme";

export function ScreenHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)" as Href);
  };
  return (
    <View style={[styles.header, { paddingTop: insets.top + 4 }]}>
      <IconButton icon="arrow-left" label="Indietro" onPress={back} testID="header-back-button" />
      <Text
        numberOfLines={1}
        accessibilityRole="header"
        style={styles.title}
      >
        {title}
      </Text>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  title: {
    flex: 1,
    fontFamily: fonts.serifMedium,
    fontSize: 18,
    color: colors.onSurface,
    marginHorizontal: spacing.xs,
  },
  right: { flexDirection: "row", alignItems: "center", minWidth: 44, justifyContent: "flex-end" },
});
