import type { ExploreItem, ExploreKind } from "@/src/api";
import type { IconName } from "@/src/components/ui";

export type ExploreSection = { kind: ExploreKind; title: string; subtitle: string; icon: IconName; filter: string };

// Ordine delle schede in "Esplora" (scheda Bibbia).
export const EXPLORE_SECTIONS: ExploreSection[] = [
  { kind: "persone", title: "Persone", subtitle: "Chi incontri nella Scrittura", icon: "users", filter: "Filtra per nome o tema" },
  { kind: "luoghi", title: "Luoghi", subtitle: "Dove accade la storia sacra", icon: "map-pin", filter: "Filtra per luogo o tema" },
  { kind: "famosi", title: "Passi famosi", subtitle: "Le pagine più amate", icon: "star", filter: "Filtra per titolo, tema o libro" },
  { kind: "domande", title: "Domande", subtitle: "Cosa dice la Bibbia su…", icon: "help-circle", filter: "Filtra per parola" },
  { kind: "occasioni", title: "Occasioni", subtitle: "Letture per i momenti della vita", icon: "gift", filter: "Filtra per occasione" },
];

export const exploreSection = (kind: string | undefined): ExploreSection | undefined =>
  EXPLORE_SECTIONS.find((x) => x.kind === kind);

const fold = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Filtro sul telefono: le parole digitate non lasciano mai il dispositivo.
export function filterItems(items: ExploreItem[], query: string): ExploreItem[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;
  return items.filter((it) => {
    const hay = fold([it.titolo, it.descrizione, ...it.tags, ...it.passi.map((p) => p.riferimento)].join(" "));
    return words.every((w) => hay.includes(w));
  });
}

// Elenchi tenuti solo in memoria (react-query), mai salvati sul telefono.
export const exploreQueryKey = (kind: string | undefined) => ["explore", kind] as const;
