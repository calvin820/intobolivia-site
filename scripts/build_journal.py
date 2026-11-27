#!/usr/bin/env python3
"""Build the Into Bolivia Journal.

Reads posts/*.md (front matter + markdown) and writes:
  site/<slug>.html   one page per post, using the site's own header and footer
  site/journal.html  the Journal index, newest first
and adds every post to site/sitemap.xml.

The header and footer are copied from site/visit.html at build time, so
posts always match the rest of the site.

Usage: python3 scripts/build_journal.py
"""
import html
import json
import re
from datetime import date
from pathlib import Path

import markdown

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
POSTS = ROOT / "posts"
BASE = "https://intobolivia.com"


def parse_post(path: Path) -> dict:
    text = path.read_text(encoding="utf-8")
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", text, re.S)
    if not m:
        raise ValueError(f"{path.name}: missing front matter")
    meta = {}
    for line in m.group(1).splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            v = v.strip()
            if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
                v = v[1:-1]
            meta[k.strip()] = v
    for req in ("title", "slug", "date", "description"):
        if not meta.get(req):
            raise ValueError(f"{path.name}: missing '{req}'")
    if meta.get("draft", "").lower() == "true":
        meta["draft"] = True
    meta["body_md"] = m.group(2).strip()
    return meta


def site_chrome():
    """Grab the site's header and footer from visit.html."""
    src = (SITE / "visit.html").read_text(encoding="utf-8")
    header = re.search(r'<header class="masthead">.*?</header>', src, re.S).group(0)
    footer = re.search(r"<footer>.*?</footer>", src, re.S).group(0)
    # Clear the "Visit" active state and mark Journal instead.
    header = header.replace(' class="active" aria-current="page"', "")
    header = header.replace('<a href="journal.html">', '<a href="journal.html" class="active" aria-current="page">')
    return header, footer


POST_CSS = """
<style>
  .journal-wrap { max-width: 720px; margin: 0 auto; padding: 56px 22px 40px; }
  .journal-wrap .kicker { font: 600 12px/1 var(--sans); letter-spacing: .16em; text-transform: uppercase; color: var(--terra); }
  .journal-wrap h1 { font: 600 clamp(34px, 5.6vw, 54px)/1.06 var(--serif); color: var(--ink); margin: 14px 0 14px; }
  .journal-wrap .byline { font: 14px var(--sans); color: var(--muted); margin-bottom: 34px; }
  .post-body { font: 18px/1.75 var(--sans); color: var(--body); }
  .post-body h2 { font: 600 32px/1.15 var(--serif); color: var(--ink); margin: 48px 0 12px; }
  .post-body h3 { font: 600 24px/1.2 var(--serif); color: var(--ink); margin: 34px 0 8px; }
  .post-body p { margin: 0 0 18px; }
  .post-body ol, .post-body ul { margin: 0 0 20px; padding-left: 22px; }
  .post-body li { margin: 6px 0; }
  .post-body a { color: var(--terra); }
  .post-body em { color: var(--ink); }
  .post-cta { margin-top: 44px; padding: 24px; border: 1px solid var(--rule); border-radius: 14px; background: var(--paper-2); display: flex; gap: 20px; align-items: center; }
  .post-cta img { width: 92px; border-radius: 4px; box-shadow: 0 6px 18px rgba(0,0,0,.15); }
  .post-cta h3 { font: 600 24px var(--serif); margin: 0 0 6px; color: var(--ink); }
  .post-cta p { margin: 0 0 12px; font: 15px/1.6 var(--sans); color: var(--muted); }
  .journal-list { list-style: none; padding: 0; margin: 0; }
  .journal-list li { border-top: 1px solid var(--rule); padding: 26px 0; }
  .journal-list a.t { font: 600 28px/1.2 var(--serif); color: var(--ink); text-decoration: none; }
  .journal-list a.t:hover { color: var(--terra); }
  .journal-list p { margin: 8px 0 0; color: var(--muted); font: 16px/1.6 var(--sans); }
  .journal-list .d { font: 13px var(--sans); color: var(--faint); margin-top: 8px; }
  @media (max-width: 560px) { .post-cta { flex-direction: column; align-items: flex-start; } }
</style>
"""


def head(title, description, url, keywords="", image="og-image.jpg", og_type="article", extra=""):
    t = html.escape(title)
    d = html.escape(description)
    return f"""<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="color-scheme" content="light only">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>{t} | Into Bolivia</title>
<meta name="description" content="{d}">
{f'<meta name="keywords" content="{html.escape(keywords)}">' if keywords else ''}
<link rel="canonical" href="{url}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="author" content="Calvin Korponai">
<meta name="theme-color" content="#F5EFE3">
<link rel="icon" href="favicon.ico" sizes="any">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta property="og:type" content="{og_type}">
<meta property="og:site_name" content="Into Bolivia">
<meta property="og:title" content="{t}">
<meta property="og:description" content="{d}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{BASE}/{image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{t}">
<meta name="twitter:description" content="{d}">
<meta name="twitter:image" content="{BASE}/{image}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&family=Mulish:wght@400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="styles.css">
{POST_CSS}
{extra}
</head>
"""


def nice_date(iso):
    y, m, d = (int(x) for x in iso.split("-"))
    return date(y, m, d).strftime("%B %-d, %Y")


BOOK_CTA = """
<aside class="post-cta">
  <img src="book-cover.jpg" alt="Why Not Bolivia? book cover" width="92">
  <div>
    <h3>Why Not Bolivia?</h3>
    <p>From Machu Picchu into Bolivia, in search of the Garden of Eden. Part travel guide, part family story, part argument for a country the world overlooks.</p>
    <a class="btn" href="buy.html">Get the book</a>
  </div>
</aside>
"""


def build_post(p, header, footer):
    url = f"{BASE}/{p['slug']}.html"
    body = markdown.markdown(p["body_md"], extensions=["extra", "sane_lists"])
    schema = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "headline": p["title"],
        "description": p["description"],
        "datePublished": p["date"],
        "dateModified": p.get("updated", p["date"]),
        "author": {"@type": "Person", "name": "Calvin Korponai", "url": f"{BASE}/"},
        "publisher": {"@type": "Organization", "name": "Into Bolivia", "url": f"{BASE}/"},
        "image": f"{BASE}/{p.get('image', 'og-image.jpg')}",
        "mainEntityOfPage": url,
    }
    extra = f'<script type="application/ld+json">{json.dumps(schema)}</script>'
    out = head(p["title"], p["description"], url, p.get("keywords", ""), p.get("image", "og-image.jpg"), "article", extra)
    out += f"""<body class="p-journal">
{header}
<main>
<article class="journal-wrap">
  <span class="kicker">{html.escape(p.get('kicker', 'Journal'))}</span>
  <h1>{html.escape(p['title'])}</h1>
  <div class="byline">By Calvin Korponai &middot; {nice_date(p['date'])} &middot; <a href="journal.html">Journal</a></div>
  <div class="post-body">
{body}
  </div>
  {BOOK_CTA}
</article>
</main>
{footer}
</body>
</html>
"""
    (SITE / f"{p['slug']}.html").write_text(out, encoding="utf-8")


def build_index(posts, header, footer):
    url = f"{BASE}/journal.html"
    items = "\n".join(
        f"""  <li><a class="t" href="{p['slug']}.html">{html.escape(p['title'])}</a>
    <p>{html.escape(p['description'])}</p>
    <div class="d">{nice_date(p['date'])}</div></li>"""
        for p in posts
    )
    out = head("Journal: Notes on Bolivia", "Stories, history and travel notes on Bolivia from Calvin Korponai, author of Why Not Bolivia?", url, og_type="website")
    out += f"""<body class="p-journal">
{header}
<main>
<section class="journal-wrap">
  <span class="kicker">Journal</span>
  <h1>Notes on Bolivia</h1>
  <div class="byline">History, mysteries and practical travel notes from the author of <a href="buy.html">Why Not Bolivia?</a> Planning a road trip? Check the <a href="road-report.html">road &amp; blockade report</a>.</div>
  <ul class="journal-list">
{items}
  </ul>
</section>
</main>
{footer}
</body>
</html>
"""
    (SITE / "journal.html").write_text(out, encoding="utf-8")


def update_sitemap(posts):
    path = SITE / "sitemap.xml"
    s = path.read_text(encoding="utf-8")
    entries = [(f"{BASE}/journal.html", posts[0]["date"] if posts else date.today().isoformat(), "weekly", "0.8")]
    entries += [(f"{BASE}/{p['slug']}.html", p.get("updated", p["date"]), "monthly", "0.7") for p in posts]
    for loc, lastmod, freq, prio in entries:
        block = f"  <url>\n    <loc>{loc}</loc>\n    <lastmod>{lastmod}</lastmod>\n    <changefreq>{freq}</changefreq>\n    <priority>{prio}</priority>\n  </url>\n"
        pattern = re.compile(r"  <url>\n    <loc>" + re.escape(loc) + r"</loc>.*?</url>\n", re.S)
        s = pattern.sub(block, s) if pattern.search(s) else s.replace("</urlset>", block + "</urlset>")
    path.write_text(s, encoding="utf-8")


def main():
    posts = [parse_post(f) for f in sorted(POSTS.glob("*.md")) if not f.name.startswith("_")]
    posts = [p for p in posts if not p.get("draft")]
    posts.sort(key=lambda p: p["date"], reverse=True)
    header, footer = site_chrome()
    for p in posts:
        build_post(p, header, footer)
    build_index(posts, header, footer)
    update_sitemap(posts)
    print(f"Built {len(posts)} post(s) + journal.html")


if __name__ == "__main__":
    main()
