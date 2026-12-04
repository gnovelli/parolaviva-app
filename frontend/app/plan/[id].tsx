import React, { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@react-native-vector-icons/feather";
import { apiGet, trackEvent, versesText, type Passage, type PlanDetail } from "@/src/api";
import { SITE, openSite } from "@/src/links";
import { useLocal, type PlanProgress } from "@/src/local";
import { openShare } from "@/src/share";
import { ActionLink, Body, Button, ErrorState, H2, Overline, Scripture } from "@/src/components/ui";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { fonts, makeStyles, radius, spacing, useTheme } from "@/src/theme";

const NO_DONE: number[] = [];

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  strip: { flexGrow: 0, flexShrink: 0, height: 72 },
  stripContent: { gap: spacing.sm, paddingHorizontal: spacing.xl, alignItems: "center", height: 72 },
  dayBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  dayActive: { backgroundColor: c.brandPrimary, borderColor: c.brandPrimary },
  dayDone: { backgroundColor: c.brandTertiary, borderColor: c.brandTertiary },
  dayText: { fontFamily: fonts.sansMedium, fontSize: 14, color: c.onSurface },
  dayTextActive: { color: c.onBrandPrimary },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl, gap: spacing.xl },
  reading: { gap: spacing.md },
  ref: { fontFamily: fonts.serifMedium, fontSize: 24, lineHeight: 32, color: c.onSurface },
  verseRow: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
  verseNum: {
    width: 24,
    textAlign: "right",
    fontFamily: fonts.sansBold,
    fontSize: 11,
    color: c.brandSecondary,
    paddingTop: 8,
  },
  verseText: { flex: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.lg },
  completed: {
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.brandSecondary,
    backgroundColor: c.surfaceSecondary,
    alignItems: "flex-start",
  },
  confirmBox: { gap: spacing.md, alignSelf: "stretch" },
  danger: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  dangerText: { fontFamily: fonts.sansMedium, fontSize: 14, color: c.onSurface },
  errorBtn: {
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: c.error,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
  },
  errorBtnText: { fontFamily: fonts.sansMedium, fontSize: 15, color: c.onError },
}));

// Piano di lettura: giorni, lettura del giorno, segno di lettura, card di completamento.
export default function PlanScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const planId = String(params.id ?? "");
  const s = useStyles();
  const { colors: c } = useTheme();
  const local = useLocal();

  const plan = useQuery({
    queryKey: ["plan", planId],
    queryFn: () => apiGet<PlanDetail>(`/plans/${planId}`),
    enabled: planId.length > 0,
  });

  const progress: PlanProgress | undefined = local.plans[planId];
  const doneList = progress?.done ?? NO_DONE;
  const total = plan.data?.giorni ?? 0;

  const firstUnread = useMemo(() => {
    for (let d = 1; d <= total; d++) if (!doneList.includes(d)) return d;
    return Math.max(total, 1);
  }, [total, doneList]);

  const [picked, setPicked] = useState<number | null>(null);
  const [resetAsk, setResetAsk] = useState(false);
  const active = picked ?? firstUnread;
  const isDone = doneList.includes(active);
  const ref = plan.data?.letture[active - 1];

  const passage = useQuery({
    queryKey: ["passage", ref],
    queryFn: () => apiGet<Passage>(`/passage?r=${encodeURIComponent(ref ?? "")}`),
    enabled: Boolean(ref),
  });

  const markRead = () => {
    if (!plan.data) return;
    const { newlyCompleted } = local.toggleDay(planId, active, total);
    if (newlyCompleted) trackEvent("plan_completed", planId);
    else if (!isDone && active < total) setPicked(active + 1);
  };

  const resetPlan = () => {
    local.resetPlan(planId);
    setPicked(null);
    setResetAsk(false);
  };

  const goLectio = (r: string) => router.push({ pathname: "/lectio/session", params: { ref: r } } as Href);

  const shareDay = () => {
    const p = passage.data;
    if (!p || !plan.data) return;
    openShare({
      text: versesText(p.versetti.slice(0, 3)),
      riferimento: p.riferimento,
      link: p.link,
      kicker: `Giorno ${active}`,
      colore: plan.data.colore,
      target: "plan",
    });
  };

  const shareCompletion = () => {
    const p = plan.data;
    if (!p) return;
    openShare({
      text: `Ho completato il piano “${p.titolo}”: ${p.giorni} giorni con la Parola. ${p.descrizione}`,
      riferimento: `${p.giorni} giorni · Parola Viva`,
      link: `${SITE}/bibbia`,
      kicker: "Piano completato",
      colore: p.colore,
      target: "plan",
    });
  };

  const header = <ScreenHeader title={plan.data?.titolo ?? "Piano di lettura"} />;

  if (plan.isPending) {
    return (
      <View style={s.root}>
        {header}
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator testID="plan-loading" color={c.brandSecondary} />
        </View>
      </View>
    );
  }

  if (plan.isError || !plan.data) {
    return (
      <View style={s.root}>
        {header}
        <ErrorState testID="plan-error" message="Non riesco a caricare questo piano." onRetry={() => void plan.refetch()} />
      </View>
    );
  }

  const p = plan.data;
  const days = Array.from({ length: p.giorni }, (_, i) => i + 1);

  return (
    <View style={s.root}>
      {header}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.strip} contentContainerStyle={s.stripContent}>
        {days.map((d) => {
          const on = d === active;
          const done = doneList.includes(d);
          return (
            <Pressable
              key={d}
              testID={`plan-day-${d}`}
              accessibilityRole="button"
              accessibilityLabel={`Giorno ${d}${done ? ", letto" : ""}`}
              onPress={() => setPicked(d)}
              style={[s.dayBtn, done && !on && s.dayDone, on && s.dayActive]}
            >
              {done && !on ? (
                <Feather name="check" size={16} color={c.onSurface} />
              ) : (
                <Text style={[s.dayText, on && s.dayTextActive]}>{d}</Text>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }}>
        <View style={s.content}>
          <View testID="plan-day-reading" style={s.reading}>
            <Overline>{`Giorno ${active} di ${total}`}</Overline>
            <Text testID="plan-day-ref" style={s.ref}>
              {ref ?? ""}
            </Text>

            {passage.isPending && ref ? (
              <ActivityIndicator testID="plan-day-loading" color={c.brandSecondary} style={{ marginVertical: spacing.xl }} />
            ) : passage.isError || !passage.data ? (
              <ErrorState testID="plan-day-error" message="Il testo non è disponibile in questo momento." onRetry={() => void passage.refetch()} />
            ) : (
              <View style={{ gap: spacing.md }}>
                {passage.data.versetti.map((v) => (
                  <View key={v.n} style={s.verseRow}>
                    <Text style={s.verseNum}>{v.n}</Text>
                    <Scripture style={s.verseText}>{v.t}</Scripture>
                  </View>
                ))}
              </View>
            )}

            <View style={s.actions}>
              <ActionLink testID="plan-day-share" label="Condividi" icon="share-2" onPress={shareDay} />
              <ActionLink
                testID="plan-day-lectio"
                label="Lectio"
                icon="book-open"
                onPress={() => ref && goLectio(ref)}
              />
              <ActionLink
                testID="plan-day-site"
                label="Sul sito"
                icon="external-link"
                onPress={() => passage.data && void openSite(passage.data.link, "plan")}
              />
            </View>

            <Button
              testID="plan-mark-read"
              label={isDone ? "Letto (tocca per annullare)" : "Segna come letto"}
              variant={isDone ? "secondary" : "primary"}
              onPress={markRead}
              style={{ alignSelf: "stretch" }}
            />
          </View>

          {progress?.completedAt ? (
            <View testID="plan-completed-card" style={s.completed}>
              <Feather name="award" size={32} color={c.brandSecondary} />
              <H2>Cammino compiuto</H2>
              <Body>{`Hai completato “${p.titolo}”: ${p.giorni} giorni con la Parola.`}</Body>
              <Button
                testID="plan-share-completion"
                label="Condividi il traguardo"
                icon="share-2"
                onPress={shareCompletion}
                style={{ alignSelf: "stretch" }}
              />
              {resetAsk ? (
                <View style={s.confirmBox}>
                  <Body>Azzerare tutti i progressi di questo piano?</Body>
                  <Pressable testID="plan-reset-confirm" onPress={resetPlan} style={s.errorBtn}>
                    <Text style={s.errorBtnText}>Sì, ricomincia</Text>
                  </Pressable>
                  <Button
                    testID="plan-reset-cancel"
                    label="Annulla"
                    variant="secondary"
                    onPress={() => setResetAsk(false)}
                    style={{ alignSelf: "stretch" }}
                  />
                </View>
              ) : (
                <Pressable testID="plan-reset" onPress={() => setResetAsk(true)} style={s.danger}>
                  <Feather name="rotate-ccw" size={16} color={c.onSurface} />
                  <Text style={s.dangerText}>Ricomincia il piano</Text>
                </Pressable>
              )}
            </View>
          ) : null}

        </View>
      </ScrollView>
    </View>
  );
}
