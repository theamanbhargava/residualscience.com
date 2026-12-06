/* =========================================================================
 * DINO ATLAS — Persistent Progression Spine (window.DinoProgress)
 * Versioned localStorage save (dino_atlas_save_v1), XP & 8 Paleontologist
 * Ranks, 20 data-derived Achievement Badges, Field Dex / Mastery tracking,
 * continent & era stamps, Daily Dino persistence, the topbar Expedition HUD
 * pill, stackable bottom-left toasts, the Expedition Passport modal, and
 * zero-dependency <canvas> PNG share cards (Passport + Backyard Certificate).
 * ========================================================================= */

(function (global) {
  "use strict";

  const STORAGE_KEY = "dino_atlas_save_v1";
  const SAVE_VERSION = 1;
  const SITE_URL = "https://residualscience.com/studies/dinosaur-atlas/";
  const DAILY_HISTORY_CAP = 400;

  const sound = () => (global.DinoArt && global.DinoArt.DinoSound) || null;
  const play = (fx, arg) => {
    const s = sound();
    if (s && typeof s[fx] === "function") s[fx](arg);
  };

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // -------------------------------------------------------------------------
  // Static progression tables
  // -------------------------------------------------------------------------
  const RANKS = [
    { min: 0, icon: "🧭", title: "Field Intern" },
    { min: 100, icon: "🦴", title: "Bone Spotter" },
    { min: 250, icon: "⛏️", title: "Quarry Scout" },
    { min: 500, icon: "🗺️", title: "Strata Cartographer" },
    { min: 900, icon: "🔬", title: "Biomechanics Fellow" },
    { min: 1500, icon: "🏛️", title: "Chief Curator" },
    { min: 2400, icon: "🦖", title: "Apex Paleontologist" },
    { min: 3600, icon: "👑", title: "Mesozoic Legend" }
  ];

  const CONTINENTS = [
    { key: "North America", abbr: "NA", icon: "🦖" },
    { key: "South America", abbr: "SA", icon: "🦕" },
    { key: "Europe", abbr: "EU", icon: "🏰" },
    { key: "Africa", abbr: "AF", icon: "🌴" },
    { key: "Asia", abbr: "AS", icon: "🏯" },
    { key: "Oceania", abbr: "OC", icon: "🦘" },
    { key: "Antarctica", abbr: "AN", icon: "🧊" }
  ];

  const ERAS = [
    { key: "Triassic", label: "Late Triassic", sub: "233–201 Ma", icon: "🌋", xp: 15 },
    { key: "Jurassic", label: "Jurassic", sub: "201–145 Ma", icon: "🌿", xp: 15 },
    { key: "Cretaceous", label: "Cretaceous", sub: "145–66 Ma", icon: "🌸", xp: 15 },
    { key: "Chicxulub", label: "Chicxulub Impact", sub: "66.0 Ma", icon: "☄️", xp: 25 }
  ];

  const STAT_KEYS = [
    "totalScans", "carRoofCrushed", "boltBeaten", "arenaBrawlWins", "gauntletBest", "blitzBest",
    "survivalBest", "survivalTotalWins", "detectiveBest", "paleoPinBest", "paleoPinSniper",
    "digsCompleted", "perfectDigs", "amberFound", "mythBusted", "dangerScans", "safeScans"
  ];

  const XP = { discover: 10, crush: 5, race: 5, mastered: 10, continent: 25, formation: 10 };

  // Species sets derived from the dataset at init() so every badge is verifiable.
  const sets = {
    all: new Set(),
    polar: new Set(),
    titans: new Set(),
    feathered: new Set(),
    myth: new Set(["velociraptor-mongoliensis", "compsognathus-longipes"]),
    byId: new Map()
  };

  /** Definitively-feathered classifier over the dataset's free-text `feathers` field. */
  function isFeathered(d) {
    const f = String(d.feathers || "").toLowerCase().trim();
    if (!/feather|fuzz|plumage|quill|filament|down|wing|bristle/.test(f)) return false;
    if (f.startsWith("no") || /^likely (mostly )?scal/.test(f)) return false;
    return !/unlikely|debated|uncertain|sparse/.test(f);
  }

  const countIn = (arr, set) => arr.reduce((n, id) => n + (set.has(id) ? 1 : 0), 0);

  // Each badge is a pure predicate over the save state (+ dataset sets), so the
  // shelf can never drift out of sync with what the player actually did.
  const BADGES = [
    { id: "first-bone", icon: "🦴", name: "First Bone", xp: 15, hint: "Open any species dossier to log your first discovery.", progress: (s) => [s.discovered.length, 1] },
    { id: "seven-continents", icon: "🌍", name: "Seven-Continent Scanner", xp: 60, hint: "Run your own Backyard Radar scans on all 7 continents.", progress: (s) => [s.continents.length, 7] },
    { id: "polar-expedition", icon: "🧊", name: "Polar Expedition", xp: 30, hint: "Discover a polar dinosaur (≥ 65° latitude or Antarctica).", progress: (s) => [countIn(s.discovered, sets.polar), 1] },
    { id: "time-traveler", icon: "⏳", name: "Time Traveler", xp: 40, hint: "Scrub the Time Machine through the Triassic, Jurassic, Cretaceous and the 66 Ma impact.", progress: (s) => [s.eras.length, 4] },
    { id: "car-crusher", icon: "🚗", name: "Car Crusher", xp: 30, hint: "Crush the Compact Car Roof (needs ≥ 40,000 N — only one species qualifies).", progress: (s) => [Math.min(1, s.stats.carRoofCrushed), 1] },
    { id: "faster-than-bolt", icon: "⚡", name: "Faster Than Bolt", xp: 25, hint: "Race a dinosaur faster than Usain Bolt (> 44.7 km/h) in a dossier.", progress: (s) => [Math.min(1, s.stats.boltBeaten), 1] },
    { id: "mythbuster", icon: "🎬", name: "Mythbuster", xp: 25, hint: "Discover Velociraptor or Compsognathus, or survive one of their encounters.", progress: (s) => [Math.min(1, countIn(s.discovered, sets.myth) + s.stats.mythBusted), 1] },
    { id: "backyard-daredevil", icon: "☠️", name: "Backyard Daredevil", xp: 25, hint: "Scan a backyard with a Danger Score of 95+ yourself.", progress: (s) => [Math.min(1, s.stats.dangerScans), 1] },
    { id: "safe-haven", icon: "😎", name: "Safe Haven", xp: 25, hint: "Scan a backyard with a Danger Score of 40 or lower yourself.", progress: (s) => [Math.min(1, s.stats.safeScans), 1] },
    { id: "titan-spotter", icon: "🦕", name: "Titan Spotter", xp: 40, hint: "Discover 5 of the mega-sauropods weighing 30 t or more.", progress: (s) => [countIn(s.discovered, sets.titans), 5] },
    { id: "feather-detective", icon: "🪶", name: "Feather Detective", xp: 30, hint: "Discover 5 dinosaurs with evidence of feathers.", progress: (s) => [countIn(s.discovered, sets.feathered), 5] },
    { id: "dex-30", icon: "📗", name: "Field Dex · 30", xp: 50, hint: "Log 30 species in your Field Dex.", progress: (s) => [s.discovered.length, 30] },
    { id: "dex-63", icon: "📘", name: "Half the Atlas", xp: 100, hint: "Log 63 species — half the Mesozoic Atlas.", progress: (s) => [s.discovered.length, 63] },
    { id: "dex-125", icon: "📙", name: "Complete Mesozoic Atlas", xp: 300, hint: "Log every species in the atlas.", progress: (s) => [s.discovered.length, Math.max(1, sets.all.size)] },
    { id: "arena-tactician", icon: "⚔️", name: "Arena Tactician", xp: 40, hint: "Win 3 Playable Tactical Brawls.", progress: (s) => [s.stats.arenaBrawlWins, 3] },
    { id: "king-mesozoic", icon: "🏆", name: "King of the Mesozoic", xp: 80, hint: "Clear all 5 rounds of an Arena Survival Gauntlet.", progress: (s) => [s.stats.gauntletBest, 5] },
    { id: "paleopin-sniper", icon: "🎯", name: "PaleoPin Sniper", xp: 40, hint: "Drop a PaleoPin within 300 km of a real fossil site.", progress: (s) => [Math.min(1, s.stats.paleoPinSniper), 1] },
    { id: "master-excavator", icon: "⛏️", name: "Master Excavator", xp: 40, hint: "Finish a Fossil Dig with ≥ 90% specimen integrity.", progress: (s) => [Math.min(1, s.stats.perfectDigs), 1] },
    { id: "daily-3", icon: "📅", name: "Daily Devotee", xp: 45, hint: "Reach a 3-day Daily Dino streak (or solve 3 Daily challenges).", progress: (s) => [Math.max(s.daily.bestStreak, s.daily.solvedCount), 3] },
    { id: "blitz-ace", icon: "🔥", name: "Blitz Ace", xp: 40, hint: "Hit a 10+ streak in Higher/Lower Biomechanics Blitz.", progress: (s) => [s.stats.blitzBest, 10] }
  ];
  const BADGE_BY_ID = new Map(BADGES.map((b) => [b.id, b]));
  const badgeEarned = (b, s) => {
    const [cur, max] = b.progress(s);
    return cur >= max;
  };

  // -------------------------------------------------------------------------
  // Versioned storage (falls back to in-memory state when storage is blocked)
  // -------------------------------------------------------------------------
  function defaultState() {
    const stats = {};
    for (const k of STAT_KEYS) stats[k] = 0;
    return {
      v: SAVE_VERSION,
      xp: 0,
      discovered: [],
      crushedDinos: [],
      racedDinos: [],
      continents: [],
      formations: [],
      eras: [],
      badges: [],
      stats,
      daily: { currentStreak: 0, bestStreak: 0, lastSolvedDate: null, solvedCount: 0, history: {} }
    };
  }

  const strArr = (v) => (Array.isArray(v) ? Array.from(new Set(v.filter((x) => typeof x === "string"))) : []);
  const num = (v) => (typeof v === "number" && isFinite(v) && v >= 0 ? v : 0);

  function sanitize(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== "object") return base;
    base.xp = num(raw.xp);
    for (const k of ["discovered", "crushedDinos", "racedDinos", "continents", "formations", "eras", "badges"]) {
      base[k] = strArr(raw[k]);
    }
    if (raw.stats && typeof raw.stats === "object") {
      for (const k of STAT_KEYS) base.stats[k] = num(raw.stats[k]);
    }
    const d = raw.daily;
    if (d && typeof d === "object") {
      base.daily.currentStreak = num(d.currentStreak);
      base.daily.bestStreak = num(d.bestStreak);
      base.daily.solvedCount = num(d.solvedCount);
      base.daily.lastSolvedDate = typeof d.lastSolvedDate === "string" ? d.lastSolvedDate : null;
      if (d.history && typeof d.history === "object") {
        for (const [key, e] of Object.entries(d.history)) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !e || typeof e !== "object") continue;
          base.daily.history[key] = {
            guesses: strArr(e.guesses).slice(0, 6),
            status: ["playing", "won", "lost"].includes(e.status) ? e.status : "playing",
            hints: { clade: !!(e.hints && e.hints.clade), silhouette: !!(e.hints && e.hints.silhouette) },
            rewarded: !!e.rewarded
          };
        }
      }
    }
    return base;
  }

  let storageOk = true;
  function loadState() {
    try {
      const txt = global.localStorage.getItem(STORAGE_KEY);
      return txt ? sanitize(JSON.parse(txt)) : defaultState();
    } catch (e) {
      storageOk = false;
      return defaultState();
    }
  }

  function persist() {
    if (!storageOk) return;
    try {
      const keys = Object.keys(state.daily.history).sort();
      while (keys.length > DAILY_HISTORY_CAP) delete state.daily.history[keys.shift()];
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      storageOk = false; // quota / privacy mode: keep playing in memory
    }
  }

  let state = defaultState();
  let ready = false;
  const listeners = new Set();
  let emitQueued = false;

  const clone = (o) => JSON.parse(JSON.stringify(o));

  function emit() {
    if (emitQueued) return;
    emitQueued = true;
    const flush = () => {
      emitQueued = false;
      renderHud();
      if (passportOpen) renderPassport();
      const snap = clone(state);
      listeners.forEach((fn) => {
        try {
          fn(snap);
        } catch (e) {
          console.error("DinoProgress listener failed:", e);
        }
      });
    };
    if (typeof global.queueMicrotask === "function") global.queueMicrotask(flush);
    else Promise.resolve().then(flush);
  }

  /** Persist, re-derive badges, notify listeners. Every mutation funnels through here. */
  function commit(opts) {
    evaluateBadges(opts && opts.silent);
    persist();
    emit();
  }

  // -------------------------------------------------------------------------
  // Ranks, XP & badges
  // -------------------------------------------------------------------------
  function getRank(xp) {
    const v = typeof xp === "number" ? xp : state.xp;
    let idx = 0;
    for (let i = 0; i < RANKS.length; i++) if (v >= RANKS[i].min) idx = i;
    const r = RANKS[idx];
    const next = RANKS[idx + 1] || null;
    const pct = next ? Math.min(100, Math.round(((v - r.min) / (next.min - r.min)) * 100)) : 100;
    return { idx, min: r.min, icon: r.icon, title: r.title, next, pct, xp: v };
  }

  function grantXP(amount, reason, opts) {
    const o = opts || {};
    const n = Math.round(Number(amount) || 0);
    if (n <= 0) return;
    const before = getRank().idx;
    state.xp += n;
    if (!o.silent && reason) toast({ icon: o.icon || "✨", title: `+${n} XP`, body: reason, tone: o.tone || "xp" });
    const after = getRank();
    if (after.idx > before && !o.silent) {
      play("badge");
      toast({ icon: after.icon, title: `Rank Up! ${after.title}`, body: after.next ? `Next: ${after.next.icon} ${after.next.title} at ${after.next.min.toLocaleString()} XP` : "You've reached the summit of paleontology!", tone: "rank" });
    }
  }

  function evaluateBadges(silent) {
    if (!ready) return;
    const owned = new Set(state.badges);
    for (const b of BADGES) {
      if (owned.has(b.id) || !badgeEarned(b, state)) continue;
      state.badges.push(b.id);
      owned.add(b.id);
      if (!silent) {
        play("badge");
        toast({ icon: b.icon, title: `Badge unlocked: ${b.name}`, body: `${b.hint.replace(/\.$/, "")} · +${b.xp} XP`, tone: "badge" });
      }
      grantXP(b.xp, null, { silent });
    }
  }

  // -------------------------------------------------------------------------
  // Continent classifier for radar stamps (bounding heuristics on lat/lng)
  // -------------------------------------------------------------------------
  function continentOf(lat, lng) {
    if (lat <= -60) return "Antarctica";
    // Greenland belongs to North America (matches the dataset's Issi saaneq).
    if (lat >= 59 && lng >= -75 && lng <= -10) return "North America";
    if (lng < -168 && lat > 50) return "Asia"; // Chukotka
    // Pacific islands
    if ((lng <= -140 || lng >= 150) && lat < 25 && lat > -60) return "Oceania";
    if (lng >= 110 && lat <= -10) return "Oceania";
    if (lng >= 131 && lat < 0) return "Oceania"; // New Guinea
    // Americas
    if (lng >= -168 && lng < -25) {
      if (lat >= 12.5) return "North America";
      if (lng <= -77.5 && lat >= 7) return "North America"; // Central America
      if (lng < -110) return "Oceania";
      return "South America";
    }
    // Africa vs Europe vs Asia
    const africaNorth =
      lng < -5.5 ? 35.95 : lng < 12 ? 37.4 : lng < 22 ? 34 : lng < 34.5 ? 33 : -90;
    if (lng >= -25 && lng <= 52 && lat < africaNorth && (lat < 12.5 || lng < 34.5)) return "Africa";
    if (lng >= -25 && lng <= 52 && lat < 12.5 && lng >= 34.5) return "Africa"; // Horn of Africa
    if (lng >= 26.5 && lng <= 45 && lat < 41.2 && lat >= 12.5) return "Asia"; // Anatolia / Levant
    if (lng > 45 && lat < 42) return "Asia";
    if (lng >= 60) return "Asia";
    if (lng >= 45 && lat < 47) return "Asia"; // Caspian / Kazakh steppe
    if (lat < 12.5) return lng < 52 ? "Africa" : "Asia";
    return "Europe";
  }

  // -------------------------------------------------------------------------
  // Public mutations
  // -------------------------------------------------------------------------
  const resolveDino = (dOrId) => (typeof dOrId === "string" ? sets.byId.get(dOrId) : dOrId && sets.byId.get(dOrId.id));
  const isMasteredState = (id) =>
    state.discovered.includes(id) && state.crushedDinos.includes(id) && state.racedDinos.includes(id);

  function checkMastered(d, wasMastered) {
    if (!wasMastered && isMasteredState(d.id)) {
      play("stamp");
      grantXP(XP.mastered, `⭐ Mastered ${d.name} (logged + crush-tested + raced)`, { icon: "⭐", tone: "stamp" });
    }
  }

  function discoverDino(dOrId, opts) {
    const o = opts || {};
    const d = resolveDino(dOrId);
    if (!d || state.discovered.includes(d.id)) return false;
    const wasMastered = isMasteredState(d.id);
    state.discovered.push(d.id);
    if (!o.silent) play("stamp");
    grantXP(XP.discover, `🦴 Logged in Field Dex: ${d.name} (${state.discovered.length}/${sets.all.size})`, {
      icon: "✓",
      tone: "stamp",
      silent: !!o.silent
    });
    checkMastered(d, wasMastered);
    commit();
    return true;
  }

  function recordCrush(dOrId, item, crushed) {
    const d = resolveDino(dOrId);
    if (!d) return;
    const wasMastered = isMasteredState(d.id);
    if (item && item.id === "car" && crushed) state.stats.carRoofCrushed += 1;
    if (!state.crushedDinos.includes(d.id)) {
      state.crushedDinos.push(d.id);
      grantXP(XP.crush, `🦷 Jaw crush test logged for ${d.name}`, { icon: "🦷" });
    }
    checkMastered(d, wasMastered);
    commit();
  }

  function recordRace(dOrId) {
    const d = resolveDino(dOrId);
    if (!d) return;
    const wasMastered = isMasteredState(d.id);
    if (d.speedKmh > 44.7) state.stats.boltBeaten += 1;
    if (!state.racedDinos.includes(d.id)) {
      state.racedDinos.push(d.id);
      grantXP(XP.race, `🏁 100 m race logged for ${d.name}`, { icon: "🏁" });
    }
    checkMastered(d, wasMastered);
    commit();
  }

  /** Called ONLY for genuine user-initiated radar scans (never the auto-boot scan). */
  function recordScan(scan) {
    if (!scan || typeof scan.lat !== "number" || typeof scan.lng !== "number") return;
    state.stats.totalScans += 1;
    if (typeof scan.danger === "number") {
      if (scan.danger >= 95) state.stats.dangerScans += 1;
      if (scan.danger <= 40) state.stats.safeScans += 1;
    }
    const cont = continentOf(scan.lat, scan.lng);
    if (cont && !state.continents.includes(cont)) {
      state.continents.push(cont);
      const meta = CONTINENTS.find((c) => c.key === cont);
      play("stamp");
      grantXP(XP.continent, `${meta ? meta.icon : "🌍"} Continent stamp: ${cont} (${state.continents.length}/7)`, { icon: "🛂", tone: "stamp" });
    }
    commit();
  }

  function recordEra(key) {
    const era = ERAS.find((e) => e.key === key);
    if (!era || state.eras.includes(key)) return;
    state.eras.push(key);
    play("stamp");
    grantXP(era.xp, `${era.icon} Era stamp: ${era.label} (${era.sub})`, { icon: "⏳", tone: "stamp" });
    commit();
  }

  function recordFormation(name) {
    if (!name || state.formations.includes(name)) return;
    state.formations.push(name);
    grantXP(XP.formation, `🪨 Landmark formation logged: ${name}`, { icon: "🪨", tone: "stamp" });
    commit();
  }

  function addXP(amount, reason, opts) {
    grantXP(amount, reason, opts);
    commit();
  }

  function bumpStat(key, delta) {
    if (!STAT_KEYS.includes(key)) return 0;
    state.stats[key] = Math.max(0, state.stats[key] + (typeof delta === "number" ? delta : 1));
    commit();
    return state.stats[key];
  }

  function setBest(key, value) {
    if (!STAT_KEYS.includes(key) || typeof value !== "number" || !isFinite(value)) return false;
    if (value <= state.stats[key]) return false;
    state.stats[key] = value;
    commit();
    return true;
  }

  // -------------------------------------------------------------------------
  // Daily Dino persistence
  // -------------------------------------------------------------------------
  function dayBefore(dateKey) {
    const t = Date.parse(`${dateKey}T00:00:00Z`) - 86400000;
    return new Date(t).toISOString().slice(0, 10);
  }

  function getDailyEntry(dateKey) {
    const e = state.daily.history[dateKey];
    return e ? clone(e) : null;
  }

  function saveDailyEntry(dateKey, entry) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !entry) return;
    const prev = state.daily.history[dateKey] || {};
    state.daily.history[dateKey] = {
      guesses: strArr(entry.guesses).slice(0, 6),
      status: ["playing", "won", "lost"].includes(entry.status) ? entry.status : "playing",
      hints: { clade: !!(entry.hints && entry.hints.clade), silhouette: !!(entry.hints && entry.hints.silhouette) },
      rewarded: !!prev.rewarded
    };
    commit();
  }

  function completeDaily(dateKey, won) {
    const d = state.daily;
    const entry = d.history[dateKey] || { guesses: [], status: "playing", hints: { clade: false, silhouette: false } };
    if (!entry.rewarded) {
      entry.rewarded = true;
      entry.status = won ? "won" : "lost";
      d.history[dateKey] = entry;
      if (won) {
        d.currentStreak = d.lastSolvedDate === dayBefore(dateKey) ? d.currentStreak + 1 : 1;
        d.lastSolvedDate = dateKey;
        d.solvedCount += 1;
        d.bestStreak = Math.max(d.bestStreak, d.currentStreak);
      } else {
        d.currentStreak = 0;
      }
      commit();
    }
    return { currentStreak: d.currentStreak, bestStreak: d.bestStreak, solvedCount: d.solvedCount };
  }

  function getDaily() {
    const d = state.daily;
    return { currentStreak: d.currentStreak, bestStreak: d.bestStreak, lastSolvedDate: d.lastSolvedDate, solvedCount: d.solvedCount };
  }

  // -------------------------------------------------------------------------
  // Toasts (bottom-left stack; never collides with the bottom-right cinema card)
  // -------------------------------------------------------------------------
  const TOAST_MAX = 4;
  const TOAST_MS = 4200;
  const reducedMotion = () => !!(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function toast(t) {
    const stack = document.getElementById("toast-stack");
    if (!stack || !t) return;
    const el = document.createElement("div");
    el.className = `atlas-toast tone-${t.tone || "info"}`;
    el.setAttribute("role", "status");
    el.innerHTML = `
      <span class="atlas-toast-icon" aria-hidden="true">${esc(t.icon || "✨")}</span>
      <span class="atlas-toast-text"><strong>${esc(t.title || "")}</strong>${t.body ? `<span>${esc(t.body)}</span>` : ""}</span>
      <button type="button" class="atlas-toast-close" aria-label="Dismiss notification">✕</button>
    `;
    const remove = () => {
      if (!el.isConnected) return;
      if (reducedMotion()) {
        el.remove();
        return;
      }
      el.classList.add("leaving");
      setTimeout(() => el.remove(), 220);
    };
    el.querySelector(".atlas-toast-close").addEventListener("click", remove);
    stack.appendChild(el);
    while (stack.children.length > TOAST_MAX) stack.firstElementChild.remove();
    let timer = setTimeout(remove, TOAST_MS);
    el.addEventListener("mouseenter", () => clearTimeout(timer));
    el.addEventListener("mouseleave", () => {
      clearTimeout(timer);
      timer = setTimeout(remove, 1800);
    });
  }

  // -------------------------------------------------------------------------
  // Topbar Expedition HUD pill
  // -------------------------------------------------------------------------
  function renderHud() {
    const pill = document.getElementById("hud-pill");
    if (!pill) return;
    const r = getRank();
    const total = sets.all.size || 125;
    pill.innerHTML = `
      <span class="hud-rank-icon" aria-hidden="true">${r.icon}</span>
      <span class="hud-rank-title">${esc(r.title)}</span>
      <span class="hud-sep" aria-hidden="true">·</span>
      <span class="hud-dex">🦴 ${state.discovered.length}/${total}</span>
      <span class="hud-sep" aria-hidden="true">·</span>
      <span class="hud-xp">${state.xp.toLocaleString()} XP</span>
      <span class="hud-bar" aria-hidden="true"><i style="width:${r.pct}%"></i></span>
    `;
    pill.setAttribute(
      "aria-label",
      `Open Expedition Passport: ${r.title}, ${state.discovered.length} of ${total} species logged, ${state.xp} XP`
    );
  }

  // -------------------------------------------------------------------------
  // Expedition Passport modal
  // -------------------------------------------------------------------------
  let passportOpen = false;
  let resetArmed = false;
  let lastFocus = null;

  function masteredCount() {
    return state.discovered.filter((id) => isMasteredState(id)).length;
  }

  function renderPassport() {
    const root = document.getElementById("passport-content");
    if (!root) return;
    const r = getRank();
    const total = sets.all.size || 125;
    const dexPct = Math.round((state.discovered.length / total) * 100);
    const s = state.stats;
    const d = state.daily;
    const earned = new Set(state.badges);

    const stamps = CONTINENTS.map((c, i) => {
      const got = state.continents.includes(c.key);
      return `
        <li class="psp-stamp ${got ? "got" : "locked"}" style="--tilt:${[-6, 4, -3, 7, -5, 3, -2][i]}deg">
          <span class="psp-stamp-icon" aria-hidden="true">${got ? c.icon : "?"}</span>
          <span class="psp-stamp-abbr">${c.abbr}</span>
          <span class="psp-stamp-name">${esc(c.key)}</span>
          <span class="psp-stamp-state">${got ? "SCANNED" : "Unscanned"}</span>
        </li>`;
    }).join("");

    const eras = ERAS.map((e) => {
      const got = state.eras.includes(e.key);
      return `<li class="psp-era ${got ? "got" : "locked"}"><span aria-hidden="true">${got ? e.icon : "·"}</span><b>${esc(e.label)}</b><small>${esc(e.sub)}</small></li>`;
    }).join("");

    const badges = BADGES.map((b) => {
      const got = earned.has(b.id);
      const [cur, max] = b.progress(state);
      return `
        <li class="psp-badge ${got ? "got" : "locked"}">
          <span class="psp-badge-icon" aria-hidden="true">${b.icon}</span>
          <span class="psp-badge-body">
            <b>${esc(b.name)}${got ? ' <span class="psp-check" aria-label="unlocked">✓</span>' : ""}</b>
            <small>${esc(b.hint)}</small>
            ${got ? `<em>+${b.xp} XP earned</em>` : `<em>${Math.min(cur, max)}/${max} · +${b.xp} XP</em>`}
          </span>
        </li>`;
    }).join("");

    const bests = [
      ["📅", "Daily Dino streak", `${d.currentStreak} (best ${d.bestStreak}, ${d.solvedCount} solved)`],
      ["📍", "PaleoPin best", s.paleoPinBest ? `${s.paleoPinBest.toLocaleString()} pts` : "—"],
      ["⛏️", "Fossil Digs", `${s.digsCompleted} completed · ${s.perfectDigs} S-grade · ${s.amberFound} amber`],
      ["⚡", "Blitz best streak", s.blitzBest || "—"],
      ["🏃", "Survival run best", s.survivalBest ? `${s.survivalBest} encounters (${s.survivalTotalWins} total)` : "—"],
      ["🦴", "Detective best", s.detectiveBest ? `${s.detectiveBest} pts` : "—"],
      ["⚔️", "Tactical Brawl wins", s.arenaBrawlWins],
      ["🏆", "Gauntlet best", `${s.gauntletBest}/5 rounds`],
      ["📡", "Radar scans", s.totalScans],
      ["🪨", "Landmark formations", `${state.formations.length}/17`]
    ]
      .map(([i, k, v]) => `<li><span aria-hidden="true">${i}</span><b>${esc(k)}</b><span>${esc(String(v))}</span></li>`)
      .join("");

    root.innerHTML = `
      <header class="psp-head">
        <div class="psp-emblem" aria-hidden="true">${r.icon}</div>
        <div class="psp-head-main">
          <div class="psp-kicker">🪪 Field Paleontologist Passport</div>
          <h2 class="psp-title" id="passport-title">${esc(r.title)}</h2>
          <div class="psp-xp-row">
            <span class="psp-xp">${state.xp.toLocaleString()} XP</span>
            <span class="psp-next">${r.next ? `${(r.next.min - state.xp).toLocaleString()} XP to ${r.next.icon} ${esc(r.next.title)}` : "Maximum rank reached"}</span>
          </div>
          <div class="psp-xp-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.pct}" aria-label="Progress to next rank"><i style="width:${r.pct}%"></i></div>
        </div>
      </header>

      <div class="psp-counters">
        <div class="psp-counter"><b>${state.discovered.length}<small>/${total}</small></b><span>🦴 Field Dex (${dexPct}%)</span></div>
        <div class="psp-counter"><b>${masteredCount()}</b><span>⭐ Mastered</span></div>
        <div class="psp-counter"><b>${state.badges.length}<small>/${BADGES.length}</small></b><span>🏅 Badges</span></div>
        <div class="psp-counter"><b>${d.currentStreak}</b><span>🔥 Daily Streak</span></div>
      </div>
      <p class="psp-note">⭐ <strong>Mastered</strong> = species logged in the Field Dex <em>and</em> jaw crush-tested <em>and</em> raced over 100 m in its dossier.</p>

      <section class="psp-section" aria-labelledby="psp-stamps-h">
        <h3 id="psp-stamps-h">🛂 Continent Stamps <small>${state.continents.length}/7 · earned by your own Backyard Radar scans</small></h3>
        <ul class="psp-stamps">${stamps}</ul>
        <ul class="psp-eras" aria-label="Era stamps">${eras}</ul>
      </section>

      <section class="psp-section" aria-labelledby="psp-badges-h">
        <h3 id="psp-badges-h">🏅 Badge Shelf <small>${state.badges.length}/${BADGES.length} unlocked</small></h3>
        <ul class="psp-badges">${badges}</ul>
      </section>

      <section class="psp-section" aria-labelledby="psp-bests-h">
        <h3 id="psp-bests-h">📒 Personal Bests Ledger</h3>
        <ul class="psp-bests">${bests}</ul>
      </section>

      <footer class="psp-actions">
        <button type="button" class="btn-fun btn-amber" id="psp-download">🪪 Download Field Passport Card (PNG)</button>
        <span class="psp-reset-wrap">
          <button type="button" class="btn-fun ${resetArmed ? "btn-crimson" : ""}" id="psp-reset">${resetArmed ? "⚠️ Confirm Reset" : "Reset Progress…"}</button>
          ${resetArmed ? '<button type="button" class="btn-fun" id="psp-reset-cancel">Cancel</button><span class="psp-reset-warn">This permanently erases XP, Dex, badges &amp; streaks on this device.</span>' : ""}
        </span>
        ${storageOk ? "" : '<span class="psp-reset-warn">⚠️ Browser storage is unavailable — progress lasts only for this visit.</span>'}
      </footer>
    `;

    root.querySelector("#psp-download").addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      const orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = "🖨️ Rendering card…";
      try {
        const canvas = await renderPassportCard();
        downloadCanvas(canvas, "dino-atlas-field-passport.png");
        btn.textContent = "✅ Passport saved!";
      } catch (err) {
        console.error("Passport card render failed:", err);
        btn.textContent = "⚠️ Could not render card";
      }
      setTimeout(() => {
        btn.disabled = false;
        btn.textContent = orig;
      }, 1800);
    });
    root.querySelector("#psp-reset").addEventListener("click", () => {
      if (!resetArmed) {
        resetArmed = true;
        renderPassport();
        const b = document.getElementById("psp-reset");
        if (b) b.focus();
        return;
      }
      resetArmed = false;
      resetProgress();
    });
    const cancel = root.querySelector("#psp-reset-cancel");
    if (cancel) {
      cancel.addEventListener("click", () => {
        resetArmed = false;
        renderPassport();
        const b = document.getElementById("psp-reset");
        if (b) b.focus();
      });
    }
  }

  function focusables(container) {
    return Array.from(
      container.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    ).filter((el) => el.offsetParent !== null);
  }

  function openPassport() {
    const backdrop = document.getElementById("passport-backdrop");
    if (!backdrop) return;
    lastFocus = document.activeElement;
    resetArmed = false;
    passportOpen = true;
    renderPassport();
    backdrop.classList.add("open");
    const modal = document.getElementById("passport-modal");
    if (modal) modal.scrollTop = 0;
    const close = document.getElementById("passport-close");
    if (close) close.focus();
    play("click");
  }

  function closePassport() {
    const backdrop = document.getElementById("passport-backdrop");
    if (!backdrop || !passportOpen) return;
    passportOpen = false;
    resetArmed = false;
    backdrop.classList.remove("open");
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  function resetProgress() {
    state = defaultState();
    persist();
    renderPassport();
    emit();
    toast({ icon: "🧹", title: "Progress reset", body: "Fresh field notebook — happy hunting!", tone: "warn" });
  }

  function bindChrome() {
    const pill = document.getElementById("hud-pill");
    if (pill) pill.addEventListener("click", openPassport);
    const close = document.getElementById("passport-close");
    if (close) close.addEventListener("click", closePassport);
    const backdrop = document.getElementById("passport-backdrop");
    if (backdrop) {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closePassport();
      });
    }
    // Capture phase so Escape closes ONLY the passport (not the dossier underneath).
    document.addEventListener(
      "keydown",
      (e) => {
        if (!passportOpen) return;
        if (e.key === "Escape") {
          e.stopPropagation();
          e.preventDefault();
          closePassport();
          return;
        }
        if (e.key === "Tab") {
          const modal = document.getElementById("passport-modal");
          const f = modal ? focusables(modal) : [];
          if (!f.length) return;
          const first = f[0];
          const last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      },
      true
    );
    // Keep multiple open tabs in sync.
    global.addEventListener("storage", (e) => {
      if (e.key !== STORAGE_KEY) return;
      state = loadState();
      emit();
    });
  }

  // -------------------------------------------------------------------------
  // Canvas share cards (1200×630, zero dependencies, same-origin art only)
  // -------------------------------------------------------------------------
  const C = {
    ink: "#1C1917",
    soft: "#44403C",
    muted: "#6B655E",
    paper: "#F7EFE0",
    paper2: "#FFFDF7",
    jungle: "#0E2326",
    amber: "#FBBF24",
    amberPale: "#FEF3C7",
    crimson: "#E11D48",
    emerald: "#059669",
    emeraldPale: "#D1FAE5",
    sky: "#0284C7"
  };
  const FONT_DISPLAY = '"Bricolage Grotesque", "Plus Jakarta Sans", system-ui, sans-serif';
  const FONT_SANS = '"Plus Jakarta Sans", system-ui, sans-serif';
  const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

  async function fontsReady() {
    if (!document.fonts || !document.fonts.ready) return;
    await Promise.race([document.fonts.ready, new Promise((res) => setTimeout(res, 1200))]);
  }

  function makeCanvas() {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    // Warm paper + dot grid
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, 1200, 630);
    ctx.fillStyle = "rgba(28,25,23,0.08)";
    for (let y = 11; y < 630; y += 22) for (let x = 11; x < 1200; x += 22) ctx.fillRect(x, y, 2, 2);
    return { canvas, ctx };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** Neo-brutalist box: hard offset shadow, fill, thick ink stroke. */
  function box(ctx, x, y, w, h, fill, opts) {
    const o = opts || {};
    const r = o.r != null ? o.r : 16;
    const sh = o.shadow != null ? o.shadow : 6;
    if (sh) {
      ctx.fillStyle = C.ink;
      roundRect(ctx, x + sh, y + sh, w, h, r);
      ctx.fill();
    }
    ctx.fillStyle = fill;
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.lineWidth = o.lw || 4;
    ctx.strokeStyle = C.ink;
    ctx.stroke();
  }

  function text(ctx, str, x, y, font, color, align) {
    ctx.font = font;
    ctx.fillStyle = color || C.ink;
    ctx.textAlign = align || "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(str, x, y);
  }

  function fitText(ctx, str, maxW, size, weight, family) {
    let s = size;
    ctx.font = `${weight} ${s}px ${family}`;
    while (s > 14 && ctx.measureText(str).width > maxW) {
      s -= 2;
      ctx.font = `${weight} ${s}px ${family}`;
    }
    return `${weight} ${s}px ${family}`;
  }

  function wrapLines(ctx, str, maxW, font, maxLines) {
    ctx.font = font;
    const words = String(str).split(/\s+/);
    const lines = [];
    let line = "";
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = w;
        if (lines.length === maxLines) break;
      } else {
        line = test;
      }
    }
    if (lines.length < maxLines && line) lines.push(line);
    if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
      lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…";
    }
    return lines;
  }

  function headerBar(ctx, title) {
    box(ctx, 28, 24, 1144, 74, C.jungle, { r: 18, shadow: 6 });
    text(ctx, title, 56, 72, `800 30px ${FONT_DISPLAY}`, "#FFFDF7");
    text(ctx, "residualscience.com", 1146, 70, `700 18px ${FONT_MONO}`, C.amber, "right");
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function renderPassportCard() {
    await fontsReady();
    const { canvas, ctx } = makeCanvas();
    const r = getRank();
    const total = sets.all.size || 125;
    headerBar(ctx, "🦖 DINO ATLAS · FIELD PALEONTOLOGIST PASSPORT");

    // Rank panel
    box(ctx, 28, 124, 520, 250, C.amberPale);
    ctx.fillStyle = C.paper2;
    ctx.beginPath();
    ctx.arc(118, 214, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = C.ink;
    ctx.stroke();
    text(ctx, r.icon, 118, 238, `64px ${FONT_SANS}`, C.ink, "center");
    text(ctx, "RANK", 202, 172, `800 16px ${FONT_MONO}`, "#92400E");
    text(ctx, r.title, 202, 212, fitText(ctx, r.title, 330, 38, 800, FONT_DISPLAY), C.ink);
    text(ctx, `${state.xp.toLocaleString()} XP`, 202, 250, `800 26px ${FONT_MONO}`, C.ink);
    box(ctx, 56, 300, 462, 26, "#E7E5E4", { r: 13, shadow: 0, lw: 3 });
    ctx.fillStyle = C.amber;
    roundRect(ctx, 58, 302, Math.max(10, 458 * (r.pct / 100)), 22, 11);
    ctx.fill();
    text(ctx, r.next ? `${(r.next.min - state.xp).toLocaleString()} XP to ${r.next.title}` : "Maximum rank reached", 56, 354, `700 17px ${FONT_SANS}`, C.soft);

    // Counter tiles
    const tiles = [
      [`${state.discovered.length}/${total}`, "Field Dex", C.emeraldPale],
      [`${masteredCount()}`, "Mastered", "#EDE9FE"],
      [`${state.badges.length}/${BADGES.length}`, "Badges", "#FFE4E6"],
      [`${state.daily.currentStreak}🔥`, "Daily streak", "#E0F2FE"]
    ];
    tiles.forEach(([v, label, fill], i) => {
      const x = 584 + (i % 2) * 300;
      const y = 124 + Math.floor(i / 2) * 128;
      box(ctx, x, y, 270, 108, fill);
      text(ctx, v, x + 22, y + 60, fitText(ctx, v, 230, 44, 800, FONT_DISPLAY), C.ink);
      text(ctx, label.toUpperCase(), x + 22, y + 90, `800 16px ${FONT_MONO}`, C.soft);
    });

    // Continent stamps
    box(ctx, 28, 400, 700, 196, C.paper2);
    text(ctx, `CONTINENT STAMPS · ${state.continents.length}/7`, 52, 434, `800 17px ${FONT_MONO}`, C.soft);
    CONTINENTS.forEach((c, i) => {
      const cx = 82 + i * 92;
      const cy = 510;
      const got = state.continents.includes(c.key);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(((i % 2 ? 1 : -1) * (3 + (i % 3) * 2) * Math.PI) / 180);
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.fillStyle = got ? "#FDE68A" : C.paper;
      ctx.fill();
      ctx.lineWidth = got ? 4 : 2.5;
      ctx.setLineDash(got ? [] : [6, 5]);
      ctx.strokeStyle = got ? C.crimson : C.muted;
      ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, got ? c.icon : "?", 0, 4, `${got ? 28 : 26}px ${FONT_SANS}`, got ? C.ink : C.muted, "center");
      text(ctx, c.abbr, 0, 28, `800 14px ${FONT_MONO}`, got ? C.crimson : C.muted, "center");
      ctx.restore();
    });
    const eraTxt = ERAS.map((e) => `${state.eras.includes(e.key) ? "✓" : "·"} ${e.key}`).join("   ");
    text(ctx, eraTxt, 52, 580, `700 15px ${FONT_MONO}`, C.soft);

    // Top badges
    box(ctx, 760, 400, 412, 196, C.paper2);
    text(ctx, "TOP BADGES", 784, 434, `800 17px ${FONT_MONO}`, C.soft);
    const top = BADGES.filter((b) => state.badges.includes(b.id)).sort((a, b) => b.xp - a.xp).slice(0, 6);
    if (!top.length) {
      text(ctx, "No badges yet — the hunt begins!", 784, 500, `700 19px ${FONT_SANS}`, C.muted);
    }
    top.forEach((b, i) => {
      const x = 784 + (i % 2) * 196;
      const y = 476 + Math.floor(i / 2) * 44;
      text(ctx, b.icon, x, y, `24px ${FONT_SANS}`, C.ink);
      text(ctx, b.name, x + 34, y - 3, fitText(ctx, b.name, 150, 17, 800, FONT_SANS), C.ink);
    });

    text(ctx, "Every fossil site, age & bite force grounded in peer-reviewed paleontology · residualscience.com/studies/dinosaur-atlas", 600, 620, `600 14px ${FONT_SANS}`, C.muted, "center");
    return canvas;
  }

  /**
   * Backyard Survival Certificate.
   * data = { label, lat, lng, danger, tier, neighbors, radiusKm, forecast, topMenace: {name, biteForceN, silhouette, dangerScore} }
   */
  async function renderBackyardCard(data) {
    await fontsReady();
    const { canvas, ctx } = makeCanvas();
    headerBar(ctx, "🦖 DINO ATLAS · BACKYARD SURVIVAL CERTIFICATE");
    const latStr = data.lat >= 0 ? `${data.lat.toFixed(2)}°N` : `${(-data.lat).toFixed(2)}°S`;
    const lngStr = data.lng >= 0 ? `${data.lng.toFixed(2)}°E` : `${(-data.lng).toFixed(2)}°W`;

    // Location + danger panel
    box(ctx, 28, 124, 640, 300, C.amberPale);
    text(ctx, "📡 PREHISTORIC BACKYARD RADAR", 56, 164, `800 17px ${FONT_MONO}`, "#92400E");
    text(ctx, data.label, 56, 214, fitText(ctx, data.label, 580, 44, 800, FONT_DISPLAY), C.ink);
    text(ctx, `${latStr}, ${lngStr} · ${data.neighbors} Mesozoic neighbors within ${data.radiusKm.toLocaleString()} km`, 56, 248, fitText(ctx, `${latStr}, ${lngStr} · ${data.neighbors} Mesozoic neighbors within ${data.radiusKm.toLocaleString()} km`, 580, 18, 700, FONT_MONO), C.soft);
    text(ctx, `${data.danger}`, 56, 336, `800 82px ${FONT_DISPLAY}`, data.danger >= 85 ? C.crimson : data.danger >= 58 ? "#B45309" : C.emerald);
    ctx.font = `800 82px ${FONT_DISPLAY}`;
    const w = ctx.measureText(`${data.danger}`).width;
    text(ctx, "/100 DANGER", 66 + w, 334, `800 22px ${FONT_MONO}`, C.soft);
    box(ctx, 380, 296, 260, 44, C.paper2, { r: 10, shadow: 3, lw: 3 });
    text(ctx, data.tier, 510, 326, fitText(ctx, data.tier, 236, 20, 800, FONT_MONO), C.ink, "center");
    // Danger meter
    box(ctx, 56, 364, 584, 32, "#E7E5E4", { r: 16, shadow: 0, lw: 3 });
    const grad = ctx.createLinearGradient(58, 0, 638, 0);
    grad.addColorStop(0, "#10B981");
    grad.addColorStop(0.5, "#F59E0B");
    grad.addColorStop(1, C.crimson);
    ctx.fillStyle = grad;
    roundRect(ctx, 58, 366, Math.max(14, 580 * (data.danger / 100)), 28, 14);
    ctx.fill();

    // Top menace panel with same-origin paleoart
    box(ctx, 700, 124, 472, 300, C.paper2);
    text(ctx, "☠️ TOP LOCAL MENACE", 724, 164, `800 17px ${FONT_MONO}`, C.crimson);
    const tm = data.topMenace;
    if (tm) {
      const img = await loadImage(global.DinoArt ? global.DinoArt.getDinoArtUrl(tm.silhouette) : "");
      if (img) {
        ctx.save();
        roundRect(ctx, 724, 180, 424, 168, 12);
        ctx.clip();
        const scale = Math.max(424 / img.width, 168 / img.height);
        const iw = img.width * scale;
        const ih = img.height * scale;
        ctx.drawImage(img, 724 + (424 - iw) / 2, 180 + (168 - ih) / 2, iw, ih);
        ctx.restore();
        ctx.lineWidth = 3;
        ctx.strokeStyle = C.ink;
        roundRect(ctx, 724, 180, 424, 168, 12);
        ctx.stroke();
      }
      text(ctx, tm.name, 724, 384, fitText(ctx, tm.name, 424, 28, 800, FONT_DISPLAY), C.ink);
      text(ctx, `🦷 ${tm.biteForceN.toLocaleString()} N bite · 💀 ${tm.dangerScore}/100`, 724, 410, `700 17px ${FONT_MONO}`, C.soft);
    }

    // Forecast
    box(ctx, 28, 452, 1144, 128, data.danger >= 85 ? "#FFE4E6" : data.danger >= 58 ? C.amberPale : C.emeraldPale);
    text(ctx, "⏱️ SURVIVAL FORECAST", 56, 488, `800 17px ${FONT_MONO}`, C.soft);
    wrapLines(ctx, data.forecast, 1084, `700 22px ${FONT_SANS}`, 2).forEach((ln, i) => {
      text(ctx, ln, 56, 524 + i * 30, `700 22px ${FONT_SANS}`, C.ink);
    });
    text(ctx, "Playful biomechanical thought experiment built on real fossil coordinates & measurements · residualscience.com/studies/dinosaur-atlas", 600, 618, `600 14px ${FONT_SANS}`, C.muted, "center");
    return canvas;
  }

  function downloadCanvas(canvas, filename) {
    const name = filename || "dino-atlas-card.png";
    const fallback = () => {
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    };
    if (!canvas.toBlob) {
      fallback();
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) {
        fallback();
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, "image/png");
  }

  function copyText(str, btnEl) {
    const flash = (ok) => {
      if (!btnEl) return;
      const orig = btnEl.dataset.origLabel || btnEl.textContent;
      btnEl.dataset.origLabel = orig;
      btnEl.textContent = ok ? "✅ Copied!" : "📋 Copy manually";
      setTimeout(() => {
        btnEl.textContent = orig;
        delete btnEl.dataset.origLabel;
      }, 1800);
    };
    const manual = () => {
      global.prompt("Copy this:", str);
      flash(false);
      return false;
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(str).then(
        () => {
          play("victory");
          flash(true);
          return true;
        },
        () => manual()
      );
    }
    return Promise.resolve(manual());
  }

  // -------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------
  function init(opts) {
    const dinos = (opts && opts.dinos) || [];
    sets.all = new Set(dinos.map((d) => d.id));
    sets.byId = new Map(dinos.map((d) => [d.id, d]));
    sets.polar = new Set(
      dinos
        .filter((d) => Math.abs(d.lat) >= 65 || d.continent === "Antarctica" || d.id === "leaellynasaura-amicagraphica")
        .map((d) => d.id)
    );
    sets.titans = new Set(dinos.filter((d) => d.weightKg >= 30000).map((d) => d.id));
    sets.feathered = new Set(dinos.filter(isFeathered).map((d) => d.id));
    state = loadState();
    ready = true;
    // Silently reconcile badges for saves made before a badge existed.
    evaluateBadges(true);
    persist();
    bindChrome();
    renderHud();
    emit();
  }

  global.DinoProgress = {
    init,
    get ready() {
      return ready;
    },
    RANKS,
    BADGES,
    CONTINENTS,
    ERAS,
    STORAGE_KEY,
    SITE_URL,
    continentOf,
    getRank,
    getState: () => clone(state),
    isDiscovered: (id) => state.discovered.includes(id),
    isMastered: (id) => isMasteredState(id),
    discoveredCount: () => state.discovered.length,
    masteredCount,
    totalSpecies: () => sets.all.size,
    featheredCount: () => sets.feathered.size,
    discoverDino,
    recordCrush,
    recordRace,
    recordScan,
    recordEra,
    recordFormation,
    addXP,
    bumpStat,
    setBest,
    getStat: (key) => (STAT_KEYS.includes(key) ? state.stats[key] : 0),
    getDailyEntry,
    saveDailyEntry,
    completeDaily,
    getDaily,
    toast,
    onChange(fn) {
      if (typeof fn !== "function") return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    openPassport,
    closePassport,
    isPassportOpen: () => passportOpen,
    renderPassportCard,
    renderBackyardCard,
    downloadCanvas,
    copyText
  };
})(window);
