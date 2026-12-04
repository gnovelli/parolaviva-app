import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { ATTRIBUTION, shortLink } from "@/src/links";
import { colors, fonts, gradients, spacing, useTheme } from "@/src/theme";

export type CardTheme = "pergamena" | "liturgico" | "foto" | "notte";
export type CardFormat = "storia" | "post";

export type VerseCardProps = {
  text: string;
  riferimento: string;
  link: string;
  kicker?: string;
  theme: CardTheme;
  format: CardFormat;
  accent: string;
};

const MAX_CHARS = 420;

// Card condivisibile. Attribuzione sempre visibile in ogni tema.
export function VerseCard({ text, riferimento, link, kicker, theme, format, accent }: VerseCardProps) {
  const { colors: c } = useTheme();
  const trimmed = text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS - 10)}…` : text;
  const fontSize = text.length > 280 ? 17 : text.length > 160 ? 20 : 24;

  const palette = (() => {
    switch (theme) {
      case "liturgico":
        return { bg: accent, fg: c.liturgical_white, sub: c.liturgical_white, rule: c.liturgical_white };
      case "foto":
        return { bg: c.surfaceInverse, fg: c.onScrim, sub: c.onScrim, rule: c.onScrim };
      case "notte":
        return { bg: c.night, fg: c.onNight, sub: c.onNight, rule: c.brandSecondary };
      case "pergamena":
      default:
        return { bg: c.surfaceSecondary, fg: c.onSurface, sub: c.muted, rule: c.brandSecondary };
    }
  })();

  return (
    <View
      testID="verse-card"
      style={[styles.card, { aspectRatio: format === "storia" ? 9 / 16 : 1, backgroundColor: palette.bg }]}
    >
      {theme === "foto" ? (
        <LinearGradient colors={gradients.light} locations={[0, 0.75, 1]} style={StyleSheet.absoluteFill} />
      ) : null}

      <View style={styles.top}>
        <Text style={[styles.brand, { color: palette.sub }]}>Parola Viva</Text>
        {kicker ? <Text style={[styles.kicker, { color: palette.sub }]}>{kicker}</Text> : null}
      </View>

      <View style={styles.middle}>
        <Text style={[styles.quote, { color: palette.rule }]}>“</Text>
        <Text style={[styles.verse, { color: palette.fg, fontSize, lineHeight: fontSize * 1.5 }]}>{trimmed}</Text>
        <View style={[styles.rule, { backgroundColor: palette.rule }]} />
        <Text testID="verse-card-ref" style={[styles.ref, { color: palette.fg }]}>
          {riferimento}
        </Text>
      </View>

      <View style={styles.bottom}>
        <Text testID="verse-card-attribution" style={[styles.attribution, { color: palette.sub }]}>
          {ATTRIBUTION}
        </Text>
        <Text style={[styles.link, { color: palette.sub }]}>{shortLink(link)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    padding: 24,
    justifyContent: "space-between",
    overflow: "hidden",
    borderRadius: 4,
  },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
  brand: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  kicker: { fontFamily: fonts.serifItalic, fontSize: 13, flexShrink: 1, textAlign: "right" },
  middle: { gap: spacing.md },
  quote: { fontFamily: fonts.serif, fontSize: 56, lineHeight: 56 },
  verse: { fontFamily: fonts.serif },
  rule: { width: 40, height: 1, marginVertical: spacing.xs },
  ref: { fontFamily: fonts.serifSemi, fontSize: 16 },
  bottom: { gap: 2 },
  attribution: { fontFamily: fonts.sansMedium, fontSize: 11 },
  link: { fontFamily: fonts.sans, fontSize: 11 },
});
