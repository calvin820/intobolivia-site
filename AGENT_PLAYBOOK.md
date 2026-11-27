# Journal agent playbook

The scheduled tasks that write the Into Bolivia Journal follow these rules. Every post auto-publishes: pushing to `main` deploys intobolivia.com.

## Setup each run

1. Clone the repo: `git clone --depth 5 https://github.com/calvin820/intobolivia-site` (attach it with push access first if needed).
2. `pip install --break-system-packages markdown`
3. Read `posts/_queue.md` and skim 2–3 existing posts in `posts/` to match the voice.

## Voice

First person, as Calvin Korponai: Bolivian-American, grew up in Cochabamba, Santa Cruz and La Paz, son of an archaeologist and translator, author of *Why Not Bolivia?*. Warm, curious, honest and a little wry. Plain English, short paragraphs, `##` and `###` headings. It's never sales-y.

**Never invent personal stories, quotes, family details or experiences.** Use only what's in the book chapters or in Calvin's notes. If you have no personal material for a point, write it without a personal angle.

## Calvin's notes (voice memos, photos, thoughts)

Before writing, search Gmail (if connected) for messages from the last 8 days whose subject starts with `Journal note`. Use their text, transcripts or ideas in the post, quoting Calvin's own words only where he wrote them. If an email has image attachments, save them to `site/img/` with a descriptive filename and use them with alt text. No notes? Publish anyway.

## Monday: This Week in Bolivia

- **File:** `posts/this-week-in-bolivia-YYYY-MM-DD.md`, using that Monday's date. **Slug:** `this-week-in-bolivia-YYYY-MM-DD`.
- **Title:** "This Week in Bolivia: <the 2–4 biggest stories>". It must be under 70 characters.
- **Research:** search the news from the past 7 days, in Spanish and English. Cover politics and protests, the economy (fuel, dollars, prices), roads and blockades, travel and tourism, culture and festivals, archaeology and science, nature, sports, and good news. Look at several outlets (El Deber, Página Siete, Opinión, Los Tiempos, La Razón, Correo del Sur, Unitel, Red Uno, Reuters, AP). Open the articles you rely on, not just the search snippets.
- **Shape:** 900–1,400 words.
  1. One-paragraph opening on the mood of the week.
  2. 4–7 short sections, each with what happened, why it matters, and **what it means for travelers** where relevant.
  3. "Good news" and "Worth knowing if you're traveling" sections.
- **Sources:** every factual claim is linked inline to an article you opened. Paraphrase. Quote at most one short line per source.
- **Balance:** politically neutral. Describe what each side says and offer no opinion on parties or candidates. Report both the hard news and the hopeful.
- **Links:** to the road report, `road-report.html`, and to 1–2 relevant Journal posts.
- **Front matter:** `kicker: This Week in Bolivia`.

## Thursday: evergreen post

- Take the highest-priority unchecked topic in `posts/_queue.md`.
- Use the book chapters from the claude.ai Project "WHY NOT BOLIVIA" when the Projects tool is available (`project_search` / `project_read`). Otherwise use careful web research and keep personal angles out.
- **Length:** 1,200–2,000 words, aimed at the search question in the queue. The title should answer or ask that question.
- Verify every outside fact against a source you opened, and link it.
- **Ending:** say which chapter of *Why Not Bolivia?* the post draws on, linking to `buy.html`. Add `author-expeditions.html` where it fits.
- Check the topic off in `posts/_queue.md` with the date and slug.

## Publish

1. Run `python3 scripts/build_journal.py`.
2. Open the generated `site/<slug>.html` and confirm it rendered: title, headings and links.
3. Commit `posts/` and `site/` together with a clear message, then push to `main`.
4. About 90 seconds later, check `https://intobolivia.com/<slug>` loads (via the Netlify tools or a browser if available).
5. Finish with a two-line summary: the title and URL.

## Never

- Publish more than one post per run.
- Rewrite or delete existing posts. The only exception is fixing a factual error you found in this run.
- Touch the road report code or any page other than the new post, `journal.html` and `sitemap.xml`.
- Put book chapter text into this public repo beyond what appears in a published post.
