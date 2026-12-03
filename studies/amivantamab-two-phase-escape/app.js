// Study 02 Interactive Explorers & PDB 6WVZ 3D Epitope Viewer (zero-build vanilla JS)
(function () {
  "use strict";

  const MODULE_GROUPS = {
    SHIELD: new Set(["SECTM1", "CD24", "VTCN1", "CD47", "TACSTD2", "CD55", "LGALS9", "HLA-E"]),
    INVIVO: new Set(["CEACAM5", "CEACAM6", "MUC16", "ABCA1", "ABCG1", "MYLIP", "ERBB3", "ERBB2"]),
    DIV: new Set(["CAV1", "ICAM1", "KRT17", "MICA", "ULBP2", "VIM", "EGFR", "MET"]),
    MEV: new Set(["LDLR", "SREBF2", "HMGCS1", "HMGCR", "MVK", "MVD", "IDI1", "FDPS", "FDFT1", "SQLE", "LSS", "CYP51A1", "MSMO1", "DHCR7", "INSIG1"]),
    SQ: new Set(["KRT13", "KRT14", "KRT15", "SPRR3", "SPRR2A", "SPRR2D", "PTPRZ1", "POU3F1", "ADGRE5", "APOBEC3A", "CD74", "HLA-DRA", "HLA-DRB1", "HLA-DPA1", "HLA-DPB1"]),
  };

  function fmtSigned(v, digits = 2, invertColor = false) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) {
      return '<span class="s2-num-neu">—</span>';
    }
    const n = Number(v);
    const s = (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(digits);
    const thresh = digits === 2 ? 0.5 : 0.04;
    if (Math.abs(n) < thresh) return `<span class="s2-num-neu">${s}</span>`;
    const isGood = invertColor ? n < 0 : n > 0;
    return `<span class="${isGood ? "s2-num-dn" : "s2-num-up"}">${s}</span>`;
  }

  function chipForClass(cls, kind) {
    if (kind === "crispr") return `<span class="s2-chip crispr">${cls.replace("CRISPR_", "CRISPR ")}</span>`;
    if (cls === "HDACi") return `<span class="s2-chip hdac">HDACi</span>`;
    if (cls === "Mevalonate_Statin") return `<span class="s2-chip statin">Statin</span>`;
    if (cls === "Negative_Control") return `<span class="s2-chip neg">Neg Control</span>`;
    return `<span class="s2-chip">${cls.replace(/_/g, " ")}</span>`;
  }

  let SUMMARY = null;
  let VIEWER_6WVZ = null;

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

  function renderSevenModelTable() {
    if (!SUMMARY) return;
    const tbody = document.querySelector("#s2-seven-table tbody");
    const countEl = document.getElementById("s2-seven-count");
    const grp = document.getElementById("s2-model-filter").value;
    const q = document.getElementById("s2-model-search").value.trim().toUpperCase();
    const total = SUMMARY.seven_model_table.length;
    const rows = SUMMARY.seven_model_table.filter((r) => {
      if (grp !== "ALL" && !MODULE_GROUPS[grp].has(r.gene)) return false;
      if (q && !r.gene.toUpperCase().includes(q)) return false;
      return true;
    });
    if (countEl) {
      countEl.textContent = `Showing ${rows.length} of ${total} genes`;
    }
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="9" style="color:var(--muted);">No matching genes.</td></tr>';
      return;
    }
    tbody.innerHTML = rows
      .map(
        (r) => `<tr>
          <td><strong><code>${r.gene}</code></strong></td>
          <td>${fmtSigned(r.AmiLaz_PDX_DTP, 2, false)}</td>
          <td>${fmtSigned(r.AmiLaz_PDX_Reg, 2, false)}</td>
          <td>${fmtSigned(r.DFCI282_InVivo_Osi, 2, false)}</td>
          <td>${fmtSigned(r.PC9_InVivo_Osi, 2, false)}</td>
          <td>${fmtSigned(r.PC9_InVitro_Osi, 2, false)}</td>
          <td>${fmtSigned(r.H1975_InVitro_Osi, 2, false)}</td>
          <td>${fmtSigned(r.HCC4006_InVitro_Osi, 2, false)}</td>
          <td>${fmtSigned(r.HCC827_InVitro_Osi, 2, false)}</td>
        </tr>`
      )
      .join("");
  }

  function renderCellGemmaTable() {
    if (!SUMMARY) return;
    const tbody = document.querySelector("#s2-cg-table tbody");
    const countEl = document.getElementById("s2-cg-count");
    const st = document.getElementById("s2-cg-state").value;
    const cls = document.getElementById("s2-cg-class").value;
    const [sortCol, sortDir] = document.getElementById("s2-cg-sort").value.split(":");
    const revCol = st === "DTP_7d" ? "dtp_reversal" : "reg_reversal";

    const stateRows = SUMMARY.cellgemma_screen.interactive_table.filter((r) => r.state === st);
    let rows = stateRows.filter((r) => {
      if (cls === "CRISPR") return r.kind === "crispr";
      if (cls !== "ALL") return r.class === cls;
      return true;
    });

    if (countEl) {
      countEl.textContent = `Showing ${rows.length} of ${stateRows.length} perturbations`;
    }

    rows.sort((a, b) => {
      const av = Number(a[sortCol]);
      const bv = Number(b[sortCol]);
      return sortDir === "asc" ? av - bv : bv - av;
    });

    tbody.innerHTML = rows
      .map((r) => {
        const trCls = r.class === "Negative_Control" ? ' class="is-neg"' : "";
        const nm = r.kind === "crispr" ? `<code>CRISPR ${r.name}</code>` : `<strong>${r.name}</strong>`;
        return `<tr${trCls}>
          <td>${nm}</td>
          <td>${chipForClass(r.class, r.kind)}</td>
          <td>${fmtSigned(r.g_CAV1, 3, true)}</td>
          <td>${fmtSigned(r.g_CD24, 3, true)}</td>
          <td>${fmtSigned(r.mod_HER_Bypass, 3, true)}</td>
          <td>${fmtSigned(r.mod_Fc_Shield_Core, 3, true)}</td>
          <td>${fmtSigned(r.mod_Cornified_Squamous, 3, true)}</td>
          <td>${fmtSigned(r.mod_Mevalonate_Raft, 4, true)}</td>
          <td><span class="mono" style="font-weight:600;color:${r[revCol] >= 0.15 ? "#0f766e" : "#475569"}">${Number(r[revCol]).toFixed(3)}</span></td>
        </tr>`;
      })
      .join("");
  }

  function init3DViewer(attempt = 0) {
    const el = document.getElementById("viewer-6wvz");
    if (!el) return;
    if (typeof window.$3Dmol === "undefined") {
      if (attempt < 20) {
        setTimeout(() => init3DViewer(attempt + 1), 400);
      } else {
        el.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#cbd5e1;padding:1rem;text-align:center;">3Dmol.js PDB 6WVZ preview unavailable offline. View directly at <a href="https://www.rcsb.org/structure/6WVZ" target="_blank" rel="noopener" style="color:#38bdf8;margin-left:4px;">RCSB 6WVZ</a>.</div>';
      }
      return;
    }
    fetch("https://files.rcsb.org/download/6WVZ.pdb")
      .then((res) => {
        if (!res.ok) throw new Error("RCSB fetch failed");
        return res.text();
      })
      .then((pdb) => {
        el.innerHTML = "";
        const viewer = window.$3Dmol.createViewer(el, { backgroundColor: "#0f172a" });
        VIEWER_6WVZ = viewer;
        viewer.addModel(pdb, "pdb");
        viewer.setStyle({ chain: "M" }, { cartoon: { color: "#14b8a6", opacity: 0.92 } });
        viewer.setStyle({ chain: "H" }, { cartoon: { color: "#f59e0b" } });
        viewer.setStyle({ chain: "L" }, { cartoon: { color: "#a78bfa" } });
        const contacts = [94, 96, 97, 98, 99, 100, 103, 104, 105, 106, 159, 160, 162, 163, 164, 165, 166, 167, 169, 222, 224];
        viewer.setStyle(
          { chain: "M", resi: contacts },
          { cartoon: { color: "#fbbf24" }, stick: { color: "#fbbf24", radius: 0.22 } }
        );
        viewer.setStyle(
          { chain: "M", resi: 98 },
          { sphere: { color: "#ef4444", radius: 1.15 } }
        );
        viewer.addLabel("MET C98 (only baseline clinical hit in 9,726 genomes)", {
          position: { chain: "M", resi: 98 },
          backgroundColor: "#dc2626",
          fontColor: "#ffffff",
          fontSize: 11,
          inFront: true,
        });
        viewer.addLabel("Amivantamab Anti-MET Fab (H/L)", {
          position: { chain: "H", resi: 100 },
          backgroundColor: "#b45309",
          fontColor: "#ffffff",
          fontSize: 11,
        });
        viewer.zoomTo({ chain: "M", resi: contacts });
        viewer.render();
      })
      .catch(() => {
        el.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#cbd5e1;padding:1rem;text-align:center;">3Dmol.js PDB 6WVZ preview unavailable offline. View directly at <a href="https://www.rcsb.org/structure/6WVZ" target="_blank" style="color:#38bdf8;margin-left:4px;">RCSB 6WVZ</a>.</div>';
      });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initMobileMenu();
    initLightbox();

    fetch("./results/summary.json")
      .then((r) => r.json())
      .then((data) => {
        SUMMARY = data;
        renderSevenModelTable();
        renderCellGemmaTable();
      })
      .catch((err) => console.error("Failed to load summary.json:", err));

    ["s2-model-filter", "s2-model-search"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(id.includes("search") ? "input" : "change", renderSevenModelTable);
    });
    ["s2-cg-state", "s2-cg-class", "s2-cg-sort"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("change", renderCellGemmaTable);
    });

    init3DViewer();

    window.addEventListener("resize", () => {
      if (VIEWER_6WVZ && typeof VIEWER_6WVZ.resize === "function") {
        VIEWER_6WVZ.resize();
      }
    });
  });
})();
