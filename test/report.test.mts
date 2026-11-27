import assert from "node:assert/strict";
import { parseRss, gatherNews, buildPrompt, parseModelJson, validateReport, ROUTES } from "../netlify/lib/report.mts";

const now = new Date("2026-11-27T10:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 36e5).toUTCString();

const rss = (items: { t: string; l: string; s: string; h: number }[]) => `<?xml version="1.0"?>
<rss><channel>${items.map((i) => `<item><title>${i.t}</title><link>${i.l}</link><pubDate>${hoursAgo(i.h)}</pubDate><source url="https://x">${i.s}</source></item>`).join("")}</channel></rss>`;

// 1. RSS parsing drops old items and reads the source name
const parsed = parseRss(rss([
  { t: "Bloquean carretera a Copacabana", l: "https://a/1", s: "El Deber", h: 5 },
  { t: "Bloqueo antiguo", l: "https://a/2", s: "Opinión", h: 100 },
]), "la-paz-copacabana", now);
assert.equal(parsed.length, 1);
assert.equal(parsed[0].source, "El Deber");

// Single-item RSS (parser returns an object, not an array)
assert.equal(parseRss(rss([{ t: "Uno", l: "https://a/3", s: "X", h: 1 }]), "x", now).length, 1);

// 2. gatherNews de-duplicates across queries and survives failed fetches
let calls = 0;
const fakeFetch = (async (url: string) => {
  calls++;
  if (calls % 5 === 0) return new Response("err", { status: 503 });
  return new Response(rss([
    { t: "Bloquean carretera a Copacabana", l: "https://a/1", s: "El Deber", h: 5 },
    { t: `Nota ${calls}`, l: `https://b/${calls}`, s: "Página Siete", h: 2 },
  ]));
}) as unknown as typeof fetch;
const news = await gatherNews(fakeFetch, now);
assert.equal(news.filter((n) => n.link === "https://a/1").length, 1, "duplicate removed");
assert.ok(news.length > 5);

// 3. Prompt lists every route
const prompt = buildPrompt(news, now);
for (const r of ROUTES) assert.ok(prompt.includes(r.id));

// 4. Model JSON parsing tolerates code fences
const raw = parseModelJson("```json\n" + JSON.stringify({
  overall: "Localized blockades near Lake Titicaca.",
  routes: [
    { id: "la-paz-copacabana", status: "blocked", summary: "Blockade reported near Achacachi on Nov 27.", sources: [0, 0, 999] },
    { id: "cochabamba", status: "blocked", summary: "Claimed blocked but no sources.", sources: [] },
    { id: "la-paz-oruro-uyuni", status: "weird", summary: "x", sources: [] },
    { id: "el-alto-airport", status: "none_reported", summary: "No blockades reported in the news in the last 3 days.", sources: [] },
  ],
}) + "\n```");

const report = validateReport(raw, news, now);
assert.equal(report.routes.length, ROUTES.length, "every route present");
const byId = Object.fromEntries(report.routes.map((r) => [r.id, r]));
assert.equal(byId["la-paz-copacabana"].status, "blocked");
assert.equal(byId["la-paz-copacabana"].sources.length, 1, "dedupe + drop invalid index");
assert.equal(byId["cochabamba"].status, "disruptions", "blocked without a source is downgraded");
assert.equal(byId["la-paz-oruro-uyuni"].status, "disruptions", "invalid status falls back");
assert.equal(byId["yungas-coroico"].status, "disruptions", "missing route falls back");
assert.equal(byId["el-alto-airport"].status, "none_reported");

// 5. Garbage output throws (so the old report is kept)
assert.throws(() => parseModelJson("sorry, I can't"));
assert.throws(() => validateReport({ nope: 1 }, news, now));

console.log("All road-report tests passed.", { headlines: news.length });
