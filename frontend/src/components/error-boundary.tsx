import React from "react";
import { StyleSheet, View } from "react-native";
import { Body, Button, H2 } from "@/src/components/ui";
import { colors, spacing } from "@/src/theme";

type State = { error: Error | null };

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  private reset = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={styles.wrap} testID="error-boundary">
        <H2 style={{ textAlign: "center" }}>Qualcosa non ha funzionato.</H2>
        <Body style={{ textAlign: "center" }}>Riprova: la schermata verrà ricaricata.</Body>
        <Button label="Riprova" onPress={this.reset} variant="secondary" testID="error-boundary-retry" />
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
});
