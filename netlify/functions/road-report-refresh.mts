// Background function: gathers the news, asks Claude for route statuses, saves the report.
// Only runs when called by the scheduled function with a fresh one-time token,
// so visitors can't trigger (and pay for) extra AI calls.

import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import Anthropic from "@anthropic-ai/sdk";
import { gatherNews, buildPrompt, parseModelJson, validateReport, type Report } from "../lib/report.mts";

const MODEL = Netlify.env.get("ROAD_REPORT_MODEL") || "claude-sonnet-5-5";

export default async (req: Request) => {
  const store = getStore({ name: "road-report", consistency: "strong" });

  // Check the one-time token the scheduler left in the store.
  const token = new URL(req.url).searchParams.get("token") || "";
  const saved = (await store.get("trigger-token", { type: "json" })) as { token: string; at: number } | null;
  if (!saved || !token || saved.token !== token || Date.now() - saved.at > 5 * 60 * 1000) {
    console.log("Refresh refused: missing or expired token");
    return;
  }
  await store.delete("trigger-token");

  const now = new Date();
  try {
    const news = await gatherNews(fetch, now);
    console.log(`Gathered ${news.length} headlines`);

    const anthropic = new Anthropic();
    const msg = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 3000,
      messages: [{ role: "user", content: buildPrompt(news, now) }],
    });
    const text = msg.content.map((b: any) => (b.type === "text" ? b.text : "")).join("");
    const report = validateReport(parseModelJson(text), news, now);

    await store.setJSON("latest", report);
    await store.setJSON(`history/${now.toISOString().slice(0, 10)}`, report);
    console.log("Road report saved", report.routes.map((r) => `${r.id}=${r.status}`).join(", "));
  } catch (err) {
    // Keep yesterday's report up, but flag it so the page shows a warning.
    console.error("Road report refresh failed:", err);
    const prev = (await store.get("latest", { type: "json" })) as Report | null;
    if (prev) await store.setJSON("latest", { ...prev, stale: true, error: "Last update failed" });
  }
};

export const config: Config = {
  background: true,
  path: "/api/road-report/refresh",
};
