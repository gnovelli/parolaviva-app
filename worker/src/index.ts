/**
 * Parola Viva · Quotidiano — backend come Cloudflare Worker.
 *
 * Replica fedele di backend/server.py (FastAPI):
 *  - proxy + cache verso le API pubbliche di parolaviva.art (KV al posto di Mongo api_cache)
 *  - piani di lettura statici
 *  - metriche anonime aggregate (D1 al posto di Mongo metrics_daily)
 * Tutte le route sono sotto /api; /health è fuori.
 *
 * Limite noto: il semaforo a 3 richieste upstream di server.py NON è replicato.
 * Ogni richiesta può girare in un isolate diverso, quindi un limite globale
 * richiederebbe un Durable Object. Le chiamate upstream di ogni singola
 * richiesta restano comunque sequenziali, come in server.py.
 */

import { Hono, type Context } from "hono";
import { cors } from "hono/cors";

type Bindings = {
  CACHE: KVNamespace;
  METRICS: D1Database;
  PAROLAVIVA_BASE: string;
  /**
   * Service binding al Worker del sito (parolaviva-worker). Necessario in produzione:
   * su api.parolaviva.art (stessa zona) una fetch globale verso parolaviva.art salta il
   * Worker del sito e va all'origine fittizia 192.0.2.1 → 522. Assente in locale.
   */
  SITE?: Fetcher;
};

type Env = { Bindings: Bindings };
type Ctx = Context<Env>;

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type JsonObject = { [k: string]: Json };
type Verse = { n: Json; t: Json };

const UPSTREAM_UA = "ParolaVivaQuotidiano/1.0 (app companion; +https://parolaviva.art)";
const UPSTREAM_HEADERS = { "User-Agent": UPSTREAM_UA, Accept: "application/json" };
const UPSTREAM_TIMEOUT_MS = 20_000;

const HOUR = 3600;
const DAY = 86400;
const CACHE_RETENTION_SECONDS = 7 * DAY; // copie scadute restano 7 giorni come fallback

// ---------------------------------------------------------------------------
// Errori (stesse forme di FastAPI)
// ---------------------------------------------------------------------------

class HttpError extends Error {
  constructor(
    public status: 400 | 404 | 422 | 502,
    public detail: Json,
  ) {
    super(typeof detail === "string" ? detail : "HTTP error");
  }
}

type ValidationIssue = { type: string; loc: (string | number)[]; msg: string; input: Json };

function validationError(issues: ValidationIssue[]): HttpError {
  return new HttpError(422, issues as unknown as Json);
}

/** Risposta JSON non tipizzata (evita l'inferenza ricorsiva dei tipi JSON di Hono). */
function send(c: Context, value: unknown, status: 200 | 400 | 404 | 422 | 502 = 200): Response {
  return c.body(JSON.stringify(value), status, { "Content-Type": "application/json" });
}

// ---------------------------------------------------------------------------
// Helper con la semantica di Python (dict.get, truthiness)
// ---------------------------------------------------------------------------

function isObject(v: unknown): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** dict.get(key, default): il default vale solo se la chiave manca. */
function pyGet<T extends Json | undefined>(obj: Json | undefined, key: string, def: T): Json | T {
  if (isObject(obj) && Object.prototype.hasOwnProperty.call(obj, key)) return obj[key] as Json;
  return def;
}

/** Truthiness di Python: "", 0, null, [], {} sono falsi. */
function truthy(v: Json | undefined): boolean {
  if (v === undefined || v === null || v === false || v === 0 || v === "") return false;
  if (Array.isArray(v)) return v.length > 0;
  if (isObject(v)) return Object.keys(v).length > 0;
  return true;
}

/** Accesso tipo obj["k"]: KeyError in Python → 500. */
function pyIndex(obj: Json | undefined, key: string): Json {
  if (isObject(obj) && Object.prototype.hasOwnProperty.call(obj, key)) return obj[key] as Json;
  throw new Error(`KeyError: ${key}`);
}

/** Conversione str() di Python per i valori usati in f-string / query. */
function pyStr(v: Json | undefined): string {
  if (v === null || v === undefined) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return JSON.stringify(v);
}

function asList(v: Json | undefined): Json[] {
  return Array.isArray(v) ? v : [];
}

// ---------------------------------------------------------------------------
// Validazione query (equivalente di fastapi.Query)
// ---------------------------------------------------------------------------

const INT_RE = /^\s*[+-]?\d+\s*$/;

function queryStr(
  c: Ctx,
  name: string,
  opts: { required?: boolean; min?: number; max?: number },
): string | undefined {
  const v = c.req.query(name);
  if (v === undefined) {
    if (opts.required) {
      throw validationError([{ type: "missing", loc: ["query", name], msg: "Field required", input: null }]);
    }
    return undefined;
  }
  const len = [...v].length;
  if (opts.min !== undefined && len < opts.min) {
    throw validationError([
      {
        type: "string_too_short",
        loc: ["query", name],
        msg: `String should have at least ${opts.min} character${opts.min === 1 ? "" : "s"}`,
        input: v,
      },
    ]);
  }
  if (opts.max !== undefined && len > opts.max) {
    throw validationError([
      {
        type: "string_too_long",
        loc: ["query", name],
        msg: `String should have at most ${opts.max} character${opts.max === 1 ? "" : "s"}`,
        input: v,
      },
    ]);
  }
  return v;
}

function parseIntStrict(raw: string, loc: (string | number)[]): number {
  if (!INT_RE.test(raw)) {
    throw validationError([
      {
        type: "int_parsing",
        loc,
        msg: "Input should be a valid integer, unable to parse string as an integer",
        input: raw,
      },
    ]);
  }
  return parseInt(raw.trim(), 10);
}

function queryInt(c: Ctx, name: string, def: number, ge: number, le: number): number {
  const raw = c.req.query(name);
  if (raw === undefined) return def;
  const n = parseIntStrict(raw, ["query", name]);
  if (n < ge) {
    throw validationError([
      { type: "greater_than_equal", loc: ["query", name], msg: `Input should be greater than or equal to ${ge}`, input: raw },
    ]);
  }
  if (n > le) {
    throw validationError([
      { type: "less_than_equal", loc: ["query", name], msg: `Input should be less than or equal to ${le}`, input: raw },
    ]);
  }
  return n;
}

// ---------------------------------------------------------------------------
// Helper upstream con cache KV
// ---------------------------------------------------------------------------

type Params = Record<string, string | number | null | undefined>;
type CacheEntry = { data: Json; expires_at: number };

function base(c: Ctx): string {
  const b = c.env.PAROLAVIVA_BASE;
  if (!b) throw new Error("PAROLAVIVA_BASE non configurata"); // fail fast
  return b.replace(/\/+$/, "");
}

async function readCache(kv: KVNamespace, key: string): Promise<CacheEntry | null> {
  try {
    return await kv.get<CacheEntry>(key, "json");
  } catch {
    return null;
  }
}

/** Fetch verso Parola Viva: via service binding se disponibile, altrimenti fetch globale. */
function upstreamFetch(c: Ctx, url: string): Promise<Response> {
  const init = { headers: UPSTREAM_HEADERS, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) };
  return c.env.SITE ? c.env.SITE.fetch(url, init) : fetch(url, init);
}

/** GET verso Parola Viva con cache KV (scadenza logica + conservazione 7 giorni) e fallback stale. */
async function pvGet(c: Ctx, path: string, params: Params = {}, ttl: number = DAY): Promise<Json> {
  const clean: [string, string][] = Object.entries(params)
    .filter((e): e is [string, string | number] => e[1] !== null && e[1] !== undefined && e[1] !== "")
    .map(([k, v]) => [k, String(v)]);
  clean.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const qs = new URLSearchParams(clean).toString();
  const key = `${path}?${qs}`;
  const now = Date.now();

  const cached = ttl ? await readCache(c.env.CACHE, key) : null;
  if (cached && cached.expires_at > now) return cached.data;

  let status: number;
  let data: Json;
  const url = `${base(c)}${path}${qs ? `?${qs}` : ""}`;
  try {
    // Un solo nuovo tentativo, dopo una breve pausa, sugli errori di rete o di timeout.
    let r: Response;
    try {
      r = await upstreamFetch(c, url);
    } catch (firstErr) {
      console.error("upstream primo tentativo fallito", url, String(firstErr));
      await new Promise((resolve) => setTimeout(resolve, 800));
      r = await upstreamFetch(c, url);
    }
    status = r.status;
    data = (await r.json()) as Json;
  } catch (err) {
    console.error("upstream fallito", url, String(err));
    if (cached) return cached.data;
    throw new HttpError(502, "Parola Viva non raggiungibile, riprova tra poco");
  }

  if (isObject(data) && truthy(data["errore"])) {
    throw new HttpError(400, data["errore"] as Json);
  }
  if (status !== 200) {
    if (cached) return cached.data;
    throw new HttpError(502, "Risposta non valida da Parola Viva");
  }

  if (ttl) {
    const entry: CacheEntry = { data, expires_at: now + ttl * 1000 };
    // La cache è best-effort: un errore KV non deve far fallire la risposta.
    try {
      await c.env.CACHE.put(key, JSON.stringify(entry), {
        expirationTtl: Math.max(60, ttl + CACHE_RETENTION_SECONDS),
      });
    } catch (err) {
      console.error("cache put fallito", key, err);
    }
  }
  return data;
}

const SITE_REF_RE = /^\s*(\d?\s?[A-Za-zÀ-ÿ]+)\s+(\d+),\s*([\d\-–.,\s]+[a-z]?)\s*$/;

/** Costruisce il link al passo su parolaviva.art a partire da un riferimento. */
function siteLink(c: Ctx, ref: Json | undefined): string {
  const b = base(c);
  const m = SITE_REF_RE.exec(typeof ref === "string" ? ref : "");
  if (!m) return `${b}/bibbia`;
  const book = (m[1] ?? "").replace(/ /g, "").toLowerCase();
  const cap = m[2] ?? "";
  let first = (m[3] ?? "").split(",")[0]!.trim().replace(/–/g, "-");
  first = first.replace(/[^0-9\-]/g, "");
  if (!first) return `${b}/bibbia/${book}/${cap}`;
  return `${b}/bibbia/${book}/${cap}/${first}`;
}

const VERSE_TEXT_RE = /\[(\d+)\]\s*([^\[]+)/g;

/** Estrae i versetti da una stringa del tipo "[16] ... [17] ...". */
function parseVersesText(text: Json | undefined): Verse[] {
  const out: Verse[] = [];
  const s = typeof text === "string" ? text : "";
  for (const m of s.matchAll(VERSE_TEXT_RE)) {
    out.push({ n: parseInt(m[1] ?? "0", 10), t: (m[2] ?? "").trim() });
  }
  return out;
}

function cleanVerses(raw: Json | undefined): Verse[] {
  if (!Array.isArray(raw)) return [];
  const out: Verse[] = [];
  for (const v of raw) {
    if (isObject(v) && "n" in v && "t" in v) out.push({ n: v["n"] as Json, t: v["t"] as Json });
  }
  return out;
}

/** Normalizza riferimenti tipo "2Gv 4" + nota "-9" → "2Gv 1,4-9". */
function normalizeReadingRef(riferimento: Json | undefined, nota?: string | null): string {
  let rif = (typeof riferimento === "string" ? riferimento : "").trim();
  const m = /^(.+?)\s+(\d+)$/.exec(rif); // niente virgola: capitolo unico
  if (m) rif = `${m[1]} 1,${m[2]}`;
  if (nota) {
    const extra = nota.trim();
    if (extra && !rif.endsWith(extra)) rif = rif + extra;
  }
  return rif;
}

type PassageOut = { riferimento: Json; versetti: Verse[]; link: Json };

/** Risolve un riferimento via /riferimento → {riferimento, versetti, link}. */
async function resolvePassage(c: Ctx, ref: string, ttl: number = 30 * DAY): Promise<PassageOut> {
  let data: Json;
  try {
    data = await pvGet(c, "/api/v1/riferimento", { r: ref }, ttl);
  } catch (e) {
    // /riferimento accetta solo un intervallo continuo: i riferimenti composti del lezionario
    // (es. "Sal 49,1-2.5-6.14-15", "Mt 5,1-12a", "Is 52,13-53,12") si ricompongono dai capitoli.
    if (e instanceof HttpError && e.status === 400) {
      const composite = await resolveCompositePassage(c, ref);
      if (composite) return composite;
    }
    throw e;
  }
  const link = pyGet(data, "link", null);
  return {
    riferimento: pyGet(data, "riferimento", ref),
    versetti: cleanVerses(pyGet(data, "versetti", null)),
    link: truthy(link) ? link : siteLink(c, pyGet(data, "riferimento", ref)),
  };
}

type VerseSpan = { cap: number; from: number; to: number };

const COMPOSITE_HEAD_RE = /^(\d?\s?[A-Za-zÀ-ÿ]+)\s+(.+)$/;
const COMPOSITE_GROUP_RE = /^(\d+),(.+)$/;
const COMPOSITE_ITEM_RE = /^(\d+)[a-z]?(?:-(\d+)[a-z]?(?:,(\d+)[a-z]?)?)?$/;
const COMPOSITE_MAX_CHAPTERS = 6;

/**
 * Interpreta un riferimento composto secondo la convenzione italiana:
 * "," separa capitolo e versetti, "." separa i versetti, "-" un intervallo,
 * "a-c,v" un intervallo che arriva al versetto v del capitolo c, ";" un nuovo capitolo.
 * Le lettere dei mezzi versetti (12a, 9b) indicano il versetto intero.
 */
function parseCompositeRef(ref: string): { book: string; spans: VerseSpan[] } | null {
  const norm = ref.replace(/[–—]/g, "-").replace(/\s*([,.;\-])\s*/g, "$1").trim();
  const head = COMPOSITE_HEAD_RE.exec(norm);
  if (!head) return null;
  const book = (head[1] ?? "").replace(/ /g, "");
  const spans: VerseSpan[] = [];
  for (const group of (head[2] ?? "").split(";")) {
    const g = COMPOSITE_GROUP_RE.exec(group);
    if (!g) return null;
    let cap = parseInt(g[1]!, 10);
    for (const item of g[2]!.split(".")) {
      const m = COMPOSITE_ITEM_RE.exec(item);
      if (!m) return null;
      const a = parseInt(m[1]!, 10);
      if (m[3] !== undefined) {
        const cap2 = parseInt(m[2]!, 10);
        const b = parseInt(m[3], 10);
        if (cap2 <= cap) return null;
        spans.push({ cap, from: a, to: Number.MAX_SAFE_INTEGER });
        for (let k = cap + 1; k < cap2; k++) spans.push({ cap: k, from: 1, to: Number.MAX_SAFE_INTEGER });
        spans.push({ cap: cap2, from: 1, to: b });
        cap = cap2;
      } else {
        const b = m[2] !== undefined ? parseInt(m[2], 10) : a;
        if (b < a) return null;
        spans.push({ cap, from: a, to: b });
      }
    }
  }
  return spans.length ? { book, spans } : null;
}

/** Ricompone un riferimento composto filtrando i versetti dei capitoli (in cache 30 giorni). */
async function resolveCompositePassage(c: Ctx, ref: string): Promise<PassageOut | null> {
  const parsed = parseCompositeRef(ref);
  if (!parsed) return null;
  const sigla = parsed.book.toLowerCase();
  if (!SIGLA_RE.test(sigla)) return null;
  const caps = [...new Set(parsed.spans.map((sp) => sp.cap))];
  if (caps.length > COMPOSITE_MAX_CHAPTERS) return null;

  const chapters = new Map<number, Verse[]>();
  for (const cap of caps) {
    try {
      const data = await pvGet(c, `/api/v1/bibbia/${sigla}/${cap}.json`, {}, 30 * DAY);
      chapters.set(cap, cleanVerses(pyGet(data, "v", null)));
    } catch (e) {
      if (e instanceof HttpError && e.status === 400) return null;
      throw e;
    }
  }

  const versetti: Verse[] = [];
  const seen = new Set<string>();
  for (const sp of parsed.spans) {
    for (const v of chapters.get(sp.cap) ?? []) {
      const n = typeof v.n === "number" ? v.n : parseInt(String(v.n), 10);
      const key = `${sp.cap}:${n}`;
      if (n >= sp.from && n <= sp.to && !seen.has(key)) {
        seen.add(key);
        versetti.push(v);
      }
    }
  }
  if (!versetti.length) return null;

  let link = `${base(c)}/bibbia/${sigla}/${caps[0]}`;
  if (caps.length === 1) {
    const ns = versetti.map((v) => Number(v.n));
    const lo = Math.min(...ns);
    const hi = Math.max(...ns);
    link += lo === hi ? `/${lo}` : `/${lo}-${hi}`;
  }
  return { riferimento: ref.trim(), versetti, link };
}

async function tryResolvePassage(c: Ctx, ref: string): Promise<PassageOut | null> {
  try {
    return await resolvePassage(c, ref);
  } catch (e) {
    if (e instanceof HttpError) return null;
    throw e;
  }
}

function textOf(v: Verse): string {
  return pyStr(v.t);
}

// ---------------------------------------------------------------------------
// Liturgia
// ---------------------------------------------------------------------------

const MOMENT_VERSES: Record<string, [string, string, string]> = {
  avvento: ["Avvento", "Is 40,3", "Tempo dell'attesa: prepariamo la via."],
  natale: ["Natale", "Lc 2,10-11", "Una grande gioia per tutto il popolo."],
  quaresima: ["Quaresima", "Gl 2,12-13", "Tempo di ritorno, con tutto il cuore."],
  pasqua: ["Tempo di Pasqua", "Lc 24,5-6", "Perché cercate tra i morti colui che vive?"],
};

const READING_TYPES = ["prima", "salmo", "seconda", "vangelo"] as const;
type ReadingType = (typeof READING_TYPES)[number];

const READING_LABELS: Record<ReadingType, string> = {
  prima: "Prima lettura",
  salmo: "Salmo responsoriale",
  seconda: "Seconda lettura",
  vangelo: "Vangelo",
};

type Reading = { tipo: ReadingType; etichetta: string; riferimento: Json; versetti: Verse[]; link: Json };

// Come in server.py, build_reading viene chiamata senza `nota` (parità di comportamento).
async function buildReading(c: Ctx, tipo: ReadingType, raw: Json, nota?: string | null): Promise<Reading> {
  let riferimento = pyGet(raw, "riferimento", "");
  let versetti = cleanVerses(pyGet(raw, "versetti", null));
  if (versetti.length === 0) versetti = parseVersesText(pyGet(raw, "testo", ""));
  if (versetti.length === 0) {
    const ref = normalizeReadingRef(riferimento, nota);
    const passage = await tryResolvePassage(c, ref);
    if (passage) {
      versetti = passage.versetti;
      riferimento = passage.riferimento;
    }
  }
  const rawLink = pyGet(raw, "link", null);
  return {
    tipo,
    etichetta: READING_LABELS[tipo],
    riferimento,
    versetti,
    link: truthy(rawLink) ? rawLink : siteLink(c, riferimento),
  };
}

function firstVersesText(versetti: Verse[], n = 2): string {
  return versetti.slice(0, n).map(textOf).join(" ");
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

const app = new Hono<Env>();

app.use("*", cors({ origin: "*", allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"], allowHeaders: ["*"] }));

app.onError((err, c) => {
  if (err instanceof HttpError) return send(c, { detail: err.detail }, err.status);
  console.error(err);
  return c.text("Internal Server Error", 500);
});

app.notFound((c) => send(c, { detail: "Not Found" }, 404));

app.get("/health", (c) => send(c, { status: "ok" }));

const api = new Hono<Env>();

api.get("/today", async (c) => {
  const letture = await pvGet(c, "/api/v1/letture/oggi", { include_text: "true" }, 3 * HOUR);
  return send(c, await buildDay(c, letture));
});

/** Calendario disponibile su parolaviva.art. */
const CALENDAR_FIRST_YEAR = 2020;
const CALENDAR_LAST_YEAR = 2030;

function checkCalendarYear(anno: number): void {
  if (anno < CALENDAR_FIRST_YEAR || anno > CALENDAR_LAST_YEAR) {
    throw new HttpError(404, `Calendario disponibile dal ${CALENDAR_FIRST_YEAR} al ${CALENDAR_LAST_YEAR}`);
  }
}

/** Liturgia di un giorno qualsiasi del calendario: stessa forma di /today. */
api.get("/day/:data", async (c) => {
  const data = c.req.param("data");
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!m || Number.isNaN(Date.parse(data))) throw new HttpError(400, "Data non valida: usa il formato AAAA-MM-GG");
  checkCalendarYear(parseInt(m[1]!, 10));
  const letture = await pvGet(c, `/api/v1/letture/${m[1]}/${m[2]}-${m[3]}.json`, {}, 30 * DAY);
  return send(c, await buildDay(c, letture));
});

/** Mese del calendario, compatto: data, celebrazione, colore, rango. */
api.get("/month/:anno/:mese", async (c) => {
  const anno = parseIntStrict(c.req.param("anno"), ["path", "anno"]);
  const mese = parseIntStrict(c.req.param("mese"), ["path", "mese"]);
  if (mese < 1 || mese > 12) throw new HttpError(400, "Mese non valido");
  checkCalendarYear(anno);
  const data = await pvGet(c, `/api/v1/letture/mese/${anno}/${mese}`, {}, 30 * DAY);
  const giorni = asList(pyGet(data, "giorni", [])).map((g) => ({
    data: pyGet(g, "data", ""),
    celebrazione: pyGet(g, "celebrazione", null),
    colore: pyGet(g, "colore", null),
    rango: pyGet(g, "rango", null),
  }));
  return send(c, { anno, mese, primo_anno: CALENDAR_FIRST_YEAR, ultimo_anno: CALENDAR_LAST_YEAR, giorni });
});

async function buildDay(c: Ctx, letture: Json): Promise<JsonObject> {
  const dataIso = pyStr(pyIndex(letture, "data"));
  const parts = dataIso.split("-").map((x) => parseIntStrict(x, ["data"]));
  const [anno, mese, giorno] = parts;
  const tempo = await pvGet(c, "/api/v1/liturgia/tempo", { anno, mese, giorno }, DAY);

  const lettureField = pyGet(letture, "letture", null);
  const rawLetture: Json = truthy(lettureField) ? lettureField : {};
  const readings: Reading[] = [];
  for (const tipo of READING_TYPES) {
    const raw = pyGet(rawLetture, tipo, null);
    if (!truthy(raw)) continue;
    readings.push(await buildReading(c, tipo, raw));
  }

  let momento: JsonObject | null = null;
  const tempoCode = pyGet(tempo, "tempo", null);
  if (typeof tempoCode === "string" && Object.prototype.hasOwnProperty.call(MOMENT_VERSES, tempoCode)) {
    const [titolo, rif, sottotitolo] = MOMENT_VERSES[tempoCode]!;
    const passage = await tryResolvePassage(c, rif);
    momento = {
      titolo,
      sottotitolo,
      riferimento: rif,
      testo: passage ? firstVersesText(passage.versetti) : "",
      link: passage ? passage.link : siteLink(c, rif),
      colore: pyGet(tempo, "colore", pyGet(letture, "colore", "verde")),
    };
  }

  const rango = pyGet(letture, "rango", 99);
  if (typeof rango === "number" && Number.isInteger(rango) && rango <= 3 && readings.length > 0) {
    const vangelo = readings[readings.length - 1]!;
    momento = {
      titolo: pyGet(letture, "celebrazione", ""),
      sottotitolo: "Solennità del giorno",
      riferimento: vangelo.riferimento,
      testo: firstVersesText(vangelo.versetti),
      link: vangelo.link,
      colore: pyGet(letture, "colore", "verde"),
    };
  }

  const link = pyGet(letture, "link", null);
  return {
    data: dataIso,
    celebrazione: pyGet(letture, "celebrazione", ""),
    colore: pyGet(letture, "colore", "verde"),
    rango,
    link: truthy(link) ? link : `${base(c)}/liturgia/${dataIso}`,
    tempo: {
      nome: pyGet(tempo, "nome_tempo", ""),
      codice: pyGet(tempo, "tempo", ""),
      settimana: pyGet(tempo, "settimana", null),
      anno_liturgico: pyGet(tempo, "anno_liturgico", ""),
      prossima_solennita: pyGet(tempo, "prossima_solennita", null),
    },
    letture: readings,
    momento,
    attribuzione:
      "Calendario liturgico CC-BY 4.0 — Giovanni Novelli, parolaviva.art. " +
      "Testo: Bibbia Martini, pubblico dominio.",
  };
}

// ---------------------------------------------------------------------------
// Ricerca, casuale, passi
// ---------------------------------------------------------------------------

/**
 * Elenco completo dei passi famosi (288 al 19/11/2026; massimo dell'API: 500).
 * Non 500: la chiave di cache con limit=500 contiene ancora l'elenco troncato a 200 con le vecchie sigle.
 */
const FAMOUS_LIMIT = 499;

const REDUCE_RE = /^\s*(.+?)\s+(\d+),\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*$/;

/** Riduce un passo celebre a massimo 3 versetti: "gv 1,1-14" → "gv 1,1-3". */
function reduceFamousRef(riferimento: string): string {
  const m = REDUCE_RE.exec(riferimento || "");
  if (!m) return riferimento;
  const book = m[1];
  const cap = m[2];
  const start = parseInt(m[3] ?? "0", 10);
  const end = m[4];
  if (end === undefined) return `${book} ${cap},${start}`;
  const endN = Math.min(parseInt(end, 10), start + 2);
  if (endN === start) return `${book} ${cap},${start}`;
  return `${book} ${cap},${start}-${endN}`;
}

api.get("/random", async (c) => {
  const libro = queryStr(c, "libro", { max: 10 });
  if (libro) {
    const data = await pvGet(c, "/api/v1/casuale", { libro }, 0);
    const riferimento = pyIndex(data, "riferimento");
    const link = pyGet(data, "link", null);
    return send(c, {
      riferimento,
      testo: pyIndex(data, "testo"),
      link: truthy(link) ? link : siteLink(c, riferimento),
      titolo: "",
    });
  }

  const famous = await pvGet(c, "/api/v1/passi-famosi", { limit: FAMOUS_LIMIT }, 7 * DAY);
  const risultati = pyGet(famous, "risultati", null);
  const items = truthy(risultati) ? asList(risultati) : [];
  if (items.length === 0) throw new HttpError(502, "Nessun passo disponibile");
  for (let i = 0; i < 3; i++) {
    const pick = items[Math.floor(Math.random() * items.length)];
    const ref = reduceFamousRef(pyStr(pyIndex(pick, "riferimento")));
    let passage: PassageOut;
    try {
      passage = await resolvePassage(c, ref);
    } catch (e) {
      if (e instanceof HttpError) continue;
      throw e;
    }
    if (passage.versetti.length === 0) continue;
    return send(c, {
      riferimento: passage.riferimento,
      testo: passage.versetti.map(textOf).join(" "),
      link: passage.link,
      titolo: pyGet(pick, "titolo", ""),
    });
  }
  throw new HttpError(502, "Impossibile preparare una parola per te, riprova");
});

api.get("/search", async (c) => {
  const q = queryStr(c, "q", { required: true, min: 2, max: 200 })!;
  const limit = queryInt(c, "limit", 40, 1, 100);
  const data = await pvGet(c, "/api/v1/cerca", { q, limit }, DAY);
  const risultati = asList(pyGet(data, "risultati", [])).map((r) => {
    const riferimento = pyIndex(r, "riferimento");
    return { riferimento, testo: pyGet(r, "testo", ""), link: siteLink(c, riferimento) };
  });
  return send(c, { query: q, totale: pyGet(data, "totale", risultati.length), risultati });
});

api.get("/famous", async (c) => {
  const q = queryStr(c, "q", { max: 200 });
  const tema = queryStr(c, "tema", { max: 60 });
  const limit = queryInt(c, "limit", 20, 1, 500);
  const data = await pvGet(c, "/api/v1/passi-famosi", { q, tema, limit }, 7 * DAY);
  return send(c, pyGet(data, "risultati", []));
});

// ---------------------------------------------------------------------------
// Bibbia
// ---------------------------------------------------------------------------

const SIGLA_RE = /^[0-9a-z]{1,6}$/;

api.get("/books", async (c) => {
  const index = await pvGet(c, "/api/v1/bibbia/indice.json", {}, 30 * DAY);
  return send(c, 
    asList(index).map((b, i) => ({
      sigla: pyIndex(b, "s"),
      nome: pyIndex(b, "n"),
      abbr: pyIndex(b, "m"),
      capitoli: pyIndex(b, "c"),
      testamento: i < 46 ? "AT" : "NT",
    })),
  );
});

api.get("/chapter/:sigla/:cap", async (c) => {
  const sigla = c.req.param("sigla");
  const cap = parseIntStrict(c.req.param("cap"), ["path", "cap"]);
  if (!SIGLA_RE.test(sigla)) throw new HttpError(400, "Sigla del libro non valida");
  const data = await pvGet(c, `/api/v1/bibbia/${sigla}/${cap}.json`, {}, 30 * DAY);
  return send(c, {
    abbr: pyGet(data, "l", ""),
    nome: pyGet(data, "n", ""),
    capitolo: pyGet(data, "c", cap),
    versetti: cleanVerses(pyGet(data, "v", null)),
    link: `${base(c)}/bibbia/${sigla}/${cap}`,
  });
});

api.get("/passage", async (c) => {
  const r = queryStr(c, "r", { required: true, min: 3, max: 60 })!;
  return send(c, await resolvePassage(c, r));
});

/** Solo metadati: titolo, riferimento, tema, link. Nessun testo di meditazione. */
api.get("/contemplative", async (c) => {
  const cat = await pvGet(c, "/catalogo.json", {}, 7 * DAY);
  const temi = pyGet(cat, "temi", {});
  const out: JsonObject[] = [];
  for (const p of asList(pyGet(cat, "passi", []))) {
    if (!truthy(pyGet(p, "pubblicato", null))) continue;
    const temaKey = pyStr(pyGet(p, "tema", ""));
    const temaNome = pyGet(pyGet(temi, temaKey, {}), "nome", pyGet(p, "tema", ""));
    out.push({
      titolo: pyGet(p, "titolo", ""),
      riferimento: pyGet(p, "riferimento", ""),
      tema: temaNome,
      link: `${base(c)}/bibbia/${pyStr(pyIndex(p, "sigla"))}/${pyStr(pyIndex(p, "capitolo"))}/${pyStr(pyIndex(p, "path"))}`,
    });
  }
  return send(c, out);
});

// ---------------------------------------------------------------------------
// Esplora: persone, luoghi, passi famosi, domande, occasioni (solo elenchi e riferimenti)
// ---------------------------------------------------------------------------

/** Mappa sigla → abbreviazione ("1re" → "1Re") dall'indice dei libri. */
async function bookAbbrs(c: Ctx): Promise<Map<string, string>> {
  const index = await pvGet(c, "/api/v1/bibbia/indice.json", {}, 30 * DAY);
  const out = new Map<string, string>();
  for (const b of asList(index)) out.set(pyStr(pyGet(b, "s", "")), pyStr(pyGet(b, "m", "")));
  return out;
}

const SPACED_REF_RE = /^\s*(\d?[a-z]+)\s+(\d+)(?:[\s,]+([\d\-–.,]+))?\s*$/;

type RefOut = { riferimento: string; link: string };

/**
 * Sigle di un vecchio schema ancora presenti in persone, luoghi e domande (3Re/4Re = numerazione
 * Vulgata di 1Re/2Re). Dal 19/11/2026 i passi famosi usano solo le sigle dell'indice.
 */
const SIGLA_ALIASES: Record<string, string> = { rom: "rm", deut: "dt", lev: "lv", num: "nm", "3re": "1re", "4re": "2re" };

/** "mt 4 18-20" o "gv 3,16" → {riferimento: "Mt 4,18-20", link: …/bibbia/mt/4/18-20}. */
function formatRef(c: Ctx, abbrs: Map<string, string>, raw: string): RefOut | null {
  const m = SPACED_REF_RE.exec(raw.toLowerCase());
  if (!m) return null;
  const sigla = SIGLA_ALIASES[m[1]!] ?? m[1]!;
  const abbr = abbrs.get(sigla);
  if (!abbr) return null;
  const cap = m[2]!;
  const verses = m[3]?.replace(/–/g, "-");
  const path = verses ? `/${verses.replace(/[^\d-]/g, "-").replace(/-+/g, "-")}` : "";
  return {
    riferimento: verses ? `${abbr} ${cap},${verses}` : `${abbr} ${cap}`,
    link: `${base(c)}/bibbia/${sigla}/${cap}${path}`,
  };
}

function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

type ExploreItem = {
  id: string;
  titolo: string;
  descrizione: string;
  tags: string[];
  passi: RefOut[];
  link: string;
};

const EXPLORE_SOURCES: Record<string, { path: string; title: string; refs: string; desc?: string }> = {
  persone: { path: "/api/v1/persone", title: "nome", refs: "versetti" },
  luoghi: { path: "/api/v1/luoghi", title: "nome", refs: "versetti" },
  domande: { path: "/api/v1/domande", title: "domanda", refs: "versetti" },
  occasioni: { path: "/api/v1/occasioni", title: "nome", refs: "letture", desc: "descrizione" },
};

/** Elenco completo (sono cataloghi piccoli): il filtro avviene sul telefono. */
api.get("/explore/:kind", async (c) => {
  const kind = c.req.param("kind");
  const abbrs = await bookAbbrs(c);
  const tags = (v: Json | undefined) => asList(v ?? []).map((t) => pyStr(t));
  let items: ExploreItem[];
  if (kind === "famosi") {
    const [data, cat] = await Promise.all([
      pvGet(c, "/api/v1/passi-famosi", { limit: FAMOUS_LIMIT }, 7 * DAY),
      pvGet(c, "/catalogo.json", {}, 7 * DAY),
    ]);
    const temi = pyGet(cat, "temi", {});
    items = asList(pyGet(data, "risultati", [])).flatMap((r) => {
      const ref = formatRef(c, abbrs, pyStr(pyGet(r, "riferimento", "")));
      if (!ref) return [];
      const temaKey = pyStr(pyGet(r, "tema", ""));
      const link = pyStr(pyGet(r, "link", "")) || ref.link;
      return [{
        id: slug(ref.riferimento),
        titolo: pyStr(pyGet(r, "titolo", "")),
        descrizione: pyStr(pyGet(pyGet(temi, temaKey, {}), "nome", temaKey)),
        tags: tags(pyGet(r, "tags", [])),
        passi: [{ riferimento: ref.riferimento, link }],
        link,
      }];
    });
  } else {
    const src = EXPLORE_SOURCES[kind];
    if (!src) throw new HttpError(404, "Sezione non trovata");
    const data = await pvGet(c, src.path, { limit: 500 }, 7 * DAY);
    items = asList(pyGet(data, "risultati", [])).map((r) => {
      const titolo = pyStr(pyGet(r, src.title, ""));
      return {
        id: slug(titolo),
        titolo,
        descrizione: src.desc ? pyStr(pyGet(r, src.desc, "")) : "",
        tags: tags(pyGet(r, "tags", [])),
        passi: asList(pyGet(r, src.refs, [])).flatMap((v) => formatRef(c, abbrs, pyStr(v)) ?? []),
        link: pyStr(pyGet(r, "link", "")) || base(c),
      };
    });
  }
  if (kind === "persone") items.sort(comparePeople);
  return send(c, items);
});

/** Persone: prima la Trinità, poi Maria Santissima e San Giuseppe, poi tutti in ordine alfabetico. */
const PEOPLE_FIRST = ["dio-padre", "gesu-cristo", "spirito-santo", "maria-vergine", "giuseppe-sposo-di-maria"];

function comparePeople(a: ExploreItem, b: ExploreItem): number {
  const ra = PEOPLE_FIRST.indexOf(a.id);
  const rb = PEOPLE_FIRST.indexOf(b.id);
  if (ra !== rb) return (ra < 0 ? PEOPLE_FIRST.length : ra) - (rb < 0 ? PEOPLE_FIRST.length : rb);
  return a.titolo.localeCompare(b.titolo, "it", { sensitivity: "base" });
}

// ---------------------------------------------------------------------------
// Piano di lettura triennale (dipende solo dalla data: nessun progresso da salvare)
// ---------------------------------------------------------------------------

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

api.get("/triennial", async (c) => {
  const data = queryStr(c, "data", {});
  if (data !== undefined && (!ISO_DATE_RE.test(data) || Number.isNaN(Date.parse(data)))) {
    throw new HttpError(400, "Data non valida: usa il formato AAAA-MM-GG");
  }
  // Una data passata o futura non cambia: cache lunga. Il giorno corrente si legge dalla data UTC.
  const piano = await pvGet(c, "/api/v1/piano", { data }, data ? 30 * DAY : 3 * HOUR);
  const comp = pyGet(piano, "complementare", null);
  if (!isObject(comp)) throw new HttpError(404, "Nessuna lettura del piano per questa data");
  const riferimento = pyStr(pyGet(comp, "riferimento", ""));
  const passage = await tryResolvePassage(c, riferimento);
  const dataIso = pyStr(pyGet(piano, "data", data ?? ""));
  return send(c, {
    data: dataIso,
    anno_piano: pyGet(comp, "anno_piano", ""),
    giorno_piano: pyGet(comp, "giorno_piano", null),
    riferimento,
    versetti: passage ? passage.versetti : [],
    link: pyGet(comp, "link", passage ? passage.link : siteLink(c, riferimento)),
    link_piano: pyGet(piano, "link_piano", `${base(c)}/piano/${dataIso}`),
  });
});

// ---------------------------------------------------------------------------
// Un capitolo nella liturgia
// ---------------------------------------------------------------------------

api.get("/chapter/:sigla/:cap/liturgy", async (c) => {
  const sigla = c.req.param("sigla");
  const cap = parseIntStrict(c.req.param("cap"), ["path", "cap"]);
  if (!SIGLA_RE.test(sigla)) throw new HttpError(400, "Sigla del libro non valida");
  const abbrs = await bookAbbrs(c);
  const abbr = abbrs.get(sigla);
  if (!abbr) throw new HttpError(404, "Libro non trovato");
  const data = await pvGet(c, `/api/v1/bibbia/${sigla}/${cap}/liturgia`, {}, 30 * DAY);
  // Ogni riga è un segmento di una lettura in numerazione Martini (vi..vf). Il campo "rif" arriva in
  // formato inglese con numerazione ebraica dei Salmi ("Ps 23:1-6", "1 Cor 3:9c-11,16-17"): non si usa,
  // il riferimento si ricompone dal capitolo richiesto e dai segmenti della stessa lettura.
  // Si tiene il dettaglio dei versetti di "rif" quando la lettura sta tutta in questo capitolo.
  // Formato italiano (dal 20/11/2026, numerazione Martini): "1Cor 3,9-11.16-17" → "9-11.16-17".
  // Formato inglese precedente (numerazione ebraica, quindi mai per i Salmi): "1 Cor 3:9c-11,16-17".
  const verseDetail = (rif: string): string | null => {
    const it = /^\s*\d?[A-Za-zÀ-ÿ]+\s+(\d+),([\dA-Za-z.\-]+)\s*$/.exec(rif);
    const en = it ? null : /^\s*(?:\d\s*)?[A-Za-z]+\s+(\d+):([\dA-Za-z,\-]+)\s*$/.exec(rif);
    if (en && sigla === "sal") return null;
    const m = it ?? en;
    if (!m || Number(m[1]) !== cap || !/^\d/.test(m[2]!)) return null;
    // Intervalli rovesciati ("21-8") vengono da riferimenti malformati: meglio i segmenti numerici.
    const reversed = m[2]!.split(/[.,]/).some((part) => {
      const [a, b] = part.split("-").map((x) => parseInt(x, 10));
      return b !== undefined && !Number.isNaN(b) && b < a!;
    });
    return reversed ? null : m[2]!.replace(/,/g, ".");
  };
  type Row = { celebrazione: string; tipo: string; ciclo: Json; detail: string | null; segs: [number, number | null][] };
  const rows = new Map<string, Row>();
  for (const o of asList(data)) {
    const vi = pyGet(o, "vi", null);
    if (typeof vi !== "number") continue;
    const vf = pyGet(o, "vf", null);
    const row: Row = {
      celebrazione: pyStr(pyGet(o, "cel", "")),
      tipo: pyStr(pyGet(o, "tipo", "")),
      ciclo: pyGet(o, "ciclo", null),
      detail: verseDetail(pyStr(pyGet(o, "rif", ""))),
      segs: [],
    };
    const key = JSON.stringify([row.celebrazione, row.tipo, row.ciclo]);
    const r = rows.get(key) ?? (rows.set(key, row), row);
    r.segs.push([vi, typeof vf === "number" ? vf : null]);
  }
  const out = [...rows.values()].map((r) => {
    const segs = r.segs.sort((a, b) => a[0] - b[0]);
    const verses = r.detail ?? segs.map(([a, b]) => (b !== null && b !== a ? `${a}-${b}` : `${a}`)).join(".");
    const da = segs[0]![0];
    const a = Math.max(...segs.map(([x, y]) => y ?? x));
    return {
      celebrazione: r.celebrazione,
      tipo: r.tipo,
      ciclo: r.ciclo,
      da,
      a,
      riferimento: `${abbr} ${cap},${verses}`,
      link: `${base(c)}/bibbia/${sigla}/${cap}/${da === a ? da : `${da}-${a}`}`,
    };
  });
  return send(c, out);
});

// ---------------------------------------------------------------------------
// Piani di lettura (statici)
// ---------------------------------------------------------------------------

type Plan = { id: string; titolo: string; descrizione: string; giorni: number; colore: string; letture: string[] };

const PLANS: Plan[] = [
  {
    id: "pace-7", titolo: "Sette giorni di pace", descrizione: "Una settimana per lasciare che la Parola quieti il cuore.", giorni: 7, colore: "verde",
    letture: ["Sal 22,1-6", "Mt 5,1-12", "Gv 14,23-27", "Fil 4,4-7", "Is 26,1-4", "Rm 5,1-5", "Col 3,12-15"],
  },
  {
    id: "parabole-14", titolo: "Le parabole in 14 giorni", descrizione: "Due settimane con i racconti di Gesù sul Regno.", giorni: 14, colore: "viola",
    letture: ["Lc 15,1-7", "Lc 15,8-10", "Lc 15,11-24", "Lc 15,25-32", "Lc 10,25-37", "Mt 13,1-9", "Mt 13,18-23",
      "Mt 13,31-35", "Mt 13,44-46", "Mt 25,1-13", "Mt 25,14-30", "Lc 18,9-14", "Lc 12,16-21", "Mt 20,1-16"],
  },
  {
    id: "salmi-21", titolo: "Ventuno Salmi", descrizione: "Tre settimane di preghiera con le parole dei Salmi.", giorni: 21, colore: "oro",
    letture: ["Sal 1,1-6", "Sal 8,1-9", "Sal 18,1-6", "Sal 22,1-6", "Sal 26,1-6", "Sal 33,1-9", "Sal 41,1-6",
      "Sal 45,1-8", "Sal 50,1-12", "Sal 62,1-8", "Sal 83,1-8", "Sal 90,1-8", "Sal 99,1-5", "Sal 102,1-8",
      "Sal 103,1-9", "Sal 112,1-8", "Sal 120,1-8", "Sal 121,1-9", "Sal 126,1-5", "Sal 138,1-10", "Sal 150,1-6"],
  },
];

function planSummary(p: Plan) {
  return { id: p.id, titolo: p.titolo, descrizione: p.descrizione, giorni: p.giorni, colore: p.colore, letture: [...p.letture] };
}

api.get("/plans", (c) => send(c, PLANS.map(planSummary)));

api.get("/plans/:planId", (c) => {
  const planId = c.req.param("planId");
  const p = PLANS.find((x) => x.id === planId);
  if (!p) throw new HttpError(404, "Piano non trovato");
  return send(c, { ...planSummary(p), link_letture: p.letture.map((r) => siteLink(c, r)) });
});

// ---------------------------------------------------------------------------
// Metriche anonime aggregate (D1)
// ---------------------------------------------------------------------------

const METRIC_TYPES = ["share", "outbound", "plan_completed", "lectio_completed", "invite"] as const;
type MetricType = (typeof METRIC_TYPES)[number];
const TARGET_RE = /^[a-z0-9_\-]+$/;

const SCHEMA_SQL = [
  "CREATE TABLE IF NOT EXISTS metrics_daily (day TEXT NOT NULL, type TEXT NOT NULL, target TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, UNIQUE (day, type, target))",
  "CREATE INDEX IF NOT EXISTS idx_metrics_daily_day ON metrics_daily (day)",
];

let schemaReady: Promise<void> | null = null;

/** Crea la tabella se manca (una volta per isolate), come gli indici creati all'avvio in server.py. */
function ensureSchema(db: D1Database): Promise<void> {
  if (!schemaReady) {
    schemaReady = db
      .batch(SCHEMA_SQL.map((s) => db.prepare(s)))
      .then(() => undefined)
      .catch((e: unknown) => {
        schemaReady = null;
        throw e;
      });
  }
  return schemaReady;
}

function utcDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function parseMetricEvent(body: unknown): { type: MetricType; target: string } {
  const issues: ValidationIssue[] = [];
  if (!isObject(body)) {
    throw validationError([{ type: "model_attributes_type", loc: ["body"], msg: "Input should be a valid dictionary or object to extract fields from", input: (body ?? null) as Json }]);
  }
  const type = body["type"];
  if (type === undefined) {
    issues.push({ type: "missing", loc: ["body", "type"], msg: "Field required", input: body });
  } else if (typeof type !== "string" || !(METRIC_TYPES as readonly string[]).includes(type)) {
    issues.push({
      type: "literal_error",
      loc: ["body", "type"],
      msg: "Input should be 'share', 'outbound', 'plan_completed', 'lectio_completed' or 'invite'",
      input: type,
    });
  }
  let target: Json = body["target"] === undefined ? "generic" : (body["target"] as Json);
  if (typeof target !== "string") {
    issues.push({ type: "string_type", loc: ["body", "target"], msg: "Input should be a valid string", input: target });
  } else if ([...target].length > 40) {
    issues.push({ type: "string_too_long", loc: ["body", "target"], msg: "String should have at most 40 characters", input: target });
  } else if (!TARGET_RE.test(target)) {
    issues.push({ type: "string_pattern_mismatch", loc: ["body", "target"], msg: "String should match pattern '^[a-z0-9_\\-]+$'", input: target });
  }
  if (issues.length) throw validationError(issues);
  return { type: type as MetricType, target: target as string };
}

api.post("/metrics/event", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw validationError([{ type: "json_invalid", loc: ["body"], msg: "JSON decode error", input: {} }]);
  }
  const ev = parseMetricEvent(body);
  await ensureSchema(c.env.METRICS);
  await c.env.METRICS.prepare(
    "INSERT INTO metrics_daily (day, type, target, count) VALUES (?1, ?2, ?3, 1) " +
      "ON CONFLICT (day, type, target) DO UPDATE SET count = count + 1",
  )
    .bind(utcDay(new Date()), ev.type, ev.target)
    .run();
  return send(c, { ok: true });
});

api.get("/metrics/summary", async (c) => {
  const days = queryInt(c, "days", 30, 1, 365);
  const since = utcDay(new Date(Date.now() - days * DAY * 1000));
  await ensureSchema(c.env.METRICS);
  const { results } = await c.env.METRICS.prepare(
    "SELECT type, SUM(count) AS somma FROM metrics_daily WHERE day >= ?1 GROUP BY type",
  )
    .bind(since)
    .all<{ type: string; somma: number }>();
  const totali: Record<string, number> = {};
  for (const row of results) totali[row.type] = row.somma;
  return send(c, { giorni: days, totali });
});

app.route("/api", api);

// FastAPI espone la radice come "/api/" (con la barra finale).
app.get("/api/", (c) => send(c, { app: "Parola Viva · Quotidiano", fonte: base(c) }));

export default app;
