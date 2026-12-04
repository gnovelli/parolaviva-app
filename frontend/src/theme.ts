import { useMemo } from "react";
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from "react-native";

// Unico punto del progetto in cui compaiono valori colore (vedi CLAUDE.md §5.1).
export const colors = {
  surface: "#FDFCF8",
  onSurface: "#21201E",
  surfaceSecondary: "#F5F2EA",
  onSurfaceSecondary: "#21201E",
  surfaceTertiary: "#EAE6DB",
  onSurfaceTertiary: "#3E3C39",
  surfaceInverse: "#21201E",
  onSurfaceInverse: "#FDFCF8",
  muted: "#7C776D",
  brand: "#21201E",
  onBrand: "#FDFCF8",
  brandPrimary: "#21201E",
  onBrandPrimary: "#FDFCF8",
  brandSecondary: "#A68A61", // oro antico
  onBrandSecondary: "#FDFCF8",
  brandTertiary: "#E4DEC9",
  onBrandTertiary: "#21201E",
  success: "#5E7A60",
  onSuccess: "#FFFFFF",
  warning: "#C49A45",
  onWarning: "#21201E",
  error: "#A44A4A",
  onError: "#FFFFFF",
  info: "#785A74",
  onInfo: "#FFFFFF",
  border: "#E3DECE",
  borderStrong: "#C2BAA6",
  divider: "#EAE6DB",
  liturgical_violet: "#785A74",
  liturgical_red: "#A44A4A",
  liturgical_green: "#5E7A60",
  liturgical_white: "#FDFCF8",
  liturgical_gold: "#A68A61",
  liturgical_rose: "#B57F86",
  scrim: "rgba(20,18,16,0.72)",
  onScrim: "#FDFCF8",
  night: "#141B2D",
  onNight: "#E8E3D3",
  // Sfumature per gradienti (non sono colori pieni: usate da onboarding e card foto)
  scrimSoft: "rgba(20,18,16,0.35)",
  scrimDeep: "rgba(20,18,16,0.9)",
  surfaceClear: "rgba(253,252,248,0)",
} as const;

export type Colors = { [K in keyof typeof colors]: string };

export const fonts = {
  serif: "Lora-Regular",
  serifMedium: "Lora-Medium",
  serifSemi: "Lora-SemiBold",
  serifItalic: "Lora-Italic",
  sans: "DMSans-Regular",
  sansMedium: "DMSans-Medium",
  sansBold: "DMSans-Bold",
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 2, md: 4, lg: 8, pill: 999 } as const;

export const gradients = {
  photoScrim: [colors.scrimSoft, colors.scrim, colors.scrimDeep] as const,
  // Pergamena calda in alto che sfuma nella superficie (onboarding, senza fotografie)
  onboardingWarm: [colors.brandTertiary, colors.surface, colors.surface] as const,
  // Tema card "Luce": oro in alto che scende nel buio
  light: [colors.brandSecondary, colors.surfaceInverse, colors.surfaceInverse] as const,
};

export function useTheme(): { scheme: "light"; colors: Colors } {
  return { scheme: "light", colors };
}

type StyleMap = Record<string, ViewStyle | TextStyle | ImageStyle>;

export function makeStyles<T extends StyleMap>(factory: (c: Colors) => T): () => T {
  return function useStyles(): T {
    const { colors: c } = useTheme();
    return useMemo(() => StyleSheet.create(factory(c)), [c]);
  };
}

// Colore liturgico → colore di accento (viola|nero→violetto, rosso, rosa, bianco|oro→oro, default verde).
export function liturgicalColor(c: Colors, colore: string | null | undefined): string {
  const v = (colore ?? "").toLowerCase().trim();
  if (v.includes("viola") || v.includes("nero")) return c.liturgical_violet;
  if (v.includes("rosso")) return c.liturgical_red;
  if (v.includes("rosa")) return c.liturgical_rose;
  if (v.includes("bianc") || v.includes("oro")) return c.liturgical_gold;
  return c.liturgical_green;
}
