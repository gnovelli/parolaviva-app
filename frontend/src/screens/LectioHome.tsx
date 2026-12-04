import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { Feather } from "@react-native-vector-icons/feather";
import { apiGet, type Contemplative, type Today } from "@/src/api";
import { openSite } from "@/src/links";
import { parseRef } from "@/src/refs";
import { usesNativeTabs } from "@/src/navigation";
import { ActionLink, Body, Button, Overline } from "@/src/components/ui";
import { fonts, makeStyles, radius, spacing, useTheme } from "@/src/theme";

const PASSI = [
  { n: "1", latino: "Lectio", verbo: "Leggi" },
  { n: "2", latino: "Meditatio", verbo: "Rifletti" },
  { n: "3", latino: "Oratio", verbo: "Prega" },
  { n: "4", latino: "Contemplatio", verbo: "Rimani" },
];

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl, gap: spacing.xxl },
  intro: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: c.onSurfaceTertiary },
  strip: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  stripCol: { flex: 1, paddingVertical: spacing.md, paddingHorizontal: spacing.xs, alignItems: "center", gap: 2 },
  stripColBorder: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.border },
  stripNum: { fontFamily: fonts.serifItalic, fontSize: 18, color: c.brandSecondary },
  stripLatin: { fontFamily: fonts.serifSemi, fontSize: 12, color: c.onSurface, textAlign: "center" },
  stripVerb: { fontFamily: fonts.sans, fontSize: 11, color: c.muted, textAlign: "center" },
  section: { gap: spacing.md },
  refRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  input: {
    flex: 1,
    height: 48,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceSecondary,
    paddingHorizontal: spacing.lg,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: c.onSurface,
  },
  goBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: c.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { fontFamily: fonts.sans, fontSize: 13, color: c.error },
  contRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
    paddingVertical: spacing.md,
    gap: spacing.xs,
  },
  contTitle: { fontFamily: fonts.serifMedium, fontSize: 17, lineHeight: 24, color: c.onSurface },
  contSub: { fontFamily: fonts.sans, fontSize: 13, color: c.muted },
  legal: { fontFamily: fonts.serifItalic, fontSize: 13, lineHeight: 19, color: c.muted },
}));

// Contenuto della sezione nella scheda Preghiera (app/(tabs)/preghiera.tsx).
export function LectioHome() {
  const insets = useSafeAreaInsets();
  const s = useStyles();
  const { colors: c } = useTheme();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const today = useQuery({ queryKey: ["today"], queryFn: () => apiGet<Today>("/today") });
  const contemplative = useQuery({
    queryKey: ["contemplative"],
    queryFn: () => apiGet<Contemplative[]>("/contemplative"),
  });

  const [refInput, setRefInput] = useState("");
  const [refError, setRefError] = useState(false);

  const gospel = today.data?.letture.find((l) => l.tipo === "vangelo");

  const startSession = (ref: string) => {
    router.push({ pathname: "/lectio/session", params: { ref } } as Href);
  };

  const startFromInput = () => {
    const value = refInput.trim();
    if (!value || !parseRef(value)) {
      setRefError(true);
      return;
    }
    setRefError(false);
    startSession(value);
  };

  return (
    <View style={s.root}>
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottomChrome + spacing.xxl }}
      >
        <View style={s.content}>
          <Body style={s.intro}>Quattro passi antichi per ascoltare un passo della Scrittura con calma.</Body>

          <View style={s.strip}>
            {PASSI.map((p, i) => (
              <View key={p.n} style={[s.stripCol, i > 0 && s.stripColBorder]}>
                <Text style={s.stripNum}>{p.n}</Text>
                <Text style={s.stripLatin}>{p.latino}</Text>
                <Text style={s.stripVerb}>{p.verbo}</Text>
              </View>
            ))}
          </View>

          <View style={s.section}>
            <Button
              testID="lectio-start-gospel"
              label={gospel ? `Vangelo di oggi · ${gospel.riferimento}` : "Vangelo di oggi"}
              variant="primary"
              disabled={!gospel}
              onPress={() => gospel && startSession(gospel.riferimento)}
              style={{ alignSelf: "stretch" }}
            />

            <View style={s.refRow}>
              <TextInput
                testID="lectio-ref-input"
                style={s.input}
                value={refInput}
                onChangeText={(t) => {
                  setRefInput(t);
                  setRefError(false);
                }}
                placeholder="Oppure un passo: es. Sal 22,1-6"
                placeholderTextColor={c.muted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="go"
                onSubmitEditing={startFromInput}
                accessibilityLabel="Riferimento biblico"
              />
              <Pressable
                testID="lectio-ref-start"
                accessibilityRole="button"
                accessibilityLabel="Inizia la lectio sul passo"
                onPress={startFromInput}
                style={({ pressed }) => [s.goBtn, pressed && { opacity: 0.8 }]}
              >
                <Feather name="arrow-right" size={20} color={c.onBrandPrimary} />
              </Pressable>
            </View>
            {refError ? (
              <Text testID="lectio-ref-error" style={s.error}>
                Riferimento non riconosciuto. Prova con “Gv 3,16”.
              </Text>
            ) : null}
          </View>

          <View style={s.section}>
            <Overline>Passi contemplativi di Parola Viva</Overline>
            {contemplative.isPending ? (
              <ActivityIndicator testID="contemplative-loading" color={c.brandSecondary} />
            ) : contemplative.isError || !contemplative.data ? (
              <Body testID="contemplative-error">Passi contemplativi non disponibili al momento.</Body>
            ) : (
              contemplative.data.map((p, i) => (
                <View key={`${p.riferimento}-${i}`} testID={`contemplative-${i}`} style={s.contRow}>
                  <Pressable
                    testID={`contemplative-${i}-start`}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.titolo}, ${p.riferimento}`}
                    onPress={() => startSession(p.riferimento)}
                    style={({ pressed }) => [pressed && { opacity: 0.7 }]}
                  >
                    <Text style={s.contTitle}>{p.titolo}</Text>
                    <Text style={s.contSub}>{`${p.riferimento} · ${p.tema}`}</Text>
                  </Pressable>
                  <ActionLink
                    testID={`contemplative-${i}-site`}
                    label="Meditazione"
                    icon="external-link"
                    onPress={() => void openSite(p.link, "contemplative")}
                  />
                </View>
              ))
            )}
            <Text style={s.legal}>
              Le meditazioni sono © Giovanni Novelli, tutti i diritti riservati: si leggono solo su parolaviva.art.
            </Text>
          </View>

        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}
