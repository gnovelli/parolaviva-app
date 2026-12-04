import React from "react";
import { Platform } from "react-native";
import { Tabs } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { Feather } from "@react-native-vector-icons/feather";
import { usesNativeTabs } from "@/src/navigation";
import { colors, fonts } from "@/src/theme";

// Schede principali (5: Oggi, Calendario, Bibbia, Esplora, Preghiera). Su iOS 26+ usa le schede native con SF Symbols. Su iOS 26+ usa le schede native con SF Symbols.
export default function TabsLayout() {
  if (usesNativeTabs) {
    return (
      <NativeTabs tintColor={colors.onSurface}>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Icon sf="sun.max" />
          <NativeTabs.Trigger.Label>Oggi</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="calendario">
          <NativeTabs.Trigger.Icon sf="calendar" />
          <NativeTabs.Trigger.Label>Calendario</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="bibbia">
          <NativeTabs.Trigger.Icon sf="book" />
          <NativeTabs.Trigger.Label>Bibbia</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="esplora">
          <NativeTabs.Trigger.Icon sf="safari" />
          <NativeTabs.Trigger.Label>Esplora</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="preghiera">
          <NativeTabs.Trigger.Icon sf="leaf" />
          <NativeTabs.Trigger.Label>Preghiera</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.onSurface,
        tabBarInactiveTintColor: colors.borderStrong,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          ...(Platform.OS === "web" ? { height: 64 } : {}),
        },
        tabBarItemStyle: { alignSelf: "center" },
        tabBarLabelStyle: { fontFamily: fonts.sansMedium, fontSize: 11 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Oggi",
          tabBarButtonTestID: "tab-index",
          tabBarIcon: ({ color, size }) => <Feather name="sun" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="calendario"
        options={{
          title: "Calendario",
          tabBarButtonTestID: "tab-calendario",
          tabBarIcon: ({ color, size }) => <Feather name="calendar" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="bibbia"
        options={{
          title: "Bibbia",
          tabBarButtonTestID: "tab-bibbia",
          tabBarIcon: ({ color, size }) => <Feather name="book-open" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="esplora"
        options={{
          title: "Esplora",
          tabBarButtonTestID: "tab-esplora",
          tabBarIcon: ({ color, size }) => <Feather name="compass" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="preghiera"
        options={{
          title: "Preghiera",
          tabBarButtonTestID: "tab-preghiera",
          tabBarIcon: ({ color, size }) => <Feather name="feather" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
