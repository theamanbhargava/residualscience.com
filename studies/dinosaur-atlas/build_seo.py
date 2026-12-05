#!/usr/bin/env python3
"""
Generates SEO-optimized static HTML landing pages for all 125 dinosaurs and all 97 cities,
plus root sitemap.xml, so Googlebot and social link previews can index every single
species and city with full JSON-LD structured data (FAQPage, Article, BreadcrumbList).
"""

import html
import json
import math
import os
import re
from pathlib import Path

ATLAS_DIR = Path(__file__).resolve().parent
ROOT_DIR = ATLAS_DIR.parent.parent
DATA_DIR = ATLAS_DIR / "data"
SITE_URL = "https://residualscience.com"
ATLAS_URL = f"{SITE_URL}/studies/dinosaur-atlas"
OG_IMAGE_URL = f"{ATLAS_URL}/art/og-card.jpg"


def slugify(text):
    s = text.lower().strip()
    s = re.sub(r"[āáàâä]", "a", s)
    s = re.sub(r"[ēéèêë]", "e", s)
    s = re.sub(r"[īíìîï]", "i", s)
    s = re.sub(r"[ōóòôö]", "o", s)
    s = re.sub(r"[ūúùûü]", "u", s)
    s = s.replace("ñ", "n").replace("ç", "c").replace("ġ", "g").replace("ț", "t").replace("â", "a")
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def haversine_km(lat1, lng1, lat2, lng2):
    R = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(min(1.0, math.sqrt(a)))


def fmt_weight(kg):
    if kg >= 1000:
        return f"{kg / 1000:.0f} tonnes" if kg >= 10000 else f"{kg / 1000:.1f} tonnes"
    return f"{kg:.1f} kg" if kg < 10 else f"{round(kg)} kg"


def esc(s):
    return html.escape(str(s), quote=True)


def build_dino_page(d, all_dinos, has_art):
    page_url = f"{ATLAS_URL}/dinosaurs/{d['id']}/"
    art_rel = f"../../art/{d['silhouette']}.webp"
    art_abs = f"{ATLAS_URL}/art/{d['silhouette']}.webp" if has_art else OG_IMAGE_URL

    # Find 6 nearest neighboring dinosaurs geographically
    neighbors = []
    for other in all_dinos:
        if other["id"] == d["id"]:
            continue
        dist = haversine_km(d["lat"], d["lng"], other["lat"], other["lng"])
        neighbors.append((dist, other))
    neighbors.sort(key=lambda x: x[0])
    top_neighbors = neighbors[:6]

    title = f"{d['name']}: Where It Lived, Bite Force ({d['biteForceN']:,} N) & Would It Kill You Today? | DINO ATLAS"
    desc = (
        f"Explore {d['name']} ('{d['nickname']}'): lived {d['maStart']}–{d['maEnd']} Ma in {d['region']} ({d['country']}). "
        f"Bite force: {d['biteForceN']:,} N ({d['biteRangeN']}). Length: {d['lengthM']} m, mass: {fmt_weight(d['weightKg'])}, "
        f"top speed: {d['speedKmh']} km/h. Would it kill you today? {d['verdict']} ({d['survivalOddsPct']}% survival odds)."
    )

    faq_ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Residual Science", "item": f"{SITE_URL}/"},
                    {"@type": "ListItem", "position": 2, "name": "DINO ATLAS", "item": f"{ATLAS_URL}/"},
                    {"@type": "ListItem", "position": 3, "name": d["name"], "item": page_url},
                ],
            },
            {
                "@type": "Article",
                "headline": f"{d['name']} — {d['nickname']}",
                "description": desc,
                "image": art_abs,
                "url": page_url,
                "datePublished": "2026-12-06",
                "dateModified": "2026-12-06",
                "author": {"@type": "Organization", "name": "Residual Science"},
                "publisher": {"@type": "Organization", "name": "Residual Science", "url": SITE_URL},
            },
            {
                "@type": "FAQPage",
                "mainEntity": [
                    {
                        "@type": "Question",
                        "name": f"Where did {d['name']} live?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": f"{d['name']} lived during the {d['period']} ({d['maStart']}–{d['maEnd']} million years ago) in what is now {d['region']} ({d['country']}). Fossils are known from the {', '.join(d['formations'])}. {d['paleoenvironment']}",
                        },
                    },
                    {
                        "@type": "Question",
                        "name": f"What was {d['name']}'s bite force?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": f"{d['name']} had an estimated bite force of roughly {d['biteForceN']:,} Newtons (range {d['biteRangeN']}, about {d['biteForceLbf']:,} lbf — {d['biteForceN'] / 700:.1f}x a human bite). {d['biteComparison']}.",
                        },
                    },
                    {
                        "@type": "Question",
                        "name": f"Would {d['name']} have killed a human today?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": f"Verdict: {d['verdict']} (Danger score {d['dangerScore']}/100, estimated {d['survivalOddsPct']}% 5-minute unarmed human survival odds). {d['modernEncounter']} Survival tip: {d['howToSurvive']}",
                        },
                    },
                    {
                        "@type": "Question",
                        "name": f"How big and fast was {d['name']}?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": f"{d['name']} measured about {d['lengthM']} meters ({d['lengthFt']} ft) long, stood {d['heightM']} meters tall, weighed approximately {fmt_weight(d['weightKg'])}, and had an estimated top speed of {d['speedKmh']} km/h ({d['speedMph']} mph).",
                        },
                    },
                ],
            },
        ],
    }

    art_html = (
        f'<img src="{art_rel}" alt="Illustrated field guide portrait of {esc(d["name"])}" '
        f'style="width:100%;max-width:420px;border-radius:14px;border:2.5px solid #1C1917;box-shadow:4px 4px 0 #1C1917;" loading="eager">'
        if has_art
        else ""
    )

    facts_li = "".join(f"<li>{esc(f)}</li>" for f in d["weirdFacts"])
    weapons_html = "".join(f'<span class="weapon-chip">⚔️ {esc(w)}</span>' for w in d["weapons"])
    sites_html = "".join(
        f'<li><strong>{esc(loc["place"])}</strong> — {esc(loc["formation"])} ({loc["lat"]:.2f}°, {loc["lng"]:.2f}°)</li>'
        for loc in d["locations"]
    )
    neighbors_html = "".join(
        f'<a class="city-chip" style="text-decoration:none;" href="../{esc(n["id"])}/">🦕 {esc(n["name"])} ({round(dist):,} km · 💀 {n["dangerScore"]}/100)</a>'
        for dist, n in top_neighbors
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{esc(title)}</title>
  <meta name="description" content="{esc(desc)}">
  <link rel="canonical" href="{esc(page_url)}">
  <meta property="og:title" content="{esc(title)}">
  <meta property="og:description" content="{esc(desc)}">
  <meta property="og:image" content="{esc(art_abs)}">
  <meta property="og:url" content="{esc(page_url)}">
  <meta property="og:type" content="article">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{esc(title)}">
  <meta name="twitter:description" content="{esc(desc)}">
  <meta name="twitter:image" content="{esc(art_abs)}">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=JetBrains+Mono:wght@600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../../atlas.css">
  <script type="application/ld+json">{json.dumps(faq_ld, ensure_ascii=False)}</script>
</head>
<body class="dino-atlas">
  <header class="atlas-topbar">
    <div class="topbar-inner">
      <div class="topbar-left">
        <a class="back-chip" href="../../">← Back to Interactive DINO ATLAS</a>
        <div class="atlas-logo"><span>🦖 DINO ATLAS</span><span class="badge-live">SPECIES DOSSIER</span></div>
      </div>
      <div class="topbar-actions">
        <a class="btn-fun btn-amber" href="../../?dino={esc(d['id'])}">🗺️ Open on Live World Map &amp; Crush Test →</a>
      </div>
    </div>
  </header>

  <main class="atlas-main" style="max-width:1060px;padding-top:1.4rem;">
    <article class="arena-shell">
      <div class="dossier-hero" style="background:#FEF3C7;padding:1.4rem 1.6rem;">
        <div>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.45rem;">
            <span class="weapon-chip">{esc(d['diet'].title())}</span>
            <span class="weapon-chip">{esc(d['period'])} ({d['maStart']}–{d['maEnd']} Ma)</span>
            <span class="weapon-chip">🌍 {esc(d['continent'])}</span>
            <span class="weapon-chip">{esc(d['clade'])}</span>
          </div>
          <h1 class="dossier-title" style="margin:0 0 0.3rem;">{esc(d['name'])}</h1>
          <p style="margin:0 0 0.5rem;font-weight:800;font-size:1.05rem;">"{esc(d['nickname'])}" — Means <em>"{esc(d['meaning'])}"</em></p>
          <p style="margin:0 0 0.8rem;font-family:var(--font-mono);font-size:0.84rem;color:var(--ink-soft);">🗣️ {esc(d['pronunciation'])} · 📍 {esc(d['region'])} ({esc(d['country'])})</p>
          <div style="display:flex;gap:0.55rem;flex-wrap:wrap;">
            <a class="btn-fun btn-amber" href="../../?dino={esc(d['id'])}">🗺️ Launch Interactive Map, Scale &amp; Jaw Crush Test →</a>
            <a class="btn-fun btn-crimson" href="../../?vs={esc(d['id'])},tyrannosaurus-rex">⚔️ Fight T. rex in VS Arena</a>
          </div>
        </div>
        <div class="dossier-art-stage">
          {art_html}
        </div>
      </div>

      <div class="dossier-body">
        <div class="hero-stats-grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));">
          <div class="hero-stat-card accent-crimson"><span class="hero-stat-num">{d['biteForceN']:,} N</span><span class="hero-stat-label">🦷 Bite Force ({esc(d['biteRangeN'])} · {d['biteForceN'] / 700:.1f}× Human)</span></div>
          <div class="hero-stat-card accent-amber"><span class="hero-stat-num">{d['dangerScore']}/100</span><span class="hero-stat-label">💀 Danger Score ({esc(d['dangerTier'])})</span></div>
          <div class="hero-stat-card accent-emerald"><span class="hero-stat-num">{d['lengthM']} m</span><span class="hero-stat-label">📏 Length ({d['lengthFt']} ft) · {fmt_weight(d['weightKg'])}</span></div>
          <div class="hero-stat-card accent-sky"><span class="hero-stat-num">{d['speedKmh']} km/h</span><span class="hero-stat-label">⚡ Top Speed ({d['speedMph']} mph)</span></div>
        </div>

        <div class="verdict-spotlight" style="background:#FFE4E6;">
          <div class="survival-dial">
            <b style="color:#E11D48;">{d['survivalOddsPct']}%</b>
            <span>5-Min Human<br>Survival Odds</span>
          </div>
          <div>
            <h2 style="margin:0 0 0.35rem;font-family:var(--font-display);font-size:1.3rem;">Would {esc(d['name'])} Have Killed You Today? — {esc(d['verdict'])}</h2>
            <p style="margin:0 0 0.5rem;font-weight:600;">{esc(d['modernEncounter'])}</p>
            <div style="background:rgba(255,253,247,0.86);border:1.5px solid #1C1917;border-radius:8px;padding:0.55rem 0.75rem;font-size:0.88rem;">
              <strong>🛡️ How to Survive:</strong> {esc(d['howToSurvive'])}<br>
              <strong>☠️ Likely Cause of Death:</strong> {esc(d['causeOfDeath'])}<br>
              <strong>🦷 Bite Comparison:</strong> {esc(d['biteComparison'])}
            </div>
          </div>
        </div>

        <div class="dossier-two-col">
          <div class="widget-box">
            <h4>📖 Where It Lived &amp; Natural History</h4>
            <p style="margin:0 0 0.6rem;font-size:0.9rem;">{esc(d['overview'])}</p>
            <p style="margin:0 0 0.45rem;font-size:0.85rem;"><strong>🌴 Ancient Environment:</strong> {esc(d['paleoenvironment'])}</p>
            <p style="margin:0 0 0.45rem;font-size:0.85rem;"><strong>🪶 Skin / Feathers:</strong> {esc(d['feathers'])}</p>
            <p style="margin:0 0 0.45rem;font-size:0.85rem;"><strong>🔊 Reconstructed Sound:</strong> {esc(d['soundEstimate'])}</p>
            <p style="margin:0;font-size:0.85rem;"><strong>⛏️ Discovery:</strong> {esc(d['fossilDiscovery'])}</p>
          </div>

          <div class="widget-box" style="background:#FFFBEB;">
            <h4>🤯 Random &amp; Wild Facts</h4>
            <ul class="facts-list" style="margin-bottom:0.8rem;">{facts_li}</ul>
            <h4 style="margin-top:0.6rem;">⚔️ Weapons &amp; Defenses</h4>
            <div class="weapon-chips" style="margin-bottom:0.75rem;">{weapons_html}</div>
            <h4 style="margin-top:0.6rem;">📍 Real Fossil Localities</h4>
            <ul class="facts-list">{sites_html}</ul>
            <p style="margin-top:0.7rem;font-family:var(--font-mono);font-size:0.74rem;color:var(--muted);"><strong>Primary Sources:</strong> {esc(' · '.join(d['sources']))}</p>
          </div>
        </div>

        <div class="widget-box">
          <h4>🗺️ Nearby Prehistoric Neighbors</h4>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">{neighbors_html}</div>
        </div>
      </div>
    </article>
  </main>

  <footer class="atlas-footer">
    <div><strong>Residual Science · DINO ATLAS</strong> · Open Paleontology Encyclopedia (Apache 2.0)</div>
    <div style="display:flex;gap:0.6rem;flex-wrap:wrap;">
      <a class="btn-fun btn-amber" href="../../?dino={esc(d['id'])}">Open Interactive Map</a>
      <a class="btn-fun" href="/">Residual Science Home</a>
    </div>
  </footer>
</body>
</html>
"""


def build_city_page(c, city_slug, all_dinos):
    page_url = f"{ATLAS_URL}/locations/{city_slug}/"

    ranked = []
    for d in all_dinos:
        best_dist = min(haversine_km(c["lat"], c["lng"], loc["lat"], loc["lng"]) for loc in d["locations"])
        best_loc = min(d["locations"], key=lambda loc: haversine_km(c["lat"], c["lng"], loc["lat"], loc["lng"]))
        ranked.append((best_dist, best_loc, d))
    ranked.sort(key=lambda x: x[0])

    within = [r for r in ranked if r[0] <= 1400]
    top_list = within[:12] if within else ranked[:8]
    deadliest = max(top_list, key=lambda x: x[2]["dangerScore"])
    if within:
        lethal_cnt = sum(1 for r in within if r[2]["dangerScore"] >= 80)
        danger_idx = min(99, round(deadliest[2]["dangerScore"] * 0.85 + min(14, lethal_cnt * 3.5) + (5 if deadliest[0] < 400 else 0)))
    else:
        danger_idx = max(15, round(ranked[0][2]["dangerScore"] * 0.45))

    title = f"What Dinosaurs Lived Near {c['name']}, {c['country']}? Danger Score {danger_idx}/100 | DINO ATLAS"
    top_names = ", ".join(r[2]["name"] for r in top_list[:4])
    desc = (
        f"Discover what dinosaurs roamed near {c['name']}, {c['country']}! Prehistoric Backyard Danger Score: {danger_idx}/100. "
        f"Nearest species include {top_names} — with exact fossil distances, bite forces, and survival odds."
    )

    faq_ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Residual Science", "item": f"{SITE_URL}/"},
                    {"@type": "ListItem", "position": 2, "name": "DINO ATLAS", "item": f"{ATLAS_URL}/"},
                    {"@type": "ListItem", "position": 3, "name": f"Dinosaurs near {c['name']}", "item": page_url},
                ],
            },
            {
                "@type": "FAQPage",
                "mainEntity": [
                    {
                        "@type": "Question",
                        "name": f"What dinosaurs lived near {c['name']}, {c['country']}?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": f"The closest cataloged dinosaur fossil beds to {c['name']} include {top_names} (nearest: {top_list[0][2]['name']} at {round(top_list[0][0]):,} km in the {top_list[0][1]['formation']}).",
                        },
                    },
                    {
                        "@type": "Question",
                        "name": f"How dangerous was {c['name']} during the Age of Dinosaurs?",
                        "acceptedAnswer": {
                            "@type": "Answer",
                            "text": f"{c['name']} scores {danger_idx}/100 on the DINO ATLAS Prehistoric Backyard Danger Index. The deadliest regional resident was {deadliest[2]['name']} ({deadliest[2]['biteForceN']:,} N bite force, Danger {deadliest[2]['dangerScore']}/100).",
                        },
                    },
                ],
            },
        ],
    }

    rows_html = "".join(
        f"""<a class="radar-dino-row" style="text-decoration:none;color:inherit;" href="../../dinosaurs/{esc(d['id'])}/">
          <div class="radar-dino-info">
            <div class="radar-dino-name">🦖 {esc(d['name'])} <span style="font-weight:600;color:var(--muted);">({esc(d['period'])})</span></div>
            <div class="radar-dino-meta">Kill you today? <strong>{esc(d['verdict'])}</strong> · 💀 Danger {d['dangerScore']}/100 · 🦷 {d['biteForceN']:,} N · 🪨 {esc(loc['formation'])} ({esc(loc['place'])})</div>
          </div>
          <div class="radar-dist-badge">{round(dist):,} km</div>
        </a>"""
        for dist, loc, d in top_list
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{esc(title)}</title>
  <meta name="description" content="{esc(desc)}">
  <link rel="canonical" href="{esc(page_url)}">
  <meta property="og:title" content="{esc(title)}">
  <meta property="og:description" content="{esc(desc)}">
  <meta property="og:image" content="{esc(OG_IMAGE_URL)}">
  <meta property="og:url" content="{esc(page_url)}">
  <meta property="og:type" content="article">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{esc(title)}">
  <meta name="twitter:description" content="{esc(desc)}">
  <meta name="twitter:image" content="{esc(OG_IMAGE_URL)}">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=JetBrains+Mono:wght@600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../../atlas.css">
  <script type="application/ld+json">{json.dumps(faq_ld, ensure_ascii=False)}</script>
</head>
<body class="dino-atlas">
  <header class="atlas-topbar">
    <div class="topbar-inner">
      <div class="topbar-left">
        <a class="back-chip" href="../../">← Back to Interactive DINO ATLAS</a>
        <div class="atlas-logo"><span>📡 BACKYARD RADAR</span><span class="badge-live">{esc(c['name'].upper())}</span></div>
      </div>
      <div class="topbar-actions">
        <a class="btn-fun btn-amber" href="../../?city={esc(city_slug)}">🗺️ Launch Live Interactive Map for {esc(c['name'])} →</a>
      </div>
    </div>
  </header>

  <main class="atlas-main" style="max-width:980px;padding-top:1.4rem;">
    <article class="arena-shell">
      <div class="dossier-hero" style="background:#E0F2FE;padding:1.4rem 1.6rem;grid-template-columns:1fr;">
        <div>
          <div class="radar-kicker">📍 PREHISTORIC BACKYARD SURVIVAL REPORT</div>
          <h1 class="dossier-title" style="margin:0.2rem 0 0.45rem;">What Dinosaurs Lived Near {esc(c['name'])}, {esc(c['country'])}?</h1>
          <p style="margin:0 0 0.85rem;font-size:0.96rem;font-weight:600;">
            Coordinates: <code>{c['lat']:.2f}°, {c['lng']:.2f}°</code> · Prehistoric Danger Score: <strong>{danger_idx}/100</strong> · Deadliest regional dinosaur: <strong>{esc(deadliest[2]['name'])}</strong> ({deadliest[2]['biteForceN']:,} N bite force).
          </p>
          <a class="btn-fun btn-amber" href="../../?city={esc(city_slug)}">📡 Fire Live Animated Radar Sweep on {esc(c['name'])} →</a>
        </div>
      </div>
      <div class="dossier-body">
        <h2 style="font-family:var(--font-display);margin:0;">Closest Known Dinosaurs &amp; Fossil Formations</h2>
        <div style="display:flex;flex-direction:column;gap:0.6rem;">{rows_html}</div>
      </div>
    </article>
  </main>

  <footer class="atlas-footer">
    <div><strong>Residual Science · DINO ATLAS</strong> · Global Mesozoic Survival Atlas</div>
    <div><a class="btn-fun btn-amber" href="../../?city={esc(city_slug)}">Open Interactive World Map</a></div>
  </footer>
</body>
</html>
"""


def main():
    dinos = json.loads((DATA_DIR / "dinosaurs.json").read_text(encoding="utf-8"))
    cities = json.loads((DATA_DIR / "cities.json").read_text(encoding="utf-8"))
    studies = json.loads((ROOT_DIR / "studies.json").read_text(encoding="utf-8"))
    art_dir = ATLAS_DIR / "art"

    dino_out = ATLAS_DIR / "dinosaurs"
    loc_out = ATLAS_DIR / "locations"
    dino_out.mkdir(parents=True, exist_ok=True)
    loc_out.mkdir(parents=True, exist_ok=True)

    urls = [
        (f"{SITE_URL}/", "1.0", "weekly"),
    ]
    for st in studies:
        prio = "0.95" if st["slug"] == "dinosaur-atlas" else "0.8"
        urls.append((f"{SITE_URL}{st['url']}", prio, "weekly"))

    # Generate 125 dinosaur SEO pages
    for d in dinos:
        has_art = (art_dir / f"{d['silhouette']}.webp").exists()
        d_dir = dino_out / d["id"]
        d_dir.mkdir(parents=True, exist_ok=True)
        (d_dir / "index.html").write_text(build_dino_page(d, dinos, has_art), encoding="utf-8")
        urls.append((f"{ATLAS_URL}/dinosaurs/{d['id']}/", "0.75", "monthly"))

    # Generate 97 city SEO pages (dedup slugs cleanly)
    seen_slugs = set()
    for c in cities:
        c_slug = slugify(c["name"])
        if c_slug in seen_slugs:
            c_slug = slugify(f"{c['name']}-{c['country']}")
        seen_slugs.add(c_slug)
        c["slug"] = c_slug
        c_dir = loc_out / c_slug
        c_dir.mkdir(parents=True, exist_ok=True)
        (c_dir / "index.html").write_text(build_city_page(c, c_slug, dinos), encoding="utf-8")
        urls.append((f"{ATLAS_URL}/locations/{c_slug}/", "0.70", "monthly"))

    # Persist city slugs into cities.json so app.js ?city= deep links match 100%!
    (DATA_DIR / "cities.json").write_text(json.dumps(cities, indent=2, ensure_ascii=False), encoding="utf-8")

    # Build root sitemap.xml
    sm_entries = "\n".join(
        f"  <url><loc>{esc(u)}</loc><lastmod>2026-12-06</lastmod><changefreq>{freq}</changefreq><priority>{prio}</priority></url>"
        for u, prio, freq in urls
    )
    sitemap = f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
{sm_entries}
</urlset>
"""
    (ROOT_DIR / "sitemap.xml").write_text(sitemap, encoding="utf-8")
    print(f"SEO BUILD OK: Generated {len(dinos)} dinosaur pages, {len(cities)} city pages, and sitemap.xml ({len(urls)} URLs)!")


if __name__ == "__main__":
    main()
