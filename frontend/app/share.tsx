import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import { captureRef } from "react-native-view-shot";
import { Feather } from "@react-native-vector-icons/feather";
import { Image } from "expo-image";
import { trackEvent } from "@/src/api";
import { captureCardPreview, type CapturedImage } from "@/src/card-capture";
import { ATTRIBUTION, SITE, shareText, trackedLink } from "@/src/links";
import { useLocal } from "@/src/local";
import { ActionLink, Body, Button, IconButton } from "@/src/components/ui";
import { VerseCard, type CardFormat, type CardTheme } from "@/src/components/VerseCard";
import { fonts, liturgicalColor, makeStyles, radius, spacing, useTheme } from "@/src/theme";

const THEMES: { id: CardTheme; label: string }[] = [
  { id: "pergamena", label: "Pergamena" },
  { id: "liturgico", label: "Liturgico" },
  { id: "foto", label: "Luce" },
  { id: "notte", label: "Notte di Stelle" },
];

const FORMATS: { id: CardFormat; label: string }[] = [
  { id: "post", label: "Post 1:1" },
  { id: "storia", label: "Storia 9:16" },
];

const str = (v: unknown): string => (typeof v === "string" ? v : "");

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
  },
  title: { flex: 1, fontFamily: fonts.serifMedium, fontSize: 18, color: c.onSurface, marginHorizontal: spacing.xs },
  body: { padding: spacing.xl, gap: spacing.xl },
  segmented: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: radius.pill,
    overflow: "hidden",
    alignSelf: "center",
  },
  segment: { minHeight: 44, paddingHorizontal: spacing.xl, justifyContent: "center" },
  segmentOn: { backgroundColor: c.brandPrimary },
  segmentText: { fontFamily: fonts.sansMedium, fontSize: 14, color: c.onSurface },
  segmentTextOn: { color: c.onBrandPrimary },
  preview: { alignItems: "center" },
  chips: { flexGrow: 0, height: 56 },
  chipsContent: { gap: spacing.sm, paddingHorizontal: spacing.xl, alignItems: "center", height: 56 },
  chip: {
    height: 36,
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  chipOn: { borderColor: c.onSurface, backgroundColor: c.surfaceSecondary },
  chipLocked: { opacity: 0.5 },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 13, color: c.onSurface },
  actions: { gap: spacing.md },
  note: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: c.muted },
  toast: {
    position: "absolute",
    left: spacing.xl,
    right: spacing.xl,
    backgroundColor: c.surfaceInverse,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
  previewOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: c.scrim,
    padding: spacing.xl,
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.lg,
  },
  previewImage: { width: "100%", maxWidth: 420, maxHeight: "70%" },
  previewCaption: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: c.onScrim, textAlign: "center" },
  toastText: { fontFamily: fonts.sansMedium, fontSize: 14, color: c.onSurfaceInverse, textAlign: "center" },
}));

// Modale di condivisione: card (immagine) oppure testo con link, sempre con attribuzione.
export default function ShareScreen() {
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  const text = str(params.text);
  const riferimento = str(params.riferimento);
  const link = str(params.link) || SITE;
  const kicker = str(params.kicker) || undefined;
  const colore = str(params.colore);
  const target = str(params.target) || "generic";

  const s = useStyles();
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const local = useLocal();
  const cardRef = useRef<React.ElementRef<typeof View>>(null);

  const [theme, setTheme] = useState<CardTheme>("pergamena");
  const [format, setFormat] = useState<CardFormat>("post");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [webPreview, setWebPreview] = useState<CapturedImage | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const unlockedNotte = local.badges.includes("notte-stelle");
  const shareLink = trackedLink(link, "share_card", target);
  const accent = liturgicalColor(c, colore);

  const back = () => {
    if (router.canGoBack()) router.back();
  };

  const pickTheme = (id: CardTheme) => {
    if (id === "notte" && !unlockedNotte) {
      setToast("Si sblocca dopo 5 condivisioni");
      return;
    }
    setTheme(id);
  };

  // Sul web non si condivide: si mostra il PNG che l'app genererebbe su Android.
  const previewImage = async () => {
    setBusy(true);
    try {
      setWebPreview(await captureCardPreview(cardRef.current));
    } catch {
      setToast("Non sono riuscito a creare l’anteprima. Riprova.");
    } finally {
      setBusy(false);
    }
  };

  const shareImage = async () => {
    if (Platform.OS === "web") {
      await previewImage();
      return;
    }
    if (!(await Sharing.isAvailableAsync())) {
      setToast("Immagine non disponibile qui: condividi il testo con il link");
      return;
    }
    setBusy(true);
    try {
      const uri = await captureRef(cardRef, { format: "png", quality: 1, result: "tmpfile" });
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Condividi la Parola" });
      await Clipboard.setStringAsync(shareLink);
      local.registerShare();
      trackEvent("share", target);
      setToast("Immagine pronta. Link copiato: incollalo nella didascalia");
    } catch {
      setToast("Non sono riuscito a creare l’immagine. Riprova.");
    } finally {
      setBusy(false);
    }
  };

  const shareTextAndLink = async () => {
    const message = `«${text}»\n— ${riferimento}\n\n${ATTRIBUTION}\n${shareLink}`;
    const outcome = await shareText(message, target);
    if (outcome !== "dismissed") local.registerShare();
    if (outcome === "copied") setToast("Testo e link copiati negli appunti");
  };

  const copyLink = async () => {
    await Clipboard.setStringAsync(shareLink);
    setToast("Link copiato");
  };

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: Platform.OS === "ios" ? spacing.md : insets.top + spacing.sm }]}>
        <Text style={s.title} accessibilityRole="header">
          Condividi la Parola
        </Text>
        <IconButton icon="x" label="Chiudi" onPress={back} testID="share-close-button" />
      </View>

      <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + spacing.xxl }]}>
        <View style={s.segmented}>
          {FORMATS.map((f) => {
            const on = format === f.id;
            return (
              <Pressable
                key={f.id}
                testID={`format-${f.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setFormat(f.id)}
                style={[s.segment, on && s.segmentOn]}
              >
                <Text style={[s.segmentText, on && s.segmentTextOn]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={s.preview}>
          <View
            ref={cardRef}
            collapsable={false}
            style={{ width: format === "post" ? "100%" : "72%" }}
          >
            <VerseCard
              text={text}
              riferimento={riferimento}
              link={link}
              kicker={kicker}
              theme={theme}
              format={format}
              accent={accent}
            />
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.chips}
          contentContainerStyle={s.chipsContent}
        >
          {THEMES.map((t) => {
            const locked = t.id === "notte" && !unlockedNotte;
            const on = theme === t.id;
            return (
              <Pressable
                key={t.id}
                testID={`card-theme-${t.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: on, disabled: locked }}
                onPress={() => pickTheme(t.id)}
                style={[s.chip, on && s.chipOn, locked && s.chipLocked]}
              >
                {locked ? <Feather name="lock" size={13} color={c.onSurface} /> : null}
                <Text style={s.chipText}>{t.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={s.actions}>
          <Button
            testID="share-image-button"
            label="Condividi immagine"
            icon="image"
            loading={busy}
            onPress={() => void shareImage()}
            style={{ alignSelf: "stretch" }}
          />
          <Button
            testID="share-text-button"
            label="Condividi testo e link"
            icon="share-2"
            variant="secondary"
            onPress={() => void shareTextAndLink()}
            style={{ alignSelf: "stretch" }}
          />
          <ActionLink
            testID="share-copy-link"
            label="Copia link al passo su parolaviva.art"
            icon="link"
            onPress={() => void copyLink()}
          />
        </View>

        <Body style={s.note}>
          L’attribuzione “Bibbia Martini — parolaviva.art” resta sempre visibile, anche nei temi sbloccati.
        </Body>
      </ScrollView>

      {webPreview ? (
        <Pressable
          testID="share-image-preview"
          accessibilityRole="button"
          accessibilityLabel="Chiudi anteprima"
          onPress={() => setWebPreview(null)}
          style={s.previewOverlay}
        >
          <Image
            source={{ uri: webPreview.uri }}
            contentFit="contain"
            style={[s.previewImage, { aspectRatio: webPreview.width / webPreview.height }]}
          />
          <Text style={s.previewCaption}>
            {`Anteprima dell’immagine che l’app crea su Android · ${webPreview.width}×${webPreview.height} px\nSul telefono la risoluzione dipende dallo schermo. Tocca per chiudere.`}
          </Text>
        </Pressable>
      ) : null}

      {toast ? (
        <View testID="share-toast" style={[s.toast, { bottom: insets.bottom + spacing.lg }]}>
          <Text style={s.toastText}>{toast}</Text>
        </View>
      ) : null}
    </View>
  );
}
