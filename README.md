# intobolivia.com

The Into Bolivia website, deployed by Netlify from this repo. Anything pushed to `main` goes live.

- `site/` holds the public site files (HTML, CSS, images).
- `netlify/` holds the server code for the road and blockade report.

## Road and blockade report (`/road-report`)

Twice a day (6 AM and 6 PM La Paz time) an agent reads Bolivian news about blockades on 8 traveler routes. Claude turns the headlines into a plain-English status for each route, and the page updates on its own.

- `site/road-report.html` is the public page.
- `netlify/functions/road-report-cron.mts` is the schedule, at 10:00 and 22:00 UTC (Bolivia is UTC-4 all year).
- `netlify/functions/road-report-refresh.mts` does the work: news, then Claude, then a saved report. Only the schedule can trigger it.
- `netlify/functions/road-report.mts` serves the latest report at `/api/road-report`.
- `netlify/lib/report.mts` holds the routes, news searches and status rules.

Safety rules built in:
- It never says a road is "safe" or "open."
- A "Blocked" status must cite a news headline, or it gets downgraded.
- If an update fails, the previous report stays up with a warning.

### Setup notes

- **AI access:** Netlify's AI Gateway provides Claude automatically on credit-based plans. If no report appears, add an `ANTHROPIC_API_KEY` environment variable (Functions scope) and redeploy.
- **Email signup:** turn on form detection in Netlify (Project configuration → Forms).
- **Model:** override it with the `ROAD_REPORT_MODEL` environment variable.
- **Tests:** `npm install && npm test`

## Journal (`/journal.html`)

Each post is a markdown file in `posts/` with front matter: `title`, `slug`, `date`, `description`, plus optional `keywords`, `kicker`, `image` and `draft: true`. Run `python3 scripts/build_journal.py` (needs `pip install markdown`) to regenerate the post pages, `journal.html` and the sitemap entries, then commit `posts/` and `site/` together. The header and footer come from `site/visit.html`, so posts always match the site.
