// Core logic for the Into Bolivia road report.
// 1. Pull recent Spanish-language news about blockades on each traveler route.
// 2. Ask Claude to turn the headlines into a cautious status per route.
// 3. Validate the answer and save it to Netlify Blobs.

import { XMLParser } from "fast-xml-parser";

export type Status = "blocked" | "disruptions" | "none_reported";

export interface Route {
  id: string;
  name: string; // shown to travelers (English)
  queries: string[]; // Spanish news searches
}

export interface NewsItem {
  title: string;
  link: string;
  source: string;
  published: string; // ISO date
  routeId: string;
}

export interface RouteStatus {
  id: string;
  name: string;
  status: Status;
  summary: string;
  sources: { title: string; link: string; source: string; published: string }[];
}

export interface Report {
  checkedAt: string;
  overall: string;
  routes: RouteStatus[];
  note?: string;
  stale?: boolean;
  error?: string;
}

export const ROUTES: Route[] = [
  {
    id: "la-paz-copacabana",
    name: "La Paz – Copacabana (Lake Titicaca)",
    queries: ["bloqueo carretera La Paz Copacabana", "bloqueo Tiquina", "bloqueo Achacachi carretera"],
  },
  {
    id: "la-paz-tiwanaku",
    name: "La Paz – Tiwanaku – Desaguadero (Peru border)",
    queries: ["bloqueo carretera Desaguadero", "bloqueo Tiwanaku carretera", "bloqueo Guaqui"],
  },
  {
    id: "peru-border-kasani",
    name: "Copacabana – Kasani (Peru border)",
    queries: ["frontera Kasani bloqueo", "frontera Bolivia Perú cerrada Kasani Desaguadero"],
  },
  {
    id: "el-alto-airport",
    name: "El Alto airport access",
    queries: ["bloqueo El Alto aeropuerto", "bloqueo autopista La Paz El Alto"],
  },
  {
    id: "la-paz-oruro-uyuni",
    name: "La Paz – Oruro – Uyuni (salt flats)",
    queries: ["bloqueo carretera La Paz Oruro", "bloqueo Uyuni carretera", "bloqueo Oruro Potosí carretera"],
  },
  {
    id: "cochabamba",
    name: "Cochabamba routes (to Oruro and Santa Cruz)",
    queries: ["bloqueo carretera Cochabamba Oruro", "bloqueo Cochabamba Santa Cruz carretera", "bloqueo Chapare"],
  },
  {
    id: "yungas-coroico",
    name: "La Paz – Coroico (Yungas / Death Road area)",
    queries: ["bloqueo Yungas carretera", "bloqueo Coroico"],
  },
  {
    id: "sucre-potosi",
    name: "Sucre – Potosí",
    queries: ["bloqueo carretera Sucre Potosí"],
  },
];

// General national searches catch nationwide strikes that name no single road.
export const NATIONAL_QUERIES = ["bloqueo de carreteras Bolivia hoy", "ABC transitabilidad bloqueos", "paro bloqueo nacional Bolivia"];

const MAX_AGE_HOURS = 72;

export function newsUrl(query: string): string {
  const q = encodeURIComponent(`${query} when:3d`);
  return `https://news.google.com/rss/search?q=${q}&hl=es-419&gl=BO&ceid=BO:es-419`;
}

export function parseRss(xml: string, routeId: string, now = new Date()): NewsItem[] {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "" });
  const doc = parser.parse(xml);
  let items = doc?.rss?.channel?.item ?? [];
  if (!Array.isArray(items)) items = [items];
  const out: NewsItem[] = [];
  for (const it of items) {
    const title = String(it.title ?? "").trim();
    const link = String(it.link ?? "").trim();
    const source = typeof it.source === "object" ? String(it.source["#text"] ?? "") : String(it.source ?? "");
    const pub = new Date(String(it.pubDate ?? ""));
    if (!title || !link || isNaN(pub.getTime())) continue;
    const ageHours = (now.getTime() - pub.getTime()) / 36e5;
    if (ageHours > MAX_AGE_HOURS || ageHours < -2) continue;
    out.push({ title, link, source, published: pub.toISOString(), routeId });
  }
  return out;
}

export async function gatherNews(fetchFn: typeof fetch = fetch, now = new Date()): Promise<NewsItem[]> {
  const jobs: { routeId: string; query: string }[] = [];
  for (const r of ROUTES) for (const q of r.queries) jobs.push({ routeId: r.id, query: q });
  for (const q of NATIONAL_QUERIES) jobs.push({ routeId: "national", query: q });

  const results = await Promise.allSettled(
    jobs.map(async (j) => {
      const res = await fetchFn(newsUrl(j.query), { headers: { "User-Agent": "IntoBoliviaRoadReport/1.0" } });
      if (!res.ok) throw new Error(`${res.status} for ${j.query}`);
      return parseRss(await res.text(), j.routeId, now);
    }),
  );

  // De-duplicate by link, keep newest first, cap the list so the prompt stays small.
  const seen = new Set<string>();
  const all: NewsItem[] = [];
  for (const r of results) if (r.status === "fulfilled") for (const it of r.value) {
    if (seen.has(it.link)) continue;
    seen.add(it.link);
    all.push(it);
  }
  all.sort((a, b) => b.published.localeCompare(a.published));
  return all.slice(0, 120);
}

export function buildPrompt(news: NewsItem[], now = new Date()): string {
  const routeList = ROUTES.map((r) => `- ${r.id}: ${r.name}`).join("\n");
  const items = news
    .map((n, i) => `[${i}] (${n.published}) [found under: ${n.routeId}] ${n.source ? n.source + ": " : ""}${n.title}`)
    .join("\n");
  return `You maintain a public road report for international travelers in Bolivia. Current time: ${now.toISOString()}.

Below are recent Spanish-language news headlines (last ${MAX_AGE_HOURS} hours). Decide a status for EACH route using ONLY these headlines.

Routes:
${routeList}

Status rules:
- "blocked": a headline from the last ~36 hours reports an active blockade, closure or suspended bus departures on that route.
- "disruptions": blockades are announced or threatened for that route, a blockade was reported but may have lifted, a nationwide strike/blockade is reported without naming the route, or reports conflict.
- "none_reported": no headline points to a problem on that route. This does NOT mean the road is safe or open.
- Older reports, announcements of lifted blockades, and headlines about other countries lower the status.
- "found under" only shows which search found a headline; judge by what the headline actually says.
- Never invent places, dates or facts. Never say a road is "safe" or "open".

Write each summary in plain English for a tourist, 1-2 short sentences, mentioning the date of the report when relevant. For "none_reported", write "No blockades reported in the news in the last 3 days." unless there is something useful to add.

Also write "overall": 1-2 sentences on the national picture.

Headlines:
${items || "(no relevant headlines found)"}

Respond with ONLY a JSON object, no other text:
{"overall": string, "routes": [{"id": string, "status": "blocked"|"disruptions"|"none_reported", "summary": string, "sources": [headline numbers]}]}`;
}

export function parseModelJson(text: string): any {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("No JSON object in model output");
  return JSON.parse(text.slice(start, end + 1));
}

const VALID: Status[] = ["blocked", "disruptions", "none_reported"];

export function validateReport(raw: any, news: NewsItem[], now = new Date()): Report {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.routes)) throw new Error("Model output missing routes");
  const byId = new Map<string, any>();
  for (const r of raw.routes) if (r && typeof r.id === "string") byId.set(r.id, r);

  const routes: RouteStatus[] = ROUTES.map((route) => {
    const r = byId.get(route.id);
    if (!r) {
      // Missing from model output: fall back to the cautious middle status.
      return { id: route.id, name: route.name, status: "disruptions", summary: "We couldn't confirm this route today. Check locally before you travel.", sources: [] };
    }
    const status: Status = VALID.includes(r.status) ? r.status : "disruptions";
    const idx: number[] = Array.isArray(r.sources) ? r.sources.filter((n: any) => Number.isInteger(n) && n >= 0 && n < news.length) : [];
    const sources = [...new Set(idx)].slice(0, 4).map((n) => {
      const it = news[n];
      return { title: it.title, link: it.link, source: it.source, published: it.published };
    });
    // A "blocked" claim must cite at least one headline.
    const finalStatus: Status = status === "blocked" && sources.length === 0 ? "disruptions" : status;
    const summary = String(r.summary ?? "").replace(/\s+/g, " ").trim().slice(0, 400) || "No details available.";
    return { id: route.id, name: route.name, status: finalStatus, summary, sources };
  });

  return {
    checkedAt: now.toISOString(),
    overall: String(raw.overall ?? "").replace(/\s+/g, " ").trim().slice(0, 500),
    routes,
  };
}
