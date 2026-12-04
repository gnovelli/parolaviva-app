import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@react-native-vector-icons/feather";
import { Body, H1 } from "@/src/components/ui";
import { EXPLORE_SECTIONS } from "@/src/explore";
import { usesNativeTabs } from "@/src/navigation";
import { fonts, makeStyles, radius, spacing, useTheme } from "@/src/theme";

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: c.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
  },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl, gap: spacing.md },
  intro: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: c.onSurfaceTertiary, marginBottom: spacing.sm },
  card: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    padding: spacing.lg,
    backgroundColor: c.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.border,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: c.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.serifMedium, fontSize: 19, lineHeight: 26, color: c.onSurface },
  sub: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: c.muted },
}));

export default function EsploraScreen() {
  const s = useStyles();
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + spacing.md }]}>
        <H1 testID="explore-title">Esplora</H1>
      </View>
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: bottomChrome + spacing.xxl }]}>
        <Body style={s.intro}>Persone, luoghi e temi della Scrittura, ognuno con i suoi passi da leggere.</Body>
        {EXPLORE_SECTIONS.map((sec) => (
          <Pressable
            key={sec.kind}
            testID={`explore-${sec.kind}`}
            accessibilityRole="button"
            accessibilityLabel={`${sec.title}: ${sec.subtitle}`}
            onPress={() => router.push(`/explore/${sec.kind}` as Href)}
            style={({ pressed }) => [s.card, pressed && { opacity: 0.7 }]}
          >
            <View style={s.icon}>
              <Feather name={sec.icon} size={20} color={c.onSurface} />
            </View>
            <View style={s.body}>
              <Text style={s.title}>{sec.title}</Text>
              <Text style={s.sub}>{sec.subtitle}</Text>
            </View>
            <Feather name="chevron-right" size={18} color={c.muted} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
