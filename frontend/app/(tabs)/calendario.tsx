import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@react-native-vector-icons/feather";
import dayjs from "dayjs";
import "dayjs/locale/it";
import { apiGet, CALENDAR_FIRST_YEAR, CALENDAR_LAST_YEAR, type Month, type MonthDay } from "@/src/api";
import { Body, ErrorState, H1, IconButton, Loading, Overline } from "@/src/components/ui";
import { usesNativeTabs } from "@/src/navigation";
import { fonts, liturgicalColor, makeStyles, radius, spacing, useTheme } from "@/src/theme";

dayjs.locale("it");

const YEARS = Array.from({ length: CALENDAR_LAST_YEAR - CALENDAR_FIRST_YEAR + 1 }, (_, i) => CALENDAR_FIRST_YEAR + i);
const WEEKDAYS = ["L", "M", "M", "G", "V", "S", "D"];
// Rango liturgico: 1–4 solennità, 5–6 domeniche e feste del Signore, 7–8 feste.
const FEAST_MAX_RANK = 8;

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const clampYear = (y: number) => Math.min(CALENDAR_LAST_YEAR, Math.max(CALENDAR_FIRST_YEAR, y));

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xs,
    backgroundColor: c.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
  },
  chipRow: { height: 56, flexGrow: 0, marginHorizontal: -spacing.xl },
  chipContent: { minHeight: 56, alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.xl },
  chip: {
    height: 36,
    flexShrink: 0,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceSecondary,
  },
  chipOn: { backgroundColor: c.brandPrimary, borderColor: c.brandPrimary },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 14, color: c.onSurface, fontVariant: ["tabular-nums"] },
  chipTextOn: { color: c.onBrandPrimary },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.lg },
  monthNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  monthTitle: { fontFamily: fonts.serifMedium, fontSize: 22, color: c.onSurface },
  todayLink: { fontFamily: fonts.sansMedium, fontSize: 13, color: c.muted, textAlign: "center" },
  weekRow: { flexDirection: "row" },
  weekday: { flex: 1, textAlign: "center", fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 1, color: c.muted },
  cell: { flex: 1, aspectRatio: 1, padding: 2 },
  cellInner: {
    flex: 1,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  cellFeast: { backgroundColor: c.surfaceSecondary },
  cellToday: { borderWidth: 1.5, borderColor: c.onSurface },
  dayNum: { fontFamily: fonts.sans, fontSize: 16, color: c.onSurface, fontVariant: ["tabular-nums"] },
  dayNumFeast: { fontFamily: fonts.sansBold },
  dot: { width: 6, height: 6, borderRadius: 3 },
  feastRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
  },
  feastDate: { width: 44, fontFamily: fonts.sansBold, fontSize: 13, color: c.muted, fontVariant: ["tabular-nums"] },
  feastName: { flex: 1, fontFamily: fonts.serifMedium, fontSize: 16, lineHeight: 22, color: c.onSurface },
}));

export default function CalendarioScreen() {
  const s = useStyles();
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const now = dayjs();
  const todayIso = now.format("YYYY-MM-DD");
  const start = now.year() === clampYear(now.year()) ? { y: now.year(), m: now.month() + 1 } : { y: clampYear(now.year()), m: 1 };
  const [ym, setYm] = useState(start);
  const yearsRef = useRef<{ scrollTo: (o: { x: number; animated: boolean }) => void } | null>(null);

  // Il mese si chiede solo quando ci si ferma: scorrendo con le frecce non parte una richiesta per mese.
  const [shown, setShown] = useState(ym);
  useEffect(() => {
    const t = setTimeout(() => setShown(ym), 350);
    return () => clearTimeout(t);
  }, [ym]);
  const settled = shown.y === ym.y && shown.m === ym.m;

  const month = useQuery({
    queryKey: ["month", shown.y, shown.m],
    queryFn: () => apiGet<Month>(`/month/${shown.y}/${shown.m}`, false),
    enabled: settled,
    staleTime: 60 * 60 * 1000,
  });

  const canPrev = ym.y > CALENDAR_FIRST_YEAR || ym.m > 1;
  const canNext = ym.y < CALENDAR_LAST_YEAR || ym.m < 12;
  const move = (delta: number) =>
    setYm(({ y, m }) => {
      const idx = y * 12 + (m - 1) + delta;
      return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
    });

  // Settimane da lunedì: celle vuote prima del primo giorno del mese.
  const weeks = useMemo(() => {
    const first = dayjs(`${ym.y}-${String(ym.m).padStart(2, "0")}-01`);
    const lead = (first.day() + 6) % 7;
    const days = first.daysInMonth();
    const byDate = new Map<string, MonthDay>((settled ? (month.data?.giorni ?? []) : []).map((g) => [g.data, g]));
    const cells: ({ iso: string; n: number; info?: MonthDay } | null)[] = Array(lead).fill(null);
    for (let n = 1; n <= days; n++) {
      const iso = first.date(n).format("YYYY-MM-DD");
      cells.push({ iso, n, info: byDate.get(iso) });
    }
    while (cells.length % 7) cells.push(null);
    const out = [];
    for (let i = 0; i < cells.length; i += 7) out.push(cells.slice(i, i + 7));
    return out;
  }, [ym, month.data, settled]);

  const feasts = (settled ? (month.data?.giorni ?? []) : []).filter((g) => g.rango != null && g.rango <= FEAST_MAX_RANK && g.celebrazione);
  const isCurrentMonth = ym.y === now.year() && ym.m === now.month() + 1;
  const openDay = (iso: string) => router.push(`/day/${iso}` as Href);

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + spacing.md }]}>
        <H1 testID="calendar-title">Calendario</H1>
        <ScrollView
          ref={yearsRef as never}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.chipRow}
          contentContainerStyle={s.chipContent}
          onContentSizeChange={(w) => {
            const i = YEARS.indexOf(ym.y);
            yearsRef.current?.scrollTo({ x: Math.max(0, (w / YEARS.length) * i - 120), animated: false });
          }}
        >
          {YEARS.map((y) => {
            const on = y === ym.y;
            return (
              <Pressable
                key={y}
                testID={`calendar-year-${y}`}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setYm(({ m }) => ({ y, m }))}
                style={[s.chip, on && s.chipOn]}
              >
                <Text style={[s.chipText, on && s.chipTextOn]}>{y}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={[s.content, { paddingBottom: bottomChrome + spacing.xxl }]}>
        <View style={s.monthNav}>
          {canPrev ? (
            <IconButton icon="chevron-left" label="Mese precedente" testID="calendar-prev" onPress={() => move(-1)} />
          ) : (
            <View style={{ width: 44 }} />
          )}
          <Text testID="calendar-month" style={s.monthTitle}>
            {capitalize(dayjs(`${ym.y}-${String(ym.m).padStart(2, "0")}-01`).format("MMMM YYYY"))}
          </Text>
          {canNext ? (
            <IconButton icon="chevron-right" label="Mese successivo" testID="calendar-next" onPress={() => move(1)} />
          ) : (
            <View style={{ width: 44 }} />
          )}
        </View>
        {!isCurrentMonth && now.year() === clampYear(now.year()) ? (
          <Pressable testID="calendar-today" accessibilityRole="button" onPress={() => setYm({ y: now.year(), m: now.month() + 1 })}>
            <Text style={s.todayLink}>Torna al mese corrente</Text>
          </Pressable>
        ) : null}

        <View>
          <View style={s.weekRow}>
            {WEEKDAYS.map((w, i) => (
              <Text key={i} style={s.weekday}>
                {w}
              </Text>
            ))}
          </View>
          {month.isError ? (
            <ErrorState testID="calendar-error" message="Non riesco a caricare questo mese." onRetry={() => void month.refetch()} />
          ) : (
            weeks.map((week, wi) => (
              <View key={wi} style={s.weekRow}>
                {week.map((cell, ci) =>
                  cell ? (
                    <View key={ci} style={s.cell}>
                      <Pressable
                        testID={`calendar-day-${cell.iso}`}
                        accessibilityRole="button"
                        accessibilityLabel={`${cell.n}${cell.info?.celebrazione ? `, ${cell.info.celebrazione}` : ""}`}
                        onPress={() => openDay(cell.iso)}
                        style={({ pressed }) => [
                          s.cellInner,
                          cell.info?.rango != null && cell.info.rango <= FEAST_MAX_RANK && s.cellFeast,
                          cell.iso === todayIso && s.cellToday,
                          pressed && { opacity: 0.6 },
                        ]}
                      >
                        <Text style={[s.dayNum, cell.info?.rango != null && cell.info.rango <= FEAST_MAX_RANK && s.dayNumFeast]}>{cell.n}</Text>
                        <View style={[s.dot, { backgroundColor: cell.info?.colore ? liturgicalColor(c, cell.info.colore) : "transparent" }]} />
                      </Pressable>
                    </View>
                  ) : (
                    <View key={ci} style={s.cell} />
                  ),
                )}
              </View>
            ))
          )}
        </View>

        <View>
          <Overline>Solennità e feste del mese</Overline>
          {!settled || month.isPending ? (
            <Loading testID="calendar-loading" />
          ) : feasts.length === 0 ? (
            <Body>Nessuna solennità o festa in questo mese.</Body>
          ) : (
            feasts.map((g) => (
              <Pressable
                key={g.data}
                testID={`calendar-feast-${g.data}`}
                accessibilityRole="button"
                onPress={() => openDay(g.data)}
                style={({ pressed }) => [s.feastRow, pressed && { opacity: 0.6 }]}
              >
                <Text style={s.feastDate}>{dayjs(g.data).format("D MMM")}</Text>
                <View style={[s.dot, { backgroundColor: liturgicalColor(c, g.colore ?? "verde") }]} />
                <Text style={s.feastName}>{g.celebrazione}</Text>
                <Feather name="chevron-right" size={18} color={c.muted} />
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}
