# Residual Science

Live site: **[https://residualscience.com](https://residualscience.com)**

**Residual Science** is an open scientific lab notebook and publication hub for reproducible computational experiments, mechanistic deep dives, interactive visualizations, and honest validation against public experimental data—expanding across computational biology, structural biology, chemistry, physics, materials, and scientific AI as new open models and datasets become available.

---

## Published Studies

| # | Date | Domain | Study | Notebook |
| :--- | :--- | :--- | :--- | :--- |
| **04** | 2026-12-06 | Interactive Paleontology & Geospatial Atlas | [**DINO ATLAS: Interactive Prehistoric World Map, Backyard Survival Radar & 125-Species Paleontology Encyclopedia**](https://residualscience.com/studies/dinosaur-atlas/) — Click-anywhere vector world map (125 dinosaurs across all 7 continents, 188 fossil sites, 110 geological formations, 97 searchable cities), Haversine backyard Danger Radar, 233–66 Ma Time Machine with Chicxulub impact wave, jaw crush-test (12–57,000 N), 100m escape race, VS Battle Arena, bite/speed/mass data lab, and playable survival games. | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/theamanbhargava/residualscience.com/blob/main/studies/dinosaur-atlas/notebooks/dinosaur_atlas_audit.ipynb) |
| **03** | 2026-12-04 | Quantitative Pharmacology & Oncology | [**Topical rhEGF Gel and *EGFR* Exon 20 Insertion Tumors: A 10⁴–10⁶× Local-to-Systemic Exposure Map, Receptor Occupancy Model, and Clinical Safety Audit**](https://residualscience.com/studies/topical-rhegf-egfr-exon20/) — First-principles mass-balance PK & Bateman transient-peak simulator, Gaddum competitive receptor occupancy across `KL = 10–1,500 pM` (monovalent & 10× MET-avidity amivantamab, CNS brain-met compartment, and WT-sparing TKIs), *EGFR* exon 20ins structural signaling map, and full audit of all 10 published oncology topical rhEGF trials vs the 11-year US VA Regranex benchmark. | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/theamanbhargava/residualscience.com/blob/main/studies/topical-rhegf-egfr-exon20/notebooks/topical_rhegf_egfr_ex20ins_pkpd.ipynb) |
| **02** | 2026-12-04 | Computational Oncology | [**Two Hidden Cell Programs After Amivantamab–Lazertinib, a Published HER2 Counting Trap, and Four Failure Modes of CellGemma (v2.0)**](https://residualscience.com/studies/amivantamab-two-phase-escape/) — Peer-reviewed v2.0 reanalysis of `GSE294175` (45,997 pure cancer cells across 9 mice), 23 external contrasts + 6 human *EGFR*-mutant LUAD biopsies (`GSE253718`), `PDB 6WVZ` × 9,726 genomes, `TCGA-LUAD` (n=497) immune-confounder retraction, and a 420-run `CellGemma` failure-mode audit (including a pre-registered 168-run `SqNeg` vs `Basal+` audit retracting v1.0 statin→`CAV1` specificity). | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/theamanbhargava/residualscience.com/blob/main/studies/amivantamab-two-phase-escape/notebooks/amivantamab_two_phase_escape.ipynb) |
| **01** | 2026-12-03 | Computational Oncology | [**How Amivantamab Acts on *EGFR* Exon 20 Insertion Lung Adenocarcinoma**](https://residualscience.com/studies/amivantamab-egfr-exon20/) — CellGemma (`google/cellgemma-e4b`, L4 `bfloat16`), 3D crystal structures (`4LRM`, `6WVZ`, `1YY9`), TCGA-LUAD exon 20 tumors, and real wet-lab `GSE294175` & `GSE341700` RNA-seq. | [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/theamanbhargava/residualscience.com/blob/main/studies/amivantamab-egfr-exon20/notebooks/cellgemma_amivantamab_egfr_ex20ins.ipynb) |

---

## Repository Structure

```text
residualscience.com/
├── CLAUDE.md               # Authoring & agent guide (how to add studies, rules, deploy)
├── AGENTS.md -> CLAUDE.md  # Symlink to CLAUDE.md
├── index.html              # Multi-study hub home page
├── home.js                 # Hydrates study cards from studies.json
├── studies.json            # Machine-readable catalog of all studies
├── styles.css              # Shared editorial-science CSS design system
├── _redirects              # Cloudflare Pages redirects
└── studies/
    └── <study-slug>/       # Self-contained study page, app.js, notebooks/, and results/
```

See [CLAUDE.md](CLAUDE.md) for the exact workflow to add a new study.

## Hosting & Deployment

Deployed as a zero-build static site on **Cloudflare Pages** (`residualscience` project, linked directly to `theamanbhargava/residualscience.com` `main` branch) serving **[residualscience.com](https://residualscience.com)** and **[www.residualscience.com](https://www.residualscience.com)**.

## Disclaimer & License

All studies here are strictly for **open research and educational understanding**, not clinical or medical advice. Published under the **Apache License 2.0** (see [LICENSE](LICENSE)).
