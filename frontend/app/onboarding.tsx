import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { FadeIn } from "react-native-reanimated";
import { Feather } from "@react-native-vector-icons/feather";
import { router, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Body, type IconName } from "@/src/components/ui";
import { useLocal, type Intention } from "@/src/local";
import { fonts, gradients, makeStyles, radius, spacing, useTheme } from "@/src/theme";

const OPTIONS: { id: Intention; title: string; desc: string; icon: IconName; route: Href }[] = [
  { id: "liturgia", title: "Leggere la liturgia", desc: "Le letture del giorno, ogni giorno", icon: "sun", route: "/(tabs)" as Href },
  {
    id: "tema",
    title: "Esplorare un tema",
    desc: "Cerca parole e passi nella Bibbia",
    icon: "search",
    route: "/(tabs)/bibbia" as Href,
  },
  {
    id: "piano",
    title: "Seguire un piano",
    desc: "7, 14 o 21 giorni, al tuo ritmo",
    icon: "calendar",
    route: "/(tabs)/preghiera?sezione=piani" as Href,
  },
];

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  brandRow: { paddingHorizontal: spacing.xl },
  brand: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: "uppercase",
    color: c.onSurface,
  },
  spacer: { flex: 1, alignItems: "center", justifyContent: "center" },
  emblem: {
    width: 112,
    height: 112,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.brandSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  rule: { width: 40, height: 1, backgroundColor: c.brandSecondary },
  content: { paddingHorizontal: spacing.xl, gap: spacing.lg },
  title: { fontFamily: fonts.serifMedium, fontSize: 32, lineHeight: 40, color: c.onSurface },
  stepTitle: { fontFamily: fonts.serifMedium, fontSize: 26, lineHeight: 34, color: c.onSurface },
  lead: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 24, color: c.onSurfaceTertiary },
  options: { gap: spacing.sm },
  option: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
  },
  optionActive: { borderColor: c.onSurface, backgroundColor: c.surfaceSecondary },
  optionTitle: { fontFamily: fonts.sansMedium, fontSize: 16, color: c.onSurface },
  optionDesc: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: c.muted, marginTop: 2 },
  optionText: { flex: 1 },
  note: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: c.muted, textAlign: "center" },
}));

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const s = useStyles();
  const { colors: c } = useTheme();
  const { completeOnboarding } = useLocal();
  const [step, setStep] = useState<0 | 1>(0);
  const [picked, setPicked] = useState<Intention | null>(null);

  const finish = () => {
    const opt = OPTIONS.find((o) => o.id === picked);
    if (!opt) return;
    completeOnboarding(opt.id);
    router.replace(opt.route);
  };

  return (
    <View style={s.root}>
      <LinearGradient
        colors={gradients.onboardingWarm}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
        testID="onboarding-backdrop"
      />

      <View style={[s.brandRow, { paddingTop: insets.top + spacing.lg }]}>
        <Text style={s.brand} testID="onboarding-brand">
          Parola Viva · Quotidiano
        </Text>
      </View>

      <View style={s.spacer}>
        <View style={s.emblem}>
          <Feather name="book-open" size={40} color={c.brandSecondary} />
        </View>
      </View>

      <View style={[s.content, { paddingBottom: insets.bottom + spacing.xxl }]}>
        {step === 0 ? (
          <Animated.View entering={FadeIn.duration(400)} key="step-0" style={{ gap: spacing.lg }}>
            <View style={s.rule} />
            <Text style={s.title} accessibilityRole="header">
              Un momento, ogni giorno, con la Parola.
            </Text>
            <Body testID="onboarding-lead" style={s.lead}>
              Le letture della liturgia, la Bibbia Martini e un tempo di ascolto. Gratuito, senza registrazione, senza
              pubblicità.
            </Body>
            <Button label="Inizia" onPress={() => setStep(1)} testID="onboarding-start-button" />
          </Animated.View>
        ) : (
          <Animated.View entering={FadeIn.duration(400)} key="step-1" style={{ gap: spacing.lg }}>
            <Text style={s.stepTitle} accessibilityRole="header">
              Da dove vuoi cominciare?
            </Text>
            <View style={s.options}>
              {OPTIONS.map((o) => {
                const active = picked === o.id;
                return (
                  <Pressable
                    key={o.id}
                    testID={`intention-${o.id}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={o.title}
                    onPress={() => setPicked(o.id)}
                    style={[s.option, active && s.optionActive]}
                  >
                    <Feather
                      name={active ? "check-circle" : "circle"}
                      size={22}
                      color={active ? c.onSurface : c.borderStrong}
                    />
                    <View style={s.optionText}>
                      <Text style={s.optionTitle}>{o.title}</Text>
                      <Text style={s.optionDesc}>{o.desc}</Text>
                    </View>
                    <Feather name={o.icon} size={18} color={c.muted} />
                  </Pressable>
                );
              })}
            </View>
            <Button
              label="Entra"
              onPress={finish}
              disabled={!picked}
              testID="onboarding-finish-button"
            />
            <Text style={s.note}>
              Puoi cambiare percorso in ogni momento. I tuoi dati restano sul telefono.
            </Text>
          </Animated.View>
        )}
      </View>
    </View>
  );
}
