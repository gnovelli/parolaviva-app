/**
 * Suite di routing del Worker `parolaviva-api`.
 *
 * Eseguita con Node (type stripping, nessuna dipendenza extra):
 *   npm test   (in worker/)
 *
 * Il Worker viene chiamato direttamente con app.request(). KV, D1 e il service
 * binding SITE sono sostituiti da stub in memoria: nessuna chiamata di rete.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import app from "../src/index.ts";

// ---------------------------------------------------------------------------
// Stub dei binding
// ---------------------------------------------------------------------------

type Route = (u: URL) => { status?: number; body: unknown } | "fail";

/** Fetcher che simula il sito parolaviva.art. Conta le chiamate per percorso. */
function fakeSite(routes: Record<string, Route>) {
  const calls: string[] = [];
  const fetcher = {
    fetch: async (input: string | URL | Request, _init?: RequestInit) => {
      const u = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      calls.push(u.pathname + u.search);
      const route = routes[u.pathname];
      if (!route) return new Response(JSON.stringify({ errore: "non trovato" }), { status: 404 });
      const r = route(u);
      if (r === "fail") throw new Error("rete non disponibile");
      return new Response(JSON.stringify(r.body), {
        status: r.status ?? 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  };
  return { fetcher, calls };
}

/** KV in memoria con la stessa interfaccia usata dal Worker (get json, put). */
function fakeKV(initial: Record<string, unknown> = {}) {
  const store = new Map<string, string>(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    store,
    get: async (key: string, _type?: string) => {
      const raw = store.get(key);
      return raw === undefined ? null : JSON.parse(raw);
    },
    put: async (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

/** D1 in memoria: supporta solo le due query del Worker sulla tabella metrics_daily. */
function fakeD1() {
  const rows = new Map<string, { day: string; type: string; target: string; count: number }>();
  const db = {
    rows,
    batch: async (stmts: unknown[]) => stmts.map(() => ({ success: true })),
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return {
            run: async () => {
              if (sql.includes("INSERT")) {
                const [day, type, target] = args as string[];
                const k = `${day}|${type}|${target}`;
                const cur = rows.get(k);
                rows.set(k, { day: day!, type: type!, target: target!, count: (cur?.count ?? 0) + 1 });
              }
              return { success: true };
            },
            all: async () => {
              const since = args[0] as string;
              const sums = new Map<string, number>();
              for (const r of rows.values()) {
                if (r.day >= since) sums.set(r.type, (sums.get(r.type) ?? 0) + r.count);
              }
              return { results: [...sums].map(([type, somma]) => ({ type, somma })) };
            },
          };
        },
      };
    },
  };
  return db;
}

const BASE = "https://parolaviva.art";

function env(over: Record<string, unknown> = {}) {
  const site = fakeSite({});
  return {
    PAROLAVIVA_BASE: BASE,
    CACHE: fakeKV(),
    METRICS: fakeD1(),
    SITE: site.fetcher,
    ...over,
  } as never;
}

async function get(path: string, e: unknown) {
  const r = await app.request(path, { method: "GET" }, e as never);
  return { status: r.status, body: await r.json().catch(() => null) as any, res: r };
}

// ---------------------------------------------------------------------------
// Fixture del sito
// ---------------------------------------------------------------------------

const LETTURE_OGGI = {
  data: "2026-12-07",
  celebrazione: "Lunedì della II settimana di Avvento",
  colore: "viola",
  rango: 9,
  link: `${BASE}/liturgia/2026-12-07`,
  letture: {
    prima: { riferimento: "Is 40,1-11", versetti: [{ n: 1, t: "Consolatevi, consolatevi, popolo mio." }] },
    vangelo: {
      riferimento: "Mt 18,12-14",
      versetti: [{ n: 12, t: "Che vi pare?" }, { n: 13, t: "E se gli riesce di trovarla." }],
    },
  },
};

const TEMPO_AVVENTO = { tempo: "avvento", nome_tempo: "Avvento", colore: "viola", settimana: 2 };

const INDICE = Array.from({ length: 73 }, (_, i) => ({
  s: `libro${i}`,
  n: `Libro ${i}`,
  m: `Lib ${i}`,
  c: 3,
}));

function siteRoutes(over: Record<string, Route> = {}): Record<string, Route> {
  return {
    "/api/v1/letture/oggi": () => ({ body: LETTURE_OGGI }),
    "/api/v1/liturgia/tempo": () => ({ body: TEMPO_AVVENTO }),
    "/api/v1/bibbia/indice.json": () => ({ body: INDICE }),
    "/api/v1/riferimento": () => ({ body: { riferimento: "Is 40,3", versetti: [{ n: 3, t: "Voce di uno." }], link: `${BASE}/bibbia/is/40/3` } }),
    ...over,
  };
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

test("/health è fuori da /api e risponde ok", async () => {
  const r = await get("/health", env());
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { status: "ok" });
});

test("/api/ restituisce nome app e fonte", async () => {
  const r = await get("/api/", env());
  assert.equal(r.status, 200);
  assert.equal(r.body.fonte, BASE);
});

test("percorso inesistente risponde 404 in JSON", async () => {
  const r = await get("/api/non-esiste", env());
  assert.equal(r.status, 404);
  assert.equal(r.body.detail, "Not Found");
});

test("/api/today: letture con versetti, momento dell'Avvento e attribuzione", async () => {
  const site = fakeSite(siteRoutes());
  const r = await get("/api/today", env({ SITE: site.fetcher }));
  assert.equal(r.status, 200);
  assert.equal(r.body.data, "2026-12-07");
  assert.equal(r.body.celebrazione, LETTURE_OGGI.celebrazione);
  assert.equal(r.body.tempo.codice, "avvento");
  const tipi = r.body.letture.map((l: any) => l.tipo);
  assert.deepEqual(tipi, ["prima", "vangelo"]);
  for (const l of r.body.letture) {
    assert.ok(l.versetti.length > 0, `versetti assenti in ${l.tipo}`);
    assert.ok(typeof l.link === "string" && l.link.startsWith(BASE));
  }
  assert.equal(r.body.momento.titolo, "Avvento");
  assert.equal(r.body.momento.riferimento, "Is 40,3");
  assert.match(r.body.attribuzione, /CC-BY 4\.0/);
});

test("/api/today: solennità (rango ≤ 3) prende il posto del momento", async () => {
  const solennita = { ...LETTURE_OGGI, rango: 1, celebrazione: "Natale del Signore" };
  const site = fakeSite(siteRoutes({ "/api/v1/letture/oggi": () => ({ body: solennita }) }));
  const r = await get("/api/today", env({ SITE: site.fetcher }));
  assert.equal(r.body.momento.sottotitolo, "Solennità del giorno");
  assert.equal(r.body.momento.titolo, "Natale del Signore");
  assert.equal(r.body.momento.riferimento, "Mt 18,12-14");
});

test("/api/today: cache KV, la seconda richiesta non tocca il sito", async () => {
  const site = fakeSite(siteRoutes());
  const e = env({ SITE: site.fetcher });
  await get("/api/today", e);
  const dopo = site.calls.length;
  const r = await get("/api/today", e);
  assert.equal(r.status, 200);
  assert.equal(site.calls.length, dopo, "il sito è stato chiamato di nuovo");
});

test("upstream irraggiungibile senza cache: 502", async () => {
  const site = fakeSite(siteRoutes({ "/api/v1/letture/oggi": () => "fail" }));
  const r = await get("/api/today", env({ SITE: site.fetcher }));
  assert.equal(r.status, 502);
  assert.match(r.body.detail, /non raggiungibile/);
});

test("upstream irraggiungibile con copia scaduta in cache: si usa la copia", async () => {
  const kv = fakeKV({
    "/api/v1/letture/oggi?include_text=true": {
      data: { ...LETTURE_OGGI, celebrazione: "Copia conservata" },
      expires_at: Date.now() - 1000,
    },
  });
  const site = fakeSite(siteRoutes({ "/api/v1/letture/oggi": () => "fail" }));
  const r = await get("/api/today", env({ SITE: site.fetcher, CACHE: kv }));
  assert.equal(r.status, 200);
  assert.equal(r.body.celebrazione, "Copia conservata");
});

test("/api/day: data non valida 400, anno fuori calendario 404", async () => {
  const site = fakeSite(siteRoutes());
  const e = env({ SITE: site.fetcher });
  assert.equal((await get("/api/day/non-una-data", e)).status, 400);
  const fuori = await get("/api/day/2019-06-01", e);
  assert.equal(fuori.status, 404);
  assert.match(fuori.body.detail, /2020 al 2030/);
});

test("/api/day: giorno valido usa la stessa forma di /today", async () => {
  const giorno = { ...LETTURE_OGGI, data: "2026-03-15" };
  const site = fakeSite(
    siteRoutes({ "/api/v1/letture/2026/03-15.json": () => ({ body: giorno }) }),
  );
  const r = await get("/api/day/2026-03-15", env({ SITE: site.fetcher }));
  assert.equal(r.status, 200);
  assert.equal(r.body.data, "2026-03-15");
  assert.ok(Array.isArray(r.body.letture));
});

test("/api/month: mese fuori 1–12 o anno fuori calendario", async () => {
  const e = env();
  assert.equal((await get("/api/month/2026/13", e)).status, 400);
  assert.equal((await get("/api/month/2031/1", e)).status, 404);
});

test("/api/books: 73 libri, 46 dell'Antico Testamento", async () => {
  const site = fakeSite(siteRoutes());
  const r = await get("/api/books", env({ SITE: site.fetcher }));
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 73);
  assert.equal(r.body.filter((b: any) => b.testamento === "AT").length, 46);
  assert.equal(r.body.filter((b: any) => b.testamento === "NT").length, 27);
});

test("/api/chapter: sigla non valida 400", async () => {
  const r = await get("/api/chapter/GV!!/3", env());
  assert.equal(r.status, 400);
});

test("/api/passage: riferimento troppo corto 422 (validazione dei parametri)", async () => {
  const r = await get("/api/passage?r=ab", env());
  assert.equal(r.status, 422);
});

test("/api/search: query troppo corta 422 con dettaglio", async () => {
  const r = await get("/api/search?q=a", env());
  assert.equal(r.status, 422);
  assert.ok(Array.isArray(r.body.detail));
});

test("/api/plans: tre piani con riepilogo", async () => {
  const r = await get("/api/plans", env());
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.map((p: any) => p.id).sort(), ["pace-7", "parabole-14", "salmi-21"]);
});

test("/api/plans/:id: dettaglio con link alle letture; id sconosciuto 404", async () => {
  const ok = await get("/api/plans/pace-7", env());
  assert.equal(ok.status, 200);
  assert.ok(ok.body.link_letture);
  const ko = await get("/api/plans/zzz", env());
  assert.equal(ko.status, 404);
  assert.equal(ko.body.detail, "Piano non trovato");
});

test("/api/metrics/event: tipo non valido 422, target con maiuscole 422", async () => {
  const e = env();
  const post = (body: unknown) =>
    app.request("/api/metrics/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }, e as never);
  assert.equal((await post({ type: "tracking" })).status, 422);
  assert.equal((await post({ type: "share", target: "Con Maiuscole" })).status, 422);
});

test("/api/metrics: un evento valido viene contato nel riepilogo", async () => {
  const e = env();
  const post = await app.request("/api/metrics/event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "share", target: "reader" }),
  }, e as never);
  assert.equal(post.status, 200);
  assert.deepEqual(await post.json(), { ok: true });
  await app.request("/api/metrics/event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "share" }),
  }, e as never);
  const r = await get("/api/metrics/summary?days=30", e);
  assert.equal(r.status, 200);
  assert.equal(r.body.totali.share, 2);
});

test("/api/metrics/summary: giorni fuori da 1–365 rifiutati", async () => {
  assert.equal((await get("/api/metrics/summary?days=0", env())).status, 422);
  assert.equal((await get("/api/metrics/summary?days=366", env())).status, 422);
});
