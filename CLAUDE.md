# residualscience.com

**Residual Science** ([https://residualscience.com](https://residualscience.com)) is Aman's open scientific notebook and publication hub: reproducible computational experiments, mechanistic deep dives, interactive visualizations, and honest validation against real-world data across a growing variety of scientific domains (computational biology, structural biology, chemistry, physics, materials, scientific ML, and whatever becomes interesting as new open models and datasets arrive).

Remote: `https://github.com/theamanbhargava/residualscience.com` (public, default branch `main`, Apache 2.0). `AGENTS.md` is a symlink to this file.

## Architecture & Layout

This site is intentionally **zero-build static HTML/CSS/JS** deployed straight from the repository root by **Cloudflare Pages** (`residualscience` project under Cloudflare account `Bhargava Tech`, custom domains `residualscience.com` and `www.residualscience.com`). Every push to `main` automatically deploys live within ~15 seconds.

```
residualscience.com/
├── CLAUDE.md                   # This file
├── AGENTS.md -> CLAUDE.md      # Symlink for agent discovery
├── README.md                   # Repo overview + studies table
├── LICENSE                     # Apache 2.0
├── _redirects                  # Cloudflare Pages 301 redirects
├── favicon.svg                 # Site icon
├── styles.css                  # Shared editorial-science CSS design system
├── index.html                  # Residual Science home page (study catalog)
├── studies.json                # Machine-readable study catalog
└── studies/
    └── <study-slug>/           # One self-contained directory per study
        ├── index.html          # Study article (links /styles.css, ./app.js, breadcrumb back to /)
        ├── app.js              # Study-specific interactivity (3D viewers, charts, summary hydration)
        ├── notebooks/          # Clean reproducible .ipynb + executed .ipynb (each <= 25 MiB)
        └── results/            # summary.json + high-resolution PNG/SVG figures
```

## How to Add a New Study

1. **Create `studies/<slug>/`** with a short, descriptive kebab-case slug (e.g., `studies/protein-folding-benchmark/`, `studies/battery-electrolyte-screening/`).
2. **Put all study artifacts inside `studies/<slug>/`:**
   - `index.html`: link `/styles.css` and `/favicon.svg` from root, keep all study assets relative (`./results/...`, `./notebooks/...`, `./app.js`), include a breadcrumb back to `/`, a plain-English **ELI5** summary box (`.eli5-box`) right up top in the hero, an **"Open in Colab"** link pointing to `https://colab.research.google.com/github/theamanbhargava/residualscience.com/blob/main/studies/<slug>/notebooks/<name>.ipynb` when a notebook exists, and clear primary source citations.
   - `results/summary.json`: structured quantitative readouts so the study page and any future tools stay grounded in exact numbers.
   - `notebooks/`: include both the clean runnable notebook and (when <= 25 MiB) the fully executed notebook.
3. **Register the study in `studies.json`** (newest study first) and add its static fallback card in root `index.html` (so the homepage works cleanly even without JS and for crawlers) plus a row in `README.md`.
4. **Verify before pushing:**
   - Run `node --check` on every `.js` file you touched.
   - Verify all local `href`/`src` links resolve to real files on disk.
   - Confirm no file exceeds **25 MiB** (Cloudflare Pages per-file static asset limit).
   - Run a privacy & secrets audit (below).
5. **Commit & push to `main`**, then verify the Cloudflare Pages deployment succeeds and live URLs return `HTTP 200`:
   ```bash
   CLOUDFLARE_ACCOUNT_ID=45452758cffb01e076f38abc7a0e4107 cf pages get residualscience
   curl -fsSI https://residualscience.com/studies/<slug>/
   ```

## Hard Rules

### 1. Zero PHI, zero PII, zero secrets — this repo is PUBLIC
- Never commit personal health information (patient names, DOBs, MRNs, clinic/physician details, addresses, phone numbers, raw clinical PDFs), private emails, local paths (`/Users/...`), API keys, or tokens.
- When a study is motivated by a real clinical or personal question, use only de-identified scientific descriptors (e.g., mutation classes, public TCGA/GEO/PDB datasets) and scan all text/JSON/notebook files before committing.

### 2. Scientific honesty & reproducibility first
- State clearly what a computational model **can** and **cannot** measure, and never frame research models (such as CellGemma) as clinical or medical advice.
- Whenever possible, validate model outputs head-to-head against real public experimental data (GEO, PDB, TCGA, ChEMBL, Materials Project, etc.) and report honest numbers—including where models underperform or miss mechanisms.
- Keep every figure, table, and headline metric traceable to an executed script/notebook and `results/summary.json`.

### 3. Visual & engineering conventions
- Reuse `/styles.css` tokens (`--bg`, `--surface`, `--ink`, `--accent`, `--blue`, `--teal`, `--crimson`, `--amber`, `--font-serif`, `--font-sans`, `--font-mono`) so every study feels like part of the same editorial publication.
- The theme is deliberately minimal: paper, ink and hairline rules; no shadows, gradients or colored badges. `--accent` (residual red) is the only chrome color and is used sparingly. `--blue`/`--teal`/`--crimson`/`--amber`/`--violet` are data colors for charts and numeric readouts only.
- Keep dependencies zero-build (plain HTML/CSS/vanilla JS + CDN scientific viewers like `3Dmol.js` or `Plotly` only when genuinely needed, always with clean fallbacks).
- Never exceed Cloudflare Pages' 25 MiB single-file limit (if a dataset or executed notebook is larger, compress figures, strip heavy raw blobs, or host raw data externally).

### 4. Cloudflare & Colab CLI notes
- **Cloudflare Pages** is managed with `cf` CLI under account `Bhargava Tech` (`CLOUDFLARE_ACCOUNT_ID=45452758cffb01e076f38abc7a0e4107`), project `residualscience` (`residualscience.pages.dev`), zone `residualscience.com` (`faa61da932c2daff6dd23e284e4c669e`).
- **Google Colab GPU runs** can be executed via `colab --auth=adc` (always `colab --auth=adc stop -s <name>` immediately after downloading results so billable GPU VMs never idle).
