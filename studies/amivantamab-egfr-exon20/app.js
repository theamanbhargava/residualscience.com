/* Interactive 3Dmol.js PDB viewers, summary.json table hydration, and figure lightbox */

(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. Interactive 3D Crystal Structures (RCSB PDB + 3Dmol.js)
  // ---------------------------------------------------------------------------
  const PDB_CONFIGS = {
    "4LRM": {
      title: "PDB 4LRM — Intracellular EGFR D770 Exon 20 Insertion Kinase Domain",
      desc:
        "<strong>Why 1st/2nd-gen pills fail:</strong> Inserting residues at position <code>D770</code> (red spheres, matching the exact site of <code>D770delinsGY</code>) forms a rigid wedge behind the <strong>&alpha;C-helix</strong> (orange), locking EGFR permanently ON while crowding the adjacent ATP pocket (cyan).",
      legend: [
        { color: "#ef4444", label: "D770 Exon 20 Wedge (770–773)" },
        { color: "#f97316", label: "αC-Helix (753–767)" },
        { color: "#06b6d4", label: "ATP-Pocket Inhibitor (YUN)" },
        { color: "#94a3b8", label: "EGFR Kinase Monomer (Chain A)" },
      ],
      styleFn(viewer) {
        viewer.setStyle({ chain: "A" }, { cartoon: { color: "#94a3b8", opacity: 0.88 } });
        viewer.setStyle({ chain: ["B", "C", "D", "E"] }, {});
        const helix = [];
        for (let r = 753; r <= 767; r++) helix.push(r);
        viewer.setStyle({ chain: "A", resi: helix }, { cartoon: { color: "#f97316" } });
        viewer.setStyle(
          { chain: "A", resi: [770, 771, 772, 773] },
          { stick: { color: "#ef4444", radius: 0.28 }, sphere: { color: "#ef4444", scale: 0.42 } }
        );
        viewer.setStyle(
          { chain: "A", resn: "YUN" },
          { stick: { colorscheme: "cyanCarbon", radius: 0.25 }, sphere: { color: "#06b6d4", scale: 0.3 } }
        );
        viewer.addLabel("D770 Wedge", {
          position: { chain: "A", resi: 770 },
          backgroundColor: "#dc2626",
          fontColor: "white",
          fontSize: 12,
        });
        viewer.addLabel("αC-Helix", {
          position: { chain: "A", resi: 760 },
          backgroundColor: "#ea580c",
          fontColor: "white",
          fontSize: 12,
        });
        viewer.addLabel("ATP Pocket", {
          position: { chain: "A", resn: "YUN" },
          backgroundColor: "#0891b2",
          fontColor: "white",
          fontSize: 12,
        });
        const focus = [];
        for (let r = 750; r <= 795; r++) focus.push(r);
        viewer.zoomTo({ chain: "A", resi: focus });
      },
    },
    "6WVZ": {
      title: "PDB 6WVZ — Amivantamab Anti-MET Fab Arm Bound to Human MET",
      desc:
        "<strong>Extracellular MET capture:</strong> Amivantamab's actual anti-MET Fab arm (gold heavy chain, violet light chain) grips the extracellular SEMA domain of human MET (teal), blocking HGF binding and shutting down the primary MET bypass track.",
      legend: [
        { color: "#14b8a6", label: "Human MET SEMA Domain (Chain M)" },
        { color: "#eab308", label: "Amivantamab Heavy Chain (H)" },
        { color: "#8b5cf6", label: "Amivantamab Light Chain (L)" },
      ],
      styleFn(viewer) {
        viewer.setStyle({ chain: "M" }, { cartoon: { color: "#14b8a6" } });
        viewer.addSurface($3Dmol.SurfaceType.VDW, { opacity: 0.22, color: "#14b8a6" }, { chain: "M" });
        viewer.setStyle({ chain: "H" }, { cartoon: { color: "#eab308" } });
        viewer.setStyle({ chain: "L" }, { cartoon: { color: "#8b5cf6" } });
        viewer.addLabel("Human MET (Extracellular)", {
          position: { chain: "M", resi: 200 },
          backgroundColor: "#0d9488",
          fontColor: "white",
          fontSize: 12,
        });
        viewer.addLabel("Amivantamab Anti-MET Fab", {
          position: { chain: "H", resi: 100 },
          backgroundColor: "#ca8a04",
          fontColor: "white",
          fontSize: 12,
        });
        viewer.zoomTo();
      },
    },
    "1YY9": {
      title: "PDB 1YY9 — Extracellular Anti-EGFR Fab Bound to EGFR Domain III",
      desc:
        "<strong>Why extracellular antibodies bypass D770delinsGY:</strong> Anti-EGFR antibodies grip Domain III on the <em>outside</em> of the cell membrane (blue), blocking EGF and driving receptor internalization and immune killing regardless of the intracellular exon 20 insertion.",
      legend: [
        { color: "#3b82f6", label: "EGFR Extracellular Domain (Chain A)" },
        { color: "#f43f5e", label: "Anti-EGFR Heavy Chain (D)" },
        { color: "#fb7185", label: "Anti-EGFR Light Chain (C)" },
      ],
      styleFn(viewer) {
        viewer.setStyle({ chain: "A" }, { cartoon: { color: "#3b82f6" } });
        viewer.addSurface($3Dmol.SurfaceType.VDW, { opacity: 0.22, color: "#3b82f6" }, { chain: "A" });
        viewer.setStyle({ chain: "D" }, { cartoon: { color: "#f43f5e" } });
        viewer.setStyle({ chain: "C" }, { cartoon: { color: "#fb7185" } });
        viewer.addLabel("EGFR Domain III (Outside Cell)", {
          position: { chain: "A", resi: 380 },
          backgroundColor: "#2563eb",
          fontColor: "white",
          fontSize: 12,
        });
        viewer.addLabel("Anti-EGFR Fab", {
          position: { chain: "D", resi: 100 },
          backgroundColor: "#e11d48",
          fontColor: "white",
          fontSize: 12,
        });
        viewer.zoomTo();
      },
    },
  };

  let viewer = null;
  let currentPdb = "4LRM";
  let spinning = false;
  const pdbCache = {};

  function renderCaption(pdbId) {
    const cfg = PDB_CONFIGS[pdbId];
    const descEl = document.getElementById("viewer-desc");
    const rcsbEl = document.getElementById("viewer-rcsb");
    if (!cfg || !descEl) return;

    const legendHtml = cfg.legend
      .map(
        (it) =>
          `<span class="legend-item"><span class="dot" style="background:${it.color}"></span>${it.label}</span>`
      )
      .join("");
    descEl.innerHTML = `<div>${cfg.desc}</div><div class="legend-row">${legendHtml}</div>`;
    if (rcsbEl) rcsbEl.href = `https://www.rcsb.org/structure/${pdbId}`;
  }

  async function loadPdbStructure(pdbId, attempt = 0) {
    currentPdb = pdbId;
    renderCaption(pdbId);

    const statusEl = document.getElementById("viewer-status");
    const canvasEl = document.getElementById("mol-canvas");
    if (!canvasEl) return;

    if (typeof window.$3Dmol === "undefined") {
      if (attempt < 20) {
        if (statusEl) {
          statusEl.style.display = "flex";
          statusEl.textContent = `Loading 3D viewer for PDB ${pdbId}…`;
        }
        setTimeout(() => {
          if (currentPdb === pdbId) loadPdbStructure(pdbId, attempt + 1);
        }, 400);
      } else if (statusEl) {
        statusEl.textContent = "3Dmol.js unavailable offline — use the RCSB PDB link below.";
      }
      return;
    }

    if (statusEl) {
      statusEl.style.display = "flex";
      statusEl.textContent = `Fetching PDB ${pdbId} from RCSB…`;
    }

    try {
      if (!pdbCache[pdbId]) {
        const resp = await fetch(`https://files.rcsb.org/download/${pdbId}.pdb`);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        pdbCache[pdbId] = await resp.text();
      }
      if (!viewer) {
        viewer = $3Dmol.createViewer(canvasEl, { backgroundColor: "#0b1120" });
      }
      viewer.clear();
      viewer.removeAllLabels();
      viewer.addModel(pdbCache[pdbId], "pdb");
      PDB_CONFIGS[pdbId].styleFn(viewer);
      viewer.spin(spinning ? "y" : false);
      viewer.render();
      if (statusEl) statusEl.style.display = "none";
    } catch (err) {
      if (statusEl) {
        statusEl.style.display = "flex";
        statusEl.textContent = `Could not load PDB ${pdbId} (${err.message}).`;
      }
    }
  }

  function init3DViewer() {
    const tabs = document.querySelectorAll(".tab-btn[data-pdb]");
    tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        tabs.forEach((b) => {
          b.classList.remove("active");
          b.setAttribute("aria-selected", "false");
        });
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");
        loadPdbStructure(btn.dataset.pdb);
      });
    });

    const spinBtn = document.getElementById("btn-spin");
    if (spinBtn) {
      spinBtn.addEventListener("click", () => {
        spinning = !spinning;
        spinBtn.textContent = spinning ? "Spin: On" : "Spin: Off";
        if (viewer) viewer.spin(spinning ? "y" : false);
      });
    }

    const resetBtn = document.getElementById("btn-reset");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        loadPdbStructure(currentPdb);
      });
    }

    loadPdbStructure("4LRM");
  }

  // ---------------------------------------------------------------------------
  // 2. Hydrate Quantitative Tables from /results/summary.json
  // ---------------------------------------------------------------------------
  const PW_ORDER = [
    "MAPK / ERK Output",
    "PI3K / AKT / Survival",
    "Proliferation / Cell Cycle",
    "Apoptosis & Growth Arrest",
    "Immune Surface Visibility",
    "Bypass / HER2 / EMT Tracks",
  ];

  const NK_ROLES = {
    EGR1: "FcγRIIIa (CD16) Immediate-Early Trigger",
    CRTAM: "NK Cytotoxic Synapse Adhesion",
    TNFRSF9: "4-1BB Co-Stimulatory Activation",
    TNF: "Direct Tumor-Killing Cytokine (TNF-α)",
    IFNG: "Direct Cytolytic / MHC-I Inducer (IFN-γ)",
    GZMB: "Direct Perforin/Granzyme B Lysis",
    FASLG: "Fas-Ligand Apoptotic Killing",
    PRF1: "Perforin Membrane Pore Formation",
    CSF2: "GM-CSF Macrophage / Trogocytosis Activation",
    CCL4L2: "Macrophage & NK Chemokine Recruitment",
    CCL3L3: "Macrophage & NK Chemokine Recruitment",
    CCL4: "MIP-1β Immune Infiltration Chemokine",
    CCL3: "MIP-1α Immune Infiltration Chemokine",
    XCL2: "cDC1 Dendritic-Cell Recruitment",
    XCL1: "cDC1 Dendritic-Cell Recruitment",
  };

  function fmtSigned(v) {
    const n = Number(v);
    return (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(3);
  }

  function valClass(v) {
    if (v >= 0.015) return "val-pos";
    if (v <= -0.012) return "val-neg";
    return "val-neu";
  }

  async function hydrateTables() {
    try {
      const resp = await fetch("./results/summary.json");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();

      // Pathway table
      const pwBody = document.querySelector("#pathway-table tbody");
      if (pwBody) {
        const rows = [];
        for (const [arm, scores] of Object.entries(data.cellgemma_pathway_scores_tahoe || {})) {
          rows.push([`Tahoe NSCLC · ${arm}`, scores]);
        }
        for (const [sid, scores] of Object.entries(data.cellgemma_pathway_scores_tcga_dual_kd || {})) {
          rows.push([`${sid} (TCGA Ex20ins) · DUAL_EGFR_MET_KD`, scores]);
        }
        rows.push(["Wet-Lab GSE294175 · 7-Day Amivantamab+Laz (DTP)", data.real_wetlab_gse294175_pathways["7d_DTP_vs_Vehicle"]]);
        rows.push(["Wet-Lab GSE294175 · 28-Day Regrowth (Escape)", data.real_wetlab_gse294175_pathways["28d_Regrowth_vs_Vehicle"]]);

        pwBody.innerHTML = rows
          .map(([label, scores]) => {
            const cells = PW_ORDER.map((pw) => {
              const v = scores[pw] ?? 0;
              return `<td class="num ${valClass(v)}">${fmtSigned(v)}</td>`;
            }).join("");
            return `<tr><td><strong>${label}</strong></td>${cells}</tr>`;
          })
          .join("");
      }

      // NK ADCC table
      const nkBody = document.querySelector("#nk-table tbody");
      if (nkBody && data.real_wetlab_gse341700_nk_adcc_log2fc) {
        const entries = Object.entries(data.real_wetlab_gse341700_nk_adcc_log2fc);
        nkBody.innerHTML = entries
          .map(([gene, d]) => {
            const fc = Number(d.log2fc);
            const cls = fc >= 0.5 ? "val-pos" : "val-neu";
            return `<tr>
              <td><code>${gene}</code></td>
              <td>${NK_ROLES[gene] || "NK Effector"}</td>
              <td class="num">${Number(d.nc_fpkm).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
              <td class="num">${Number(d.ami_fpkm).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
              <td class="num ${cls}">${fc >= 0 ? "+" : "−"}${Math.abs(fc).toFixed(2)}</td>
            </tr>`;
          })
          .join("");
      }
    } catch (err) {
      console.error("Failed to hydrate tables:", err);
    }
  }

  // ---------------------------------------------------------------------------
  // 0. Mobile Navigation Drawer
  // ---------------------------------------------------------------------------
  function initMobileMenu() {
    const toggle = document.getElementById("menu-toggle");
    const drawer = document.getElementById("mobile-drawer");
    if (!toggle || !drawer) return;

    function setOpen(open) {
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      drawer.classList.toggle("open", open);
      drawer.hidden = !open;
    }

    toggle.addEventListener("click", () => {
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });

    drawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setOpen(false));
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setOpen(false);
    });

    document.addEventListener("click", (e) => {
      if (drawer.hidden) return;
      if (!drawer.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 1020 && !drawer.hidden) setOpen(false);
    });
  }

  // ---------------------------------------------------------------------------
  // 3. Figure Lightbox
  // ---------------------------------------------------------------------------
  function initLightbox() {
    const lb = document.getElementById("lightbox");
    const lbImg = document.getElementById("lightbox-img");
    const lbClose = document.getElementById("lightbox-close");
    if (!lb || !lbImg) return;

    function close() {
      lb.classList.remove("open");
      lbImg.src = "";
    }

    document.querySelectorAll("img[data-zoom]").forEach((img) => {
      img.addEventListener("click", () => {
        lbImg.src = img.src;
        lbImg.alt = img.alt;
        lb.classList.add("open");
      });
    });

    lb.addEventListener("click", close);
    if (lbClose) lbClose.addEventListener("click", close);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initMobileMenu();
    init3DViewer();
    hydrateTables();
    initLightbox();

    window.addEventListener("resize", () => {
      if (viewer && typeof viewer.resize === "function") {
        viewer.resize();
      }
    });
  });
})();
