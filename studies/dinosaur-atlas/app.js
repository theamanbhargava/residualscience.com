/* =========================================================================
 * DINO ATLAS — Main Interactive Application Controller
 * Connects Map, Backyard Radar, Time-Machine, Encyclopedia, Field Dossier,
 * Jaw Crush-Test, 100m Speed Race, VS Battle Arena, Data Lab & Mini-Games.
 * ========================================================================= */

(function () {
  "use strict";

  const { DIET_META, VERDICT_META, getDinoArtImg, getDinoSvg, getRefSvg, DinoSound } = window.DinoArt;
  const { DinoWorldMap, haversineKm } = window.DinoMapEngine;

  // Global App State
  const state = {
    dinos: [],
    cities: [],
    formations: [],
    filtered: [],
    view: "map",
    filters: {
      diet: "all",
      era: "all",
      danger: "all",
      continent: "all",
      sort: "danger",
      timeMa: null // null = all eras; number 66..233 = time window
    },
    radar: {
      lat: 39.74,
      lng: -104.99,
      label: "Denver, USA",
      radiusKm: 1400
    },
    timePlayTimer: null,
    map: null,
    arenaA: "tyrannosaurus-rex",
    arenaB: "spinosaurus-aegyptiacus",
    survGame: { streak: 0, wins: 0, total: 0, current: null, answered: false },
    detGame: { score: 0, current: null, clueLevel: 1, answered: false }
  };

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatWeight(kg) {
    if (kg >= 1000) return `${(kg / 1000).toFixed(kg >= 10000 ? 0 : 1)} t`;
    if (kg < 10) return `${kg.toFixed(1)} kg`;
    return `${Math.round(kg)} kg`;
  }

  // -------------------------------------------------------------------------
  // Boot & Data Loading
  // -------------------------------------------------------------------------
  async function init() {
    try {
      const [worldResp, dinosResp, citiesResp, formsResp] = await Promise.all([
        fetch("./data/world-110m.json"),
        fetch("./data/dinosaurs.json"),
        fetch("./data/cities.json"),
        fetch("./data/formations.json")
      ]);
      const [worldTopo, dinos, cities, formations] = await Promise.all([
        worldResp.json(),
        dinosResp.json(),
        citiesResp.json(),
        formsResp.json()
      ]);

      state.dinos = dinos;
      state.cities = cities;
      state.formations = formations;

      // Update hero counters dynamically
      const statSp = document.getElementById("stat-species");
      if (statSp) statSp.textContent = String(dinos.length);
      const uniqueFormCount = new Set(dinos.flatMap((d) => d.formations)).size;
      const statFm = document.getElementById("stat-formations");
      if (statFm) statFm.textContent = String(uniqueFormCount);

      // Initialize Interactive Vector World Map
      state.map = new DinoWorldMap({
        svg: document.getElementById("map-svg"),
        viewport: document.getElementById("map-viewport"),
        tooltip: document.getElementById("map-tooltip"),
        onSelectDino: (dino) => openDossier(dino),
        onRadarScan: (lat, lng, label) => runRadarScan(lat, lng, label, false)
      });
      state.map.loadWorld(worldTopo, dinos, formations);

      buildCityShortcuts();
      bindControls();
      initArena();
      applyFilters();
      runRadarScan(state.radar.lat, state.radar.lng, state.radar.label, false);
      renderDataLab();
      nextSurvivalRound();
      nextDetectiveRound();
      handleInitialDeepLink();
    } catch (err) {
      console.error("Failed to initialize Dino Atlas:", err);
      const list = document.getElementById("radar-dino-list");
      if (list) {
        list.innerHTML = `<div style="padding:1rem;color:#E11D48;font-weight:700;">Could not load atlas data. Please refresh or check console.</div>`;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Filtering & Sync Across Map + Encyclopedia + Radar
  // -------------------------------------------------------------------------
  function applyFilters() {
    const f = state.filters;
    state.filtered = state.dinos.filter((d) => {
      if (f.diet !== "all" && d.diet !== f.diet) return false;
      if (f.era !== "all" && d.era !== f.era) return false;
      if (f.danger === "lethal" && d.dangerScore < 80) return false;
      if (f.danger === "provoked" && (d.dangerScore < 45 || d.dangerScore >= 80)) return false;
      if (f.danger === "chill" && d.dangerScore >= 45) return false;
      if (f.timeMa !== null) {
        // Show dinosaurs alive within +/- 8 Ma window of the time-machine cursor
        const windowPad = 8;
        if (f.timeMa > d.maStart + windowPad || f.timeMa < d.maEnd - windowPad) return false;
      }
      return true;
    });

    const mapBadge = document.getElementById("tab-count-map");
    const encyBadge = document.getElementById("tab-count-ency");
    if (mapBadge) mapBadge.textContent = String(state.filtered.length);
    if (encyBadge) encyBadge.textContent = String(state.filtered.length);

    if (state.map) {
      state.map.setFilteredDinos(state.filtered, f.timeMa);
    }
    renderEncyclopedia();
    updateRadarReport();
  }

  // -------------------------------------------------------------------------
  // Prehistoric Backyard Radar Engine
  // -------------------------------------------------------------------------
  function runRadarScan(lat, lng, label, shouldFly) {
    state.radar.lat = lat;
    state.radar.lng = lng;
    state.radar.label = label || `${lat.toFixed(1)}°, ${lng.toFixed(1)}°`;
    if (shouldFly && state.map) {
      state.map.flyTo(lat, lng, 2.8);
    }
    updateRadarReport();
  }

  function updateRadarReport() {
    const { lat, lng, label, radiusKm } = state.radar;
    const pool = state.filtered.length > 0 ? state.filtered : state.dinos;

    // Compute exact nearest fossil site for every dinosaur
    const ranked = pool
      .map((d) => {
        let bestDist = Infinity;
        let bestLoc = d.locations[0];
        for (const loc of d.locations) {
          const dist = haversineKm(lat, lng, loc.lat, loc.lng);
          if (dist < bestDist) {
            bestDist = dist;
            bestLoc = loc;
          }
        }
        return { dino: d, distKm: bestDist, nearestLoc: bestLoc };
      })
      .sort((a, b) => a.distKm - b.distKm);

    const withinRadius = ranked.filter((r) => r.distKm <= radiusKm);
    const displayMatches = withinRadius.length > 0 ? withinRadius : ranked.slice(0, 6);
    const isFallbackNearest = withinRadius.length === 0;

    // Compute Location Danger Index (0–100) weighted by local predators & proximity
    let dangerIndex = 12;
    if (withinRadius.length > 0) {
      const topLocal = withinRadius
        .slice()
        .sort((a, b) => b.dino.dangerScore - a.dino.dangerScore);
      const maxD = topLocal[0].dino.dangerScore;
      const lethalCount = withinRadius.filter((r) => r.dino.dangerScore >= 80).length;
      const proximityBoost = topLocal[0].distKm < 400 ? 5 : 0;
      dangerIndex = Math.min(99, Math.round(maxD * 0.85 + Math.min(14, lethalCount * 3.5) + proximityBoost));
    } else if (ranked.length > 0) {
      // Far offshore / ocean / sparse area -> lower immediate fossil danger
      dangerIndex = Math.max(15, Math.round(ranked[0].dino.dangerScore * 0.45));
    }

    // Update Map Radar Visuals
    if (state.map) {
      state.map.setRadarTarget({
        lat,
        lng,
        label,
        radiusKm,
        matches: displayMatches
      });
    }

    // Update Radar Panel UI
    document.getElementById("radar-loc-title").textContent = label;
    const latStr = lat >= 0 ? `${lat.toFixed(2)}°N` : `${(-lat).toFixed(2)}°S`;
    const lngStr = lng >= 0 ? `${lng.toFixed(2)}°E` : `${(-lng).toFixed(2)}°W`;
    document.getElementById("radar-loc-coords").textContent = `${latStr}, ${lngStr} · ${
      isFallbackNearest
        ? `No fossil beds inside ${radiusKm.toLocaleString()} km — showing closest known neighbors`
        : `${withinRadius.length} species detected within ${radiusKm.toLocaleString()} km`
    }`;

    document.getElementById("radar-danger-score").innerHTML = `${dangerIndex}<span style="font-size:0.95rem;color:var(--muted);">/100</span>`;
    document.getElementById("radar-danger-bar").style.width = `${dangerIndex}%`;

    const tierBadge = document.getElementById("radar-tier-badge");
    const lifespanEl = document.getElementById("radar-lifespan");
    const topKiller = displayMatches
      .slice()
      .sort((a, b) => b.dino.dangerScore - a.dino.dangerScore)[0];

    if (dangerIndex >= 85) {
      tierBadge.textContent = "☠️ EXTREME DANGER";
      tierBadge.style.background = "#FFE4E6";
      tierBadge.style.color = "#E11D48";
      lifespanEl.className = "lifespan-banner";
      lifespanEl.innerHTML = `⏱️ <strong>Backyard Survival Forecast:</strong> ~3–12 minutes in a T-shirt &amp; sneakers! Top local menace: <strong>${esc(topKiller.dino.name)}</strong> (${topKiller.dino.biteForceN.toLocaleString()} N bite).`;
    } else if (dangerIndex >= 58) {
      tierBadge.textContent = "⚠️ HIGH CAUTION";
      tierBadge.style.background = "#FEF3C7";
      tierBadge.style.color = "#B45309";
      lifespanEl.className = "lifespan-banner warn";
      lifespanEl.innerHTML = `⏱️ <strong>Backyard Survival Forecast:</strong> You might last a few hours if you stay alert and steer clear of <strong>${esc(topKiller.dino.name)}</strong>!`;
    } else {
      tierBadge.textContent = "😎 SURVIVABLE-ISH";
      tierBadge.style.background = "#D1FAE5";
      tierBadge.style.color = "#047857";
      lifespanEl.className = "lifespan-banner safe";
      lifespanEl.innerHTML = `⏱️ <strong>Backyard Survival Forecast:</strong> Surprisingly decent odds for the Mesozoic! Watch out for wandering giants &amp; ancient seas.`;
    }

    const listEl = document.getElementById("radar-dino-list");
    listEl.innerHTML = displayMatches
      .slice(0, 18)
      .map((m) => {
        const d = m.dino;
        const dm = DIET_META[d.diet] || DIET_META.herbivore;
        const vm = VERDICT_META[d.verdict] || {};
        return `
          <div class="radar-dino-row" data-dino-id="${esc(d.id)}" role="button" tabindex="0">
            <div class="radar-sil-box">
              ${getDinoArtImg(d.silhouette, d.name)}
            </div>
            <div class="radar-dino-info">
              <div class="radar-dino-name">${esc(d.name)}</div>
              <div class="radar-dino-meta">
                <span style="color:${vm.color};font-weight:800;">${vm.badge || d.verdict}</span> · 🦷 ${d.biteForceN.toLocaleString()} N · ${esc(m.nearestLoc.formation)}
              </div>
            </div>
            <div class="radar-dist-badge">${Math.round(m.distKm).toLocaleString()} km</div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll(".radar-dino-row").forEach((row) => {
      const openIt = () => {
        const dino = state.dinos.find((x) => x.id === row.getAttribute("data-dino-id"));
        if (dino) {
          DinoSound.click();
          openDossier(dino);
        }
      };
      row.addEventListener("click", openIt);
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openIt();
        }
      });
    });
  }

  // -------------------------------------------------------------------------
  // Trading-Card Encyclopedia
  // -------------------------------------------------------------------------
  function renderEncyclopedia() {
    const grid = document.getElementById("ency-grid");
    const countLabel = document.getElementById("ency-count-label");
    if (!grid) return;

    const cont = state.filters.continent;
    const sortBy = state.filters.sort;
    let list = state.filtered.filter((d) => cont === "all" || d.continent === cont);

    const sorters = {
      danger: (a, b) => b.dangerScore - a.dangerScore || b.biteForceN - a.biteForceN,
      bite: (a, b) => b.biteForceN - a.biteForceN,
      weight: (a, b) => b.weightKg - a.weightKg,
      length: (a, b) => b.lengthM - a.lengthM,
      speed: (a, b) => b.speedKmh - a.speedKmh,
      oldest: (a, b) => b.maStart - a.maStart,
      safe: (a, b) => a.dangerScore - b.dangerScore,
      name: (a, b) => a.name.localeCompare(b.name)
    };
    list = list.slice().sort(sorters[sortBy] || sorters.danger);

    if (countLabel) {
      countLabel.textContent = `${list.length} Dinosaur${list.length === 1 ? "" : "s"} Shown`;
    }

    if (list.length === 0) {
      grid.innerHTML = `<div class="widget-box" style="grid-column:1/-1;text-align:center;padding:2rem;">No dinosaurs match your current filter combination. Try resetting Era or Diet!</div>`;
      return;
    }

    grid.innerHTML = list
      .map((d) => {
        const dm = DIET_META[d.diet] || DIET_META.herbivore;
        const vm = VERDICT_META[d.verdict] || {};
        const dangerBg = d.dangerScore >= 85 ? "#E11D48" : d.dangerScore >= 60 ? "#EA580C" : d.dangerScore >= 40 ? "#D97706" : "#059669";
        return `
          <article class="dino-card" data-dino-id="${esc(d.id)}" role="button" tabindex="0">
            <div class="dino-card-art">
              <span class="card-corner-badge">${dm.emoji} ${esc(d.era)} · ${d.maStart} Ma</span>
              <span class="card-danger-pill" style="background:${dangerBg};">💀 ${d.dangerScore}/100</span>
              ${getDinoArtImg(d.silhouette, d.name)}
            </div>
            <div class="dino-card-body">
              <h3 class="dino-card-title">${esc(d.name)}</h3>
              <div class="dino-card-nick">${esc(d.nickname)} · 📍 ${esc(d.country)}</div>
              <div class="card-stats-strip">
                <div class="card-stat-mini"><b>${d.biteForceN.toLocaleString()} N</b><span>Bite Force</span></div>
                <div class="card-stat-mini"><b>${d.lengthM} m</b><span>Length</span></div>
                <div class="card-stat-mini"><b>${formatWeight(d.weightKg)}</b><span>Mass</span></div>
              </div>
              <div class="card-verdict-row">
                <span style="color:${vm.color};">Kill you today? ${vm.badge || esc(d.verdict)}</span>
                <span style="font-family:var(--font-mono);color:var(--muted);">${d.survivalOddsPct}% odds</span>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll(".dino-card").forEach((card) => {
      const openIt = () => {
        const dino = state.dinos.find((x) => x.id === card.getAttribute("data-dino-id"));
        if (dino) {
          DinoSound.click();
          openDossier(dino);
        }
      };
      card.addEventListener("click", openIt);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openIt();
        }
      });
    });
  }

  // -------------------------------------------------------------------------
  // Deep Interactive Field Dossier Modal (Scale, Crush Test, 100m Race!)
  // -------------------------------------------------------------------------
  const CRUSH_ITEMS = [
    { id: "apple", label: "🍎 Crisp Apple", reqN: 180, win: "OBLITERATED into instant Mesozoic applesauce!", fail: "Even an apple puts up a fight against these tiny jaws!" },
    { id: "bone", label: "🦴 Cow Femur", reqN: 4500, win: "CRACK! Snapped clean in half to slurp the bone marrow!", fail: "Leaves deep tooth scratches, but can't crush solid femur bone outright." },
    { id: "bowling", label: "🎳 Bowling Ball", reqN: 11000, win: "SHATTERED! Explodes a solid urethane bowling ball like a jawbreaker!", fail: "Scuffs the bowling ball—this dino relied on claws, slicing, or mass instead of crushing!" },
    { id: "padlock", label: "🔒 Steel Padlock", reqN: 22000, win: "SNAPPED! Bends and pops a hardened steel padlock shackle!", fail: "Hardened steel survives—only the elite super-predators bite past 22,000 N!" },
    { id: "car", label: "🚗 Compact Car Roof", reqN: 40000, win: "TOTALED! Punches straight through sheet metal and roof pillars like an aluminum soda can!", fail: "Dents the paint badly, yet only T. rex's record 57,000 N jaws fully crush a car roof!" }
  ];

  // -------------------------------------------------------------------------
  // Motion Clips: lazy, muted, looping AI-generated illustrations
  // (Time-Machine era backdrops, Chicxulub impact card, Modern Encounter clips)
  // Videos are only attached when needed, unloaded on close, and replaced by
  // static poster frames when the visitor prefers reduced motion.
  // -------------------------------------------------------------------------
  const VIDEO_BASE = "./assets/video/";
  const ENCOUNTER_CLIPS = new Set([
    "tyrannosaurus-rex",
    "spinosaurus-aegyptiacus",
    "carnotaurus-sastrei",
    "argentinosaurus-huinculensis"
  ]);
  const reducedMotionMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

  function unmountClip(container) {
    if (!container) return;
    container.querySelectorAll("video").forEach((v) => {
      v.pause();
      v.removeAttribute("src");
      v.load();
      v.remove();
    });
    container.classList.remove("is-playing");
    container.textContent = "";
  }

  function mountClip(container, name, alt) {
    if (!container) return;
    unmountClip(container);
    const posterUrl = `${VIDEO_BASE}${name}-poster.webp`;
    const img = document.createElement("img");
    img.src = posterUrl;
    img.alt = alt || "";
    img.loading = "lazy";
    img.decoding = "async";
    container.appendChild(img);
    if (reducedMotionMQ.matches) return;
    const v = document.createElement("video");
    v.muted = true;
    v.defaultMuted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = "none";
    v.poster = posterUrl;
    v.disablePictureInPicture = true;
    v.setAttribute("aria-hidden", "true");
    v.addEventListener("playing", () => container.classList.add("is-playing"));
    v.addEventListener("error", () => v.remove()); // graceful fallback to the poster frame
    v.src = `${VIDEO_BASE}${name}.mp4`;
    container.appendChild(v);
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  }

  let tmEraKey = null;
  function updateEraBackdrop(ma) {
    const bg = document.getElementById("tm-era-bg");
    if (!bg) return;
    let key = null;
    if (ma !== null) key = ma > 201 ? "era-triassic" : ma > 145 ? "era-jurassic" : "era-cretaceous";
    if (key === tmEraKey) return;
    tmEraKey = key;
    if (!key) {
      bg.classList.remove("on");
      unmountClip(bg);
      return;
    }
    mountClip(bg, key, "");
    bg.classList.add("on");
  }

  let cinemaDismissed = false;
  function hideCinema() {
    const card = document.getElementById("cinema-card");
    if (!card) return;
    card.hidden = true;
    unmountClip(document.getElementById("cinema-stage"));
  }
  function showCinema() {
    const card = document.getElementById("cinema-card");
    if (!card) return;
    card.hidden = false;
    mountClip(
      document.getElementById("cinema-stage"),
      "chicxulub-impact",
      "Stylized illustration of the Chicxulub asteroid striking the Yucatán coast 66 million years ago"
    );
  }
  function updateCinema(ma) {
    const impact = ma !== null && ma <= 67;
    if (!impact) {
      cinemaDismissed = false;
      hideCinema();
      return;
    }
    const card = document.getElementById("cinema-card");
    if (card && card.hidden && !cinemaDismissed) showCinema();
  }

  function initMotionClips() {
    const close = document.getElementById("cinema-close");
    const replay = document.getElementById("cinema-replay");
    if (close) {
      close.addEventListener("click", () => {
        cinemaDismissed = true;
        hideCinema();
      });
    }
    if (replay) {
      if (reducedMotionMQ.matches) replay.hidden = true;
      replay.addEventListener("click", showCinema);
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !document.getElementById("dossier-backdrop").classList.contains("open")) {
        cinemaDismissed = true;
        hideCinema();
      }
    });
  }
  initMotionClips();

  function openDossier(d) {
    unmountClip(document.getElementById("encounter-clip"));
    if (state.map) state.map.setSelectedDino(d.id);
    const dm = DIET_META[d.diet] || DIET_META.herbivore;
    const vm = VERDICT_META[d.verdict] || {};

    const backdrop = document.getElementById("dossier-backdrop");
    const content = document.getElementById("dossier-content");

    const bitePctHuman = (d.biteForceN / 700).toFixed(1);
    const bitePctRex = Math.min(100, Math.max(2, (d.biteForceN / 57000) * 100));

    content.innerHTML = `
      <div class="dossier-hero" style="background:${dm.bg};">
        <div>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.35rem;">
            <span class="weapon-chip" style="background:${dm.color};color:#FFFDF7;">${dm.emoji} ${dm.label}</span>
            <span class="weapon-chip">${esc(d.period)} (${d.maStart}–${d.maEnd} Ma)</span>
            <span class="weapon-chip">🌍 ${esc(d.continent)}</span>
            <span class="weapon-chip">${esc(d.clade)}</span>
          </div>
          <h2 class="dossier-title" id="dossier-title">${esc(d.name)}</h2>
          <div style="font-weight:800;font-size:0.98rem;color:${dm.dark};margin-bottom:0.35rem;">"${esc(d.nickname)}" — Means <em>"${esc(d.meaning)}"</em></div>
          <div class="dossier-pron">
            <span>🗣️ ${esc(d.pronunciation)}</span>
            <button type="button" class="btn-fun" id="btn-speak-dino" style="padding:0.22rem 0.55rem;font-size:0.76rem;">🔊 Say Name</button>
            <button type="button" class="btn-fun btn-sky" id="btn-fly-dino" style="padding:0.22rem 0.55rem;font-size:0.76rem;">📍 Fly on Map</button>
            <button type="button" class="btn-fun btn-crimson" id="btn-send-arena" style="padding:0.22rem 0.55rem;font-size:0.76rem;">⚔️ Send to VS Arena</button>
            <button type="button" class="btn-fun btn-amber" id="btn-share-dino" style="padding:0.22rem 0.55rem;font-size:0.76rem;">🔗 Share</button>
          </div>
        </div>
        <div class="dossier-art-stage">
          ${getDinoArtImg(d.silhouette, d.name, { eager: true })}
          <div style="font-family:var(--font-mono);font-size:0.74rem;font-weight:800;margin-top:0.4rem;">
            📏 ${d.lengthM} m (${d.lengthFt} ft) · ⬆️ ${d.heightM} m tall · ⚖️ ${formatWeight(d.weightKg)}
          </div>
        </div>
      </div>

      <div class="dossier-body">
        <!-- Would It Kill You Today? Spotlight -->
        <div class="verdict-spotlight" style="background:${vm.bg || "#FEF3C7"};">
          <div class="survival-dial" style="border-color:${vm.border || "#1C1917"};">
            <b style="color:${vm.color || "#1C1917"};">${d.survivalOddsPct}%</b>
            <span>5-Min Human<br>Survival Odds</span>
          </div>
          <div>
            <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.35rem;">
              <span style="font-family:var(--font-mono);font-size:0.76rem;font-weight:800;text-transform:uppercase;">Would It Have Killed You Today?</span>
              <span style="font-family:var(--font-mono);font-size:0.82rem;font-weight:800;padding:0.18rem 0.55rem;border-radius:8px;border:2px solid var(--ink);background:#FFFDF7;color:${vm.color};">${vm.badge || esc(d.verdict)}</span>
              <span style="font-family:var(--font-mono);font-size:0.78rem;font-weight:800;">💀 Danger ${d.dangerScore}/100 (${esc(d.dangerTier)})</span>
            </div>
            <p style="margin:0 0 0.45rem;font-size:0.9rem;font-weight:600;">${esc(d.modernEncounter)}</p>
            ${ENCOUNTER_CLIPS.has(d.id) ? `<div class="clip-frame encounter-clip" id="encounter-clip"></div><div class="clip-caption">🎬 AI-generated stylized illustration of the scenario — imagination, not evidence.</div>` : ""}
            <div style="font-size:0.83rem;background:rgba(255,253,247,0.8);border:1.5px solid var(--ink);border-radius:8px;padding:0.45rem 0.65rem;">
              <strong>🛡️ How to Survive:</strong> ${esc(d.howToSurvive)}<br>
              <strong>☠️ Likely Cause of Death:</strong> ${esc(d.causeOfDeath)}
            </div>
          </div>
        </div>

        <!-- Interactive Scale Comparator + Interactive Jaw Crush Test -->
        <div class="dossier-two-col">
          <div class="widget-box">
            <h4>
              <span>📐 Live Scale Comparator</span>
              <select id="scale-ref-select" class="ency-select" style="padding:0.2rem 0.45rem;font-size:0.75rem;">
                <option value="human">🧍 Average Human (1.75 m)</option>
                <option value="car">🚙 Family SUV (4.8 m)</option>
                <option value="elephant">🐘 African Elephant (3.3 m)</option>
                <option value="bus">🚌 School Bus (12 m)</option>
                <option value="trex">🦖 T. rex (12.3 m)</option>
              </select>
            </h4>
            <div class="scale-stage" id="dossier-scale-stage"></div>
            <div style="font-size:0.76rem;color:var(--ink-soft);margin-top:0.4rem;font-weight:600;">
              <strong>Feathers / Skin:</strong> ${esc(d.feathers)} · <strong>Locomotion:</strong> ${esc(d.locomotion)}
            </div>
          </div>

          <div class="widget-box">
            <h4>
              <span>🦷 Bite Force &amp; Jaw Crush Test</span>
              <span style="font-family:var(--font-mono);font-size:0.82rem;color:var(--crimson);">${d.biteForceN.toLocaleString()} N (${bitePctHuman}× Human)</span>
            </h4>
            <div class="danger-bar-track" style="height:12px;margin-bottom:0.35rem;">
              <div class="danger-bar-fill" style="width:${bitePctRex.toFixed(1)}%;"></div>
            </div>
            <div style="font-size:0.78rem;color:var(--ink-soft);font-weight:600;">
              Est. range: <strong>${esc(d.biteRangeN)}</strong> (~${d.biteForceLbf.toLocaleString()} lbf) · ${esc(d.biteComparison)}
            </div>
            <div class="crush-items" id="crush-items">
              ${CRUSH_ITEMS.map((it) => `<button type="button" class="crush-btn" data-crush="${it.id}">${it.label}</button>`).join("")}
            </div>
            <div class="crush-result" id="crush-result">👆 Click any object above to drop it into ${esc(d.name)}'s jaws!</div>
          </div>
        </div>

        <!-- 100m Speed Race + Arsenal & Brain -->
        <div class="dossier-two-col">
          <div class="widget-box">
            <h4>
              <span>⚡ Can You Outrun It? (100m Dash)</span>
              <button type="button" class="btn-fun btn-amber" id="btn-run-race" style="padding:0.22rem 0.6rem;font-size:0.76rem;">🏁 RACE!</button>
            </h4>
            <div class="race-track">
              <div class="race-lane">
                <span>🦖 ${esc(d.name.split(" ")[0])}</span>
                <div class="race-rail"><div class="race-runner" id="race-dino" style="background:#F43F5E;"></div></div>
                <span>${d.speedKmh} km/h</span>
              </div>
              <div class="race-lane">
                <span>🏃 You (Jog)</span>
                <div class="race-rail"><div class="race-runner" id="race-you" style="background:#38BDF8;"></div></div>
                <span>16 km/h</span>
              </div>
              <div class="race-lane">
                <span>⚡ Usain Bolt</span>
                <div class="race-rail"><div class="race-runner" id="race-bolt" style="background:#FBBF24;"></div></div>
                <span>44.7 km/h</span>
              </div>
            </div>
            <div id="race-verdict" style="margin-top:0.45rem;font-size:0.79rem;font-weight:700;color:var(--ink-soft);">
              ${d.speedKmh > 44.7
                ? "🚨 Faster than USAIN BOLT! Even the fastest human in history gets caught in open ground."
                : d.speedKmh > 18
                ? "🏃 Faster than an average human jogger (16 km/h)—don't rely on a straight-line sprint!"
                : "✅ Slower than an average human jogger (16 km/h)! A brisk jog gets you safely away."}
            </div>
          </div>

          <div class="widget-box">
            <h4>
              <span>🧠 Brain, Sound &amp; Natural Weapons</span>
              <span style="font-family:var(--font-mono);font-size:0.78rem;">Dino IQ: ${d.brainScore}/10</span>
            </h4>
            <div class="weapon-chips" style="margin-bottom:0.55rem;">
              ${d.weapons.map((w) => `<span class="weapon-chip">⚔️ ${esc(w)}</span>`).join("")}
            </div>
            <div style="font-size:0.81rem;margin-bottom:0.35rem;"><strong>🧠 Brainpower:</strong> ${esc(d.brainNote)}</div>
            <div style="font-size:0.81rem;"><strong>🔊 What It Sounded Like:</strong> ${esc(d.soundEstimate)}</div>
          </div>
        </div>

        <!-- Encyclopedic Natural History + Wild Random Facts -->
        <div class="dossier-two-col">
          <div class="widget-box">
            <h4>📖 Natural History &amp; Where It Lived</h4>
            <p style="margin:0 0 0.55rem;font-size:0.88rem;">${esc(d.overview)}</p>
            <div style="font-size:0.82rem;margin-bottom:0.35rem;"><strong>🌍 Modern Region:</strong> ${esc(d.region)} (${esc(d.country)})</div>
            <div style="font-size:0.82rem;margin-bottom:0.35rem;"><strong>🪨 Formations:</strong> ${esc(d.formations.join(", "))}</div>
            <div style="font-size:0.82rem;margin-bottom:0.35rem;"><strong>🌴 Ancient World:</strong> ${esc(d.paleoenvironment)}</div>
            <div style="font-size:0.82rem;"><strong>⛏️ Fossil Discovery:</strong> ${esc(d.fossilDiscovery)}</div>
          </div>

          <div class="widget-box" style="background:#FFFBEB;">
            <h4>🤯 Wild &amp; Random Dinosaur Facts</h4>
            <ul class="facts-list">
              ${d.weirdFacts.map((f) => `<li>${esc(f)}</li>`).join("")}
            </ul>
            <div style="margin-top:0.75rem;padding-top:0.55rem;border-top:1.5px dashed rgba(28,25,23,0.2);font-family:var(--font-mono);font-size:0.72rem;color:var(--muted);">
              <strong>Primary Literature:</strong> ${esc(d.sources.join(" · "))}
            </div>
          </div>
        </div>
      </div>
    `;

    // Wire up interactive widgets inside modal!
    const renderScale = (refKey) => {
      const ref = getRefSvg(refKey);
      const maxH = Math.max(d.heightM, ref.heightM, 1.8);
      const maxStagePx = 126;
      const dinoH = Math.max(22, Math.round((d.heightM / maxH) * maxStagePx));
      const refH = Math.max(18, Math.round((ref.heightM / maxH) * maxStagePx));
      const stage = document.getElementById("dossier-scale-stage");
      stage.innerHTML = `
        <div class="scale-unit">
          <div style="height:${refH}px;display:flex;align-items:flex-end;">
            ${ref.svg.replace("<svg ", `<svg style="height:${refH}px;width:auto;" `)}
          </div>
          <span>${esc(ref.label)} (${ref.heightM}m)</span>
        </div>
        <div class="scale-unit" style="color:${dm.dark};">
          <div style="height:${dinoH}px;display:flex;align-items:flex-end;">
            ${getDinoSvg(d.silhouette).replace("<svg ", `<svg style="height:${dinoH}px;width:auto;" `)}
          </div>
          <span>${esc(d.name.split(" ")[0])} (${d.heightM}m tall · ${d.lengthM}m long)</span>
        </div>
      `;
    };
    renderScale("human");
    document.getElementById("scale-ref-select").addEventListener("change", (e) => {
      DinoSound.click();
      renderScale(e.target.value);
    });

    // Jaw Crush Test buttons
    content.querySelectorAll(".crush-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = CRUSH_ITEMS.find((x) => x.id === btn.getAttribute("data-crush"));
        if (!item) return;
        const crushed = d.biteForceN >= item.reqN;
        DinoSound.crunch(crushed);
        const resEl = document.getElementById("crush-result");
        resEl.className = `crush-result ${crushed ? "smashed" : "survived"}`;
        resEl.innerHTML = crushed
          ? `💥 <strong>CRUSHED!</strong> (${d.biteForceN.toLocaleString()} N ≥ ${item.reqN.toLocaleString()} N needed) — ${esc(item.win)}`
          : `🛡️ <strong>SURVIVES!</strong> (${d.biteForceN.toLocaleString()} N &lt; ${item.reqN.toLocaleString()} N needed) — ${esc(item.fail)}`;
      });
    });

    // 100m Race Simulator
    const runRace = () => {
      DinoSound.click();
      const maxSpd = Math.max(d.speedKmh, 44.7, 16);
      const rDino = document.getElementById("race-dino");
      const rYou = document.getElementById("race-you");
      const rBolt = document.getElementById("race-bolt");
      rDino.style.transition = "none";
      rYou.style.transition = "none";
      rBolt.style.transition = "none";
      rDino.style.width = "4%";
      rYou.style.width = "4%";
      rBolt.style.width = "4%";
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          rDino.style.transition = "width 1.35s cubic-bezier(0.22,1,0.36,1)";
          rYou.style.transition = "width 1.35s cubic-bezier(0.22,1,0.36,1)";
          rBolt.style.transition = "width 1.35s cubic-bezier(0.22,1,0.36,1)";
          rDino.style.width = `${Math.max(12, Math.round((d.speedKmh / maxSpd) * 100))}%`;
          rYou.style.width = `${Math.max(12, Math.round((16 / maxSpd) * 100))}%`;
          rBolt.style.width = `${Math.max(12, Math.round((44.7 / maxSpd) * 100))}%`;
        });
      });
    };
    document.getElementById("btn-run-race").addEventListener("click", runRace);
    setTimeout(runRace, 150);

    // Speak name
    document.getElementById("btn-speak-dino").addEventListener("click", () => {
      DinoSound.speak(d.name);
    });

    // Fly to fossil beds on map
    document.getElementById("btn-fly-dino").addEventListener("click", () => {
      closeDossier();
      switchView("map");
      state.map.flyTo(d.lat, d.lng, 3.6);
      runRadarScan(d.lat, d.lng, d.locations[0].place, false);
    });

    // Send to VS Arena
    document.getElementById("btn-send-arena").addEventListener("click", () => {
      state.arenaA = d.id;
      document.getElementById("arena-select-a").value = d.id;
      closeDossier();
      switchView("arena");
      renderArena();
    });

    // Shareable deep link
    document.getElementById("btn-share-dino").addEventListener("click", (e) => {
      const url = `${window.location.origin}${window.location.pathname}?dino=${encodeURIComponent(d.id)}`;
      copyShareUrl(url, e.currentTarget);
    });

    if (ENCOUNTER_CLIPS.has(d.id)) {
      mountClip(
        document.getElementById("encounter-clip"),
        `encounter-${d.id}`,
        `Stylized illustration: ${d.name} in a modern town`
      );
    }

    updateUrlParam("dino", d.id);
    backdrop.classList.add("open");
    document.getElementById("dossier-modal").scrollTop = 0;
  }

  function closeDossier() {
    unmountClip(document.getElementById("encounter-clip"));
    document.getElementById("dossier-backdrop").classList.remove("open");
    updateUrlParam("dino", null);
  }

  // -------------------------------------------------------------------------
  // Head-to-Head Dino VS Battle Arena
  // -------------------------------------------------------------------------
  const ARENA_PRESETS = [
    { label: "🦖 T. rex vs Spinosaurus", a: "tyrannosaurus-rex", b: "spinosaurus-aegyptiacus" },
    { label: "🦏 Triceratops vs Giganotosaurus", a: "triceratops-horridus", b: "giganotosaurus-carolinii" },
    { label: "🛡️ Ankylosaurus vs Tarbosaurus", a: "ankylosaurus-magniventris", b: "tarbosaurus-bataar" },
    { label: "⚡ Utahraptor vs Deinonychus", a: "utahraptor-ostrommaysi", b: "deinonychus-antirrhopus" },
    { label: "🗡️ Stegosaurus vs Allosaurus", a: "stegosaurus-stenops", b: "allosaurus-fragilis" },
    { label: "🐂 Carnotaurus vs Albertosaurus", a: "carnotaurus-sastrei", b: "albertosaurus-sarcophagus" },
    { label: "🏔️ Argentinosaurus vs T. rex", a: "argentinosaurus-huinculensis", b: "tyrannosaurus-rex" },
    { label: "✂️ Therizinosaurus vs Maip", a: "therizinosaurus-cheloniformis", b: "maip-macrothorax" }
  ];

  function initArena() {
    const selA = document.getElementById("arena-select-a");
    const selB = document.getElementById("arena-select-b");
    const presetsEl = document.getElementById("arena-presets");

    const sorted = state.dinos.slice().sort((a, b) => a.name.localeCompare(b.name));
    const optsHtml = sorted
      .map((d) => `<option value="${esc(d.id)}">${esc(d.name)} (${d.biteForceN.toLocaleString()} N · ${formatWeight(d.weightKg)})</option>`)
      .join("");
    selA.innerHTML = optsHtml;
    selB.innerHTML = optsHtml;
    selA.value = state.arenaA;
    selB.value = state.arenaB;

    selA.addEventListener("change", () => {
      state.arenaA = selA.value;
      DinoSound.click();
      renderArena();
    });
    selB.addEventListener("change", () => {
      state.arenaB = selB.value;
      DinoSound.click();
      renderArena();
    });

    for (const p of ARENA_PRESETS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "city-chip";
      btn.textContent = p.label;
      btn.addEventListener("click", () => {
        state.arenaA = p.a;
        state.arenaB = p.b;
        selA.value = p.a;
        selB.value = p.b;
        DinoSound.click();
        renderArena();
      });
      presetsEl.appendChild(btn);
    }

    document.getElementById("btn-arena-random").addEventListener("click", () => {
      const i = Math.floor(Math.random() * state.dinos.length);
      let j = Math.floor(Math.random() * state.dinos.length);
      if (j === i) j = (i + 1) % state.dinos.length;
      state.arenaA = state.dinos[i].id;
      state.arenaB = state.dinos[j].id;
      selA.value = state.arenaA;
      selB.value = state.arenaB;
      DinoSound.victory();
      renderArena();
    });

    renderArena();
  }

  function renderArena() {
    const a = state.dinos.find((x) => x.id === state.arenaA) || state.dinos[0];
    const b = state.dinos.find((x) => x.id === state.arenaB) || state.dinos[1];

    // True relative height visual stage
    const maxH = Math.max(a.heightM, b.heightM, 2);
    const hA = Math.max(36, Math.round((a.heightM / maxH) * 155));
    const hB = Math.max(36, Math.round((b.heightM / maxH) * 155));

    document.getElementById("arena-stage").innerHTML = `
      <div class="arena-fighter-visual">
        <div class="arena-portrait-frame" style="border-color:#E11D48;">
          ${getDinoArtImg(a.silhouette, a.name, { eager: true })}
        </div>
        <span class="weapon-chip" style="background:#FFE4E6;">🔴 ${esc(a.name)} (${a.lengthM}m · ${formatWeight(a.weightKg)})</span>
      </div>
      <div class="arena-fighter-visual">
        <div class="arena-portrait-frame" style="border-color:#0284C7;">
          ${getDinoArtImg(b.silhouette, b.name, { eager: true, flip: true })}
        </div>
        <span class="weapon-chip" style="background:#E0F2FE;">🔵 ${esc(b.name)} (${b.lengthM}m · ${formatWeight(b.weightKg)})</span>
      </div>
    `;

    // Dual Comparison Bars
    const rows = [
      { label: "🦷 Bite Force", va: a.biteForceN, vb: b.biteForceN, fmt: (v) => `${v.toLocaleString()} N` },
      { label: "⚖️ Body Mass", va: a.weightKg, vb: b.weightKg, fmt: formatWeight },
      { label: "📏 Length", va: a.lengthM, vb: b.lengthM, fmt: (v) => `${v} m` },
      { label: "⚡ Top Speed", va: a.speedKmh, vb: b.speedKmh, fmt: (v) => `${v} km/h` },
      { label: "🧠 Dino IQ", va: a.brainScore, vb: b.brainScore, fmt: (v) => `${v}/10` },
      { label: "💀 Danger Rating", va: a.dangerScore, vb: b.dangerScore, fmt: (v) => `${v}/100` }
    ];

    document.getElementById("arena-stat-bars").innerHTML = rows
      .map((r) => {
        const mx = Math.max(r.va, r.vb, 1);
        const pA = Math.max(6, Math.round((r.va / mx) * 100));
        const pB = Math.max(6, Math.round((r.vb / mx) * 100));
        return `
          <div class="cmp-row">
            <div class="cmp-labels">
              <span style="color:var(--crimson);">${r.fmt(r.va)}</span>
              <span>${r.label}</span>
              <span style="color:var(--sky);">${r.fmt(r.vb)}</span>
            </div>
            <div class="cmp-dual-track">
              <div class="cmp-half left"><div class="cmp-bar-a" style="width:${pA}%"></div></div>
              <div class="cmp-half"><div class="cmp-bar-b" style="width:${pB}%"></div></div>
            </div>
          </div>
        `;
      })
      .join("");

    // Transparent Biomechanical Combat Power Score
    const combatScore = (d) => {
      const massTerm = Math.log10(d.weightKg + 1) * 18;
      const biteTerm = Math.log10(d.biteForceN + 1) * 14;
      const speedTerm = d.speedKmh * 0.32;
      const armorBonus = ["ankylosaur", "ceratopsian", "stegosaur"].includes(d.silhouette) ? 14 : 0;
      const predBonus = d.diet === "carnivore" ? 12 : d.diet === "piscivore" ? 7 : 0;
      return massTerm + biteTerm + speedTerm + armorBonus + predBonus;
    };

    const scoreA = combatScore(a);
    const scoreB = combatScore(b);
    const total = scoreA + scoreB;
    const oddsA = Math.round((scoreA / total) * 100);
    const oddsB = 100 - oddsA;
    const winner = scoreA >= scoreB ? a : b;
    const loser = scoreA >= scoreB ? b : a;
    const diff = Math.abs(scoreA - scoreB);

    const sameEra = Math.max(a.maEnd, b.maEnd) <= Math.min(a.maStart, b.maStart);
    const sameContinent = a.continent === b.continent;
    const realLifeNote =
      sameEra && sameContinent
        ? `✅ <strong>Real-life neighbors!</strong> Both lived in ${esc(a.continent)} around ${Math.round((Math.max(a.maEnd, b.maEnd) + Math.min(a.maStart, b.maStart)) / 2)} Ma—this brawl could genuinely have happened!`
        : `🕰️ <strong>Time-Machine Fantasy Brawl!</strong> In reality they were separated by ${
            sameContinent ? "millions of years" : `${esc(a.continent)} vs ${esc(b.continent)} and deep time`
          }.`;

    let reason = "";
    if (winner.weightKg > loser.weightKg * 2.5) {
      reason = `<strong>Weight-class knockout:</strong> At ${formatWeight(winner.weightKg)}, ${winner.name} outweighs ${loser.name} (${formatWeight(loser.weightKg)}) by ${(winner.weightKg / loser.weightKg).toFixed(1)}×!`;
    } else if (winner.biteForceN > loser.biteForceN * 1.8) {
      reason = `<strong>Jaw dominance:</strong> ${winner.name}'s ${winner.biteForceN.toLocaleString()} N bite overwhelms ${loser.name} (${loser.biteForceN.toLocaleString()} N) in a close-quarters clash.`;
    } else if (["ankylosaur", "ceratopsian", "stegosaur"].includes(winner.silhouette)) {
      reason = `<strong>Heavy armor &amp; defensive weaponry:</strong> ${winner.name}'s ${winner.weapons[0].toLowerCase()} makes closing in dangerously punishing for ${loser.name}.`;
    } else {
      reason = `<strong>Edge in reach &amp; agility:</strong> ${winner.name} combines ${winner.lengthM} m reach with ${winner.speedKmh} km/h mobility and ${winner.weapons[0].toLowerCase()}.`;
    }

    document.getElementById("arena-verdict-box").innerHTML = `
      <div style="font-family:var(--font-mono);font-size:0.74rem;font-weight:800;color:#92400E;text-transform:uppercase;">🏆 Biomechanical Matchup Forecast</div>
      <div style="font-family:var(--font-display);font-size:1.4rem;font-weight:800;line-height:1.15;">
        ${diff < 4 ? "🤝 TOO CLOSE TO CALL! Edge to " : "🏆 Favored Winner: "}${esc(winner.name)}
      </div>
      <div style="display:flex;gap:0.5rem;font-family:var(--font-mono);font-size:0.8rem;font-weight:800;">
        <span style="color:var(--crimson);">🔴 ${esc(a.name.split(" ")[0])}: ${oddsA}%</span>
        <span>·</span>
        <span style="color:var(--sky);">🔵 ${esc(b.name.split(" ")[0])}: ${oddsB}%</span>
      </div>
      <p style="margin:0;font-size:0.88rem;">${reason}</p>
      <div style="font-size:0.81rem;background:rgba(255,253,247,0.8);border:1.5px solid var(--ink);border-radius:8px;padding:0.5rem 0.65rem;">
        ${realLifeNote}
      </div>
      <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.25rem;">
        <button type="button" class="btn-fun" id="arena-open-a" style="font-size:0.78rem;padding:0.3rem 0.65rem;">Inspect ${esc(a.name.split(" ")[0])}</button>
        <button type="button" class="btn-fun" id="arena-open-b" style="font-size:0.78rem;padding:0.3rem 0.65rem;">Inspect ${esc(b.name.split(" ")[0])}</button>
        <button type="button" class="btn-fun btn-amber" id="arena-share-vs" style="font-size:0.78rem;padding:0.3rem 0.65rem;">🔗 Copy Battle Link</button>
      </div>
    `;

    document.getElementById("arena-open-a").addEventListener("click", () => openDossier(a));
    document.getElementById("arena-open-b").addEventListener("click", () => openDossier(b));
    document.getElementById("arena-share-vs").addEventListener("click", (e) => {
      const url = `${window.location.origin}${window.location.pathname}?vs=${encodeURIComponent(a.id)},${encodeURIComponent(b.id)}`;
      copyShareUrl(url, e.currentTarget);
    });
  }

  // -------------------------------------------------------------------------
  // Bite Force, Speed & Size Data Lab
  // -------------------------------------------------------------------------
  function renderDataLab() {
    // 1. Bite Force Leaderboard + Modern Animal Benchmarks
    const biteEl = document.getElementById("chart-bite");
    const biteItems = [
      ...state.dinos
        .slice()
        .sort((a, b) => b.biteForceN - a.biteForceN)
        .slice(0, 12)
        .map((d) => ({ name: d.name, val: d.biteForceN, color: DIET_META[d.diet].color, id: d.id })),
      { name: "🦈 Great White Shark (modern)", val: 18000, color: "#475569", benchmark: true },
      { name: "🐊 Saltwater Crocodile (modern)", val: 16400, color: "#475569", benchmark: true },
      { name: "🦛 Hippopotamus (modern)", val: 8100, color: "#475569", benchmark: true },
      { name: "🦁 African Lion (modern)", val: 2900, color: "#475569", benchmark: true },
      { name: "🧑 Human Bite (modern)", val: 700, color: "#0EA5E9", benchmark: true }
    ].sort((a, b) => b.val - a.val);

    const maxBite = 57000;
    biteEl.innerHTML = biteItems
      .map((it) => {
        const pct = Math.max(2, (it.val / maxBite) * 100);
        return `
          <div class="hbar-item${it.benchmark ? " benchmark" : ""}" ${it.id ? `data-id="${esc(it.id)}"` : ""}>
            <div class="hbar-name">${esc(it.name)}</div>
            <div class="hbar-track"><div class="hbar-fill" style="width:${pct.toFixed(1)}%;background:${it.color};"></div></div>
            <div class="hbar-val">${it.val.toLocaleString()} N</div>
          </div>
        `;
      })
      .join("");

    biteEl.querySelectorAll(".hbar-item[data-id]").forEach((el) => {
      el.addEventListener("click", () => {
        const d = state.dinos.find((x) => x.id === el.getAttribute("data-id"));
        if (d) {
          DinoSound.click();
          openDossier(d);
        }
      });
    });

    // 2. Speed Leaderboard + Human & Usain Bolt Benchmarks
    const speedEl = document.getElementById("chart-speed");
    const speedItems = [
      ...state.dinos
        .slice()
        .sort((a, b) => b.speedKmh - a.speedKmh)
        .slice(0, 12)
        .map((d) => ({ name: d.name, val: d.speedKmh, color: DIET_META[d.diet].color, id: d.id })),
      { name: "⚡ Usain Bolt Peak (modern)", val: 44.7, color: "#F59E0B", benchmark: true },
      { name: "🦖 Tyrannosaurus rex (reference)", val: 27, color: "#E11D48", id: "tyrannosaurus-rex" },
      { name: "🏃 Average Human Jog (modern)", val: 16, color: "#0EA5E9", benchmark: true },
      { name: "🦕 Argentinosaurus (heavyweight)", val: 8, color: "#059669", id: "argentinosaurus-huinculensis" }
    ];
    // Deduplicate by name
    const seenSpd = new Set();
    const dedupSpeed = speedItems
      .filter((x) => {
        if (seenSpd.has(x.name)) return false;
        seenSpd.add(x.name);
        return true;
      })
      .sort((a, b) => b.val - a.val);

    const maxSpd = 62;
    speedEl.innerHTML = dedupSpeed
      .map((it) => {
        const pct = Math.max(4, (it.val / maxSpd) * 100);
        return `
          <div class="hbar-item${it.benchmark ? " benchmark" : ""}" ${it.id ? `data-id="${esc(it.id)}"` : ""}>
            <div class="hbar-name">${esc(it.name)}</div>
            <div class="hbar-track"><div class="hbar-fill" style="width:${pct.toFixed(1)}%;background:${it.color};"></div></div>
            <div class="hbar-val">${it.val} km/h</div>
          </div>
        `;
      })
      .join("");

    speedEl.querySelectorAll(".hbar-item[data-id]").forEach((el) => {
      el.addEventListener("click", () => {
        const d = state.dinos.find((x) => x.id === el.getAttribute("data-id"));
        if (d) {
          DinoSound.click();
          openDossier(d);
        }
      });
    });

    // 3. Log-Scale Weight vs Length Scatterplot of ALL 125 Dinosaurs
    const wrap = document.getElementById("chart-scatter-wrap");
    const W = 940;
    const H = 340;
    const pad = { l: 64, r: 28, t: 22, b: 46 };
    const xScale = (lenM) => pad.l + (Math.min(38, lenM) / 38) * (W - pad.l - pad.r);
    const yScale = (kg) => {
      const logMin = Math.log10(0.3);
      const logMax = Math.log10(100000);
      const t = (Math.log10(Math.max(0.3, kg)) - logMin) / (logMax - logMin);
      return H - pad.b - t * (H - pad.t - pad.b);
    };

    const yTicks = [1, 10, 100, 1000, 10000, 75000];
    const xTicks = [0, 5, 10, 15, 20, 25, 30, 35];

    let gridSvg = "";
    for (const yv of yTicks) {
      const yy = yScale(yv);
      gridSvg += `<line x1="${pad.l}" y1="${yy.toFixed(1)}" x2="${W - pad.r}" y2="${yy.toFixed(1)}" stroke="#D6CEC0" stroke-dasharray="3 3"/>`;
      gridSvg += `<text x="${pad.l - 8}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="10" fill="#57534E">${yv >= 1000 ? yv / 1000 + "t" : yv + "kg"}</text>`;
    }
    for (const xv of xTicks) {
      const xx = xScale(xv);
      gridSvg += `<line x1="${xx.toFixed(1)}" y1="${pad.t}" x2="${xx.toFixed(1)}" y2="${H - pad.b}" stroke="#D6CEC0" stroke-dasharray="3 3"/>`;
      gridSvg += `<text x="${xx.toFixed(1)}" y="${H - pad.b + 16}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" fill="#57534E">${xv}m</text>`;
    }

    const labelIds = new Set([
      "tyrannosaurus-rex", "spinosaurus-aegyptiacus", "argentinosaurus-huinculensis",
      "patagotitan-mayorum", "velociraptor-mongoliensis", "yi-qi", "triceratops-horridus",
      "stegosaurus-stenops", "shantungosaurus-giganteus", "carnotaurus-sastrei"
    ]);

    let dotsSvg = "";
    for (const d of state.dinos) {
      const cx = xScale(d.lengthM);
      const cy = yScale(d.weightKg);
      const col = DIET_META[d.diet].color;
      const r = d.dangerScore >= 90 ? 6.5 : 5;
      dotsSvg += `<circle class="scatter-dot" data-id="${esc(d.id)}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${col}" fill-opacity="0.86" stroke="#1C1917" stroke-width="1.3" style="cursor:pointer;"><title>${esc(d.name)} — ${d.lengthM} m · ${formatWeight(d.weightKg)} · ${d.biteForceN.toLocaleString()} N · Danger ${d.dangerScore}/100</title></circle>`;
      if (labelIds.has(d.id)) {
        dotsSvg += `<text x="${(cx + 8).toFixed(1)}" y="${(cy + 3).toFixed(1)}" font-family="Plus Jakarta Sans, sans-serif" font-size="9.5" font-weight="800" fill="#1C1917" style="pointer-events:none;">${esc(d.name.split(" ")[0])}</text>`;
      }
    }

    wrap.innerHTML = `
      <svg class="scatter-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Scatterplot of all 125 dinosaurs by length and weight">
        ${gridSvg}
        <line x1="${pad.l}" y1="${H - pad.b}" x2="${W - pad.r}" y2="${H - pad.b}" stroke="#1C1917" stroke-width="2"/>
        <line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${H - pad.b}" stroke="#1C1917" stroke-width="2"/>
        <text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-family="Bricolage Grotesque, sans-serif" font-size="12" font-weight="800" fill="#1C1917">Total Body Length (meters) →</text>
        <text x="16" y="${H / 2}" text-anchor="middle" transform="rotate(-90 16 ${H / 2})" font-family="Bricolage Grotesque, sans-serif" font-size="12" font-weight="800" fill="#1C1917">Body Mass (log scale) →</text>
        ${dotsSvg}
      </svg>
    `;

    wrap.querySelectorAll(".scatter-dot").forEach((dot) => {
      dot.addEventListener("click", () => {
        const d = state.dinos.find((x) => x.id === dot.getAttribute("data-id"));
        if (d) {
          DinoSound.click();
          openDossier(d);
        }
      });
    });
  }

  // -------------------------------------------------------------------------
  // Mini-Game 1: Survive the Encounter! (Biomechanics Tactics)
  // -------------------------------------------------------------------------
  const SURVIVAL_SCENARIOS = [
    {
      dinoId: "tyrannosaurus-rex",
      setting: "A 12.3-meter Tyrannosaurus rex steps out from behind a suburban grocery store 40 meters away!",
      choices: [
        { text: "🧊 Freeze completely still—its vision is based on movement!", ok: false, why: "MYTH BUSTED! Real T. rex had binocular vision sharper than an eagle's and massive olfactory bulbs. Standing still just makes you a convenient stationary snack!" },
        { text: "🏢 Sprint into the narrow reinforced concrete stairwell of the parking garage!", ok: true, why: "SMART MOVE! T. rex topped out around ~27 km/h and weighed ~8.8 tons—it physically cannot squeeze inside tight concrete doorways or staircases." },
        { text: "🚗 Hide inside a compact hatchback car!", ok: false, why: "BAD IDEA! With 57,000 N of bone-crushing bite force, a compact car roof crushes like a soda can!" },
        { text: "🏊 Jump into a small park pond!", ok: false, why: "NOPE! T. rex had giant powerful legs and could easily wade into shallow water to scoop you out." }
      ]
    },
    {
      dinoId: "carnotaurus-sastrei",
      setting: "A horned Carnotaurus locks onto you across an open park field!",
      choices: [
        { text: "🏃 Sprint in a straight line as fast as you can!", ok: false, why: "CAUGHT! Carnotaurus's giant tail muscles powered ~50 km/h straight-line dragster sprints—faster than Usain Bolt!" },
        { text: "🔀 Zig-zag sharply around tight trees and concrete bollards!", ok: true, why: "SURVIVED! Carnotaurus's stiff sprint-tail gave it a sluggish turning radius—sharp 90° cuts and tight obstacles are your best defense!" },
        { text: "🥊 Try to wrestle its tiny arms!", ok: false, why: "Its arms were useless nubs—which is why it immediately chomped you with its rapid-snap bull-horned skull!" },
        { text: "🧍 Stare it down motionless!", ok: false, why: "Forward-facing eyes locked right onto you. Standing still gets you flattened at 50 km/h!" }
      ]
    },
    {
      dinoId: "spinosaurus-aegyptiacus",
      setting: "A 15-meter sail-backed Spinosaurus rises out of a misty river 30 meters away!",
      choices: [
        { text: "🚣 Dive into the river and swim to the opposite bank!", ok: false, why: "FATAL MISTAKE! With a giant eel-like paddle tail, dense diver bones, and pressure-sensing croc snout, water is its home turf!" },
        { text: "⛰️ Sprint UPHILL and far inland away from the shoreline!", ok: true, why: "GENIUS! Spinosaurus had relatively short hind legs built for wading and swimming—running uphill onto dry rugged terrain leaves it struggling!" },
        { text: "🎣 Toss your fishing rod and stand on the dock!", ok: false, why: "A 15-meter river monster with giant hooked fishing claws can swipe right across that dock." },
        { text: "📸 Walk closer to measure its 2-meter back sail!", ok: false, why: "12,500 N crocodile jaws say 'no close-up photos today!'" }
      ]
    },
    {
      dinoId: "stegosaurus-stenops",
      setting: "You accidentally hike up behind a 5-ton Stegosaurus munching ferns!",
      choices: [
        { text: "📸 Sneak right behind its tail for a dramatic rear photo!", ok: false, why: "SKEWERED! Its four 90 cm 'thagomizer' tail spikes swung at 50+ km/h and literally punched holes through Allosaurus hip bones!" },
        { text: "🏃 Jog calmly 25 meters away to its side and give it space!", ok: true, why: "SAFE! Stegosaurus was a plant-eater with a weaker bite than a human (~250 N) and a top speed of ~16 km/h—just stay out of tail range!" },
        { text: "🪵 Poke its back plates with a hiking stick!", ok: false, why: "Bad idea—you just turned a chill fern-muncher into a spinning 5-ton medieval mace!" },
        { text: "📢 Blast an airhorn right behind its hips!", ok: false, why: "Startling a 5-ton spiked herbivore from behind triggers a lightning defensive tail whip!" }
      ]
    },
    {
      dinoId: "ankylosaurus-magniventris",
      setting: "A 6-ton Ankylosaurus blocks your suburban bike path!",
      choices: [
        { text: "🚲 Ride fast right past its rear tail club!", ok: false, why: "SHINS SHATTERED! Biomechanics show its 40+ kg bone tail club delivered >10,000 N—easily snapping legs and bike frames!" },
        { text: "🚶 Lightly jog 15 meters around its front/side—it maxes out at 10 km/h!", ok: true, why: "EASY ESCAPE! Ankylosaurus topped out at a brisk human walk (10 km/h) and only eats ferns. Just respect the tail-swing arc!" },
        { text: "🪨 Throw pebbles at its eyelids!", ok: false, why: "Fun fact: Ankylosaurus literally had BONY ARMOR PLATES IN ITS EYELIDS! All you did was make it grumpy!" },
        { text: "🧗 Try to hop on its armored back for a ride!", ok: false, why: "You slid off its spiked osteoderms directly into range of the living wrecking ball!" }
      ]
    },
    {
      dinoId: "velociraptor-mongoliensis",
      setting: "A real-life feathered Velociraptor leaps out from behind a desert cactus!",
      choices: [
        { text: "😱 Assume it's 2 meters tall and can unlock your SUV doors!", ok: false, why: "Hollywood tricked you! Real Velociraptor was only turkey-sized (~18 kg) and definitely wasn't opening car doors—though freezing still lets it slash your calves!" },
        { text: "🎒 Shield your legs with your backpack, make loud noise, and kick firmly if it leaps!", ok: true, why: "SURVIVED! Real Velociraptor weighed ~18 kg (like a big wild turkey)—its 6.5 cm sickle claws are dangerous to bare legs, yet a prepared adult defending their shins can fend off a solitary one!" },
        { text: "🏃 Turn your back and run across open dunes!", ok: false, why: "At 40 km/h it easily catches your heels from behind!" },
        { text: "🐾 Reach down to pet the fluffy desert turkey!", ok: false, why: "650 N nip + razor toe-claws = instant ER trip!" }
      ]
    },
    {
      dinoId: "argentinosaurus-huinculensis",
      setting: "A 75-ton Argentinosaurus strolls straight down Main Street!",
      choices: [
        { text: "🚶 Calmly step 40 meters to the side and watch in awe!", ok: true, why: "100% SAFE! At 75 tons it topped out at a gentle 8 km/h walk and only cared about treetops. Just never stand underneath its descending feet!" },
        { text: "🚗 Race underneath its belly in a convertible!", ok: false, why: "One 15-ton footstep flattens your car without the titan even noticing a speed bump!" },
        { text: "🏃 Sprint frantically for 5 kilometers in panic!", ok: false, why: "Total cardio overkill—it walks slower than a light jog and has zero interest in chasing you!" },
        { text: "🌳 Climb the exact pine tree it's currently munching!", ok: false, why: "Congrats, you just volunteered to be accidentally swallowed as extra crunch on its salad!" }
      ]
    },
    {
      dinoId: "compsognathus-longipes",
      setting: "A single Compsognathus darts out from behind a European garden hedge!",
      choices: [
        { text: "🥾 Clap loudly and stomp your hiking boots!", ok: true, why: "EASY WIN! Real Compsognathus weighed just 3 kg (Chihuahua-sized!) and had ZERO venom—it bolts away at 60 km/h the second you stomp!" },
        { text: "💉 Panic about its deadly neurotoxin venom!", ok: false, why: "Pure movie fiction! There is zero fossil evidence of venom in Compsognathus." },
        { text: "🏃 Try to chase and catch it bare-handed!", ok: false, why: "It sprints ~60 km/h—faster than Usain Bolt—and you'll face-plant into the hedge while it laughs!" },
        { text: "📞 Call in a military tank battalion!", ok: false, why: "A little excessive for a 3-kilogram lizard-eating chicken!" }
      ]
    }
  ];

  function nextSurvivalRound() {
    const g = state.survGame;
    const pool = SURVIVAL_SCENARIOS.filter((s) => !g.current || s.dinoId !== g.current.dinoId);
    const sc = pool[Math.floor(Math.random() * pool.length)];
    const dino = state.dinos.find((d) => d.id === sc.dinoId) || state.dinos[0];
    g.current = sc;
    g.answered = false;

    const dm = DIET_META[dino.diet];
    document.getElementById("surv-prompt").innerHTML = `
      ${getDinoArtImg(dino.silhouette, dino.name)}
      <div>
        <div style="font-family:var(--font-mono);font-size:0.72rem;font-weight:800;color:${dm.color};">${esc(dino.name)} · 💀 Danger ${dino.dangerScore}/100</div>
        <div style="font-weight:800;font-size:0.95rem;margin-top:0.15rem;">${esc(sc.setting)}</div>
      </div>
    `;

    const shuffled = sc.choices.slice().sort(() => Math.random() - 0.5);
    const choicesEl = document.getElementById("surv-choices");
    choicesEl.innerHTML = shuffled
      .map((c, idx) => `<button type="button" class="choice-btn" data-idx="${idx}">${esc(c.text)}</button>`)
      .join("");

    const fb = document.getElementById("surv-feedback");
    fb.className = "game-feedback";
    fb.innerHTML = "";

    choicesEl.querySelectorAll(".choice-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (g.answered) return;
        g.answered = true;
        g.total++;
        const choice = shuffled[Number(btn.getAttribute("data-idx"))];
        choicesEl.querySelectorAll(".choice-btn").forEach((b, i) => {
          b.disabled = true;
          if (shuffled[i].ok) b.classList.add("correct");
        });
        if (choice.ok) {
          g.wins++;
          g.streak++;
          DinoSound.victory();
          fb.className = "game-feedback visible win";
          fb.innerHTML = `✅ <strong>YOU SURVIVED!</strong> ${esc(choice.why)}`;
        } else {
          g.streak = 0;
          btn.classList.add("wrong");
          DinoSound.crunch(true);
          fb.className = "game-feedback visible lose";
          fb.innerHTML = `☠️ <strong>MESOZOIC DOOM!</strong> ${esc(choice.why)}`;
        }
        document.getElementById("surv-streak").textContent = `🔥 Streak: ${g.streak}`;
        document.getElementById("surv-score-meta").textContent = `Survived: ${g.wins} / ${g.total}`;
      });
    });
  }

  // -------------------------------------------------------------------------
  // Mini-Game 2: Mystery Fossil Detective
  // -------------------------------------------------------------------------
  function getRankTitle(pts) {
    if (pts >= 80) return `👑 Mesozoic Legend (${pts} pts)`;
    if (pts >= 50) return `🏛️ Museum Director (${pts} pts)`;
    if (pts >= 25) return `⛏️ Lead Paleontologist (${pts} pts)`;
    if (pts >= 10) return `🦴 Fossil Hunter (${pts} pts)`;
    return `🧭 Field Intern (${pts} pts)`;
  }

  function nextDetectiveRound() {
    const g = state.detGame;
    const answer = state.dinos[Math.floor(Math.random() * state.dinos.length)];
    const distractors = state.dinos
      .filter((d) => d.id !== answer.id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    const options = [answer, ...distractors].sort(() => Math.random() - 0.5);

    g.current = { answer, options };
    g.clueLevel = 1;
    g.answered = false;

    renderDetectiveClues();

    const choicesEl = document.getElementById("det-choices");
    choicesEl.innerHTML = options
      .map((o) => `<button type="button" class="choice-btn" data-id="${esc(o.id)}">${esc(o.name)}<br><span style="font-size:0.74rem;color:var(--muted);">${esc(o.country)}</span></button>`)
      .join("");

    const fb = document.getElementById("det-feedback");
    fb.className = "game-feedback";
    fb.innerHTML = "";

    choicesEl.querySelectorAll(".choice-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (g.answered) return;
        g.answered = true;
        const pickedId = btn.getAttribute("data-id");
        choicesEl.querySelectorAll(".choice-btn").forEach((b) => {
          b.disabled = true;
          if (b.getAttribute("data-id") === answer.id) b.classList.add("correct");
        });
        if (pickedId === answer.id) {
          const ptsEarned = g.clueLevel === 1 ? 15 : g.clueLevel === 2 ? 10 : 5;
          g.score += ptsEarned;
          DinoSound.victory();
          fb.className = "game-feedback visible win";
          fb.innerHTML = `🎉 <strong>NAILED IT (+${ptsEarned} pts)!</strong> It's <strong>${esc(answer.name)}</strong> ("${esc(answer.nickname)}")!`;
        } else {
          btn.classList.add("wrong");
          DinoSound.crunch(true);
          fb.className = "game-feedback visible lose";
          fb.innerHTML = `🦴 <strong>Fossil Mismatch!</strong> That specimen was <strong>${esc(answer.name)}</strong> ("${esc(answer.nickname)}") from ${esc(answer.region)}.`;
        }
        document.getElementById("det-rank").textContent = getRankTitle(g.score);
      });
    });
  }

  function renderDetectiveClues() {
    const g = state.detGame;
    const d = g.current.answer;
    const genus = d.name.split(" ")[0];
    const stem = genus.length >= 7 ? genus.slice(0, Math.max(5, genus.length - 3)) : genus;
    const safeRegex = new RegExp(stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[a-z]*", "gi");
    const rawFact = d.weirdFacts[0].replace(safeRegex, "[REDACTED]");
    const clue1 = `<strong>Clue #1 (Field Fact):</strong> ${esc(rawFact)}`;
    const clue2 = `<strong>Clue #2 (Biomechanics):</strong> ${DIET_META[d.diet].emoji} ${DIET_META[d.diet].label} · ${d.lengthM} m long · ${formatWeight(d.weightKg)} · 🦷 ${d.biteForceN.toLocaleString()} N bite · 💀 Danger ${d.dangerScore}/100`;
    const clue3 = `<strong>Clue #3 (Dig Site):</strong> ${esc(d.period)} (${d.maStart}–${d.maEnd} Ma) · Excavated in <strong>${esc(d.region)}</strong> (${esc(d.formations[0])})`;

    let html = `<div style="font-size:0.88rem;display:flex;flex-direction:column;gap:0.45rem;"><div>${clue1}</div>`;
    if (g.clueLevel >= 2) html += `<div>${clue2}</div>`;
    if (g.clueLevel >= 3) html += `<div>${clue3}</div>`;
    html += `</div>`;
    document.getElementById("det-clues").innerHTML = html;
  }

  // -------------------------------------------------------------------------
  // Time-Machine Controls
  // -------------------------------------------------------------------------
  function setTimeMachine(ma) {
    state.filters.timeMa = ma;
    const maBadge = document.getElementById("tm-ma-label");
    const eraLbl = document.getElementById("tm-era-label");
    const climLbl = document.getElementById("tm-climate-label");

    if (ma === null) {
      maBadge.textContent = "ALL MESOZOIC (233–66 Ma)";
      eraLbl.textContent = "Showing all filtered species across 167 Myr";
      climLbl.textContent = "🌡️ Earth avg: +4°C to +10°C warmer than today · Zero polar ice caps";
    } else {
      maBadge.textContent = `${ma} Ma`;
      if (ma > 201) {
        eraLbl.textContent = "Late Triassic · Dawn of Dinosaurs on Pangaea";
        climLbl.textContent = "🏜️ Hot dry supercontinent interior · CO₂ ~1,500–2,000 ppm";
      } else if (ma > 174) {
        eraLbl.textContent = "Early Jurassic · Pangaea Begins Splitting";
        climLbl.textContent = "🌋 Post-extinction conifer boom · Antarctic forests thriving";
      } else if (ma > 145) {
        eraLbl.textContent = "Mid–Late Jurassic · Golden Age of Giant Sauropods";
        climLbl.textContent = "🦕 Atlantic opening · Stegosaurus, Allosaurus & Diplodocus roam";
      } else if (ma > 100) {
        eraLbl.textContent = "Early Cretaceous · Feathered Dinos & First Flowers!";
        climLbl.textContent = "🌸 Flowering plants emerge · Jehol feather paradise & Utahraptor";
      } else if (ma > 67) {
        eraLbl.textContent = "Late Cretaceous · Peak Dinosaur Diversity";
        climLbl.textContent = "🌊 Western Interior Seaway splits North America · T. rex, Spinosaurus & Titans";
      } else {
        eraLbl.textContent = "☄️ 66.0 Ma — CHICXULUB ASTEROID IMPACT!";
        climLbl.textContent = "💥 10–15 km asteroid strikes Yucatán · End of Non-Avian Dinosaurs (Birds survive!)";
        DinoSound.asteroid();
      }
    }
    updateEraBackdrop(ma);
    updateCinema(ma);
    applyFilters();
  }

  function toggleTimeLapse() {
    const btn = document.getElementById("btn-tm-play");
    if (state.timePlayTimer) {
      clearInterval(state.timePlayTimer);
      state.timePlayTimer = null;
      btn.textContent = "▶ Play Time-Lapse";
      return;
    }
    const slider = document.getElementById("tm-slider");
    let cur = state.filters.timeMa !== null && state.filters.timeMa > 67 ? state.filters.timeMa : 233;
    btn.textContent = "⏸ Pause";
    slider.value = String(cur);
    setTimeMachine(cur);

    state.timePlayTimer = setInterval(() => {
      cur -= 3;
      if (cur <= 66) {
        cur = 66;
        slider.value = "66";
        setTimeMachine(66);
        clearInterval(state.timePlayTimer);
        state.timePlayTimer = null;
        btn.textContent = "▶ Replay Time-Lapse";
        return;
      }
      slider.value = String(cur);
      setTimeMachine(cur);
    }, 320);
  }

  // -------------------------------------------------------------------------
  // UI Wiring: Navigation, Search, Filters, City Shortcuts, Geolocation
  // -------------------------------------------------------------------------
  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll(".mode-tab").forEach((t) => {
      t.classList.toggle("active", t.getAttribute("data-view") === viewName);
    });
    document.querySelectorAll(".atlas-view").forEach((v) => {
      v.classList.toggle("active", v.id === `view-${viewName}`);
    });
    const sharedControls = document.getElementById("shared-controls");
    if (sharedControls) {
      sharedControls.style.display = viewName === "map" || viewName === "encyclopedia" ? "" : "none";
    }
  }

  function buildCityShortcuts() {
    const container = document.getElementById("city-shortcuts");
    const featured = state.cities.filter((c) => c.featured);
    for (const c of featured) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "city-chip";
      btn.textContent = `${c.emoji || "📍"} ${c.name}`;
      btn.addEventListener("click", () => {
        DinoSound.radar();
        switchView("map");
        runRadarScan(c.lat, c.lng, `${c.name}, ${c.country}`, true);
      });
      container.appendChild(btn);
    }
  }

  function bindControls() {
    // Mode Tabs
    document.querySelectorAll(".mode-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        DinoSound.click();
        switchView(tab.getAttribute("data-view"));
      });
    });

    // Sound Toggle
    const btnSound = document.getElementById("btn-sound");
    btnSound.addEventListener("click", () => {
      DinoSound.enabled = !DinoSound.enabled;
      btnSound.textContent = DinoSound.enabled ? "🔊 FX: ON" : "🔇 FX: OFF";
      if (DinoSound.enabled) DinoSound.click();
    });

    // Surprise Dino Button
    document.getElementById("btn-surprise").addEventListener("click", () => {
      const d = state.dinos[Math.floor(Math.random() * state.dinos.length)];
      DinoSound.victory();
      if (state.view === "map" && state.map) {
        state.map.flyTo(d.lat, d.lng, 3.2);
        runRadarScan(d.lat, d.lng, d.locations[0].place, false);
      }
      openDossier(d);
    });

    // Geolocation Button ("Scan My Location!")
    document.getElementById("btn-locate").addEventListener("click", () => {
      switchView("map");
      if (!navigator.geolocation) {
        alert("Geolocation isn't available in this browser — click anywhere on the map or search your city!");
        return;
      }
      const btn = document.getElementById("btn-locate");
      btn.textContent = "📡 Locating…";
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          btn.textContent = "📍 Scan My Location";
          DinoSound.radar();
          runRadarScan(pos.coords.latitude, pos.coords.longitude, "Your Exact Backyard!", true);
        },
        () => {
          btn.textContent = "📍 Scan My Location";
          alert("Location access wasn't granted — click anywhere on the world map or search your city above!");
        },
        { timeout: 6000 }
      );
    });

    // Global Live Search (Dinosaurs + Cities + Formations!)
    const searchInput = document.getElementById("global-search");
    const dropdown = document.getElementById("search-dropdown");

    const updateSearchDropdown = () => {
      const q = searchInput.value.trim().toLowerCase();
      if (!q) {
        dropdown.classList.remove("open");
        dropdown.innerHTML = "";
        return;
      }

      const cityHits = state.cities
        .filter((c) => c.name.toLowerCase().includes(q) || c.country.toLowerCase().includes(q))
        .slice(0, 5);

      const dinoHits = state.dinos
        .filter(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            d.nickname.toLowerCase().includes(q) ||
            d.country.toLowerCase().includes(q) ||
            d.region.toLowerCase().includes(q) ||
            d.clade.toLowerCase().includes(q) ||
            d.formations.some((f) => f.toLowerCase().includes(q))
        )
        .slice(0, 8);

      if (cityHits.length === 0 && dinoHits.length === 0) {
        dropdown.innerHTML = `<div class="search-item"><span>No dinosaurs or cities found for "${esc(q)}"</span></div>`;
        dropdown.classList.add("open");
        return;
      }

      let html = "";
      for (const c of cityHits) {
        html += `
          <div class="search-item" data-type="city" data-lat="${c.lat}" data-lng="${c.lng}" data-label="${esc(c.name + ", " + c.country)}">
            <span><strong>📍 ${esc(c.name)}</strong>, ${esc(c.country)}</span>
            <span class="search-item-type" style="background:#FEF3C7;">SCAN CITY</span>
          </div>
        `;
      }
      for (const d of dinoHits) {
        const dm = DIET_META[d.diet];
        html += `
          <div class="search-item" data-type="dino" data-id="${esc(d.id)}">
            <span><strong>${esc(d.name)}</strong> · <span style="color:var(--muted);">${esc(d.country)} · ${d.biteForceN.toLocaleString()} N</span></span>
            <span class="search-item-type" style="background:${dm.bg};color:${dm.dark};">${dm.emoji} DINO</span>
          </div>
        `;
      }
      dropdown.innerHTML = html;
      dropdown.classList.add("open");

      dropdown.querySelectorAll(".search-item").forEach((el) => {
        el.addEventListener("click", () => {
          const type = el.getAttribute("data-type");
          dropdown.classList.remove("open");
          searchInput.value = "";
          if (type === "city") {
            DinoSound.radar();
            switchView("map");
            runRadarScan(
              Number(el.getAttribute("data-lat")),
              Number(el.getAttribute("data-lng")),
              el.getAttribute("data-label"),
              true
            );
          } else if (type === "dino") {
            const d = state.dinos.find((x) => x.id === el.getAttribute("data-id"));
            if (d) {
              DinoSound.click();
              if (state.view === "map" && state.map) state.map.flyTo(d.lat, d.lng, 3.4);
              openDossier(d);
            }
          }
        });
      });
    };

    searchInput.addEventListener("input", updateSearchDropdown);
    searchInput.addEventListener("focus", updateSearchDropdown);
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".search-box-wrap")) dropdown.classList.remove("open");
    });

    // Filter Pills
    document.querySelectorAll("[data-diet]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-diet]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.filters.diet = btn.getAttribute("data-diet");
        DinoSound.click();
        applyFilters();
      });
    });

    document.querySelectorAll("[data-era]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-era]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.filters.era = btn.getAttribute("data-era");
        DinoSound.click();
        applyFilters();
      });
    });

    document.querySelectorAll("[data-danger]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-danger]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.filters.danger = btn.getAttribute("data-danger");
        DinoSound.click();
        applyFilters();
      });
    });

    // Map Layers
    document.querySelectorAll("[data-layer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-layer");
        const active = !btn.classList.contains("active");
        btn.classList.toggle("active", active);
        DinoSound.click();
        if (state.map) state.map.setLayer(key, active);
      });
    });

    // Pin Color Mode Toggle (Diet vs Danger)
    const btnColor = document.getElementById("btn-colormode");
    btnColor.addEventListener("click", () => {
      const next = state.map.colorMode === "diet" ? "danger" : "diet";
      state.map.setColorMode(next);
      btnColor.textContent = next === "diet" ? "🎨 Color: Diet" : "🎨 Color: Danger";
      btnColor.classList.toggle("active", next === "danger");
      const legend = document.getElementById("map-legend");
      if (next === "diet") {
        legend.innerHTML = `
          <span><i class="legend-dot" style="background:#E11D48"></i>Carnivore</span>
          <span><i class="legend-dot" style="background:#059669"></i>Herbivore</span>
          <span><i class="legend-dot" style="background:#0284C7"></i>Piscivore</span>
          <span><i class="legend-dot" style="background:#7C3AED"></i>Omnivore</span>
        `;
      } else {
        legend.innerHTML = `
          <span><i class="legend-dot" style="background:#E11D48"></i>Apex (85+)</span>
          <span><i class="legend-dot" style="background:#EA580C"></i>High (65–84)</span>
          <span><i class="legend-dot" style="background:#F59E0B"></i>Caution (40–64)</span>
          <span><i class="legend-dot" style="background:#10B981"></i>Chill (&lt;40)</span>
        `;
      }
      DinoSound.click();
    });

    // Zoom Buttons
    document.getElementById("btn-zoom-in").addEventListener("click", () => {
      DinoSound.click();
      state.map.zoomBy(1.45);
    });
    document.getElementById("btn-zoom-out").addEventListener("click", () => {
      DinoSound.click();
      state.map.zoomBy(0.68);
    });
    document.getElementById("btn-zoom-reset").addEventListener("click", () => {
      DinoSound.click();
      state.map.resetView();
    });

    // Time Machine Slider
    const tmSlider = document.getElementById("tm-slider");
    tmSlider.addEventListener("input", () => {
      if (state.timePlayTimer) {
        clearInterval(state.timePlayTimer);
        state.timePlayTimer = null;
        document.getElementById("btn-tm-play").textContent = "▶ Play Time-Lapse";
      }
      setTimeMachine(Number(tmSlider.value));
    });
    document.getElementById("btn-tm-play").addEventListener("click", toggleTimeLapse);
    document.getElementById("btn-tm-all").addEventListener("click", () => {
      if (state.timePlayTimer) {
        clearInterval(state.timePlayTimer);
        state.timePlayTimer = null;
        document.getElementById("btn-tm-play").textContent = "▶ Play Time-Lapse";
      }
      DinoSound.click();
      setTimeMachine(null);
    });

    // Radar Radius Slider
    const radSlider = document.getElementById("radar-radius");
    radSlider.addEventListener("input", () => {
      state.radar.radiusKm = Number(radSlider.value);
      document.getElementById("radar-radius-val").textContent = `${state.radar.radiusKm.toLocaleString()} km`;
      updateRadarReport();
    });

    // Encyclopedia Sorters
    document.getElementById("ency-continent").addEventListener("change", (e) => {
      state.filters.continent = e.target.value;
      DinoSound.click();
      renderEncyclopedia();
    });
    document.getElementById("ency-sort").addEventListener("change", (e) => {
      state.filters.sort = e.target.value;
      DinoSound.click();
      renderEncyclopedia();
    });

    // Mini-Game Buttons
    document.getElementById("btn-surv-next").addEventListener("click", () => {
      DinoSound.click();
      nextSurvivalRound();
    });
    document.getElementById("btn-det-hint").addEventListener("click", () => {
      if (state.detGame.clueLevel < 3) {
        state.detGame.clueLevel++;
        DinoSound.click();
        renderDetectiveClues();
      }
    });
    document.getElementById("btn-det-next").addEventListener("click", () => {
      DinoSound.click();
      nextDetectiveRound();
    });

    // Dossier Close Controls
    document.getElementById("dossier-close").addEventListener("click", closeDossier);
    document.getElementById("dossier-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "dossier-backdrop") closeDossier();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDossier();
    });
  }

  // -------------------------------------------------------------------------
  // Deep-Linking & Share URL Helpers (?dino=, ?city=, ?vs=, ?tab=)
  // -------------------------------------------------------------------------
  function updateUrlParam(key, value) {
    try {
      const url = new URL(window.location.href);
      if (value) {
        url.searchParams.set(key, value);
      } else {
        url.searchParams.delete(key);
      }
      window.history.replaceState({}, "", url.toString());
    } catch (e) {}
  }

  function copyShareUrl(url, btnEl) {
    const orig = btnEl.textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        DinoSound.victory();
        btnEl.textContent = "✅ Link Copied!";
        setTimeout(() => (btnEl.textContent = orig), 1800);
      }).catch(() => {
        window.prompt("Copy share link:", url);
      });
    } else {
      window.prompt("Copy share link:", url);
    }
  }

  function handleInitialDeepLink() {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    if (tab && ["map", "encyclopedia", "arena", "lab", "games"].includes(tab)) {
      switchView(tab);
    }
    const vs = params.get("vs");
    if (vs && vs.includes(",")) {
      const [idA, idB] = vs.split(",").map((s) => s.trim());
      const foundA = state.dinos.find((d) => d.id === idA);
      const foundB = state.dinos.find((d) => d.id === idB);
      if (foundA && foundB) {
        state.arenaA = foundA.id;
        state.arenaB = foundB.id;
        document.getElementById("arena-select-a").value = foundA.id;
        document.getElementById("arena-select-b").value = foundB.id;
        switchView("arena");
        renderArena();
        return;
      }
    }
    const citySlug = params.get("city");
    if (citySlug) {
      const q = citySlug.toLowerCase();
      const c = state.cities.find(
        (x) => (x.slug && x.slug === q) || x.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") === q
      );
      if (c) {
        switchView("map");
        runRadarScan(c.lat, c.lng, `${c.name}, ${c.country}`, true);
      }
    }
    const dinoId = params.get("dino");
    if (dinoId) {
      const d = state.dinos.find((x) => x.id === dinoId);
      if (d) {
        if (state.map) state.map.flyTo(d.lat, d.lng, 3.4);
        runRadarScan(d.lat, d.lng, d.locations[0].place, false);
        openDossier(d);
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
