import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActionLink, Body, H1, H2 } from "@/src/components/ui";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { SITE, SOURCE_REPO, openExternal, openSite } from "@/src/links";
import { fonts, makeStyles, spacing, useTheme } from "@/src/theme";

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { paddingHorizontal: spacing.xl, gap: spacing.xl, paddingTop: spacing.xl },
  section: { gap: spacing.sm },
  body: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 23, color: c.onSurfaceTertiary },
  links: { gap: spacing.sm, alignItems: "flex-start" },
  version: { fontFamily: fonts.sans, fontSize: 12, color: c.muted, fontVariant: ["tabular-nums"] },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.divider },
}));

// "Versione 0.6.1 (14)": nome versione e numero di build presi dalla configurazione incorporata nell'app.
const VERSION_LABEL = (() => {
  const version = Constants.expoConfig?.version ?? "";
  const build = Constants.expoConfig?.android?.versionCode;
  return `Versione ${version}${build ? ` (${build})` : ""}`;
})();

const SECTIONS: { title: string; text: string }[] = [
  {
    title: "Testo biblico",
    text: "Il testo della Bibbia è la traduzione di Antonio Martini (1769–1781), di pubblico dominio. Può essere mostrato e condiviso liberamente.",
  },
  {
    title: "Dati strutturati e calendario liturgico",
    text: "I dati strutturati e il calendario liturgico sono di Giovanni Novelli, rilasciati con licenza CC-BY 4.0. Ogni card e ogni condivisione riportano l’attribuzione “Bibbia Martini — parolaviva.art”.",
  },
  {
    title: "Meditazioni",
    text: "Le meditazioni sono © Giovanni Novelli, tutti i diritti riservati. L’app mostra solo titolo, riferimento e tema, con il link alla pagina originale: il testo si legge solo su parolaviva.art.",
  },
  {
    title: "Codice sorgente",
    text: "L’app e il suo servizio API sono software libero e open source, rilasciati con licenza GNU GPL versione 3: chiunque può leggere il codice, usarlo, modificarlo e ridistribuirlo alle stesse condizioni. Il codice è pubblico su GitHub. La licenza riguarda il codice, non i contenuti descritti qui sopra.",
  },
  {
    title: "Privacy",
    text: "Nessuna registrazione, nessuna pubblicità, nessuna profilazione. Progressi e badge restano solo sul tuo telefono. Le metriche sono contatori anonimi e aggregati, senza identificativi utente. L’app non accede ai contatti: gli inviti sono condivisioni volontarie.",
  },
  {
    title: "Uso delle API",
    text: "L’app salva in cache le risposte per l’uso offline e non scarica l’intero corpus: chiede solo i dati necessari alla lettura del giorno e ai passi che scegli.",
  },
];

export default function AboutScreen() {
  const insets = useSafeAreaInsets();
  const s = useStyles();
  return (
    <View style={s.root}>
      <ScreenHeader title="Licenze e privacy" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}>
        <View style={s.content}>
          <View style={{ gap: spacing.sm }}>
            <H1 testID="about-title">Parola Viva — Quotidiano</H1>
            <Body style={s.body}>
              Un’app gratuita e leggera che porta ogni giorno le letture della liturgia e la Bibbia Martini. Non sostituisce
              il sito: rimanda sempre alla fonte, parolaviva.art.
            </Body>
          </View>

          {SECTIONS.map((sec) => (
            <View key={sec.title} style={s.section}>
              <H2>{sec.title}</H2>
              <Body style={s.body}>{sec.text}</Body>
            </View>
          ))}

          <View style={s.divider} />

          <View style={s.links}>
            <ActionLink
              label="Visita parolaviva.art"
              icon="external-link"
              testID="about-site-link"
              onPress={() => void openSite(SITE, "about")}
            />
            <ActionLink
              label="Open Data e API"
              icon="arrow-right"
              testID="about-opendata-link"
              onPress={() => void openSite(`${SITE}/opendata`, "opendata")}
            />
            <ActionLink
              label="Codice sorgente su GitHub"
              icon="github"
              testID="about-source-link"
              onPress={() => void openExternal(SOURCE_REPO)}
            />
          </View>

          <Text testID="about-version" style={s.version}>
            {VERSION_LABEL}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
