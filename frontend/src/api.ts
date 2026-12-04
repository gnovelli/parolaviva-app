import { storage } from "@/src/utils/storage";

const BASE = `${process.env.EXPO_PUBLIC_BACKEND_URL}/api`;

export type Verse = { n: number; t: string };

export type Reading = {
  tipo: string;
  etichetta: string;
  riferimento: string;
  versetti: Verse[];
  link: string;
};

export type Moment = {
  titolo: string;
  sottotitolo: string;
  riferimento: string;
  testo: string;
  link: string;
  colore: string;
};

export type Solemnity = { data: string; nome: string; colore: string };

export type Today = {
  data: string;
  celebrazione: string;
  colore: string;
  rango: number;
  link: string;
  tempo: {
    nome: string;
    codice: string;
    settimana: number | null;
    anno_liturgico: string;
    prossima_solennita: Solemnity | null;
  };
  letture: Reading[];
  momento: Moment | null;
  attribuzione: string;
};

export type RandomVerse = { riferimento: string; testo: string; link: string; titolo?: string };

export type SearchHit = { riferimento: string; testo: string; link: string };

export type SearchResponse = { query: string; totale: number; risultati: SearchHit[] };

export type Book = {
  sigla: string;
  nome: string;
  abbr: string;
  capitoli: number;
  testamento: "AT" | "NT";
};

export type Chapter = {
  abbr: string;
  nome: string;
  capitolo: number;
  versetti: Verse[];
  link: string;
};

export type Passage = { riferimento: string; versetti: Verse[]; link: string };

export type Famous = { titolo: string; riferimento: string; tema: string; tags: string[]; link: string };

export type Contemplative = { titolo: string; riferimento: string; tema: string; link: string };

export type Plan = {
  id: string;
  titolo: string;
  descrizione: string;
  giorni: number;
  colore: string;
  letture: string[];
};

export type PlanDetail = Plan & { link_letture: string };

export type ExploreKind = "persone" | "luoghi" | "famosi" | "domande" | "occasioni";

export type RefLink = { riferimento: string; link: string };

export type ExploreItem = {
  id: string;
  titolo: string;
  descrizione: string;
  tags: string[];
  passi: RefLink[];
  link: string;
};

export type Triennial = {
  data: string;
  anno_piano: string;
  giorno_piano: number | null;
  riferimento: string;
  versetti: Verse[];
  link: string;
  link_piano: string;
};

export type LiturgyUse = {
  celebrazione: string;
  tipo: string;
  ciclo: string | null;
  da: number | null;
  a: number | null;
  riferimento: string;
  link: string;
};

export type MonthDay = { data: string; celebrazione: string | null; colore: string | null; rango: number | null };

export type Month = { anno: number; mese: number; primo_anno: number; ultimo_anno: number; giorni: MonthDay[] };

// Anni coperti dal calendario di parolaviva.art (verificato il 19/11/2026: 2020-01-01 → 2030-12-31).
export const CALENDAR_FIRST_YEAR = 2020;
export const CALENDAR_LAST_YEAR = 2030;

export type MetricType = "share" | "outbound" | "plan_completed" | "lectio_completed" | "invite";

// GET JSON con cache offline: se la rete fallisce usa l'ultima risposta salvata.
export async function apiGet<T>(path: string, cache = true): Promise<T> {
  const key = `pvc_${path}`;
  try {
    const r = await fetch(`${BASE}${path}`);
    const body = await r.json();
    if (!r.ok) {
      const err = new Error(body?.detail || "Errore di rete") as Error & { clientError?: boolean };
      err.clientError = r.status >= 400 && r.status < 500;
      throw err;
    }
    if (cache) void storage.setItem(key, JSON.stringify(body));
    return body as T;
  } catch (e) {
    if (cache) {
      const raw = await storage.getItem<string | null>(key, null);
      if (raw) return JSON.parse(raw) as T;
    }
    throw e;
  }
}

// Evento metrico anonimo, fire-and-forget.
export function trackEvent(type: MetricType, target = "generic"): void {
  fetch(`${BASE}/metrics/event`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, target }),
  }).catch(() => {});
}

export const versesText = (v: Verse[]): string => v.map((x) => x.t).join(" ");
