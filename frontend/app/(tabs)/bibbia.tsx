import React, { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@react-native-vector-icons/feather";
import { apiGet, versesText, type Book, type Passage, type SearchHit, type SearchResponse } from "@/src/api";
import { ActionLink, Body, ErrorState, Loading, Overline, Scripture } from "@/src/components/ui";
import { openSite } from "@/src/links";
import { usesNativeTabs } from "@/src/navigation";
import { parseRef } from "@/src/refs";
import { openShare } from "@/src/share";
import { fonts, makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Riconosce un riferimento tipo "Gv 3,16", "1Cor 13" o "Sal 22".
const REF_RE = /^\s*\d?\s?[A-Za-zÀ-ÿ]{1,5}\s+\d+(,\s*[\d-]+)?\s*$/;

// Modalità semplice: rimuove virgolette, parentesi, wildcard e operatori booleani.
export function simplifyQuery(raw: string): string {
  return raw
    .replace(/["()*]/g, " ")
    .replace(/\b(AND|OR|NOT)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type Active = { kind: "none" } | { kind: "ref"; q: string } | { kind: "search"; q: string } | { kind: "short" };

const SUGGESTIONS = ["misericordia", "pace", "luce", "pastore", "Sal 22", "Gv 3,16"];

const OPERATORS: { id: string; label: string; insert: string }[] = [
  { id: "AND", label: "AND", insert: " AND " },
  { id: "OR", label: "OR", insert: " OR " },
  { id: "NOT", label: "NOT", insert: " NOT " },
  { id: "frase", label: "“frase”", insert: ' ""' },
  { id: "parola", label: "parola*", insert: "*" },
  { id: "group", label: "( )", insert: " ()" },
];

type BookItem =
  | { kind: "section"; key: string; title: string }
  | { kind: "book"; key: string; book: Book };

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.md,
    backgroundColor: c.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
  },
  title: { fontFamily: fonts.serifMedium, fontSize: 28, lineHeight: 36, color: c.onSurface },
  searchBar: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    backgroundColor: c.surfaceSecondary,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.lg,
  },
  searchInput: {
    flex: 1,
    height: 48,
    paddingVertical: 0,
    fontFamily: fonts.sans,
    fontSize: 16,
    color: c.onSurface,
  },
  iconTouch: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  submit: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: c.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  chipRow: { height: 56, flexGrow: 0 },
  chipContent: { minHeight: 56, alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.xl },
  chip: {
    height: 36,
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surfaceSecondary,
  },
  chipActive: { backgroundColor: c.brandPrimary, borderColor: c.brandPrimary },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 14, color: c.onSurface },
  chipTextActive: { color: c.onBrandPrimary },
  help: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: c.muted },
  listContent: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm },
  overline: { marginTop: spacing.lg, marginBottom: spacing.sm },
  sectionTitle: {
    fontFamily: fonts.serifItalic,
    fontSize: 15,
    color: c.brandSecondary,
    marginTop: spacing.xl,
    marginBottom: spacing.xs,
  },
  bookRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
  },
  bookName: { flex: 1, fontFamily: fonts.serifMedium, fontSize: 17, color: c.onSurface },
  bookMeta: { fontFamily: fonts.sans, fontSize: 13, color: c.muted },
  count: { fontFamily: fonts.sansMedium, fontSize: 13, color: c.muted, marginTop: spacing.md, marginBottom: spacing.sm },
  empty: {
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    color: c.onSurfaceTertiary,
    marginTop: spacing.xl,
    textAlign: "center",
  },
  resultRow: {
    paddingVertical: spacing.lg,
    gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.divider,
  },
  resultRef: { fontFamily: fonts.serifSemi, fontSize: 15, color: c.onSurface },
  resultText: { fontSize: 16, lineHeight: 24 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.lg, marginTop: spacing.xs },
  verseNum: { fontFamily: fonts.sansBold, fontSize: 11, color: c.brandSecondary },
  passageRef: { fontFamily: fonts.serifMedium, fontSize: 24, color: c.onSurface, marginBottom: spacing.lg },
  passageVerse: { marginBottom: spacing.md },
  passageActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.lg, marginTop: spacing.xl },
  notFound: { textAlign: "center", marginTop: spacing.xl },
  padded: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg },
}));

export default function BibbiaScreen() {
  const s = useStyles();
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const [text, setText] = useState("");
  const [study, setStudy] = useState(false);
  const [active, setActive] = useState<Active>({ kind: "none" });

  const refQ = active.kind === "ref" ? active.q : null;
  const searchQ = active.kind === "search" ? active.q : null;

  const booksQuery = useQuery({
    queryKey: ["books"],
    queryFn: () => apiGet<Book[]>("/books"),
  });

  const passageQuery = useQuery({
    queryKey: ["passage", refQ],
    queryFn: () => apiGet<Passage>(`/passage?r=${encodeURIComponent(refQ ?? "")}`),
    enabled: refQ !== null,
  });

  const searchQuery = useQuery({
    queryKey: ["search", searchQ],
    queryFn: () => apiGet<SearchResponse>(`/search?q=${encodeURIComponent(searchQ ?? "")}&limit=60`),
    enabled: searchQ !== null,
  });

  const submit = (raw: string) => {
    const value = raw.trim();
    if (!value) return;
    if (REF_RE.test(value)) {
      setActive({ kind: "ref", q: value });
      return;
    }
    const q = (study ? value : simplifyQuery(value)).slice(0, 200);
    setActive(q.length < 2 ? { kind: "short" } : { kind: "search", q });
  };

  const clear = () => {
    setText("");
    setActive({ kind: "none" });
  };

  const insertOperator = (insert: string) => setText((t) => t + insert);

  const bookItems = useMemo<BookItem[]>(() => {
    const out: BookItem[] = [];
    let prev: string | null = null;
    for (const b of booksQuery.data ?? []) {
      if (b.testamento !== prev) {
        out.push({
          kind: "section",
          key: `sec-${b.testamento}`,
          title: b.testamento === "AT" ? "Antico Testamento" : "Nuovo Testamento",
        });
        prev = b.testamento;
      }
      out.push({ kind: "book", key: b.sigla, book: b });
    }
    return out;
  }, [booksQuery.data]);

  const openReader = (riferimento: string) => {
    const p = parseRef(riferimento);
    if (!p) return;
    const qs = p.verse ? `?v=${p.verse}` : "";
    router.push(`/read/${p.sigla}/${p.cap}${qs}` as Href);
  };

  const bottomPad = { paddingBottom: bottomChrome + spacing.xxl };

  // Corpo: passo trovato, risultati di ricerca o indice dei libri.
  let body: React.ReactNode;

  if (active.kind === "ref") {
    const err = passageQuery.error as (Error & { clientError?: boolean }) | null;
    body = (
      <ScrollView contentContainerStyle={[s.padded, bottomPad]} keyboardDismissMode="on-drag">
        {passageQuery.isPending ? (
          <Loading testID="passage-loading" />
        ) : passageQuery.isError ? (
          err?.clientError ? (
            <Body testID="passage-error" style={s.notFound}>
              Riferimento non trovato. Prova ad esempio “Gv 3,16”.
            </Body>
          ) : (
            <ErrorState
              testID="passage-error-state"
              message="Non riesco a caricare questo passo."
              onRetry={() => void passageQuery.refetch()}
            />
          )
        ) : (
          <View testID="passage-result">
            <Text style={s.passageRef}>{passageQuery.data.riferimento}</Text>
            {passageQuery.data.versetti.map((v) => (
              <Scripture key={v.n} style={s.passageVerse}>
                <Text style={s.verseNum}>{`${v.n}  `}</Text>
                {v.t}
              </Scripture>
            ))}
            <View style={s.passageActions}>
              <ActionLink
                testID="passage-open"
                label="Apri capitolo"
                icon="book-open"
                onPress={() => openReader(passageQuery.data.riferimento)}
              />
              <ActionLink
                testID="passage-share"
                label="Condividi"
                icon="share-2"
                onPress={() =>
                  openShare({
                    text: versesText(passageQuery.data.versetti),
                    riferimento: passageQuery.data.riferimento,
                    link: passageQuery.data.link,
                    target: "passage",
                  })
                }
              />
              <ActionLink
                testID="passage-site"
                label="Sul sito"
                icon="arrow-up-right"
                onPress={() => void openSite(passageQuery.data.link, "passage")}
              />
            </View>
          </View>
        )}
      </ScrollView>
    );
  } else if (active.kind === "search" || active.kind === "short") {
    if (active.kind === "short") {
      body = (
        <View style={s.padded}>
          <Body testID="search-hint" style={s.empty}>
            Scrivi almeno due caratteri per cercare.
          </Body>
        </View>
      );
    } else if (searchQuery.isPending) {
      body = <Loading testID="search-loading" />;
    } else if (searchQuery.isError) {
      body = (
        <ErrorState
          testID="search-error"
          message="Non riesco a cercare in questo momento."
          onRetry={() => void searchQuery.refetch()}
        />
      );
    } else {
      const hits = searchQuery.data.risultati;
      body = (
        <FlatList<SearchHit>
          data={hits}
          keyExtractor={(h, i) => `${i}-${h.riferimento}`}
          keyboardDismissMode="on-drag"
          contentContainerStyle={[s.listContent, bottomPad]}
          ListHeaderComponent={
            <Body testID="search-count" style={s.count}>
              {`${searchQuery.data.totale} ${searchQuery.data.totale === 1 ? "risultato" : "risultati"} per “${searchQuery.data.query}”`}
            </Body>
          }
          ListEmptyComponent={
            <Body testID="search-empty" style={s.empty}>
              Nessun risultato. Prova con un’altra parola o con la forma antica (es. “sieguimi”).
            </Body>
          }
          renderItem={({ item, index }) => (
            <Pressable
              testID={`search-result-${index}`}
              accessibilityRole="button"
              onPress={() => openReader(item.riferimento)}
              style={({ pressed }) => [s.resultRow, pressed && { opacity: 0.7 }]}
            >
              <Text style={s.resultRef}>{item.riferimento}</Text>
              <Scripture numberOfLines={5} style={s.resultText}>
                {item.testo}
              </Scripture>
              <View style={s.actions}>
                <ActionLink
                  testID={`search-result-${index}-share`}
                  label="Condividi"
                  icon="share-2"
                  onPress={() =>
                    openShare({ text: item.testo, riferimento: item.riferimento, link: item.link, target: "search" })
                  }
                />
                <ActionLink
                  testID={`search-result-${index}-site`}
                  label="parolaviva.art"
                  icon="arrow-up-right"
                  onPress={() => void openSite(item.link, "search")}
                />
              </View>
            </Pressable>
          )}
        />
      );
    }
  } else {
    body = (
      <FlatList<BookItem>
        data={bookItems}
        keyExtractor={(it) => it.key}
        contentContainerStyle={[s.listContent, bottomPad]}
        ListHeaderComponent={
          <Overline style={s.overline}>
            {booksQuery.data ? `Sfoglia i ${booksQuery.data.length} libri` : "Sfoglia i libri"}
          </Overline>
        }
        ListEmptyComponent={
          booksQuery.isPending ? (
            <Loading testID="books-loading" />
          ) : booksQuery.isError ? (
            <ErrorState
              testID="books-error"
              message="Non riesco a caricare l’indice dei libri."
              onRetry={() => void booksQuery.refetch()}
            />
          ) : undefined
        }
        renderItem={({ item }) =>
          item.kind === "section" ? (
            <Text style={s.sectionTitle}>{item.title}</Text>
          ) : (
            <Pressable
              testID={`book-${item.book.sigla}`}
              accessibilityRole="button"
              accessibilityLabel={item.book.nome}
              onPress={() =>
                router.push(
                  `/book/${item.book.sigla}?nome=${encodeURIComponent(item.book.nome)}&capitoli=${item.book.capitoli}` as Href,
                )
              }
              style={({ pressed }) => [s.bookRow, pressed && { opacity: 0.6 }]}
            >
              <Text style={s.bookName}>{item.book.nome}</Text>
              <Text style={s.bookMeta}>{`${item.book.capitoli} cap.`}</Text>
              <Feather name="chevron-right" size={18} color={c.muted} />
            </Pressable>
          )
        }
      />
    );
  }

  return (
    <View style={s.root}>
      <View style={[s.header, { paddingTop: insets.top + spacing.md }]}>
        <Text accessibilityRole="header" style={s.title}>
          Bibbia Martini
        </Text>

        <View style={s.searchBar}>
          <Feather name="search" size={18} color={c.muted} />
          <TextInput
            testID="search-input"
            style={s.searchInput}
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => submit(text)}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={study ? "es. (pace OR luce) NOT guerra" : "Parola, tema o riferimento (Gv 3,16)"}
            placeholderTextColor={c.muted}
          />
          {text.length > 0 ? (
            <Pressable
              testID="search-clear"
              accessibilityRole="button"
              accessibilityLabel="Svuota ricerca"
              onPress={clear}
              style={s.iconTouch}
            >
              <Feather name="x" size={18} color={c.muted} />
            </Pressable>
          ) : null}
          <Pressable
            testID="search-submit"
            accessibilityRole="button"
            accessibilityLabel="Cerca"
            onPress={() => submit(text)}
            style={({ pressed }) => [s.submit, pressed && { opacity: 0.8 }]}
          >
            <Feather name="arrow-right" size={18} color={c.onBrandPrimary} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.chipRow}
          contentContainerStyle={s.chipContent}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable
            testID="study-mode-toggle"
            accessibilityRole="switch"
            accessibilityState={{ checked: study }}
            onPress={() => setStudy((v) => !v)}
            style={[s.chip, study && s.chipActive]}
          >
            <Feather name="sliders" size={14} color={study ? c.onBrandPrimary : c.onSurface} />
            <Text style={[s.chipText, study && s.chipTextActive]}>Studio</Text>
          </Pressable>

          {study
            ? OPERATORS.map((op) => (
                <Pressable
                  key={op.id}
                  testID={`operator-${op.id}`}
                  accessibilityRole="button"
                  onPress={() => insertOperator(op.insert)}
                  style={s.chip}
                >
                  <Text style={s.chipText}>{op.label}</Text>
                </Pressable>
              ))
            : SUGGESTIONS.map((sg) => (
                <Pressable
                  key={sg}
                  testID={`suggest-${sg.replace(/[^a-z0-9]/gi, "").toLowerCase()}`}
                  accessibilityRole="button"
                  onPress={() => {
                    setText(sg);
                    submit(sg);
                  }}
                  style={s.chip}
                >
                  <Text style={s.chipText}>{sg}</Text>
                </Pressable>
              ))}
        </ScrollView>

        {study ? (
          <Body testID="study-help" style={s.help}>
            Operatori: AND (implicito), OR, NOT, parentesi, “frase esatta”, prefisso* e *suffisso.
          </Body>
        ) : null}
      </View>

      {body}
    </View>
  );
}
