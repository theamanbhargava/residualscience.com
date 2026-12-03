/* Hydrates the Residual Science study catalog, domain filters, summary stats, and mobile navigation */

(function () {
  "use strict";

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* Allow clean line breaks after slashes in dense gene/pathway tokens on narrow mobile screens */
  function formatBreakable(s) {
    return escapeHtml(s).replace(/\//g, "/<wbr>");
  }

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
      const next = toggle.getAttribute("aria-expanded") !== "true";
      setOpen(next);
    });

    drawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setOpen(false));
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setOpen(false);
    });

    document.addEventListener("click", (e) => {
      if (drawer.hidden) return;
      if (!drawer.contains(e.target) && !toggle.contains(e.target)) {
        setOpen(false);
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 1020 && !drawer.hidden) {
        setOpen(false);
      }
    });
  }

  function figureLabelFor(st) {
    if (st.figure_caption) return st.figure_caption;
    if (st.slug === "amivantamab-two-phase-escape") return "7-model cross-cohort matrix";
    if (st.slug === "amivantamab-egfr-exon20") return "Sorted NK-cell ADCC (GSE341700)";
    return `Preview · Study ${st.id || ""}`.trim();
  }

  function renderStudyCard(st, isFeatured) {
    const highlights = (st.highlights || [])
      .map((h) => `<li>${formatBreakable(h)}</li>`)
      .join("");
    const tags = (st.tags || [])
      .map((t) => `<span class="pill">${escapeHtml(t)}</span>`)
      .join("");
    const colabBtn = st.colab_url
      ? `<a class="btn btn-colab" href="${escapeHtml(st.colab_url)}" target="_blank" rel="noopener">Open in Colab</a>`
      : "";
    const jsonBtn = st.summary_json
      ? `<a class="btn" href="${escapeHtml(st.summary_json)}" target="_blank" rel="noopener">summary.json</a>`
      : "";
    const thumb = st.figure
      ? `
        <a class="study-thumb-wrap" href="${escapeHtml(st.url)}">
          <div class="study-thumb-stage">
            <img src="${escapeHtml(st.figure)}" alt="Preview figure for ${escapeHtml(st.title)}">
          </div>
          <div class="study-thumb-caption">
            <span><strong>Key Figure</strong> &middot; ${escapeHtml(figureLabelFor(st))}</span>
            <span>Inspect &rarr;</span>
          </div>
        </a>`
      : "";

    const isNovel = (st.tags || []).some((t) => /novel/i.test(t));
    const headerBlock = isFeatured
      ? `
        <div class="study-eyebrow">
          <span class="badge badge-ink">LATEST &middot; STUDY ${escapeHtml(st.id)}</span>
          ${isNovel ? '<span class="badge badge-teal">Novel Discovery</span>' : ""}
          <div class="study-meta">
            <span>${escapeHtml((st.domain || "").toUpperCase())}</span>
            <span>&middot;</span>
            <span>${escapeHtml(st.date || "")}</span>
          </div>
        </div>`
      : `
        <div class="study-meta">
          <span class="study-num">STUDY ${escapeHtml(st.id)}</span>
          <span>&middot;</span>
          <span>${escapeHtml((st.domain || "").toUpperCase())}</span>
          <span>&middot;</span>
          <span>${escapeHtml(st.date || "")}</span>
        </div>`;

    const eli5Block = st.eli5
      ? `<div class="study-eli5"><span class="study-eli5-label">ELI5</span>${formatBreakable(st.eli5)}</div>`
      : "";

    return `
      <article class="study-card${isFeatured ? " study-card-featured" : ""}">
        <div>
          ${headerBlock}
          <h3><a href="${escapeHtml(st.url)}">${escapeHtml(st.title)}</a></h3>
          ${eli5Block}
          <p class="study-summary">${formatBreakable(st.summary || "")}</p>
          ${highlights ? `<ul class="study-highlights">${highlights}</ul>` : ""}
          ${tags ? `<div class="study-tags">${tags}</div>` : ""}
          <div class="download-actions">
            <a class="btn btn-primary" href="${escapeHtml(st.url)}">Read Study ${escapeHtml(st.id || "")} &rarr;</a>
            ${colabBtn}
            ${jsonBtn}
          </div>
        </div>
        ${thumb}
      </article>
    `;
  }

  let ALL_STUDIES = [];
  let ACTIVE_DOMAIN = "ALL";

  function updateStats(studies) {
    const countEl = document.getElementById("stat-studies");
    const domainsEl = document.getElementById("stat-domains");
    const reproEl = document.getElementById("stat-repro");
    const latestCta = document.getElementById("hero-latest-cta");
    const bioBadge = document.getElementById("bio-study-badge");

    if (countEl) countEl.textContent = String(studies.length);

    const domains = Array.from(new Set(studies.map((s) => s.domain).filter(Boolean)));
    if (domainsEl) {
      domainsEl.textContent =
        domains.length > 1
          ? `Across ${domains.length} scientific domains`
          : "Self-contained notebooks & interactive web";
    }

    if (reproEl && studies.length > 0) {
      const reproCount = studies.filter((s) => s.colab_url && s.summary_json).length;
      reproEl.textContent = `${Math.round((reproCount / studies.length) * 100)}%`;
    }

    if (latestCta && studies[0]) {
      latestCta.href = studies[0].url;
      latestCta.textContent = `Read Latest Study (${studies[0].id}) →`;
    }

    if (bioBadge) {
      const bioCount = studies.filter((s) => /oncology|bio|genomic|structural/i.test(s.domain || "")).length;
      if (bioCount > 0) {
        bioBadge.textContent = `Active · ${bioCount} ${bioCount === 1 ? "Study" : "Studies"}`;
      }
    }
  }

  function renderFilterBar(studies) {
    const filtersEl = document.getElementById("domain-filters");
    if (!filtersEl) return;

    const counts = new Map();
    for (const st of studies) {
      const d = st.domain || "General Science";
      counts.set(d, (counts.get(d) || 0) + 1);
    }

    const pills = [
      { key: "ALL", label: "All Studies", count: studies.length },
      ...Array.from(counts.entries()).map(([domain, count]) => ({
        key: domain,
        label: domain,
        count,
      })),
    ];

    filtersEl.innerHTML = pills
      .map(
        (p) => `
          <button class="filter-pill${ACTIVE_DOMAIN === p.key ? " active" : ""}" type="button" data-domain="${escapeHtml(p.key)}" aria-pressed="${ACTIVE_DOMAIN === p.key ? "true" : "false"}">
            <span>${escapeHtml(p.label)}</span>
            <span class="filter-count">${p.count}</span>
          </button>`
      )
      .join("");

    filtersEl.querySelectorAll(".filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        ACTIVE_DOMAIN = btn.dataset.domain || "ALL";
        renderFilterBar(ALL_STUDIES);
        renderStudyList();
      });
    });
  }

  function renderStudyList() {
    const listEl = document.getElementById("study-list");
    const statusEl = document.getElementById("filter-status");
    if (!listEl) return;

    const filtered =
      ACTIVE_DOMAIN === "ALL"
        ? ALL_STUDIES
        : ALL_STUDIES.filter((s) => (s.domain || "General Science") === ACTIVE_DOMAIN);

    if (statusEl) {
      const noun = filtered.length === 1 ? "study" : "studies";
      statusEl.textContent =
        ACTIVE_DOMAIN === "ALL"
          ? `Showing ${filtered.length} of ${ALL_STUDIES.length} ${noun}`
          : `Showing ${filtered.length} ${noun} in ${ACTIVE_DOMAIN}`;
    }

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="card"><p>No published studies in this domain yet.</p></div>`;
      return;
    }

    const parts = [];
    filtered.forEach((st, idx) => {
      const isFeatured = idx === 0 && ACTIVE_DOMAIN === "ALL";
      parts.push(renderStudyCard(st, isFeatured));
      if (isFeatured && filtered.length > 1) {
        parts.push('<div class="archive-divider">Earlier Studies</div>');
      }
    });

    listEl.innerHTML = parts.join("");
  }

  async function hydrateCatalog() {
    try {
      const resp = await fetch("/studies.json");
      if (!resp.ok) return;
      const studies = await resp.json();
      if (!Array.isArray(studies) || studies.length === 0) return;

      ALL_STUDIES = studies;
      updateStats(ALL_STUDIES);
      renderFilterBar(ALL_STUDIES);
      renderStudyList();
    } catch (err) {
      // Static fallback cards remain visible if fetch fails
      console.warn("Could not hydrate studies.json:", err);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initMobileMenu();
    hydrateCatalog();
  });
})();
