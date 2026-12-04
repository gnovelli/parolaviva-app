import React, { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useQuery } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@react-native-vector-icons/feather";
import dayjs from "dayjs";
import "dayjs/locale/it";
import { apiGet, versesText, type RandomVerse, type Reading, type Today, type Triennial } from "@/src/api";
import { ActionLink, Body, ErrorState, IconButton, Loading, Overline, Scripture } from "@/src/components/ui";
import { ReadingBlock } from "@/src/components/ReadingBlock";
import { acceptUpdate, dismissUpdate, useAppUpdate } from "@/src/app-update";
import { ATTRIBUTION, openSite } from "@/src/links";
import { usesNativeTabs } from "@/src/navigation";
import { openShare } from "@/src/share";
import { fonts, gradients, liturgicalColor, makeStyles, spacing, useTheme } from "@/src/theme";

dayjs.locale("it");

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const annoLabel = (a: string): string => a.replace(/^anno\s*/i, "").trim();
const formatDay = (iso: string, fmt: string): string => {
  const d = dayjs(iso);
  return d.isValid() ? d.format(fmt) : iso;
};
const lectioHref = (riferimento: string): Href =>
  `/lectio/session?ref=${encodeURIComponent(riferimento)}` as Href;

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: c.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
  },
  brand: { fontFamily: fonts.sansBold, fontSize: 12, letterSpacing: 2, color: c.onSurface },
  content: { paddingHorizontal: spacing.xl, gap: spacing.xl },
  intro: { gap: spacing.xs, paddingTop: spacing.md },
  date: {
    fontFamily: fonts.serifItalic,
    fontSize: 15,
    color: c.muted,
  },
  celebration: { fontFamily: fonts.serifMedium, fontSize: 28, lineHeight: 36, color: c.onSurface },
  seasonRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  season: { fontFamily: fonts.sans, fontSize: 13, color: c.onSurfaceTertiary, flexShrink: 1 },
  moment: { borderRadius: 8, padding: spacing.xl, gap: spacing.md },
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: c.liturgical_white,
  },
  momentText: { fontFamily: fonts.serif, fontSize: 20, lineHeight: 30, color: c.liturgical_white },
  momentRef: { fontFamily: fonts.serifItalic, fontSize: 14, color: c.liturgical_white },
  hero: { minHeight: 260, borderRadius: 8, overflow: "hidden", justifyContent: "space-between" },
  heroQuote: {
    fontFamily: fonts.serif,
    fontSize: 56,
    lineHeight: 56,
    color: c.onScrim,
    opacity: 0.45,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
  },
  heroRule: { width: 40, height: 1, backgroundColor: c.onScrim, opacity: 0.6, marginBottom: spacing.xs },
  heroBody: { padding: spacing.xl, gap: spacing.sm },
  heroText: { fontFamily: fonts.serif, fontSize: 19, lineHeight: 28, color: c.onScrim },
  section: { gap: spacing.md },
  reading: { gap: spacing.sm, paddingBottom: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.divider },
  readingHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  bar: { width: 3, height: 16, borderRadius: 2 },
  readingLabel: { fontFamily: fonts.sansBold, fontSize: 13, color: c.onSurface },
  readingRef: { fontFamily: fonts.serifItalic, fontSize: 14, color: c.muted },
  readingText: { fontFamily: fonts.serif, fontSize: 18, lineHeight: 30, color: c.onSurface },
  verseNum: { fontFamily: fonts.sansBold, fontSize: 11, color: c.brandSecondary },
  toggle: { fontFamily: fonts.sansMedium, fontSize: 13, color: c.muted, marginTop: spacing.xs },
  actions: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, alignItems: "center" },
  randomCard: { backgroundColor: c.surfaceSecondary, borderRadius: 8, padding: spacing.xl, gap: spacing.md },
  randomText: { fontFamily: fonts.serif, fontSize: 20, lineHeight: 32, color: c.onSurface },
  randomRef: { fontFamily: fonts.serifSemi, fontSize: 15, color: c.muted },
  randomLoading: { height: 96 },
  solemnity: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" },
  deepen: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  deepenText: { fontFamily: fonts.sansMedium, fontSize: 15, color: c.onSurface },
  triCard: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 8,
    padding: spacing.xl,
    gap: spacing.md,
  },
  triNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: -spacing.md },
  triDate: { fontFamily: fonts.serifItalic, fontSize: 15, color: c.muted, flexShrink: 1, textAlign: "center" },
  triMeta: { fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 1.4, textTransform: "uppercase", color: c.brandSecondary },
  triRef: { fontFamily: fonts.serifMedium, fontSize: 20, lineHeight: 28, color: c.onSurface },
  update: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: c.surfaceInverse,
  },
  updateText: { flex: 1, fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: c.onSurfaceInverse },
  updateBtn: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: 999,
    backgroundColor: c.onSurfaceInverse,
    alignItems: "center",
    justifyContent: "center",
  },
  updateBtnText: { fontFamily: fonts.sansBold, fontSize: 14, color: c.surfaceInverse },
  attribution: { fontFamily: fonts.sans, fontSize: 11, lineHeight: 16, color: c.muted },
}));

// Piano triennale: la lettura dipende solo dalla data, quindi non c'è nessun progresso da salvare.
function TriennialCard({ todayIso }: { todayIso: string }) {
  const s = useStyles();
  const { colors: c } = useTheme();
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState(false);
  const day = dayjs(todayIso).add(offset, "day");
  const iso = day.format("YYYY-MM-DD");

  const plan = useQuery({
    queryKey: ["triennial", iso],
    queryFn: () => apiGet<Triennial>(`/triennial?data=${iso}`, false),
    staleTime: 60 * 60 * 1000,
  });
  const p = plan.data;
  const err = plan.error as (Error & { clientError?: boolean }) | null;

  const move = (delta: number) => {
    setOpen(false);
    setOffset((o) => o + delta);
  };

  const dateLabel = offset === 0 ? "Oggi" : offset === -1 ? "Ieri" : offset === 1 ? "Domani" : capitalize(day.format("ddd D MMMM"));

  return (
    <View testID="home-triennial" style={s.triCard}>
      <View style={s.triNav}>
        <IconButton icon="chevron-left" label="Giorno precedente" testID="home-triennial-prev" onPress={() => move(-1)} />
        <Text testID="home-triennial-date" style={s.triDate}>
          {dateLabel}
        </Text>
        <IconButton icon="chevron-right" label="Giorno successivo" testID="home-triennial-next" onPress={() => move(1)} />
      </View>
      {plan.isPending ? (
        <View style={s.randomLoading}>
          <Loading testID="home-triennial-loading" />
        </View>
      ) : plan.isError || !p ? (
        err?.clientError ? (
          <Body testID="home-triennial-none">Per questo giorno il piano non prevede una lettura.</Body>
        ) : (
          <View>
            <Body>Non riesco a caricare la lettura del piano.</Body>
            <ActionLink label="Riprova" icon="refresh-cw" testID="home-triennial-retry" onPress={() => void plan.refetch()} />
          </View>
        )
      ) : (
        <>
          <Text style={s.triMeta}>{`Anno ${p.anno_piano}${p.giorno_piano ? ` · giorno ${p.giorno_piano}` : ""}`}</Text>
          <Text testID="home-triennial-ref" style={s.triRef}>
            {p.riferimento}
          </Text>
          {p.versetti.length ? (
            <Pressable
              testID="home-triennial-toggle"
              accessibilityRole="button"
              accessibilityLabel={open ? "Riduci il testo" : "Leggi tutto il testo"}
              onPress={() => setOpen((o) => !o)}
            >
              <Scripture numberOfLines={open ? undefined : 4} style={s.readingText}>
                {p.versetti.map((v) => (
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
            {p.versetti.length ? (
              <ActionLink
                label="Condividi"
                icon="share-2"
                color={c.onSurface}
                testID="home-triennial-share"
                onPress={() =>
                  openShare({
                    text: versesText(p.versetti.slice(0, 3)),
                    riferimento: p.riferimento,
                    link: p.link,
                    kicker: "Piano triennale",
                    target: "triennial",
                  })
                }
              />
            ) : null}
            <ActionLink
              label="Lectio"
              icon="book-open"
              testID="home-triennial-lectio"
              onPress={() => router.push(lectioHref(p.riferimento))}
            />
            <ActionLink
              label="Sul sito"
              icon="external-link"
              testID="home-triennial-site"
              onPress={() => void openSite(p.link_piano, "triennial")}
            />
          </View>
        </>
      )}
    </View>
  );
}

// Avviso di nuova versione su Google Play (vedi src/app-update.ts).
function UpdateBanner() {
  const s = useStyles();
  const { colors: c } = useTheme();
  const update = useAppUpdate();
  if (update !== "available" && update !== "downloading") return null;
  const downloading = update === "downloading";
  return (
    <Animated.View entering={FadeInDown.duration(400)} testID="home-update-banner" style={s.update}>
      <Text style={s.updateText}>
        {downloading
          ? "Download in corso. Al termine l’app si riavvia con la nuova versione."
          : "È disponibile una nuova versione di Parola Viva."}
      </Text>
      {downloading ? null : (
        <>
          <Pressable
            testID="home-update-accept"
            accessibilityRole="button"
            onPress={() => void acceptUpdate()}
            style={({ pressed }) => [s.updateBtn, pressed && { opacity: 0.8 }]}
          >
            <Text style={s.updateBtnText}>Aggiorna</Text>
          </Pressable>
          <IconButton icon="x" label="Non ora" color={c.onSurfaceInverse} testID="home-update-dismiss" onPress={dismissUpdate} />
        </>
      )}
    </Animated.View>
  );
}

export default function OggiScreen() {
  const insets = useSafeAreaInsets();
  const s = useStyles();
  const { colors: c } = useTheme();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const [refreshing, setRefreshing] = useState(false);

  const today = useQuery({ queryKey: ["today"], queryFn: () => apiGet<Today>("/today") });
  const random = useQuery({ queryKey: ["random"], queryFn: () => apiGet<RandomVerse>("/random", false) });

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([today.refetch(), random.refetch()]);
    setRefreshing(false);
  };

  const header = (
    <View style={[s.header, { paddingTop: insets.top + spacing.md }]}>
      <Text style={s.brand}>PAROLA VIVA</Text>
      <IconButton
        icon="info"
        label="Informazioni su licenze e privacy"
        onPress={() => router.push("/about" as Href)}
        testID="home-about-button"
      />
    </View>
  );

  if (today.isPending) {
    return (
      <View style={s.screen}>
        {header}
        <UpdateBanner />
        <Loading testID="home-loading" />
      </View>
    );
  }

  if (today.isError || !today.data) {
    return (
      <View style={s.screen}>
        {header}
        <UpdateBanner />
        <ErrorState
          message="Non riesco a caricare la liturgia di oggi."
          onRetry={() => void today.refetch()}
          testID="home-error"
        />
      </View>
    );
  }

  const t = today.data;
  const accent = liturgicalColor(c, t.colore);
  const gospel = t.letture.find((r) => r.tipo === "vangelo") ?? t.letture[t.letture.length - 1];
  const moment = t.momento;
  const sol = t.tempo.prossima_solennita;
  const rv = random.data;

  return (
    <View style={s.screen}>
      {header}
      <UpdateBanner />
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottomChrome + spacing.xxl, paddingTop: spacing.lg }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.brandSecondary} />}
      >
        <View style={s.content}>
          {/* 1. Intro: data, celebrazione, tempo liturgico */}
          <Animated.View entering={FadeInDown.duration(500)} style={s.intro}>
            <Text testID="home-date" style={s.date}>
              {capitalize(formatDay(t.data, "dddd D MMMM YYYY"))}
            </Text>
            <Text testID="home-celebration" style={s.celebration}>
              {t.celebrazione}
            </Text>
            <View style={s.seasonRow}>
              <View style={[s.dot, { backgroundColor: accent }]} />
              <Text testID="home-season" style={s.season}>
                {`${t.tempo.nome} · Anno ${annoLabel(t.tempo.anno_liturgico)} · colore ${t.colore}`}
              </Text>
            </View>
          </Animated.View>

          {/* 2. Card momento (tempi forti, solennità) */}
          {moment ? (
            <Animated.View
              entering={FadeInDown.duration(500).delay(80)}
              testID="home-moment-card"
              style={[s.moment, { backgroundColor: liturgicalColor(c, moment.colore) }]}
            >
              <Text style={s.kicker}>{`Momento · ${moment.titolo}`}</Text>
              {moment.testo ? <Text style={s.momentText}>{moment.testo}</Text> : null}
              <Text style={s.momentRef}>{`${moment.riferimento} · ${moment.sottotitolo}`}</Text>
              <ActionLink
                label="Condividi questo momento"
                icon="share-2"
                color={c.liturgical_white}
                testID="home-moment-share"
                onPress={() =>
                  openShare({
                    text: moment.testo,
                    riferimento: moment.riferimento,
                    link: moment.link,
                    kicker: moment.titolo,
                    colore: moment.colore,
                    target: "moment",
                  })
                }
              />
            </Animated.View>
          ) : null}

          {/* 3. Hero del Vangelo */}
          {gospel ? (
            <Animated.View
              entering={FadeInDown.duration(500).delay(160)}
              testID="home-hero-gospel"
              style={[s.hero, { backgroundColor: accent }]}
            >
              {/* Colore liturgico del giorno, scurito verso il basso: nessuna fotografia */}
              <LinearGradient colors={gradients.photoScrim} style={StyleSheet.absoluteFill} />
              <Text style={s.heroQuote}>“</Text>
              <View style={s.heroBody}>
                <View style={s.heroRule} />
                <Text style={s.kicker}>{`Vangelo del giorno · ${gospel.riferimento}`}</Text>
                <Text numberOfLines={4} style={s.heroText}>
                  {gospel.versetti[0]?.t ?? ""}
                </Text>
                <ActionLink
                  label="Vivi la Lectio Divina su questo passo"
                  icon="feather"
                  color={c.onScrim}
                  testID="home-hero-gospel-lectio"
                  onPress={() => router.push(lectioHref(gospel.riferimento))}
                />
              </View>
            </Animated.View>
          ) : null}

          {/* 4. Letture del giorno */}
          <Animated.View entering={FadeInDown.duration(500).delay(240)} style={s.section}>
            <Overline>Letture del giorno</Overline>
            {t.letture.map((r) => (
              <ReadingBlock key={r.tipo} reading={r} accent={accent} />
            ))}
          </Animated.View>

          {/* 5. Piano di lettura triennale */}
          <Animated.View entering={FadeInDown.duration(500).delay(280)} style={s.section}>
            <Overline>Piano di lettura triennale</Overline>
            <TriennialCard todayIso={t.data} />
          </Animated.View>

          {/* 6. Una parola per te */}
          <Animated.View entering={FadeInDown.duration(500).delay(320)} style={s.section}>
            <Overline>Una parola per te</Overline>
            <View testID="home-random-card" style={s.randomCard}>
              {rv ? (
                <>
                  <Text testID="home-random-text" style={s.randomText}>
                    {rv.testo}
                  </Text>
                  <Text testID="home-random-ref" style={s.randomRef}>
                    {rv.riferimento}
                  </Text>
                  <View style={s.actions}>
                    <ActionLink
                      label="Un’altra"
                      icon="refresh-cw"
                      color={c.onSurface}
                      testID="home-random-refresh"
                      onPress={() => void random.refetch()}
                    />
                    <ActionLink
                      label="Condividi"
                      icon="share-2"
                      color={c.onSurface}
                      testID="home-random-share"
                      onPress={() =>
                        openShare({
                          text: rv.testo,
                          riferimento: rv.riferimento,
                          link: rv.link,
                          kicker: "Una parola per te",
                          colore: t.colore,
                          target: "random",
                        })
                      }
                    />
                    <ActionLink
                      label="Sul sito"
                      icon="external-link"
                      color={c.onSurface}
                      testID="home-random-site"
                      onPress={() => void openSite(rv.link, "random")}
                    />
                  </View>
                </>
              ) : random.isError ? (
                <View style={s.randomLoading}>
                  <Body>Non riesco a caricare un versetto.</Body>
                  <ActionLink label="Riprova" icon="refresh-cw" testID="home-random-retry" onPress={() => void random.refetch()} />
                </View>
              ) : (
                <View style={s.randomLoading}>
                  <Loading testID="home-random-loading" />
                </View>
              )}
            </View>
          </Animated.View>

          {/* 7. Prossima solennità */}
          {sol ? (
            <View testID="home-next-solemnity" style={s.solemnity}>
              <Feather name="calendar" size={16} color={c.muted} />
              <Body>
                {"Prossima solennità: "}
                <Text style={{ fontFamily: fonts.sansBold, color: c.onSurface }}>{sol.nome}</Text>
                {`, ${formatDay(sol.data, "D MMMM")}`}
              </Body>
            </View>
          ) : null}

          {/* 8. Approfondisci */}
          <Pressable
            testID="home-deepen-button"
            accessibilityRole="link"
            accessibilityLabel="Approfondisci su parolaviva.art"
            onPress={() => void openSite(t.link, "liturgia")}
            style={({ pressed }) => [s.deepen, pressed && { opacity: 0.6 }]}
          >
            <Text style={s.deepenText}>Approfondisci su parolaviva.art</Text>
            <Feather name="arrow-up-right" size={18} color={c.onSurface} />
          </Pressable>

          {/* 9. Attribuzione */}
          <Text style={s.attribution}>{`${ATTRIBUTION}. ${t.attribuzione}`}</Text>
        </View>
      </ScrollView>
    </View>
  );
}
