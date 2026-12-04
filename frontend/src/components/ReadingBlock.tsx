import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { versesText, type Reading } from "@/src/api";
import { ActionLink, Body, Scripture } from "@/src/components/ui";
import { openSite } from "@/src/links";
import { openShare } from "@/src/share";
import { fonts, makeStyles, spacing, useTheme } from "@/src/theme";

const lectioHref = (riferimento: string): Href =>
  `/lectio/session?ref=${encodeURIComponent(riferimento)}` as Href;

const useStyles = makeStyles((c) => ({
  reading: { gap: spacing.sm, paddingBottom: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.divider },
  readingHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  bar: { width: 3, height: 16, borderRadius: 2 },
  readingLabel: { fontFamily: fonts.sansBold, fontSize: 13, color: c.onSurface },
  readingRef: { fontFamily: fonts.serifItalic, fontSize: 14, color: c.muted },
  readingText: { fontFamily: fonts.serif, fontSize: 18, lineHeight: 30, color: c.onSurface },
  verseNum: { fontFamily: fonts.sansBold, fontSize: 11, color: c.brandSecondary },
  toggle: { fontFamily: fonts.sansMedium, fontSize: 13, color: c.muted, marginTop: spacing.xs },
  actions: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, alignItems: "center" },
}));

// Una lettura della liturgia (Oggi e giorno del Calendario): testo espandibile e azioni.
export function ReadingBlock({ reading, accent }: { reading: Reading; accent: string }) {
  const s = useStyles();
  const { colors: c } = useTheme();
  const [open, setOpen] = useState(false);
  const hasText = reading.versetti.length > 0;
  return (
    <View testID={`reading-${reading.tipo}`} style={s.reading}>
      <View style={s.readingHead}>
        <View style={[s.bar, { backgroundColor: accent }]} />
        <Text style={s.readingLabel}>{reading.etichetta}</Text>
      </View>
      <Text style={s.readingRef}>{reading.riferimento}</Text>
      {hasText ? (
        <Pressable
          testID={`reading-${reading.tipo}-toggle`}
          accessibilityRole="button"
          accessibilityLabel={open ? "Riduci il testo" : "Leggi tutto il testo"}
          onPress={() => setOpen((o) => !o)}
        >
          <Scripture numberOfLines={open ? undefined : 4} style={s.readingText}>
            {reading.versetti.map((v) => (
              <React.Fragment key={v.n}>
                <Text style={s.verseNum}>{`${v.n} `}</Text>
                {`${v.t} `}
              </React.Fragment>
            ))}
          </Scripture>
          <Text style={s.toggle}>{open ? "Riduci" : "Leggi tutto"}</Text>
        </Pressable>
      ) : (
        <Body>Testo disponibile sul sito.</Body>
      )}
      <View style={s.actions}>
        <ActionLink
          label="Condividi"
          icon="share-2"
          color={c.onSurface}
          testID={`reading-${reading.tipo}-share`}
          onPress={() =>
            openShare({
              text: versesText(reading.versetti.slice(0, 3)),
              riferimento: reading.riferimento,
              link: reading.link,
              kicker: reading.etichetta,
              target: `reading_${reading.tipo}`,
            })
          }
        />
        <ActionLink
          label="Lectio"
          icon="book-open"
          testID={`reading-${reading.tipo}-lectio`}
          onPress={() => router.push(lectioHref(reading.riferimento))}
        />
        <ActionLink
          label="Sul sito"
          icon="external-link"
          testID={`reading-${reading.tipo}-site`}
          onPress={() => void openSite(reading.link, "liturgia")}
        />
      </View>
    </View>
  );
}

