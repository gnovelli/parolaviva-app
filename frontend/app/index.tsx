import React from "react";
import { Redirect, type Href } from "expo-router";
import { Loading } from "@/src/components/ui";
import { useLocal } from "@/src/local";

// Gate: onboarding al primo avvio, altrimenti schede.
export default function Index() {
  const { loaded, onboarded } = useLocal();
  if (!loaded) return <Loading testID="gate-loading" />;
  return <Redirect href={(onboarded ? "/(tabs)" : "/onboarding") as Href} />;
}
