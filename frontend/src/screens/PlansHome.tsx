import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@react-native-vector-icons/feather";
import { apiGet, trackEvent, type Plan } from "@/src/api";
import { SITE, shareText, trackedLink } from "@/src/links";
import { BADGES, type BadgeId, useLocal } from "@/src/local";
import { usesNativeTabs } from "@/src/navigation";
import { Body, ErrorState, Overline, type IconName } from "@/src/components/ui";
import { fonts, liturgicalColor, makeStyles, radius, spacing, useTheme } from "@/src/theme";

const INVITE_TEXT =
  "Sto leggendo la Parola ogni giorno con Parola Viva: letture della liturgia e Bibbia Martini, gratis e senza pubblicità. Se ti va, unisciti a me: ";

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl, gap: spacing.xxl },
  intro: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: c.onSurfaceTertiary },
  section: { gap: spacing.md },
  card: {
    flexDirection: "row",
    backgroundColor: c.surfaceSecondary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.border,
    overflow: "hidden",
    minHeight: 44,
  },
  cardBar: { width: 3 },
  cardBody: { flex: 1, padding: spacing.lg, gap: spacing.sm },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  status: { fontFamily: fonts.sansMedium, fontSize: 12 },
  cardTitle: { fontFamily: fonts.serifMedium, fontSize: 20, lineHeight: 28, color: c.onSurface },
  cardDesc: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: c.onSurfaceTertiary },
  track: { height: 4, borderRadius: 2, backgroundColor: c.surfaceTertiary, overflow: "hidden" },
  fill: { height: 4 },
  progress: { fontFamily: fonts.sansMedium, fontSize: 12, color: c.muted },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  badgeIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.brandTertiary,
    borderWidth: 1,
    borderColor: c.brandTertiary,
  },
  badgeIconEarned: { borderColor: c.brandSecondary },
  badgeTitle: { fontFamily: fonts.serifMedium, fontSize: 16, color: c.onSurface },
  badgeDesc: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: c.muted },
  invite: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    minHeight: 44,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.borderStrong,
  },
  inviteTitle: { fontFamily: fonts.sansMedium, fontSize: 15, color: c.onSurface },
  inviteSub: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: c.muted },
  toast: {
    position: "absolute",
    left: spacing.xl,
    right: spacing.xl,
    backgroundColor: c.surfaceInverse,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
  toastText: { fontFamily: fonts.sansMedium, fontSize: 14, color: c.onSurfaceInverse, textAlign: "center" },
}));

function PlanCard({ plan, count, completed }: { plan: Plan; count: number; completed: boolean }) {
  const s = useStyles();
  const { colors: c } = useTheme();
  const accent = liturgicalColor(c, plan.colore);
  const pct = plan.giorni > 0 ? Math.min(1, count / plan.giorni) : 0;
  const status = completed ? "Completato" : count > 0 ? "In corso" : "Da iniziare";
  return (
    <Pressable
      testID={`plan-card-${plan.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${plan.titolo}, ${status}`}
      onPress={() => router.push(`/plan/${plan.id}` as Href)}
      style={({ pressed }) => [s.card, pressed && { opacity: 0.8 }]}
    >
      <View style={[s.cardBar, { backgroundColor: accent }]} />
      <View style={s.cardBody}>
        <View style={s.cardTop}>
          <Overline>{`${plan.giorni} giorni`}</Overline>
          <Text style={[s.status, { color: completed ? c.success : c.muted }]}>{status}</Text>
        </View>
        <Text style={s.cardTitle}>{plan.titolo}</Text>
        <Text style={s.cardDesc}>{plan.descrizione}</Text>
        <View style={s.track}>
          <View style={[s.fill, { width: `${pct * 100}%`, backgroundColor: accent }]} />
        </View>
        <Text testID={`plan-progress-${plan.id}`} style={s.progress}>
          {`${count} di ${plan.giorni}`}
        </Text>
      </View>
    </Pressable>
  );
}

// Contenuto della sezione nella scheda Preghiera (app/(tabs)/preghiera.tsx).
export function PlansHome() {
  const insets = useSafeAreaInsets();
  const s = useStyles();
  const { colors: c } = useTheme();
  const local = useLocal();
  const plans = useQuery({ queryKey: ["plans"], queryFn: () => apiGet<Plan[]>("/plans") });
  const [toast, setToast] = useState<string | null>(null);
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const invite = async () => {
    const outcome = await shareText(INVITE_TEXT + trackedLink(SITE, "invite", "piani"), "piani");
    if (outcome === "dismissed") return;
    trackEvent("invite", "piani");
    local.registerShare();
    if (outcome === "copied") setToast("Invito copiato negli appunti");
  };

  return (
    <View style={s.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: bottomChrome + spacing.xxl }}>
        <View style={s.content}>
          <Body style={s.intro}>Brevi cammini quotidiani. I progressi restano solo sul tuo telefono.</Body>

          <View style={s.section}>
            {plans.isPending ? (
              <ActivityIndicator testID="plans-loading" color={c.brandSecondary} />
            ) : plans.isError ? (
              <ErrorState testID="plans-error" message="Non riesco a caricare i piani." onRetry={() => void plans.refetch()} />
            ) : (
              plans.data.map((p) => {
                const progress = local.plans[p.id];
                return (
                  <PlanCard
                    key={p.id}
                    plan={p}
                    count={progress?.done.length ?? 0}
                    completed={Boolean(progress?.completedAt)}
                  />
                );
              })
            )}
          </View>

          <View style={s.section}>
            <Overline>I tuoi segni</Overline>
            <View testID="badges-list">
              {(Object.keys(BADGES) as BadgeId[]).map((id) => {
                const b = BADGES[id];
                const earned = local.badges.includes(id);
                return (
                  <View
                    key={id}
                    testID={earned ? `badge-${id}-earned` : `badge-${id}`}
                    style={[s.badgeRow, !earned && { opacity: 0.45 }]}
                  >
                    <View style={[s.badgeIcon, earned && s.badgeIconEarned]}>
                      <Feather name={b.icon as IconName} size={18} color={c.onSurface} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.badgeTitle}>{b.title}</Text>
                      <Text style={s.badgeDesc}>{b.desc}</Text>
                    </View>
                    {earned ? <Feather name="check-circle" size={18} color={c.success} /> : null}
                  </View>
                );
              })}
            </View>
          </View>

          <Pressable
            testID="invite-button"
            accessibilityRole="button"
            accessibilityLabel="Invita qualcuno a leggere con te"
            onPress={() => void invite()}
            style={({ pressed }) => [s.invite, pressed && { opacity: 0.7 }]}
          >
            <Feather name="users" size={20} color={c.onSurface} />
            <View style={{ flex: 1 }}>
              <Text style={s.inviteTitle}>Invita qualcuno a leggere con te</Text>
              <Text style={s.inviteSub}>Scegli tu chi e dove. Nessun accesso ai contatti.</Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>

      {toast ? (
        <View testID="plans-toast" style={[s.toast, { bottom: insets.bottom + spacing.lg }]}>
          <Text style={s.toastText}>{toast}</Text>
        </View>
      ) : null}
    </View>
  );
}
