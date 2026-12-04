import React, { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@react-native-vector-icons/feather";
import { apiGet, trackEvent, versesText, type Passage } from "@/src/api";
import { openSite } from "@/src/links";
import { useLocal } from "@/src/local";
import { openShare } from "@/src/share";
import { Body, Button, ErrorState, H2, Overline, Scripture } from "@/src/components/ui";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { fonts, makeStyles, spacing, useTheme } from "@/src/theme";

// Lectio solo contemplativa: nessun campo di scrittura, nulla viene salvato.
const STEPS: { lat: string; prompt: string; passageFull: boolean }[] = [
  {
    lat: "Lectio",
    prompt: "Leggi il passo lentamente, anche due volte. Lascia che una parola o una frase ti colpisca.",
    passageFull: true,
  },
  {
    lat: "Meditatio",
    prompt: "Ripeti dentro di te quella parola. Che cosa dice alla tua vita, oggi?",
    passageFull: false,
  },
  {
    lat: "Oratio",
    prompt: "Rispondi a Dio con parole tue, nel silenzio del cuore: un grazie, una richiesta, una domanda.",
    passageFull: false,
  },
  {
    lat: "Contemplatio",
    prompt: "Resta qualche istante in silenzio, alla presenza di Dio. Porta con te questa Parola nella giornata.",
    passageFull: true,
  },
];

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  segments: { flexDirection: "row", gap: spacing.xs, paddingHorizontal: spacing.xl },
  segment: { flex: 1, paddingVertical: spacing.md },
  segmentBar: { height: 4, borderRadius: 2, backgroundColor: c.surfaceTertiary },
  segmentOn: { backgroundColor: c.brandPrimary },
  body: { padding: spacing.xl, gap: spacing.xl, paddingBottom: spacing.xxl },
  passage: { fontFamily: fonts.serif, fontSize: 21, lineHeight: 34, color: c.onSurface },
  quoteBox: {
    borderLeftWidth: 2,
    borderLeftColor: c.brandSecondary,
    paddingLeft: spacing.lg,
    paddingVertical: spacing.xs,
  },
  quote: { fontFamily: fonts.serifItalic, fontSize: 17, lineHeight: 27, color: c.onSurfaceTertiary },
  prompt: { fontFamily: fonts.serifMedium, fontSize: 18, lineHeight: 26, color: c.onSurface },
  siteLink: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 44 },
  siteLinkText: { fontFamily: fonts.sansMedium, fontSize: 14, color: c.onSurface },
  footer: {
    flexDirection: "row",
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: c.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.divider,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  done: { flex: 1, padding: spacing.xl, gap: spacing.xl, justifyContent: "center" },
  doneText: { gap: spacing.md },
}));

// Sessione di Lectio Divina in quattro passi, solo contemplativa.
export default function LectioSessionScreen() {
  const params = useLocalSearchParams<{ ref: string }>();
  const ref = String(params.ref ?? "");
  const s = useStyles();
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const local = useLocal();

  const passage = useQuery({
    queryKey: ["passage", ref],
    queryFn: () => apiGet<Passage>(`/passage?r=${encodeURIComponent(ref)}`),
    enabled: ref.length > 0,
  });

  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);

  const header = <ScreenHeader title={passage.data?.riferimento ?? ref} />;

  if (passage.isPending) {
    return (
      <View style={s.root}>
        {header}
        <View style={s.center}>
          <ActivityIndicator testID="lectio-session-loading" color={c.brandSecondary} />
        </View>
      </View>
    );
  }

  if (passage.isError || !passage.data) {
    const notFound = (passage.error as { clientError?: boolean } | null)?.clientError;
    return (
      <View style={s.root}>
        {header}
        <ErrorState
          testID="lectio-session-error"
          message={
            notFound
              ? "Passo non trovato. Usa un riferimento come “Gv 3,16-18”."
              : "Non riesco a caricare il passo, riprova."
          }
          onRetry={() => void passage.refetch()}
        />
      </View>
    );
  }

  const p = passage.data;
  const verses = versesText(p.versetti);

  const finish = () => {
    local.completeLectio();
    trackEvent("lectio_completed", "session");
    setDone(true);
  };

  const backHome = () => {
    if (router.canDismiss()) router.dismissTo("/(tabs)/preghiera?sezione=lectio" as Href);
    else router.back();
  };

  if (done) {
    return (
      <View testID="lectio-done-screen" style={s.root}>
        {header}
        <View style={s.done}>
          <View style={s.doneText}>
            <H2>Lectio conclusa</H2>
            <Body>Porta con te questa Parola. Se vuoi, condividi il passo con qualcuno.</Body>
          </View>
          <Button
            testID="lectio-share-passage"
            label="Condividi il passo"
            icon="share-2"
            onPress={() =>
              openShare({
                text: versesText(p.versetti.slice(0, 2)),
                riferimento: p.riferimento,
                link: p.link,
                kicker: "Lectio Divina",
                target: "lectio",
              })
            }
            style={{ alignSelf: "stretch" }}
          />
          <Button
            testID="lectio-back-home"
            label="Torna alla Lectio"
            variant="secondary"
            onPress={backHome}
            style={{ alignSelf: "stretch" }}
          />
        </View>
      </View>
    );
  }

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <View style={s.root}>
      {header}

      <View style={[s.segments, { marginTop: spacing.sm }]}>
        {STEPS.map((_, i) => (
          <Pressable
            key={i}
            testID={`lectio-step-${i + 1}`}
            accessibilityRole="button"
            accessibilityLabel={`Passo ${i + 1}`}
            onPress={() => setStep(i)}
            style={s.segment}
          >
            <View style={[s.segmentBar, i <= step && s.segmentOn]} />
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={s.body}>
        <Overline>{`Passo ${step + 1} di ${STEPS.length} · ${current.lat}`}</Overline>

        {current.passageFull ? (
          <Scripture testID="lectio-passage-text" style={s.passage}>
            {verses}
          </Scripture>
        ) : (
          <View style={s.quoteBox}>
            <Scripture testID="lectio-passage-text" style={s.quote}>
              {verses}
            </Scripture>
          </View>
        )}

        <Text style={s.prompt}>{current.prompt}</Text>

        <Pressable
          testID="lectio-site-link"
          accessibilityRole="link"
          onPress={() => void openSite(p.link, "lectio")}
          style={s.siteLink}
        >
          <Text style={s.siteLinkText}>Approfondisci questo passo su parolaviva.art</Text>
          <Feather name="external-link" size={14} color={c.onSurface} />
        </Pressable>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        <Button
          testID="lectio-prev"
          label="Indietro"
          variant="secondary"
          disabled={step === 0}
          onPress={() => setStep((n) => Math.max(0, n - 1))}
          style={{ flex: 1 }}
        />
        {isLast ? (
          <Button testID="lectio-finish" label="Concludi" onPress={finish} style={{ flex: 1 }} />
        ) : (
          <Button
            testID="lectio-next"
            label="Avanti"
            onPress={() => setStep((n) => Math.min(STEPS.length - 1, n + 1))}
            style={{ flex: 1 }}
          />
        )}
      </View>
    </View>
  );
}
