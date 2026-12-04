import React, { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@react-native-vector-icons/feather";
import { apiGet, type ExploreItem } from "@/src/api";
import { Body, ErrorState, Loading } from "@/src/components/ui";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { exploreQueryKey, exploreSection, filterItems } from "@/src/explore";
import { fonts, makeStyles, radius, spacing, useTheme } from "@/src/theme";

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  filterWrap: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.sm },
  filterBar: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: spacing.md,
    backgroundColor: c.surfaceSecondary,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.lg,
  },
  filterInput: { flex: 1, height: 48, paddingVertical: 0, fontFamily: fonts.sans, fontSize: 16, color: c.onSurface },
  clear: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  note: { fontFamily: fonts.sans, fontSize: 12, color: c.muted, marginTop: spacing.sm },
  list: { paddingHorizontal: spacing.xl },
  row: {
    minHeight: 64,
    paddingVertical: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
  },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.serifMedium, fontSize: 17, lineHeight: 24, color: c.onSurface },
  rowMeta: { fontFamily: fonts.sans, fontSize: 13, color: c.muted },
  empty: { textAlign: "center", marginTop: spacing.xl },
}));

function meta(item: ExploreItem, kind: string): string {
  if (kind === "famosi") return [item.passi[0]?.riferimento, item.descrizione].filter(Boolean).join(" · ");
  if (item.descrizione) return item.descrizione;
  const n = item.passi.length;
  const tags = item.tags.slice(0, 3).join(", ");
  return [`${n} ${n === 1 ? "passo" : "passi"}`, tags].filter(Boolean).join(" · ");
}

export default function ExploreListScreen() {
  const s = useStyles();
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const section = exploreSection(kind);
  const [filter, setFilter] = useState("");

  const query = useQuery({
    queryKey: exploreQueryKey(kind),
    queryFn: () => apiGet<ExploreItem[]>(`/explore/${kind}`, false),
    enabled: !!section,
    staleTime: 60 * 60 * 1000,
  });

  const items = useMemo(() => filterItems(query.data ?? [], filter), [query.data, filter]);

  if (!section) {
    return (
      <View style={s.root}>
        <ScreenHeader title="Esplora" />
        <ErrorState testID="explore-error" message="Sezione non trovata." onRetry={() => router.back()} />
      </View>
    );
  }

  return (
    <View style={s.root}>
      <ScreenHeader title={section.title} />
      <View style={s.filterWrap}>
        <View style={s.filterBar}>
          <Feather name="filter" size={16} color={c.muted} />
          <TextInput
            testID="explore-filter"
            style={s.filterInput}
            value={filter}
            onChangeText={setFilter}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={section.filter}
            placeholderTextColor={c.muted}
          />
          {filter ? (
            <Pressable testID="explore-filter-clear" accessibilityRole="button" accessibilityLabel="Svuota filtro" onPress={() => setFilter("")} style={s.clear}>
              <Feather name="x" size={18} color={c.muted} />
            </Pressable>
          ) : null}
        </View>
        <Text style={s.note}>Il filtro funziona sul telefono: quello che scrivi non viene inviato.</Text>
      </View>

      {query.isPending ? (
        <Loading testID="explore-loading" />
      ) : query.isError ? (
        <ErrorState testID="explore-error" message="Non riesco a caricare questo elenco." onRetry={() => void query.refetch()} />
      ) : (
        <FlatList<ExploreItem>
          data={items}
          keyExtractor={(it) => it.id}
          keyboardDismissMode="on-drag"
          contentContainerStyle={[s.list, { paddingBottom: insets.bottom + spacing.xxl }]}
          ListEmptyComponent={
            <Body testID="explore-empty" style={s.empty}>
              Nessun risultato per questo filtro.
            </Body>
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`explore-item-${item.id}`}
              accessibilityRole="button"
              accessibilityLabel={item.titolo}
              onPress={() => router.push(`/explore/${section.kind}/${item.id}` as Href)}
              style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}
            >
              <View style={s.rowBody}>
                <Text style={s.rowTitle}>{item.titolo}</Text>
                <Text numberOfLines={1} style={s.rowMeta}>
                  {meta(item, section.kind)}
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color={c.muted} />
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
