import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@react-native-vector-icons/feather";
import { apiGet, type ExploreItem } from "@/src/api";
import { Body, ErrorState, Loading, Overline } from "@/src/components/ui";
import { PassageItem } from "@/src/components/PassageItem";
import { ScreenHeader } from "@/src/components/ScreenHeader";
import { exploreQueryKey, exploreSection } from "@/src/explore";
import { ATTRIBUTION, openSite } from "@/src/links";
import { fonts, makeStyles, radius, spacing, useTheme } from "@/src/theme";

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.lg },
  title: { fontFamily: fonts.serifMedium, fontSize: 28, lineHeight: 36, color: c.onSurface },
  desc: { fontFamily: fonts.serifItalic, fontSize: 15, color: c.muted },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tag: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceSecondary,
    borderWidth: 1,
    borderColor: c.border,
  },
  tagText: { fontFamily: fonts.sansMedium, fontSize: 12, color: c.onSurfaceTertiary },
  deepen: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.md,
  },
  deepenText: { fontFamily: fonts.sansMedium, fontSize: 15, color: c.onSurface },
  attribution: { fontFamily: fonts.sans, fontSize: 11, color: c.muted },
}));

export default function ExploreDetailScreen() {
  const s = useStyles();
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  const section = exploreSection(kind);

  // Stesso elenco della schermata precedente: di solito è già in memoria, nessuna nuova richiesta.
  const query = useQuery({
    queryKey: exploreQueryKey(kind),
    queryFn: () => apiGet<ExploreItem[]>(`/explore/${kind}`, false),
    enabled: !!section,
    staleTime: 60 * 60 * 1000,
  });
  const item = query.data?.find((x) => x.id === id);

  let content: React.ReactNode;
  if (query.isPending) content = <Loading testID="explore-detail-loading" />;
  else if (query.isError) {
    content = <ErrorState testID="explore-detail-error" message="Non riesco a caricare questa scheda." onRetry={() => void query.refetch()} />;
  } else if (!item || !section) {
    content = <ErrorState testID="explore-detail-error" message="Scheda non trovata." onRetry={() => router.back()} />;
  } else {
    const single = item.passi.length === 1;
    content = (
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xxl }]}>
        <View style={{ gap: spacing.sm }}>
          <Overline>{section.title}</Overline>
          <Text testID="explore-detail-title" style={s.title}>
            {item.titolo}
          </Text>
          {item.descrizione ? <Text style={s.desc}>{item.descrizione}</Text> : null}
        </View>
        {item.tags.length ? (
          <View style={s.tags}>
            {item.tags.map((t) => (
              <View key={t} style={s.tag}>
                <Text style={s.tagText}>{t.replace(/-/g, " ")}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View>
          <Overline>{single ? "Il passo" : `${item.passi.length} passi · tocca per leggere`}</Overline>
          {item.passi.length === 0 ? <Body>Nessun passo indicato.</Body> : null}
          {item.passi.map((p, i) => (
            <PassageItem
              key={`${i}-${p.riferimento}`}
              testID={`explore-passage-${i}`}
              riferimento={p.riferimento}
              link={p.link}
              kicker={item.titolo}
              target={`explore_${section.kind}`}
              initiallyOpen={single}
            />
          ))}
        </View>
        {item.link !== item.passi[0]?.link || !single ? (
          <Pressable
            testID="explore-detail-site"
            accessibilityRole="link"
            accessibilityLabel="Approfondisci su parolaviva.art"
            onPress={() => void openSite(item.link, `explore_${section.kind}`)}
            style={({ pressed }) => [s.deepen, pressed && { opacity: 0.6 }]}
          >
            <Text style={s.deepenText}>Approfondisci su parolaviva.art</Text>
            <Feather name="arrow-up-right" size={18} color={c.onSurface} />
          </Pressable>
        ) : null}
        <Text style={s.attribution}>{`${ATTRIBUTION} · dati CC-BY 4.0 Giovanni Novelli`}</Text>
      </ScrollView>
    );
  }

  return (
    <View style={s.root}>
      <ScreenHeader title={item?.titolo ?? section?.title ?? "Esplora"} />
      {content}
    </View>
  );
}
