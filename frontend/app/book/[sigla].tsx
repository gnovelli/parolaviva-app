import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { Overline } from "@/src/components/ui";
import { fonts, makeStyles, radius, spacing } from "@/src/theme";

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.md },
  cell: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  cellText: { fontFamily: fonts.serifMedium, fontSize: 18, color: c.onSurface },
}));

export default function BookScreen() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { sigla, nome, capitoli } = useLocalSearchParams<{ sigla: string; nome?: string; capitoli?: string }>();
  const total = Math.max(0, parseInt(capitoli ?? "0", 10) || 0);
  const chapters = Array.from({ length: total }, (_, i) => i + 1);

  return (
    <View style={s.root}>
      <ScreenHeader title={nome ?? sigla} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xxl }]}>
        <Overline>Scegli un capitolo</Overline>
        <View style={s.grid}>
          {chapters.map((n) => (
            <Pressable
              key={n}
              testID={`chapter-${n}`}
              accessibilityRole="button"
              accessibilityLabel={`Capitolo ${n}`}
              onPress={() => router.push(`/read/${sigla}/${n}` as Href)}
              style={({ pressed }) => [s.cell, pressed && { opacity: 0.6 }]}
            >
              <Text style={s.cellText}>{n}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
