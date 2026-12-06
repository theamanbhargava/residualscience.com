/* =========================================================================
 * DINO ATLAS — Spatial & Tactile Arcade Modes
 *   📍 PaleoPin (Fossil GeoGuessr) · ⛏️ Fossil Excavation Dig · ⚡ Higher/Lower Blitz
 * Registers three modes into the DinoGames arcade shell (games.js).
 * Defines no globals; everything renders inside the panel the shell provides.
 * ========================================================================= */

(function (global) {
  "use strict";

  const DG = global.DinoGames;
  if (!DG || typeof DG.registerMode !== "function") return;

  // -------------------------------------------------------------------------
  // Shared helpers (prefer DinoGames.util, fall back to local versions)
  // -------------------------------------------------------------------------
  function util() {
    return DG.util || {};
  }

  function esc(str) {
    const fn = util().esc;
    if (typeof fn === "function") return fn(str);
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatWeight(kg) {
    const fn = util().formatWeight;
    if (typeof fn === "function") return fn(kg);
    if (kg >= 1000) return `${(kg / 1000).toFixed(kg >= 10000 ? 0 : 1)} t`;
    if (kg < 10) return `${kg.toFixed(1)} kg`;
    return `${Math.round(kg)} kg`;
  }

  function shuffle(arr) {
    const copy = arr.slice();
    const fn = util().shuffle;
    if (typeof fn === "function") {
      const out = fn(copy);
      return Array.isArray(out) ? out : copy;
    }
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function pick(arr) {
    if (!arr || !arr.length) return null;
    const fn = util().pick;
    if (typeof fn === "function") {
      const v = fn(arr);
      if (v !== undefined) return v;
    }
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function reducedMotion() {
    const fn = util().reducedMotion;
    if (typeof fn === "function") return !!fn();
    return !!(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function isVisible(key) {
    return typeof DG.isVisible === "function" ? !!DG.isVisible(key) : false;
  }

  function isFormField(target) {
    if (!target) return false;
    const tag = (target.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || !!target.isContentEditable;
  }

  function play(name, arg) {
    const S = global.DinoArt && global.DinoArt.DinoSound;
    if (!S || typeof S[name] !== "function") return;
    try {
      S[name](arg);
    } catch (err) {
      // Audio is a progressive enhancement; a blocked AudioContext must never break gameplay.
    }
  }

  function progress(method) {
    const P = global.DinoProgress;
    if (!P || typeof P[method] !== "function") return undefined;
    return P[method].apply(P, Array.prototype.slice.call(arguments, 1));
  }

  function isDiscovered(d) {
    return !!progress("isDiscovered", d.id);
  }

  function artImg(d, alt, opts) {
    const A = global.DinoArt;
    return A && typeof A.getDinoArtImg === "function" ? A.getDinoArtImg(d.silhouette, esc(alt), opts) : "";
  }

  function silSvg(d, opts) {
    const A = global.DinoArt;
    return A && typeof A.getDinoSvg === "function" ? A.getDinoSvg(d.silhouette, opts) : "";
  }

  function dietLabel(d) {
    const meta = global.DinoArt && global.DinoArt.DIET_META && global.DinoArt.DIET_META[d.diet];
    return meta ? `${meta.emoji || ""} ${meta.label || d.diet}`.trim() : String(d.diet || "");
  }

  function fmtNum(n) {
    return Math.round(Number(n) || 0).toLocaleString("en-US");
  }

  function fmtMa(n) {
    const v = Number(n) || 0;
    return Number.isInteger(v) ? String(v) : v.toFixed(1);
  }

  function haversine(lat1, lng1, lat2, lng2) {
    const M = global.DinoMapEngine;
    if (M && typeof M.haversineKm === "function") return M.haversineKm(lat1, lng1, lat2, lng2);
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function openDossier(ctx, d) {
    if (ctx && typeof ctx.openDossier === "function") ctx.openDossier(d);
  }

  function scrollIntoViewSoft(el) {
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
    }
  }

  /** Tracks timeouts / animation frames for a mode so they can all be cancelled at once. */
  function createScheduler() {
    const timeouts = new Set();
    const frames = new Set();
    return {
      later(fn, ms) {
        const id = setTimeout(() => {
          timeouts.delete(id);
          fn();
        }, ms);
        timeouts.add(id);
        return id;
      },
      frame(fn) {
        const id = global.requestAnimationFrame((ts) => {
          frames.delete(id);
          fn(ts);
        });
        frames.add(id);
        return id;
      },
      clear() {
        timeouts.forEach((id) => clearTimeout(id));
        frames.forEach((id) => global.cancelAnimationFrame(id));
        timeouts.clear();
        frames.clear();
      }
    };
  }

  function q(root, name) {
    return root.querySelector(`[data-ref="${name}"]`);
  }

  // =========================================================================
  // 📍 PALEOPIN — Fossil GeoGuessr (5-round spatial expedition)
  // =========================================================================
  const PP_ROUNDS = 5;
  const PP_HARD_MULT = 1.5;
  const PP_DISCOVER_PTS = 600;
  const PP_SNIPER_KM = 300;

  /** Words that appear inside place strings but are too generic to count as a location leak. */
  const GEO_STOP = new Set([
    "Formation", "Group", "Member", "Beds", "Basin", "Province", "Region", "County", "District", "State",
    "North", "South", "East", "West", "Central", "Northern", "Southern", "Eastern", "Western", "Upper",
    "Lower", "Middle", "Island", "Islands", "Isle", "River", "Creek", "Desert", "Quarry", "Highlands",
    "Valley", "Lake", "Mountain", "Mountains", "Park", "Dinosaur", "Dinosaurs", "National", "Monument",
    "Nation", "Free", "Golden", "Gate", "Great", "Plains", "Coast", "City", "Land", "Clay", "Sandstone",
    "Limestone", "Shale", "Oasis", "Bay", "Hills", "Canyon", "Peak", "Point", "Plateau", "Range", "Field",
    "Fields", "Site", "Sites", "Biota", "Fauna", "Area", "Near", "Several", "Various", "Possibly", "Also",
    "Late", "Early", "Cretaceous", "Jurassic", "Triassic", "Royal", "Museum", "University", "Institute"
  ]);

  /** Demonyms & landmark geography not always present verbatim in the dataset's place strings. */
  const GEO_EXTRA = [
    "USA", "UK", "U.S.", "America", "American", "Americas", "Canadian", "Mexican", "Argentine", "Argentinian",
    "Brazilian", "Chilean", "Uruguayan", "Patagonia", "Patagonian", "Mongolian", "Chinese", "Japanese",
    "Korean", "Indian", "Thai", "Laotian", "Russian", "Siberia", "Siberian", "Egyptian", "Moroccan",
    "Sahara", "Saharan", "Tanzanian", "Nigerien", "Niger", "Malagasy", "Madagascar", "African", "Africa",
    "European", "Europe", "British", "Britain", "English", "England", "Scottish", "Scotland", "Welsh",
    "Portuguese", "Spanish", "German", "French", "Belgian", "Swiss", "Australian", "Australia", "Aussie",
    "Antarctic", "Antarctica", "Arctic", "Asian", "Asia", "Gobi", "Alaska", "Alaskan", "Texan", "Andes",
    "Andean", "Himalaya", "Himalayan", "Tibet", "Tibetan", "Uzbek", "Kazakh", "Zimbabwean", "Kenyan",
    "Sudanese", "Outback", "London", "Paris", "Berlin", "Beijing", "Tokyo", "Gondwana", "Gondwanan",
    "Laurasia", "Laurasian", "Tethys", "Interior Seaway", "Pangaea", "Oceania", "Lusitanian"
  ];

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  /** Splits a place/region/country string into whole-phrase and single proper-noun tokens. */
  function geoTokens(str) {
    const out = [];
    String(str || "")
      .split(/[,&()/;]|\band\b|\bor\b/)
      .forEach((part) => {
        const phrase = part.replace(/^\s*(the|and|near)\s+/i, "").trim();
        if (phrase.length >= 3 && !GEO_STOP.has(phrase)) out.push(phrase);
        phrase.split(/\s+/).forEach((word) => {
          const w = word.replace(/[^A-Za-zÀ-ÿ'-]/g, "").replace(/'s$/, "");
          if (w.length >= 4 && /^[A-ZÀ-Þ]/.test(w) && !GEO_STOP.has(w)) out.push(w);
        });
      });
    return out;
  }

  function buildTokenRegex(tokens, flags) {
    const uniq = Array.from(new Set(tokens.filter(Boolean))).sort((a, b) => b.length - a.length);
    if (!uniq.length) return null;
    return new RegExp(`(?<![A-Za-zÀ-ÿ])(?:${uniq.map(escapeRegex).join("|")})(?![A-Za-zÀ-ÿ])`, flags);
  }

  function ownGeoTokens(d) {
    const tokens = [];
    [d.country, d.region, d.continent].forEach((s) => tokens.push(...geoTokens(s)));
    (d.locations || []).forEach((l) => {
      tokens.push(...geoTokens(l.place), ...geoTokens(l.formation));
    });
    (d.formations || []).forEach((f) => {
      tokens.push(...geoTokens(f));
      tokens.push(String(f).replace(/\s+(Formation|Group|Member|Beds|Limestone|Clay|Sandstone)$/i, "").trim());
    });
    return tokens;
  }

  function nameTokens(d) {
    const parts = String(d.name || "").split(/\s+/).filter(Boolean);
    const tokens = [];
    if (parts[0]) tokens.push(parts[0]);
    if (parts[1] && parts[1].length > 3) tokens.push(parts[1]);
    if (parts[0] && parts[1]) tokens.push(`${parts[0][0]}. ${parts[1]}`, `${parts[0][0]}.${parts[1]}`);
    return tokens;
  }

  const REDACT_MARK = "\u0001";

  /** Builds the global geography lexicon used to detect location leaks in clue text. */
  function buildGeoLexicon(dinos, countries) {
    const tokens = GEO_EXTRA.slice();
    dinos.forEach((d) => tokens.push(...ownGeoTokens(d)));
    (countries || []).forEach((c) => c && c.name && tokens.push(...geoTokens(c.name)));
    return buildTokenRegex(tokens, "g");
  }

  /** Redacts genus + own-locality tokens; reports whether any other geography still leaks. */
  function redactText(text, d, lexicon) {
    let redactions = 0;
    let out = String(text || "");
    const nameRe = buildTokenRegex(nameTokens(d), "gi");
    const geoRe = buildTokenRegex(ownGeoTokens(d), "g");
    [nameRe, geoRe].forEach((re) => {
      if (!re) return;
      out = out.replace(re, () => {
        redactions++;
        return REDACT_MARK;
      });
    });
    let leak = false;
    if (lexicon) {
      lexicon.lastIndex = 0;
      leak = lexicon.test(out);
      lexicon.lastIndex = 0;
    }
    return { text: out, redactions, leak };
  }

  function redactAll(text, d, lexicon) {
    const first = redactText(text, d, lexicon);
    if (!first.leak || !lexicon) return first.text;
    lexicon.lastIndex = 0;
    const out = first.text.replace(lexicon, REDACT_MARK);
    lexicon.lastIndex = 0;
    return out;
  }

  function chooseClueFact(d, lexicon) {
    const candidates = (d.weirdFacts || [])
      .map((f) => redactText(f, d, lexicon))
      .filter((r) => !r.leak && r.text.replace(new RegExp(REDACT_MARK, "g"), "").trim().length > 20)
      .sort((a, b) => a.redactions - b.redactions);
    return candidates.length ? candidates[0].text : null;
  }

  function renderRedacted(text) {
    return esc(text).replace(new RegExp(REDACT_MARK, "g"), '<span class="pp-redact">redacted</span>');
  }

  function dinoSites(d) {
    const locs = (d.locations || []).filter((l) => Number.isFinite(l.lat) && Number.isFinite(l.lng));
    if (locs.length) return locs;
    if (Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
      return [{ lat: d.lat, lng: d.lng, place: d.region || d.country || "", formation: (d.formations || [])[0] || "" }];
    }
    return [];
  }

  function nearestSite(d, lat, lng) {
    let best = null;
    dinoSites(d).forEach((site) => {
      const km = haversine(lat, lng, site.lat, site.lng);
      if (!best || km < best.distKm) best = { site, distKm: km };
    });
    return best;
  }

  function paleoPinScore(distKm) {
    return Math.round(1000 * Math.exp(-distKm / 1800));
  }

  /** 5 distinct species, one per continent where possible. */
  function pickExpedition(dinos, n) {
    const byContinent = {};
    dinos.forEach((d) => {
      if (!dinoSites(d).length) return;
      const key = d.continent || "Unknown";
      (byContinent[key] = byContinent[key] || []).push(d);
    });
    const picks = shuffle(Object.keys(byContinent))
      .slice(0, n)
      .map((c) => pick(byContinent[c]));
    if (picks.length < n) {
      const used = new Set(picks.map((d) => d.id));
      shuffle(dinos.filter((d) => !used.has(d.id) && dinoSites(d).length))
        .slice(0, n - picks.length)
        .forEach((d) => picks.push(d));
    }
    return shuffle(picks);
  }

  function createPaleoPin() {
    let root = null;
    let ctx = null;
    let mini = null;
    let lexicon = null;
    let run = null;

    function el(name) {
      return q(root, name);
    }

    function newRun() {
      const hard = !!el("hard").checked;
      run = {
        hard,
        species: pickExpedition(ctx.dinos || [], PP_ROUNDS),
        round: 0,
        results: [],
        guess: null,
        phase: "guess",
        xpAwarded: false,
        facts: {}
      };
      el("stage").hidden = false;
      el("summary").hidden = true;
      el("summary").innerHTML = "";
      startRound();
    }

    function current() {
      return run.species[run.round];
    }

    function startRound() {
      run.guess = null;
      run.phase = "guess";
      if (mini) {
        mini.reset();
        mini.setLocked(false);
      }
      el("reveal").hidden = true;
      el("reveal").innerHTML = "";
      el("map").classList.remove("pp-tone-sniper", "pp-tone-good", "pp-tone-far");
      el("controls").hidden = false;
      el("lock").disabled = true;
      el("hint").textContent = "Click the map where you think this species was dug up.";
      renderClue(false);
      renderHud();
    }

    function totalScore() {
      return run.results.reduce((sum, r) => sum + r.pts, 0);
    }

    function renderHud() {
      const maxTotal = PP_ROUNDS * 1000 * (run.hard ? PP_HARD_MULT : 1);
      el("round").textContent = `Site ${Math.min(run.round + 1, PP_ROUNDS)}/${PP_ROUNDS}`;
      el("score").textContent = `${fmtNum(totalScore())} / ${fmtNum(maxTotal)} pts`;
      el("best").textContent = `🏆 Best ${fmtNum(progress("getStat", "paleoPinBest") || 0)}`;
    }

    function clueFact(d) {
      if (!(d.id in run.facts)) run.facts[d.id] = chooseClueFact(d, lexicon);
      return run.facts[d.id];
    }

    function renderClue(revealed) {
      const d = current();
      const fact = clueFact(d);
      const showSil = run.hard && !revealed;
      const art = showSil
        ? `<div class="pp-clue-art is-sil">${silSvg(d, { fill: "#1C1917" })}</div>`
        : `<div class="pp-clue-art">${artImg(d, revealed ? d.name : "Mystery species paleoart", { eager: true })}</div>`;
      const env = renderRedacted(redactAll(d.paleoenvironment, d, lexicon));
      el("clue").innerHTML = `
        <div class="pp-clue-tag">${revealed ? "✅ Identified" : `🧭 Mystery Species #${run.round + 1}`}</div>
        ${art}
        <h3 class="pp-clue-title">${revealed ? esc(d.name) : "Where was I dug up?"}</h3>
        ${revealed && d.nickname ? `<p class="pp-clue-nick">${esc(d.nickname)}</p>` : ""}
        <dl class="pp-facts">
          <div><dt>⏳ Era</dt><dd><span class="pp-mono">${fmtMa(d.maStart)}–${fmtMa(d.maEnd)} Ma</span> · ${esc(d.period)}</dd></div>
          <div><dt>🌿 Paleoenvironment</dt><dd>${env}</dd></div>
          <div><dt>🍖 Diet &amp; size</dt><dd>${esc(dietLabel(d))} · <span class="pp-mono">${esc(d.lengthM)} m · ${esc(formatWeight(Number(d.weightKg) || 0))}</span></dd></div>
        </dl>
        ${fact ? `<blockquote class="pp-fact"><b>🧪 Field note:</b> ${renderRedacted(fact)}</blockquote>` : ""}
      `;
    }

    function onPick(lat, lng) {
      if (!run || run.phase !== "guess") return;
      run.guess = { lat, lng };
      if (mini) mini.setGuess(lat, lng);
      el("lock").disabled = false;
      const ns = lat >= 0 ? "N" : "S";
      const ew = lng >= 0 ? "E" : "W";
      el("hint").textContent = `Pin at ${Math.abs(lat).toFixed(1)}°${ns}, ${Math.abs(lng).toFixed(1)}°${ew} — click again to move it, or lock it in.`;
    }

    function lockIn() {
      if (!run || run.phase !== "guess" || !run.guess) return;
      const d = current();
      const hit = nearestSite(d, run.guess.lat, run.guess.lng);
      if (!hit) return;
      const base = paleoPinScore(hit.distKm);
      const pts = run.hard ? Math.round(base * PP_HARD_MULT) : base;
      run.phase = "reveal";
      let logged = false;
      if (base >= PP_DISCOVER_PTS) logged = !!progress("discoverDino", d) || isDiscovered(d);
      if (hit.distKm <= PP_SNIPER_KM) progress("bumpStat", "paleoPinSniper");
      run.results.push({ d, distKm: hit.distKm, pts, base, site: hit.site });

      const tone = hit.distKm <= PP_SNIPER_KM ? "sniper" : base >= PP_DISCOVER_PTS ? "good" : "far";
      el("map").classList.add(`pp-tone-${tone}`);
      if (mini) {
        mini.setLocked(true);
        const label = [hit.site.place, hit.site.formation].filter(Boolean).join(" · ");
        mini.showResult({
          guess: run.guess,
          target: { lat: hit.site.lat, lng: hit.site.lng, label },
          others: dinoSites(d)
            .filter((s) => s !== hit.site)
            .map((s) => ({ lat: s.lat, lng: s.lng }))
        });
        syncTetherDash();
      }
      if (tone === "sniper") play("victory");
      else if (tone === "good") play("stamp");
      else play("wrong");
      renderClue(true);
      renderReveal(hit, base, pts, logged, tone);
      renderHud();
    }

    /** Lets the CSS marching-ants animation loop seamlessly at whatever dash size the map engine chose. */
    function syncTetherDash() {
      const tether = el("svg").querySelector(".mini-map-tether");
      if (!tether) return;
      const cycle = String(tether.getAttribute("stroke-dasharray") || "")
        .split(/[\s,]+/)
        .reduce((sum, v) => sum + (parseFloat(v) || 0), 0);
      if (cycle > 0) el("map").style.setProperty("--pp-dash-cycle", `${(cycle * 4).toFixed(1)}px`);
    }

    function renderReveal(hit, base, pts, logged, tone) {
      const d = current();
      const km = Math.round(hit.distKm);
      const verdict = {
        sniper: "🎯 Sniper drop! Practically standing on the quarry.",
        good: "👍 Solid field instinct — right neighbourhood.",
        far: "🧭 Way off — the rocks were elsewhere."
      }[tone];
      const last = run.round >= PP_ROUNDS - 1;
      const sites = dinoSites(d).length;
      const reveal = el("reveal");
      reveal.innerHTML = `
        <div class="pp-reveal-head pp-tone-${tone}">
          <div class="pp-readout"><span class="pp-readout-label">Distance</span><b class="pp-mono">${fmtNum(km)} km</b></div>
          <div class="pp-readout"><span class="pp-readout-label">Points</span><b class="pp-mono">+${fmtNum(pts)}</b>
            ${run.hard ? `<span class="pp-mult">💀 Hard ×${PP_HARD_MULT} (base ${fmtNum(base)})</span>` : ""}</div>
          <p class="pp-verdict">${verdict}</p>
        </div>
        <div class="pp-reveal-body">
          <p><b>📍 Nearest real locality:</b> ${esc(hit.site.place || "Unlisted locality")}${hit.site.formation ? ` — <i>${esc(hit.site.formation)}</i>` : ""}</p>
          <p><b>🗺️ Range:</b> ${esc(d.region)} · ${esc(d.country)} (${esc(d.continent)})${sites > 1 ? ` · ${sites} mapped dig sites` : ""}</p>
          ${(d.formations || []).length ? `<p><b>🪨 Formations:</b> ${d.formations.map(esc).join(", ")}</p>` : ""}
          ${logged ? '<p class="pp-logged">✓ Logged to your Field Dex</p>' : ""}
        </div>
        <div class="pp-reveal-actions">
          <button type="button" class="btn-fun" data-ref="dossier">📖 View Dossier</button>
          <button type="button" class="btn-fun btn-amber" data-ref="next">${last ? "🏁 Expedition Summary" : "➡️ Next Dig Site"}</button>
        </div>
      `;
      el("controls").hidden = true;
      reveal.hidden = false;
      q(reveal, "dossier").addEventListener("click", () => {
        progress("discoverDino", d);
        openDossier(ctx, d);
      });
      q(reveal, "next").addEventListener("click", nextRound);
      q(reveal, "next").focus({ preventScroll: true });
      scrollIntoViewSoft(reveal);
    }

    function nextRound() {
      if (!run || run.phase !== "reveal") return;
      if (run.round >= PP_ROUNDS - 1) {
        finishRun();
        return;
      }
      run.round++;
      startRound();
    }

    function finishRun() {
      run.phase = "summary";
      const total = totalScore();
      const maxTotal = PP_ROUNDS * 1000 * (run.hard ? PP_HARD_MULT : 1);
      const improved = !!progress("setBest", "paleoPinBest", total);
      const xp = Math.round(total / 100);
      if (!run.xpAwarded && xp > 0) {
        progress("addXP", xp, "PaleoPin expedition");
      }
      run.xpAwarded = true;
      play(total >= maxTotal * 0.6 ? "victory" : "stamp");
      const rows = run.results
        .map(
          (r, i) => `<tr>
            <td class="pp-mono">${i + 1}</td>
            <td><b>${esc(r.d.name)}</b><span class="pp-sum-place">${esc(r.site.place || r.d.country)}</span></td>
            <td class="pp-mono">${fmtNum(r.distKm)} km</td>
            <td class="pp-mono"><b>${fmtNum(r.pts)}</b></td>
          </tr>`
        )
        .join("");
      const summary = el("summary");
      summary.innerHTML = `
        <div class="pp-sum-head">
          <h3>🏁 Expedition complete${run.hard ? " · 💀 Hard Mode" : ""}</h3>
          <div class="pp-sum-total"><b class="pp-mono">${fmtNum(total)}</b><span>/ ${fmtNum(maxTotal)} pts</span></div>
        </div>
        <div class="pp-table-wrap">
          <table class="pp-table">
            <thead><tr><th>#</th><th>Species</th><th>Distance</th><th>Pts</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <p class="pp-sum-meta">${improved ? "🏆 New personal best! · " : `Best: ${fmtNum(progress("getStat", "paleoPinBest") || total)} · `}+${fmtNum(xp)} XP earned</p>
        <div class="pp-reveal-actions">
          <button type="button" class="btn-fun btn-amber" data-ref="again">🔁 Play Again</button>
        </div>
      `;
      el("stage").hidden = true;
      summary.hidden = false;
      q(summary, "again").addEventListener("click", newRun);
      q(summary, "again").focus({ preventScroll: true });
      renderHud();
      scrollIntoViewSoft(summary);
    }

    function onKey(e) {
      if (!run || !isVisible("paleopin") || isFormField(e.target) || e.key !== "Enter") return;
      if (e.target && e.target.tagName === "BUTTON") return; // native button activation handles it
      if (run.phase === "guess" && run.guess) {
        e.preventDefault();
        lockIn();
      } else if (run.phase === "reveal") {
        e.preventDefault();
        nextRound();
      }
    }

    function mount(panelEl, mountCtx) {
      ctx = mountCtx || DG.ctx || {};
      root = panelEl;
      const M = global.DinoMapEngine || {};
      const countries =
        ctx.countries && ctx.countries.length
          ? ctx.countries
          : typeof M.getCountries === "function"
            ? M.getCountries() || []
            : [];
      lexicon = buildGeoLexicon(ctx.dinos || [], countries);
      root.innerHTML = `
        <div class="pp-wrap">
          <div class="pp-hud">
            <span class="pp-chip" data-ref="round">Site 1/5</span>
            <span class="pp-chip pp-chip-score" data-ref="score">0 pts</span>
            <span class="pp-chip" data-ref="best">🏆 Best 0</span>
            <label class="pp-hard">
              <input type="checkbox" data-ref="hard">
              <span>💀 Hard Mode <small>silhouette only · 1.5× pts &amp; XP · restarts the expedition</small></span>
            </label>
          </div>
          <div class="pp-stage" data-ref="stage">
            <aside class="pp-clue" data-ref="clue" aria-live="polite"></aside>
            <div class="pp-mapcol">
              <div class="pp-map" data-ref="map">
                <svg class="pp-map-svg" data-ref="svg" viewBox="0 0 1000 540" preserveAspectRatio="xMidYMid meet"
                     role="img" aria-label="World map: click to drop your dig-site pin"></svg>
              </div>
              <div class="pp-controls" data-ref="controls">
                <p class="pp-hint" data-ref="hint" aria-live="polite"></p>
                <button type="button" class="btn-fun btn-amber pp-lock" data-ref="lock" disabled>📍 Lock In Dig Guess!</button>
              </div>
              <div class="pp-reveal" data-ref="reveal" aria-live="polite" hidden></div>
            </div>
          </div>
          <div class="pp-summary" data-ref="summary" hidden></div>
          <p class="pp-footnote">Score = 1000 × e<sup>−km/1800</sup> to the nearest real fossil locality in the dataset. ≥ 600 pts logs the species · ≤ 300 km earns a Sniper stamp.</p>
        </div>
      `;
      if (typeof M.createMiniMap === "function") {
        mini = M.createMiniMap({ svg: el("svg"), countries, onPick });
      } else {
        el("hint").textContent = "Map engine unavailable.";
      }
      el("lock").addEventListener("click", lockIn);
      el("hard").addEventListener("change", newRun);
      global.addEventListener("keydown", onKey);
      newRun();
    }

    return {
      label: "PaleoPin",
      icon: "📍",
      blurb: "Fossil GeoGuessr — drop a pin where each species was dug up. 5 sites, 5,000 pts.",
      order: 2,
      mount,
      onShow() {
        if (root && run) renderHud();
      },
      onHide() {}
    };
  }

  // =========================================================================
  // ⛏️ FOSSIL EXCAVATION DIG — stratigraphic quarry puzzle
  // =========================================================================
  const DIG_COLS = 8;
  const DIG_ROWS = 6;
  const DIG_TILES = DIG_COLS * DIG_ROWS;
  const DIG_ENERGY = 28;
  const DIG_CRACK_PENALTY = 15;
  const DIG_WIN_RATIO = 0.8;
  const DIG_TOOLS = {
    hammer: { key: "1", icon: "🔨", label: "Rock Hammer", cost: 2 },
    brush: { key: "2", icon: "🖌️", label: "Precision Brush", cost: 1 }
  };

  function digNeighbours(i, diagonal) {
    const r = Math.floor(i / DIG_COLS);
    const c = i % DIG_COLS;
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if ((!dr && !dc) || (!diagonal && dr && dc)) continue;
        const rr = r + dr;
        const cc = c + dc;
        if (rr >= 0 && rr < DIG_ROWS && cc >= 0 && cc < DIG_COLS) out.push(rr * DIG_COLS + cc);
      }
    }
    return out;
  }

  /**
   * Builds a fresh 8×6 quarry: 10–12 orthogonally contiguous bone tiles grown as a
   * horizontally-biased blob (skeleton-like), 2–3 amber shards, the rest barren matrix.
   * Every tile starts under 1 (siltstone) or 2 (sandstone) layers of rock.
   */
  function generateStrata(rnd) {
    const rand = rnd || Math.random;
    const boneTarget = 10 + Math.floor(rand() * 3);
    const amberTarget = 2 + Math.floor(rand() * 2);
    const tiles = [];
    for (let i = 0; i < DIG_TILES; i++) {
      tiles.push({ depth: rand() < 0.55 ? 2 : 1, content: "barren", cracked: false, hint: 0 });
    }
    const seedRow = 1 + Math.floor(rand() * (DIG_ROWS - 2));
    const seedCol = 2 + Math.floor(rand() * (DIG_COLS - 4));
    const bones = new Set([seedRow * DIG_COLS + seedCol]);
    while (bones.size < boneTarget) {
      const frontier = [];
      bones.forEach((b) => {
        digNeighbours(b, false).forEach((n) => {
          if (bones.has(n)) return;
          frontier.push(n);
          if (Math.floor(n / DIG_COLS) === Math.floor(b / DIG_COLS)) frontier.push(n);
        });
      });
      bones.add(frontier[Math.floor(rand() * frontier.length)]);
    }
    bones.forEach((b) => {
      tiles[b].content = "bone";
    });
    const free = [];
    for (let i = 0; i < DIG_TILES; i++) if (!bones.has(i)) free.push(i);
    for (let k = 0; k < amberTarget; k++) {
      const idx = free.splice(Math.floor(rand() * free.length), 1)[0];
      tiles[idx].content = "amber";
    }
    tiles.forEach((t, i) => {
      t.hint = digNeighbours(i, true).filter((n) => bones.has(n)).length;
    });
    return tiles;
  }

  function digGrade(integrity) {
    if (integrity >= 90) return "S";
    if (integrity >= 75) return "A";
    return "B";
  }

  function createDig() {
    let root = null;
    let ctx = null;
    let formations = [];
    const speciesCache = new Map();
    let state = null;
    let tool = "brush";
    let focusIdx = 0;
    const sched = createScheduler();

    function el(name) {
      return q(root, name);
    }

    function speciesFor(f) {
      if (speciesCache.has(f.name)) return speciesCache.get(f.name);
      const M = global.DinoMapEngine || {};
      const dinos = ctx.dinos || [];
      let list = [];
      if (typeof M.getDinosForFormation === "function") list = M.getDinosForFormation(f, dinos) || [];
      if (!list.length && Number.isFinite(f.lat)) {
        list = dinos.filter((d) => dinoSites(d).some((s) => haversine(f.lat, f.lng, s.lat, s.lng) <= 750));
      }
      speciesCache.set(f.name, list);
      return list;
    }

    function formationLabel(f) {
      const list = speciesFor(f);
      const found = list.filter(isDiscovered).length;
      return `${f.name} — ${found}/${list.length} discovered`;
    }

    function renderSelector() {
      const sel = el("formation");
      const current = state ? state.formation.name : sel.value;
      sel.innerHTML = formations
        .map((f) => `<option value="${esc(f.name)}">${esc(formationLabel(f))}</option>`)
        .join("");
      if (current) sel.value = current;
    }

    function findFormation(name) {
      if (!name) return null;
      const n = String(name).toLowerCase();
      return (
        formations.find((f) => f.name.toLowerCase() === n) ||
        formations.find((f) => f.name.toLowerCase().includes(n) || n.includes(f.name.toLowerCase())) ||
        null
      );
    }

    function chooseTarget(f) {
      const list = speciesFor(f);
      if (!list.length) return pick(ctx.dinos || []);
      const fresh = list.filter((d) => !isDiscovered(d));
      return pick(fresh.length ? fresh : list);
    }

    function bonesExposed() {
      return state.tiles.filter((t) => t.content === "bone" && t.depth === 0).length;
    }

    function newDig(formation) {
      sched.clear();
      const f = formation || (state && state.formation) || pick(formations);
      if (!f) return;
      const tiles = generateStrata();
      const bonesTotal = tiles.filter((t) => t.content === "bone").length;
      state = {
        formation: f,
        target: chooseTarget(f),
        tiles,
        energy: DIG_ENERGY,
        integrity: 100,
        bonesTotal,
        bonesNeeded: Math.ceil(bonesTotal * DIG_WIN_RATIO),
        amber: 0,
        cracks: 0,
        phase: "dig"
      };
      el("formation").value = f.name;
      el("sil-base").innerHTML = silSvg(state.target, {});
      el("sil-fill").innerHTML = silSvg(state.target, {});
      el("result").hidden = true;
      el("result").innerHTML = "";
      renderGrid();
      renderHud();
      setLog(`New quarry opened at ${f.name}. Somewhere under this rock lies a skeleton…`);
    }

    // ---- Rendering --------------------------------------------------------
    function tileLabel(t, i) {
      const pos = `Row ${Math.floor(i / DIG_COLS) + 1}, column ${(i % DIG_COLS) + 1}`;
      if (t.depth === 2) return `${pos}: hard sandstone, 2 layers`;
      if (t.depth === 1) return `${pos}: soft siltstone, 1 layer`;
      if (t.content === "bone") return `${pos}: exposed fossil bone${t.cracked ? ", cracked" : ""}`;
      if (t.content === "amber") return `${pos}: amber shard`;
      return `${pos}: cleared rock, ${t.hint} neighbouring bone tile${t.hint === 1 ? "" : "s"}`;
    }

    function tileInner(t) {
      if (t.depth > 0) return "";
      if (t.content === "bone") return '<span class="dig-bone" aria-hidden="true">🦴</span>';
      if (t.content === "amber") return '<span class="dig-amber" aria-hidden="true"></span>';
      if (!t.hint) return "";
      const dots = '<i class="dig-pip"></i>'.repeat(Math.min(3, t.hint));
      return `<span class="dig-pips${t.hint > 3 ? " is-hot" : ""}" aria-hidden="true">${dots}</span>`;
    }

    function tileClass(t, revealAll) {
      const cls = ["dig-tile", `dig-depth-${t.depth}`];
      if (t.depth === 0) cls.push(`dig-is-${t.content}`);
      if (t.cracked) cls.push("dig-cracked");
      if (revealAll && t.depth > 0 && t.content !== "barren") cls.push(`dig-ghost-${t.content}`);
      return cls.join(" ");
    }

    function renderGrid() {
      el("grid").innerHTML = state.tiles
        .map(
          (t, i) =>
            `<button type="button" class="${tileClass(t, false)}" data-i="${i}" tabindex="${i === focusIdx ? 0 : -1}" aria-label="${esc(tileLabel(t, i))}">${tileInner(t)}</button>`
        )
        .join("");
    }

    function updateTile(i, flash) {
      const btn = el("grid").children[i];
      if (!btn) return;
      const t = state.tiles[i];
      btn.className = tileClass(t, state.phase !== "dig");
      btn.innerHTML = tileInner(t);
      btn.setAttribute("aria-label", tileLabel(t, i));
      if (flash && !reducedMotion()) {
        btn.classList.add(flash);
        sched.later(() => btn.classList.remove(flash), 420);
      }
    }

    function renderHud() {
      const exposed = bonesExposed();
      const pct = Math.min(100, Math.round((exposed / state.bonesNeeded) * 100));
      el("integrity-fill").style.width = `${state.integrity}%`;
      el("integrity-fill").classList.toggle("is-low", state.integrity < 50);
      el("integrity-val").textContent = `${state.integrity}%`;
      el("energy-fill").style.width = `${(state.energy / DIG_ENERGY) * 100}%`;
      el("energy-fill").classList.toggle("is-low", state.energy <= 6);
      el("energy-val").textContent = `${state.energy}/${DIG_ENERGY}`;
      el("bones-val").textContent = `${exposed}/${state.bonesNeeded}`;
      el("amber-val").textContent = String(state.amber);
      el("sil-fill").style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
      el("sil-pct").textContent = `${pct}%`;
      el("sil").setAttribute("aria-label", `Skeleton recovery ${pct}%`);
      Object.keys(DIG_TOOLS).forEach((k) => {
        const btn = el(`tool-${k}`);
        btn.setAttribute("aria-pressed", String(tool === k));
        btn.classList.toggle("is-active", tool === k);
        btn.disabled = state.phase !== "dig";
      });
    }

    function setLog(text) {
      el("log").textContent = text;
    }

    function setTool(k) {
      if (!DIG_TOOLS[k] || !state) return;
      tool = k;
      renderHud();
      play("click");
    }

    // ---- Excavation rules -------------------------------------------------
    /** Removes `layers` of rock from tile i. Hammer strikes on thinly covered/exposed bone crack it. */
    function chip(i, layers, byHammer, events) {
      const t = state.tiles[i];
      if (byHammer && t.content === "bone" && t.depth <= 1) {
        t.cracked = true;
        state.integrity = Math.max(0, state.integrity - DIG_CRACK_PENALTY);
        state.cracks++;
        events.cracks++;
      }
      if (t.depth === 0) return;
      t.depth = Math.max(0, t.depth - layers);
      if (t.depth === 0) {
        if (t.content === "bone") events.bones++;
        else if (t.content === "amber") events.amber++;
      }
    }

    function strike(i) {
      if (!state || state.phase !== "dig") return;
      const spec = DIG_TOOLS[tool];
      const t = state.tiles[i];
      if (tool === "brush" && t.depth === 0) {
        setLog("Already cleared — brush a covered tile instead.");
        return;
      }
      if (state.energy < spec.cost) {
        setLog(`Not enough energy for the ${spec.label} (${spec.cost}⚡). Switch to the 🖌️ Brush (2).`);
        return;
      }
      state.energy -= spec.cost;
      const events = { bones: 0, amber: 0, cracks: 0 };
      const touched = [i];
      if (tool === "hammer") {
        chip(i, 2, true, events);
        digNeighbours(i, false).forEach((n) => {
          chip(n, 1, true, events);
          touched.push(n);
        });
      } else {
        chip(i, 1, false, events);
      }
      const flash = events.cracks ? "dig-flash-crack" : "dig-flash";
      touched.forEach((n) => updateTile(n, flash));

      if (events.amber) {
        state.amber += events.amber;
        for (let k = 0; k < events.amber; k++) {
          progress("addXP", 15, "Amber shard");
          progress("bumpStat", "amberFound");
        }
        play("stamp");
      }
      if (events.cracks) play("digCrack");
      else if (events.bones) play("digChip");

      const notes = [];
      if (events.cracks) notes.push(`💥 Cracked ${events.cracks} bone tile${events.cracks > 1 ? "s" : ""} (−${events.cracks * DIG_CRACK_PENALTY}% integrity)`);
      if (events.bones) notes.push(`🦴 Exposed ${events.bones} bone tile${events.bones > 1 ? "s" : ""}`);
      if (events.amber) notes.push("🟠 Amber shard! +15 XP");
      setLog(notes.length ? notes.join(" · ") : `${spec.icon} ${spec.label}: −${spec.cost}⚡`);
      renderHud();
      checkEnd();
    }

    function checkEnd() {
      const exposed = bonesExposed();
      if (state.integrity <= 0) finish(false, "shattered");
      else if (exposed >= state.bonesNeeded) finish(true);
      else if (state.energy <= 0) finish(false, "energy");
    }

    function finish(won, reason) {
      state.phase = won ? "won" : "lost";
      state.tiles.forEach((t, i) => updateTile(i, null));
      renderHud();
      const d = state.target;
      const f = state.formation;
      const result = el("result");
      if (won) {
        const grade = digGrade(state.integrity);
        const xp = 30 + Math.round(state.integrity / 5);
        progress("discoverDino", d);
        progress("recordFormation", f.name);
        progress("bumpStat", "digsCompleted");
        if (state.integrity >= 90) progress("bumpStat", "perfectDigs");
        progress("addXP", xp, `Dig grade ${grade}`);
        play("victory");
        result.className = "dig-result dig-result-win";
        result.innerHTML = `
          <div class="dig-result-art">${artImg(d, d.name, { eager: true })}</div>
          <div class="dig-result-info">
            <div class="dig-result-top">
              <span class="dig-grade dig-grade-${grade}" aria-label="Grade ${grade}">${grade}</span>
              <div>
                <p class="dig-result-kicker">✅ Specimen recovered!</p>
                <h3>${esc(d.name)}</h3>
                ${d.nickname ? `<p class="dig-result-nick">${esc(d.nickname)}</p>` : ""}
              </div>
            </div>
            <p class="dig-provenance">Excavated from <b>${esc(f.name)}</b> — ${esc(f.age)} · ${esc(f.vibe)}</p>
            <p class="dig-result-stats pp-mono">Integrity ${state.integrity}% · Energy left ${state.energy} · Amber ${state.amber} · +${xp} XP</p>
            <div class="dig-result-actions">
              <button type="button" class="btn-fun" data-ref="dossier">📖 Open Dossier</button>
              <button type="button" class="btn-fun btn-amber" data-ref="again">⛏️ Dig Again</button>
            </div>
          </div>`;
        setLog(`Grade ${grade}! The ${d.name} is catalogued in your Field Dex.`);
      } else {
        play("wrong");
        const why =
          reason === "shattered"
            ? "💥 The specimen shattered — too many hammer cracks."
            : "🪫 Out of field energy before the skeleton was exposed.";
        result.className = "dig-result dig-result-lose";
        result.innerHTML = `
          <div class="dig-result-art is-sil">${silSvg(d, { fill: "#1C1917" })}</div>
          <div class="dig-result-info">
            <p class="dig-result-kicker">${why}</p>
            <h3>It was ${esc(d.name)}…</h3>
            <p class="dig-provenance">Still buried in <b>${esc(f.name)}</b> — ${esc(f.age)}. Ghost outlines show where the bones and amber were.</p>
            <div class="dig-result-actions">
              <button type="button" class="btn-fun btn-amber" data-ref="again">⛏️ Dig Again</button>
            </div>
          </div>`;
        setLog(why);
      }
      result.hidden = false;
      const dossierBtn = q(result, "dossier");
      if (dossierBtn) dossierBtn.addEventListener("click", () => openDossier(ctx, d));
      q(result, "again").addEventListener("click", () => {
        renderSelector();
        newDig(state.formation);
      });
      if (won) renderSelector();
      scrollIntoViewSoft(result);
    }

    // ---- Input ------------------------------------------------------------
    function onGridClick(e) {
      const btn = e.target.closest("[data-i]");
      if (!btn) return;
      const i = Number(btn.getAttribute("data-i"));
      moveFocus(i, false);
      strike(i);
    }

    function moveFocus(i, focus) {
      const grid = el("grid");
      const prev = grid.children[focusIdx];
      if (prev) prev.tabIndex = -1;
      focusIdx = i;
      const next = grid.children[i];
      if (next) {
        next.tabIndex = 0;
        if (focus) next.focus();
      }
    }

    function onGridKey(e) {
      const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -DIG_COLS, ArrowDown: DIG_COLS };
      if (!(e.key in moves)) return;
      e.preventDefault();
      const r = Math.floor(focusIdx / DIG_COLS);
      const c = focusIdx % DIG_COLS;
      let nr = r;
      let nc = c;
      if (e.key === "ArrowLeft") nc = Math.max(0, c - 1);
      if (e.key === "ArrowRight") nc = Math.min(DIG_COLS - 1, c + 1);
      if (e.key === "ArrowUp") nr = Math.max(0, r - 1);
      if (e.key === "ArrowDown") nr = Math.min(DIG_ROWS - 1, r + 1);
      moveFocus(nr * DIG_COLS + nc, true);
    }

    function onKey(e) {
      if (!state || !isVisible("dig") || isFormField(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === DIG_TOOLS.hammer.key) setTool("hammer");
      else if (e.key === DIG_TOOLS.brush.key) setTool("brush");
    }

    function mount(panelEl, mountCtx) {
      ctx = mountCtx || DG.ctx || {};
      root = panelEl;
      formations = (ctx.formations || []).filter((f) => f && f.name && !/chicxulub/i.test(f.name));
      root.innerHTML = `
        <div class="dig-wrap">
          <div class="dig-top">
            <label class="dig-select-wrap">
              <span class="dig-select-label">🪨 Formation</span>
              <select class="ency-select dig-select" data-ref="formation" aria-label="Choose a fossil formation to excavate"></select>
            </label>
            <button type="button" class="btn-fun" data-ref="new">🎲 New Quarry</button>
          </div>
          <div class="dig-layout">
            <div class="dig-board">
              <div class="dig-tools" role="group" aria-label="Excavation tools">
                ${Object.keys(DIG_TOOLS)
                  .map((k) => {
                    const t = DIG_TOOLS[k];
                    return `<button type="button" class="dig-tool" data-ref="tool-${k}" aria-pressed="false">
                      <span class="dig-tool-icon" aria-hidden="true">${t.icon}</span>
                      <span class="dig-tool-name">${t.label}</span>
                      <span class="dig-tool-meta pp-mono">${t.cost}⚡ · key ${t.key}</span>
                    </button>`;
                  })
                  .join("")}
              </div>
              <div class="dig-grid" data-ref="grid" role="group" aria-label="Quarry: 8 by 6 rock tiles. Arrow keys move, Enter digs."></div>
              <p class="dig-log" data-ref="log" aria-live="polite"></p>
              <p class="dig-help">
                <b>🔨 Hammer</b> clears 2 layers + 1 on the 4 side tiles, but <b>cracks any bone with ≤ 1 layer of cover</b> (−15% integrity each, splash included).
                <b>🖌️ Brush</b> clears 1 layer, never cracks. <b>Dots</b> on cleared rock = bone tiles touching it (red = 4+). Expose 80% of the bones to win.
              </p>
            </div>
            <aside class="dig-side">
              <div class="dig-meter">
                <div class="dig-meter-head"><span>🛡️ Specimen Integrity</span><b class="pp-mono" data-ref="integrity-val">100%</b></div>
                <div class="dig-meter-track"><div class="dig-meter-fill dig-fill-integrity" data-ref="integrity-fill"></div></div>
              </div>
              <div class="dig-meter">
                <div class="dig-meter-head"><span>⚡ Field Energy</span><b class="pp-mono" data-ref="energy-val">28/28</b></div>
                <div class="dig-meter-track"><div class="dig-meter-fill dig-fill-energy" data-ref="energy-fill"></div></div>
              </div>
              <div class="dig-counters">
                <span class="dig-counter">🦴 <b class="pp-mono" data-ref="bones-val">0/0</b><small>bones needed</small></span>
                <span class="dig-counter">🟠 <b class="pp-mono" data-ref="amber-val">0</b><small>amber</small></span>
              </div>
              <div class="dig-sil" data-ref="sil" role="img" aria-label="Skeleton recovery 0%">
                <div class="dig-sil-base" data-ref="sil-base"></div>
                <div class="dig-sil-fill" data-ref="sil-fill"></div>
                <span class="dig-sil-pct pp-mono" data-ref="sil-pct">0%</span>
              </div>
              <p class="dig-legend">
                <span><i class="dig-swatch dig-depth-2"></i>Sandstone (2)</span>
                <span><i class="dig-swatch dig-depth-1"></i>Siltstone (1)</span>
                <span><i class="dig-swatch dig-depth-0"></i>Cleared</span>
              </p>
            </aside>
          </div>
          <div class="dig-result" data-ref="result" aria-live="polite" hidden></div>
        </div>
      `;
      Object.keys(DIG_TOOLS).forEach((k) => el(`tool-${k}`).addEventListener("click", () => setTool(k)));
      el("grid").addEventListener("click", onGridClick);
      el("grid").addEventListener("keydown", onGridKey);
      el("formation").addEventListener("change", (e) => newDig(findFormation(e.target.value)));
      el("new").addEventListener("click", () => newDig(findFormation(el("formation").value)));
      global.addEventListener("keydown", onKey);
      renderSelector();
    }

    function onShow(opts) {
      if (!root) return;
      const o = opts || {};
      const requested = findFormation(o.formation);
      renderSelector();
      if (requested) newDig(requested);
      else if (!state) newDig(pick(formations));
    }

    return {
      label: "Fossil Dig",
      icon: "⛏️",
      blurb: "Excavate a real formation tile by tile — hammer fast, brush safe, don't crack the bones.",
      order: 3,
      mount,
      onShow,
      onHide() {
        sched.clear();
        if (root) {
          root.querySelectorAll(".dig-flash, .dig-flash-crack").forEach((b) => {
            b.classList.remove("dig-flash", "dig-flash-crack");
          });
        }
      }
    };
  }

  // =========================================================================
  // ⚡ HIGHER / LOWER — Biomechanics Blitz
  // =========================================================================
  const BLITZ_TIME_MS = 10000;
  const BLITZ_MIN_DIFF = 0.08;
  const BLITZ_REVEAL_MS = 750;
  const BLITZ_METRICS = [
    { key: "biteForceN", icon: "🦷", label: "Bite Force", unit: "N", fmt: (v) => `${fmtNum(v)} N` },
    { key: "weightKg", icon: "⚖️", label: "Body Mass", unit: "kg", fmt: (v) => formatWeight(v) },
    { key: "speedKmh", icon: "⚡", label: "Top Speed", unit: "km/h", fmt: (v) => `${fmtNum(v)} km/h` },
    {
      key: "maStart",
      icon: "⏳",
      label: "Geological Age",
      unit: "Older Ma",
      fmt: (v) => `${fmtMa(v)} Ma`,
      note: "Measured in millions of years ago — HIGHER means it first appeared LONGER ago (older)."
    },
    { key: "dangerScore", icon: "💀", label: "Danger", unit: "/100", fmt: (v) => `${fmtNum(v)}/100` }
  ];

  function blitzFarEnough(a, b) {
    return a !== b && Math.abs(a - b) >= BLITZ_MIN_DIFF * Math.max(Math.abs(a), Math.abs(b));
  }

  /** Random challenger whose metric differs from the anchor's by ≥ 8% (never equal). */
  function pickChallenger(pool, anchor, key, recent) {
    const a = Number(anchor[key]);
    const usable = (d) => d.id !== anchor.id && Number.isFinite(Number(d[key])) && blitzFarEnough(a, Number(d[key]));
    const candidates = shuffle(pool);
    return (
      candidates.find((d) => !recent.has(d.id) && usable(d)) ||
      candidates.find(usable) ||
      null
    );
  }

  function createBlitz() {
    let root = null;
    let ctx = null;
    let pool = [];
    let game = null;
    const sched = createScheduler();
    const timer = { interval: 0, deadline: 0, remaining: BLITZ_TIME_MS, paused: false, lastSecond: 0 };

    function el(name) {
      return q(root, name);
    }

    // ---- Run lifecycle ----------------------------------------------------
    function newGame() {
      sched.clear();
      stopTimer();
      game = {
        timerOn: !!el("timer").checked,
        streak: 0,
        anchor: pick(pool),
        challenger: null,
        metricOrder: shuffle(BLITZ_METRICS.map((_, i) => i)),
        round: 0,
        recent: new Set(),
        phase: "choose",
        xpAwarded: false
      };
      el("over").hidden = true;
      el("over").innerHTML = "";
      el("play").hidden = false;
      nextRound(false);
    }

    function nextRound(entering) {
      let metric = null;
      let challenger = null;
      for (let attempt = 0; attempt < BLITZ_METRICS.length * 2 && !challenger; attempt++) {
        if (attempt === BLITZ_METRICS.length) game.anchor = pick(pool);
        metric = BLITZ_METRICS[game.metricOrder[(game.round + attempt) % BLITZ_METRICS.length]];
        challenger = pickChallenger(pool, game.anchor, metric.key, game.recent);
      }
      if (!challenger) return;
      game.metric = metric;
      game.challenger = challenger;
      game.recent.add(game.anchor.id);
      game.recent.add(challenger.id);
      if (game.recent.size > 24) game.recent.delete(game.recent.values().next().value);
      game.phase = "choose";
      renderBoard(entering);
      renderHud();
      setButtons(true);
      startTimer();
    }

    // ---- Rendering --------------------------------------------------------
    function card(d, side, valueHtml) {
      return `
        <article class="blitz-card blitz-card-${side}" data-ref="card-${side}">
          <div class="blitz-card-art">${artImg(d, d.name, { eager: true })}</div>
          <div class="blitz-card-body">
            <h4>${esc(d.name)}</h4>
            <p class="blitz-nick">${esc(d.nickname || d.period || "")}</p>
            <div class="blitz-value">
              <span class="blitz-value-label">${game.metric.icon} ${esc(game.metric.label)}</span>
              <b class="pp-mono" data-ref="value-${side}">${valueHtml}</b>
            </div>
          </div>
        </article>`;
    }

    function renderBoard(entering) {
      const m = game.metric;
      el("metric").innerHTML = `
        <span class="blitz-metric-name">${m.icon} ${esc(m.label)} <small>(${esc(m.unit)})</small></span>
        ${m.note ? `<span class="blitz-metric-note">${esc(m.note)}</span>` : ""}`;
      el("board").classList.remove("is-advancing");
      el("board").innerHTML = `
        ${card(game.anchor, "left", esc(m.fmt(Number(game.anchor[m.key]))))}
        <span class="blitz-vs" aria-hidden="true">VS</span>
        ${card(game.challenger, "right", "???")}`;
      if (entering && !reducedMotion()) {
        const right = el("card-right");
        right.classList.add("blitz-enter");
        sched.later(() => right.classList.remove("blitz-enter"), 480);
      }
      el("question").textContent = `Is ${game.challenger.name}'s ${m.label.toLowerCase()} HIGHER or LOWER than ${game.anchor.name}'s?`;
    }

    function renderHud() {
      el("streak").textContent = `🔥 Streak ${game.streak}`;
      el("best").textContent = `🏆 Best ${fmtNum(Math.max(progress("getStat", "blitzBest") || 0, game.streak))}`;
      el("timerbar").hidden = !game.timerOn;
    }

    function setButtons(enabled) {
      el("higher").disabled = !enabled;
      el("lower").disabled = !enabled;
    }

    // ---- Timer ------------------------------------------------------------
    function stopTimer() {
      if (timer.interval) clearInterval(timer.interval);
      timer.interval = 0;
    }

    function renderTimer(ms) {
      const secs = Math.ceil(ms / 1000);
      el("timer-fill").style.width = `${(ms / BLITZ_TIME_MS) * 100}%`;
      el("timer-fill").classList.toggle("is-low", secs <= 3);
      el("timer-secs").textContent = `${secs}s`;
    }

    function startTimer() {
      stopTimer();
      timer.remaining = BLITZ_TIME_MS;
      timer.lastSecond = Math.ceil(BLITZ_TIME_MS / 1000);
      if (!game.timerOn) return;
      renderTimer(timer.remaining);
      if (!isVisible("blitz")) {
        timer.paused = true;
        return;
      }
      runTimer();
    }

    function runTimer() {
      timer.paused = false;
      timer.deadline = Date.now() + timer.remaining;
      timer.interval = setInterval(() => {
        timer.remaining = Math.max(0, timer.deadline - Date.now());
        renderTimer(timer.remaining);
        const secs = Math.ceil(timer.remaining / 1000);
        if (secs < timer.lastSecond) {
          timer.lastSecond = secs;
          if (secs > 0 && secs <= 3) play("tick");
        }
        if (timer.remaining <= 0) {
          stopTimer();
          if (game.phase === "choose") gameOver("timeout");
        }
      }, 100);
    }

    function pauseTimer() {
      if (!timer.interval) return;
      timer.remaining = Math.max(0, timer.deadline - Date.now());
      stopTimer();
      timer.paused = true;
    }

    // ---- Guessing ---------------------------------------------------------
    function guess(dir) {
      if (!game || game.phase !== "choose") return;
      game.phase = "reveal";
      stopTimer();
      setButtons(false);
      const m = game.metric;
      const a = Number(game.anchor[m.key]);
      const b = Number(game.challenger[m.key]);
      const correct = dir === "higher" ? b > a : b < a;
      el(dir).classList.add("is-picked");
      countUp(b, m, () => resolve(correct));
    }

    function countUp(target, metric, done) {
      const out = el("value-right");
      if (reducedMotion()) {
        out.textContent = metric.fmt(target);
        sched.later(done, 250);
        return;
      }
      let start = 0;
      const step = (ts) => {
        if (!start) start = ts;
        const t = Math.min(1, (ts - start) / BLITZ_REVEAL_MS);
        const eased = 1 - Math.pow(1 - t, 3);
        out.textContent = t < 1 ? metric.fmt(target * eased) : metric.fmt(target);
        if (t < 1) sched.frame(step);
        else sched.later(done, 220);
      };
      sched.frame(step);
    }

    function resolve(correct) {
      el("higher").classList.remove("is-picked");
      el("lower").classList.remove("is-picked");
      const right = el("card-right");
      if (!correct) {
        right.classList.add("is-wrong");
        gameOver("wrong");
        return;
      }
      game.streak++;
      right.classList.add("is-right");
      play("victory");
      renderHud();
      const advance = () => {
        game.anchor = game.challenger;
        game.round++;
        nextRound(true);
      };
      if (reducedMotion()) {
        sched.later(advance, 450);
        return;
      }
      const left = el("card-left");
      const dx = left.offsetLeft - right.offsetLeft;
      const dy = left.offsetTop - right.offsetTop;
      el("board").classList.add("is-advancing");
      left.classList.add("blitz-exit");
      right.style.transform = `translate(${dx}px, ${dy}px)`;
      sched.later(advance, 520);
    }

    function gameOver(reason) {
      game.phase = "over";
      stopTimer();
      setButtons(false);
      const m = game.metric;
      const valueEl = el("value-right");
      if (valueEl) valueEl.textContent = m.fmt(Number(game.challenger[m.key]));
      if (reason === "timeout") el("card-right").classList.add("is-wrong");
      play("wrong");
      const improved = !!progress("setBest", "blitzBest", game.streak);
      const xp = game.streak * 2 * (game.timerOn ? 2 : 1);
      if (!game.xpAwarded && xp > 0) progress("addXP", xp, `Blitz streak ${game.streak}`);
      game.xpAwarded = true;
      const best = Math.max(progress("getStat", "blitzBest") || 0, game.streak);
      const a = game.anchor;
      const b = game.challenger;
      const over = el("over");
      over.innerHTML = `
        <h3>${reason === "timeout" ? "⏱️ Time's up!" : "💥 Wrong call!"}</h3>
        <p class="blitz-over-explain">${esc(b.name)}: <b class="pp-mono">${esc(m.fmt(Number(b[m.key])))}</b> vs ${esc(a.name)}: <b class="pp-mono">${esc(m.fmt(Number(a[m.key])))}</b> (${esc(m.label)})</p>
        <div class="blitz-over-stats">
          <span><small>Final streak</small><b class="pp-mono">${game.streak}</b></span>
          <span><small>Best streak</small><b class="pp-mono">${best}</b></span>
          <span><small>XP earned</small><b class="pp-mono">+${xp}</b></span>
        </div>
        ${improved && game.streak > 0 ? '<p class="blitz-over-best">🏆 New personal best!</p>' : ""}
        <button type="button" class="btn-fun btn-amber" data-ref="again">🔁 Play Again</button>`;
      over.hidden = false;
      q(over, "again").addEventListener("click", newGame);
      q(over, "again").focus({ preventScroll: true });
      renderHud();
      scrollIntoViewSoft(over);
    }

    function onKey(e) {
      if (!game || !isVisible("blitz") || isFormField(e.target) || game.phase !== "choose") return;
      if (e.key === "ArrowUp") {
        e.preventDefault();
        guess("higher");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        guess("lower");
      }
    }

    function mount(panelEl, mountCtx) {
      ctx = mountCtx || DG.ctx || {};
      root = panelEl;
      pool = (ctx.dinos || []).filter((d) => BLITZ_METRICS.every((m) => Number.isFinite(Number(d[m.key]))));
      root.innerHTML = `
        <div class="blitz-wrap">
          <div class="blitz-hud">
            <span class="streak-badge" data-ref="streak">🔥 Streak 0</span>
            <span class="blitz-chip" data-ref="best">🏆 Best 0</span>
            <label class="blitz-timer-toggle">
              <input type="checkbox" data-ref="timer">
              <span>⏱️ 10-sec Blitz Timer <small>2× XP · restarts the run</small></span>
            </label>
          </div>
          <div class="blitz-play" data-ref="play">
            <div class="blitz-metric" data-ref="metric"></div>
            <div class="blitz-timerbar" data-ref="timerbar" hidden>
              <div class="blitz-timer-track"><div class="blitz-timer-fill" data-ref="timer-fill"></div></div>
              <b class="pp-mono" data-ref="timer-secs">10s</b>
            </div>
            <div class="blitz-board" data-ref="board"></div>
            <p class="blitz-question" data-ref="question" aria-live="polite"></p>
            <div class="blitz-actions">
              <button type="button" class="btn-fun btn-emerald blitz-btn" data-ref="higher">⬆️ HIGHER</button>
              <button type="button" class="btn-fun btn-crimson blitz-btn" data-ref="lower">⬇️ LOWER</button>
            </div>
            <p class="blitz-keys">Keyboard: <kbd>↑</kbd> higher · <kbd>↓</kbd> lower. Every value comes straight from the dataset.</p>
          </div>
          <div class="blitz-over" data-ref="over" aria-live="polite" hidden></div>
        </div>
      `;
      el("higher").addEventListener("click", () => guess("higher"));
      el("lower").addEventListener("click", () => guess("lower"));
      el("timer").addEventListener("change", newGame);
      global.addEventListener("keydown", onKey);
      if (pool.length < 2) {
        el("play").innerHTML = '<p class="blitz-question">Not enough species data to play.</p>';
        return;
      }
      newGame();
    }

    return {
      label: "Higher/Lower",
      icon: "⚡",
      blurb: "Biomechanics Blitz — is the next beast's bite, mass, speed, age or danger higher or lower?",
      order: 4,
      mount,
      onShow() {
        if (game && game.timerOn && game.phase === "choose" && timer.paused && !timer.interval) runTimer();
      },
      onHide() {
        pauseTimer();
      }
    };
  }

  // -------------------------------------------------------------------------
  // Registration
  // -------------------------------------------------------------------------
  DG.registerMode("paleopin", createPaleoPin());
  DG.registerMode("dig", createDig());
  DG.registerMode("blitz", createBlitz());
})(window);
