/* Hydrates the Residual Science study catalog from /studies.json */

(function () {
  "use strict";

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function renderStudies() {
    const listEl = document.getElementById("study-list");
    if (!listEl) return;

    try {
      const resp = await fetch("/studies.json");
      if (!resp.ok) return;
      const studies = await resp.json();
      if (!Array.isArray(studies) || studies.length === 0) return;

      listEl.innerHTML = studies
        .map((st) => {
          const highlights = (st.highlights || [])
            .map((h) => `<li>${escapeHtml(h)}</li>`)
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
            ? `<a class="study-thumb" href="${escapeHtml(st.url)}"><img src="${escapeHtml(st.figure)}" alt="Preview figure for ${escapeHtml(st.title)}"></a>`
            : "";

          return `
            <article class="study-card">
              <div>
                <div class="study-meta">
                  <span class="study-num">STUDY ${escapeHtml(st.id)}</span>
                  <span>&middot;</span>
                  <span>${escapeHtml((st.domain || "").toUpperCase())}</span>
                  <span>&middot;</span>
                  <span>${escapeHtml(st.date || "")}</span>
                </div>
                <h3><a href="${escapeHtml(st.url)}">${escapeHtml(st.title)}</a></h3>
                <p class="study-summary">${escapeHtml(st.summary)}</p>
                ${highlights ? `<ul class="study-highlights">${highlights}</ul>` : ""}
                ${tags ? `<div class="study-tags">${tags}</div>` : ""}
                <div class="download-actions">
                  <a class="btn btn-primary" href="${escapeHtml(st.url)}">Read Study &rarr;</a>
                  ${colabBtn}
                  ${jsonBtn}
                </div>
              </div>
              ${thumb}
            </article>
          `;
        })
        .join("");
    } catch (err) {
      // Static fallback card remains visible if fetch fails
      console.warn("Could not hydrate studies.json:", err);
    }
  }

  document.addEventListener("DOMContentLoaded", renderStudies);
})();
