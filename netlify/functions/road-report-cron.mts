// Scheduled function: twice a day, start a refresh of the road report.
// Bolivia is UTC-4 all year (no daylight saving):
//   10:00 UTC = 6:00 AM in La Paz, 22:00 UTC = 6:00 PM in La Paz.

import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

export default async () => {
  const store = getStore({ name: "road-report", consistency: "strong" });
  const token = crypto.randomUUID();
  await store.setJSON("trigger-token", { token, at: Date.now() });

  const base = Netlify.env.get("URL") || "https://intobolivia.com";
  const res = await fetch(`${base}/api/road-report/refresh?token=${token}`, { method: "POST" });
  console.log("Refresh triggered:", res.status);
};

export const config: Config = {
  schedule: "0 10,22 * * *",
};
