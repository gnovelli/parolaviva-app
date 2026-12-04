import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@react-native-vector-icons/feather";
import { apiGet, versesText, type Passage } from "@/src/api";
import { ActionLink, Body, Loading, Scripture } from "@/src/components/ui";
import { openSite } from "@/src/links";
import { parseRef } from "@/src/refs";
import { openShare } from "@/src/share";
import { fonts, makeStyles, spacing, useTheme } from "@/src/theme";

const useStyles = makeStyles((c) => ({
  row: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.divider },
  head: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: spacing.md },
  ref: { flex: 1, fontFamily: fonts.serifSemi, fontSize: 16, color: c.onSurface },
  body: { paddingBottom: spacing.lg, gap: spacing.md },
  verseNum: { fontFamily: fonts.sansBold, fontSize: 11, color: c.brandSecondary },
  actions: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg },
}));

type Props = {
  riferimento: string;
  link: string;
  kicker: string;
  target: string;
  testID: string;
  initiallyOpen?: boolean;
};

// Riferimento che si apre al tocco: il testo viene chiesto al server solo in quel momento.
export function PassageItem({ riferimento, link, kicker, target, testID, initiallyOpen = false }: Props) {
  const s = useStyles();
  const { colors: c } = useTheme();
  const [open, setOpen] = useState(initiallyOpen);

  const passage = useQuery({
    queryKey: ["passage", riferimento],
    queryFn: () => apiGet<Passage>(`/passage?r=${encodeURIComponent(riferimento)}`, false),
    enabled: open,
  });

  const openReader = () => {
    const p = parseRef(riferimento);
    if (!p) return;
    router.push(`/read/${p.sigla}/${p.cap}${p.verse ? `?v=${p.verse}` : ""}` as Href);
  };

  return (
    <View testID={testID} style={s.row}>
      <Pressable
        testID={`${testID}-toggle`}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={open ? `Chiudi ${riferimento}` : `Leggi ${riferimento}`}
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => [s.head, pressed && { opacity: 0.6 }]}
      >
        <Text style={s.ref}>{riferimento}</Text>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={c.muted} />
      </Pressable>
      {open ? (
        <View style={s.body}>
          {passage.isPending ? (
            <Loading testID={`${testID}-loading`} />
          ) : passage.isError || !passage.data ? (
            <View>
              <Body>Il testo non è disponibile in questo momento.</Body>
              <ActionLink label="Riprova" icon="refresh-cw" testID={`${testID}-retry`} onPress={() => void passage.refetch()} />
            </View>
          ) : (
            <>
              <Scripture testID={`${testID}-text`}>
                {passage.data.versetti.map((v) => (
                  <React.Fragment key={v.n}>
                    <Text style={s.verseNum}>{`${v.n} `}</Text>
                    {`${v.t} `}
                  </React.Fragment>
                ))}
              </Scripture>
              <View style={s.actions}>
                <ActionLink
                  label="Condividi"
                  icon="share-2"
                  color={c.onSurface}
                  testID={`${testID}-share`}
                  onPress={() =>
                    openShare({
                      text: versesText(passage.data.versetti.slice(0, 3)),
                      riferimento: passage.data.riferimento,
                      link,
                      kicker,
                      target,
                    })
                  }
                />
                <ActionLink
                  label="Lectio"
                  icon="book-open"
                  testID={`${testID}-lectio`}
                  onPress={() => router.push(`/lectio/session?ref=${encodeURIComponent(riferimento)}` as Href)}
                />
                <ActionLink label="Capitolo" icon="book" testID={`${testID}-open`} onPress={openReader} />
                <ActionLink label="Sul sito" icon="external-link" testID={`${testID}-site`} onPress={() => void openSite(link, target)} />
              </View>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}
