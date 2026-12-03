/* Renders the Residual Science study index from /studies.json (static fallback lives in index.html) */

(function () {
  "use strict";

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* Allow line breaks after slashes in dense gene/pathway tokens on narrow screens */
  function breakable(s) {
    return esc(s).replace(/\//g, "/<wbr>");
  }

  function renderEntry(st) {
    const links = ['<a href="' + esc(st.url) + '">Read study</a>'];
    if (st.colab_url) {
      links.push('<a href="' + esc(st.colab_url) + '" target="_blank" rel="noopener">Open in Colab ↗</a>');
    }
    if (st.summary_json) {
      links.push('<a href="' + esc(st.summary_json) + '">summary.json</a>');
    }
    return (
      '<li class="entry">' +
        '<div class="entry-num">' + esc(st.id || "") + "</div>" +
        '<div class="entry-body">' +
          '<div class="entry-meta">' + esc(st.date || "") + " · " + esc(st.domain || "") + "</div>" +
          '<h3 class="entry-title"><a href="' + esc(st.url) + '">' + esc(st.title) + "</a></h3>" +
          (st.eli5 ? '<p class="entry-eli5">' + breakable(st.eli5) + "</p>" : "") +
          '<div class="entry-links">' + links.join("") + "</div>" +
        "</div>" +
      "</li>"
    );
  }

  async function hydrate() {
    const list = document.getElementById("study-list");
    if (!list) return;
    try {
      const resp = await fetch("/studies.json");
      if (!resp.ok) return;
      const studies = await resp.json();
      if (!Array.isArray(studies) || studies.length === 0) return;
      list.innerHTML = studies.map(renderEntry).join("");
      const count = document.getElementById("study-count");
      if (count) count.textContent = String(studies.length).padStart(2, "0");
    } catch (err) {
      console.warn("Could not load studies.json; showing static list.", err);
    }
  }

  document.addEventListener("DOMContentLoaded", hydrate);
})();
