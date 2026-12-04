import React, { type ComponentProps } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type TextProps,
  type StyleProp,
  type ViewStyle,
  View,
} from "react-native";
import { Feather } from "@react-native-vector-icons/feather";
import { colors, fonts, radius, spacing, useTheme } from "@/src/theme";

export type IconName = ComponentProps<typeof Feather>["name"];

export function Overline({ children, style, testID }: TextProps & { testID?: string }) {
  return (
    <Text
      testID={testID}
      style={[
        { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 1.4, textTransform: "uppercase", color: colors.muted },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function H1({ children, style, testID }: TextProps & { testID?: string }) {
  return (
    <Text testID={testID} accessibilityRole="header" style={[{ fontFamily: fonts.serifMedium, fontSize: 28, lineHeight: 36, color: colors.onSurface }, style]}>
      {children}
    </Text>
  );
}

export function H2({ children, style, testID }: TextProps & { testID?: string }) {
  return (
    <Text testID={testID} accessibilityRole="header" style={[{ fontFamily: fonts.serifMedium, fontSize: 22, lineHeight: 30, color: colors.onSurface }, style]}>
      {children}
    </Text>
  );
}

export function Body({ children, style, testID }: TextProps & { testID?: string }) {
  return (
    <Text testID={testID} style={[{ fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: colors.onSurfaceTertiary }, style]}>
      {children}
    </Text>
  );
}

// Testo della Scrittura: Lora 18/30 (il lettore lo regola via style).
export function Scripture({ children, style, testID, ...rest }: TextProps & { testID?: string }) {
  return (
    <Text
      testID={testID}
      {...rest}
      style={[{ fontFamily: fonts.serif, fontSize: 18, lineHeight: 30, color: colors.onSurface }, style]}
    >
      {children}
    </Text>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  testID: string;
  style?: StyleProp<ViewStyle>;
};

// Pulsante pill alto 48.
export function Button({ label, onPress, variant = "primary", icon, loading, disabled, testID, style }: ButtonProps) {
  const primary = variant === "primary";
  const inactive = disabled || loading;
  const fg = primary ? colors.onBrandPrimary : colors.onSurface;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary
          ? { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary }
          : { backgroundColor: colors.surface, borderColor: colors.onSurface },
        inactive && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <Feather name={icon} size={18} color={fg} /> : null}
          <Text style={{ fontFamily: fonts.sansMedium, fontSize: 15, color: fg }}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

// Icona tonda 44×44.
export function IconButton({
  icon,
  onPress,
  testID,
  label,
  color,
  size = 20,
}: {
  icon: IconName;
  onPress: () => void;
  testID: string;
  label: string;
  color?: string;
  size?: number;
}) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]}
    >
      <Feather name={icon} size={size} color={color ?? c.onSurface} />
    </Pressable>
  );
}

// Link d'azione con icona 16 e label DMSans-Medium 14, minHeight 44.
export function ActionLink({
  label,
  onPress,
  icon,
  testID,
  color,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  testID: string;
  color?: string;
}) {
  const { colors: c } = useTheme();
  const fg = color ?? c.onSurface;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.actionLink, pressed && { opacity: 0.6 }]}
    >
      {icon ? <Feather name={icon} size={16} color={fg} /> : null}
      <Text style={{ fontFamily: fonts.sansMedium, fontSize: 14, color: fg }}>{label}</Text>
    </Pressable>
  );
}

export function Loading({ testID = "loading" }: { testID?: string }) {
  return (
    <View testID={testID} style={styles.centered}>
      <ActivityIndicator color={colors.brandSecondary} />
    </View>
  );
}

export function ErrorState({ message, onRetry, testID }: { message: string; onRetry: () => void; testID: string }) {
  return (
    <View testID={testID} style={styles.centered}>
      <Body style={{ textAlign: "center", marginBottom: spacing.lg }}>{message}</Body>
      <Button label="Riprova" onPress={onRetry} variant="secondary" testID={`${testID}-retry`} />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 48,
    minWidth: 120,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonInner: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  actionLink: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingRight: spacing.md },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md },
});
