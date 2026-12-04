import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { H1 } from "@/src/components/ui";
import { LectioHome } from "@/src/screens/LectioHome";
import { PlansHome } from "@/src/screens/PlansHome";
import { fonts, makeStyles, radius, spacing } from "@/src/theme";

type Sezione = "lectio" | "piani";

const SEZIONI: { id: Sezione; label: string }[] = [
  { id: "lectio", label: "Lectio Divina" },
  { id: "piani", label: "Piani di lettura" },
];

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
    gap: spacing.md,
    backgroundColor: c.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
  },
  segment: {
    flexDirection: "row",
    padding: 3,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceTertiary,
  },
  segBtn: { flex: 1, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  segBtnOn: { backgroundColor: c.surface },
  segText: { fontFamily: fonts.sansMedium, fontSize: 14, color: c.muted },
  segTextOn: { color: c.onSurface },
}));

// Scheda Preghiera: Lectio Divina e Piani di lettura (param ?sezione=lectio|piani).
export default function PreghieraScreen() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { sezione } = useLocalSearchParams<{ sezione?: string }>();
  const [current, setCurrent] = useState<Sezione>(sezione === "piani" ? "piani" : "lectio");

  useEffect(() => {
    if (sezione === "piani" || sezione === "lectio") setCurrent(sezione);
  }, [sezione]);

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + spacing.md }]}>
        <H1 testID="prayer-title">Preghiera</H1>
        <View style={s.segment} accessibilityRole="tablist">
          {SEZIONI.map((x) => {
            const on = current === x.id;
            return (
              <Pressable
                key={x.id}
                testID={`prayer-segment-${x.id}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setCurrent(x.id)}
                style={[s.segBtn, on && s.segBtnOn]}
              >
                <Text style={[s.segText, on && s.segTextOn]}>{x.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {current === "piani" ? <PlansHome /> : <LectioHome />}
    </View>
  );
}
