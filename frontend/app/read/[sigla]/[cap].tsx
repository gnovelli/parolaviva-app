import React, { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View, type FlatList as FlatListType } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { apiGet, versesText, type Book, type Chapter, type LiturgyUse, type Verse } from "@/src/api";
import { ActionLink, Body, Button, ErrorState, IconButton, Loading, Scripture } from "@/src/components/ui";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { ATTRIBUTION, SITE, openSite } from "@/src/links";
import { openShare } from "@/src/share";
import { fonts, makeStyles, radius, spacing, useTheme } from "@/src/theme";

const FONT_MIN = 15;
const FONT_MAX = 24;

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  hint: { marginBottom: spacing.md, color: c.muted, fontSize: 13 },
  verse: { paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radius.sm },
  verseNum: { fontFamily: fonts.sansBold, fontSize: 11, color: c.brandSecondary },
  fontControls: { flexDirection: "row", alignItems: "center" },
  fontBtn: { minWidth: 44, height: 44, alignItems: "center", justifyContent: "center" },
  fontBtnText: { fontFamily: fonts.sansMedium, fontSize: 15, color: c.onSurface },
  footer: { marginTop: spacing.xl, gap: spacing.lg },
  navColumn: { gap: spacing.sm },
  liturgy: { gap: spacing.xs },
  liturgyRow: {
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
    gap: 2,
  },
  liturgyCel: { fontFamily: fonts.serifMedium, fontSize: 15, color: c.onSurface },
  liturgyMeta: { fontFamily: fonts.sans, fontSize: 13, color: c.muted },
  attribution: { fontSize: 12, color: c.muted, marginTop: spacing.xl, textAlign: "center" },
  selectionBar: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: c.surfaceInverse,
  },
  selectionRef: {
    flex: 1,
    fontFamily: fonts.serifSemi,
    fontSize: 15,
    color: c.onSurfaceInverse,
  },
}));

export default function ReaderScreen() {
  const s = useStyles();
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const { sigla, cap, v } = useLocalSearchParams<{ sigla: string; cap: string; v?: string }>();
  const capNum = parseInt(cap ?? "", 10);
  const validCap = Number.isFinite(capNum) && capNum >= 1;
  const listRef = useRef<FlatListType<Verse>>(null);

  const [fontSize, setFontSize] = useState(18);
  const [selected, setSelected] = useState<number[]>([]);

  const chapterQuery = useQuery({
    queryKey: ["chapter", sigla, capNum],
    queryFn: () => apiGet<Chapter>(`/chapter/${sigla}/${capNum}`),
    enabled: validCap,
  });

  const booksQuery = useQuery({
    queryKey: ["books"],
    queryFn: () => apiGet<Book[]>("/books"),
  });

  // "Questo capitolo nella liturgia": chiesto al server solo quando l'utente lo apre.
  const [showLiturgy, setShowLiturgy] = useState(false);
  const liturgyQuery = useQuery({
    queryKey: ["chapter-liturgy", sigla, capNum],
    queryFn: () => apiGet<LiturgyUse[]>(`/chapter/${sigla}/${capNum}/liturgy`, false),
    enabled: validCap && showLiturgy,
  });

  const chapter = chapterQuery.data;
  const book = booksQuery.data?.find((b) => b.sigla === sigla);
  const verses = chapter?.versetti ?? [];

  // Cambio capitolo (o deep link con v): ripartire con la selezione del solo versetto indicato.
  useEffect(() => {
    const n = v ? parseInt(v, 10) : NaN;
    setSelected(Number.isFinite(n) ? [n] : []);
    setShowLiturgy(false);
  }, [sigla, capNum, v]);

  // Deep link al versetto: scorre fino a lui quando il capitolo è caricato.
  useEffect(() => {
    const n = v ? parseInt(v, 10) : NaN;
    if (!Number.isFinite(n) || !chapter) return;
    const index = chapter.versetti.findIndex((x) => x.n === n);
    if (index < 0) return;
    const t = setTimeout(() => {
      listRef.current?.scrollToIndex({ index, viewPosition: 0.2, animated: true });
    }, 50);
    return () => clearTimeout(t);
  }, [v, chapter]);

  const toggle = (n: number) =>
    setSelected((prev) => (prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n].sort((a, b) => a - b)));

  const selectedVerses = verses.filter((x) => selected.includes(x.n));
  const min = selected.length ? Math.min(...selected) : 0;
  const max = selected.length ? Math.max(...selected) : 0;
  const range = min === max ? `${min}` : `${min}-${max}`;
  const abbr = chapter?.abbr ?? book?.abbr ?? sigla ?? "";
  const rangeLabel = `${abbr} ${capNum},${range}`;
  const rangeLink = `${SITE}/bibbia/${sigla}/${capNum}/${range}`;

  // Tocco su una celebrazione: seleziona i suoi versetti e li porta in vista.
  const selectRange = (da: number | null, a: number | null) => {
    if (da == null) return;
    const end = a ?? da;
    const nums = verses.filter((x) => x.n >= da && x.n <= end).map((x) => x.n);
    if (!nums.length) return;
    setSelected(nums);
    const index = verses.findIndex((x) => x.n === nums[0]);
    if (index >= 0) listRef.current?.scrollToIndex({ index, viewPosition: 0.2, animated: true });
  };

  const goTo = (n: number) => router.replace(`/read/${sigla}/${n}` as Href);

  const title = chapter ? `${chapter.nome} ${capNum}` : `${book?.nome ?? sigla} ${validCap ? capNum : ""}`.trim();

  const fontControls = (
    <View style={s.fontControls}>
      <Pressable
        testID="reader-font-smaller"
        accessibilityRole="button"
        accessibilityLabel="Riduci caratteri"
        onPress={() => setFontSize((f) => Math.max(FONT_MIN, f - 1))}
        style={s.fontBtn}
      >
        <Text style={s.fontBtnText}>A−</Text>
      </Pressable>
      <Pressable
        testID="reader-font-bigger"
        accessibilityRole="button"
        accessibilityLabel="Ingrandisci caratteri"
        onPress={() => setFontSize((f) => Math.min(FONT_MAX, f + 1))}
        style={s.fontBtn}
      >
        <Text style={[s.fontBtnText, { fontSize: 18 }]}>A+</Text>
      </Pressable>
    </View>
  );

  let content: React.ReactNode;
  if (!validCap) {
    content = <ErrorState testID="reader-error" message="Capitolo non valido." onRetry={() => router.back()} />;
  } else if (chapterQuery.isPending) {
    content = <Loading testID="reader-loading" />;
  } else if (chapterQuery.isError) {
    content = (
      <ErrorState
        testID="reader-error"
        message="Non riesco a caricare questo capitolo."
        onRetry={() => void chapterQuery.refetch()}
      />
    );
  } else {
    const hasNext = !!book && capNum < book.capitoli;
    content = (
      <FlatList<Verse>
        ref={listRef}
        data={verses}
        keyExtractor={(x) => String(x.n)}
        contentContainerStyle={[
          s.list,
          { paddingBottom: selected.length ? 140 : insets.bottom + spacing.xxl },
        ]}
        onScrollToIndexFailed={() => {}}
        ListHeaderComponent={
          <Body testID="reader-hint" style={s.hint}>
            Tocca i versetti per condividerli o meditarli
          </Body>
        }
        ListFooterComponent={
          <View style={s.footer}>
            <ActionLink
              testID="reader-site-link"
              label="Leggi questo capitolo su parolaviva.art"
              icon="arrow-up-right"
              onPress={() => void openSite(chapter?.link ?? `${SITE}/bibbia/${sigla}/${capNum}`, "reader")}
            />
            <View style={s.liturgy}>
              <ActionLink
                testID="reader-liturgy-toggle"
                label={showLiturgy ? "Nascondi la liturgia" : "Questo capitolo nella liturgia"}
                icon="calendar"
                onPress={() => setShowLiturgy((x) => !x)}
              />
              {showLiturgy ? (
                liturgyQuery.isPending ? (
                  <Loading testID="reader-liturgy-loading" />
                ) : liturgyQuery.isError ? (
                  <ActionLink
                    testID="reader-liturgy-retry"
                    label="Non disponibile: riprova"
                    icon="refresh-cw"
                    onPress={() => void liturgyQuery.refetch()}
                  />
                ) : liturgyQuery.data.length === 0 ? (
                  <Body testID="reader-liturgy-empty">Questo capitolo non compare nelle letture della Messa.</Body>
                ) : (
                  <View testID="reader-liturgy-list">
                    {liturgyQuery.data.map((u, i) => (
                      <Pressable
                        key={`${i}-${u.riferimento}`}
                        testID={`reader-liturgy-${i}`}
                        accessibilityRole="button"
                        accessibilityLabel={`${u.celebrazione}: seleziona ${u.riferimento}`}
                        onPress={() => selectRange(u.da, u.a)}
                        style={({ pressed }) => [s.liturgyRow, pressed && { opacity: 0.6 }]}
                      >
                        <Text style={s.liturgyCel}>{u.celebrazione}</Text>
                        <Text style={s.liturgyMeta}>
                          {[u.riferimento, u.tipo, u.ciclo ? `anno ${u.ciclo}` : null].filter(Boolean).join(" · ")}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )
              ) : null}
            </View>
            <View style={s.navColumn}>
              {capNum > 1 ? (
                <Button
                  testID="reader-prev"
                  label="Capitolo precedente"
                  icon="arrow-left"
                  variant="secondary"
                  onPress={() => goTo(capNum - 1)}
                />
              ) : null}
              {hasNext ? (
                <Button testID="reader-next" label="Successivo" icon="arrow-right" onPress={() => goTo(capNum + 1)} />
              ) : null}
            </View>
            <Text style={s.attribution}>{`${ATTRIBUTION} · pubblico dominio`}</Text>
          </View>
        }
        renderItem={({ item }) => {
          const on = selected.includes(item.n);
          return (
            <Pressable
              testID={`verse-${item.n}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => toggle(item.n)}
              style={[s.verse, on && { backgroundColor: c.brandTertiary }]}
            >
              <Scripture style={{ fontSize, lineHeight: Math.round(fontSize * 1.65) }}>
                <Text style={s.verseNum}>{`${item.n}  `}</Text>
                {item.t}
              </Scripture>
            </Pressable>
          );
        }}
      />
    );
  }

  return (
    <View style={s.root}>
      <ScreenHeader title={title} right={fontControls} />
      {content}

      {selected.length > 0 ? (
        <Animated.View
          entering={FadeInDown.duration(300)}
          testID="reader-selection-bar"
          style={[s.selectionBar, { bottom: insets.bottom + spacing.lg }]}
        >
          <Text numberOfLines={1} style={s.selectionRef}>
            {rangeLabel}
          </Text>
          <ActionLink
            testID="reader-share"
            label="Condividi"
            icon="share-2"
            color={c.onSurfaceInverse}
            onPress={() =>
              openShare({
                text: versesText(selectedVerses),
                riferimento: rangeLabel,
                link: rangeLink,
                target: "reader",
              })
            }
          />
          <ActionLink
            testID="reader-lectio"
            label="Lectio"
            icon="book-open"
            color={c.onSurfaceInverse}
            onPress={() => router.push(`/lectio/session?ref=${encodeURIComponent(rangeLabel)}` as Href)}
          />
          <IconButton
            testID="reader-clear-selection"
            icon="x"
            label="Annulla selezione"
            color={c.onSurfaceInverse}
            onPress={() => setSelected([])}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}
