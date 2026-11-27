// Public read endpoint: GET /api/road-report returns the latest saved report.

import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

export default async (req: Request) => {
  const store = getStore({ name: "road-report", consistency: "strong" });
  const report = await store.get("latest", { type: "json" });
  if (!report) {
    // First run after deploy: start one refresh so the page doesn't wait for the schedule.
    // Only fires if no refresh was started in the last 10 minutes.
    const saved = (await store.get("trigger-token", { type: "json" })) as { at: number } | null;
    if (!saved || Date.now() - saved.at > 10 * 60 * 1000) {
      const token = crypto.randomUUID();
      await store.setJSON("trigger-token", { token, at: Date.now() });
      const base = new URL(req.url).origin;
      await fetch(`${base}/api/road-report/refresh?token=${token}`, { method: "POST" }).catch(() => {});
    }
    return Response.json({ pending: true }, { headers: { "Cache-Control": "public, max-age=60" } });
  }
  return Response.json(report, { headers: { "Cache-Control": "public, max-age=300" } });
};

export const config: Config = {
  path: "/api/road-report",
  method: "GET",
};
