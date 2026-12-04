import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@react-native-vector-icons/feather";
import dayjs from "dayjs";
import "dayjs/locale/it";
import { apiGet, type Today } from "@/src/api";
import { ErrorState, Loading, Overline } from "@/src/components/ui";
import { ReadingBlock } from "@/src/components/ReadingBlock";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { ATTRIBUTION, openSite } from "@/src/links";
import { fonts, liturgicalColor, makeStyles, radius, spacing, useTheme } from "@/src/theme";

dayjs.locale("it");

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.xl },
  intro: { gap: spacing.xs },
  date: { fontFamily: fonts.serifItalic, fontSize: 15, color: c.muted },
  celebration: { fontFamily: fonts.serifMedium, fontSize: 28, lineHeight: 36, color: c.onSurface },
  seasonRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  season: { fontFamily: fonts.sans, fontSize: 13, color: c.onSurfaceTertiary, flexShrink: 1 },
  section: { gap: spacing.md },
  deepen: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  deepenText: { fontFamily: fonts.sansMedium, fontSize: 15, color: c.onSurface },
  attribution: { fontFamily: fonts.sans, fontSize: 11, lineHeight: 16, color: c.muted },
}));

// Liturgia di un giorno scelto dal Calendario (stessa forma di /today).
export default function DayScreen() {
  const s = useStyles();
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const { data } = useLocalSearchParams<{ data: string }>();
  const d = dayjs(data);
  const title = d.isValid() ? capitalize(d.format("dddd D MMMM YYYY")) : "Giorno";

  const day = useQuery({
    queryKey: ["day", data],
    queryFn: () => apiGet<Today>(`/day/${data}`, false),
    enabled: !!data,
    staleTime: 60 * 60 * 1000,
  });

  let content: React.ReactNode;
  if (day.isPending) content = <Loading testID="day-loading" />;
  else if (day.isError || !day.data) {
    const err = day.error as (Error & { clientError?: boolean }) | null;
    content = (
      <ErrorState
        testID="day-error"
        message={err?.clientError ? err.message : "Non riesco a caricare la liturgia di questo giorno."}
        onRetry={() => (err?.clientError ? router.back() : void day.refetch())}
      />
    );
  } else {
    const t = day.data;
    const accent = liturgicalColor(c, t.colore);
    content = (
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xxl }]}>
        <View style={s.intro}>
          <Text testID="day-date" style={s.date}>
            {title}
          </Text>
          <Text testID="day-celebration" style={s.celebration}>
            {t.celebrazione}
          </Text>
          <View style={s.seasonRow}>
            <View style={[s.dot, { backgroundColor: accent }]} />
            <Text style={s.season}>
              {[t.tempo.nome, t.tempo.anno_liturgico ? `Anno ${t.tempo.anno_liturgico.replace(/^anno\s*/i, "")}` : null, `colore ${t.colore}`]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
        </View>
        <View style={s.section}>
          <Overline>Letture del giorno</Overline>
          {t.letture.map((r) => (
            <ReadingBlock key={r.tipo} reading={r} accent={accent} />
          ))}
        </View>
        <Pressable
          testID="day-deepen-button"
          accessibilityRole="link"
          accessibilityLabel="Approfondisci su parolaviva.art"
          onPress={() => void openSite(t.link, "calendario")}
          style={({ pressed }) => [s.deepen, pressed && { opacity: 0.6 }]}
        >
          <Text style={s.deepenText}>Approfondisci su parolaviva.art</Text>
          <Feather name="arrow-up-right" size={18} color={c.onSurface} />
        </Pressable>
        <Text style={s.attribution}>{`${ATTRIBUTION}. ${t.attribuzione}`}</Text>
      </ScrollView>
    );
  }

  return (
    <View style={s.root}>
      <ScreenHeader title={d.isValid() ? capitalize(d.format("D MMMM YYYY")) : "Giorno"} />
      {content}
    </View>
  );
}
