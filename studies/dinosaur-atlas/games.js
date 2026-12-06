/* =========================================================================
 * DINO ATLAS — ARCADE (window.DinoGames)
 * Tabbed arcade shell + Daily Dino Challenge ("Dino-dle") +
 * Survive the Encounter! (3-Heart Run) + Mystery Fossil Detective.
 * Other modes (PaleoPin, Fossil Dig, Blitz) plug in via DinoGames.registerMode().
 * Every number shown comes straight from data/dinosaurs.json.
 * ========================================================================= */

(function (global) {
  "use strict";

  // =========================================================================
  // 1. Shared utilities (exposed as DinoGames.util)
  // =========================================================================
  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatWeight(kg) {
    if (kg >= 1000) return `${(kg / 1000).toFixed(kg >= 10000 ? 0 : 1)} t`;
    if (kg < 10) return `${kg.toFixed(1)} kg`;
    return `${Math.round(kg)} kg`;
  }

  function formatNum(n) {
    return Number(n).toLocaleString("en-US");
  }

  /** FNV-1a 32-bit string hash. */
  function hashString(str) {
    let h = 0x811c9dc5;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  /** Small, fast, deterministic PRNG → function returning floats in [0, 1). */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Returns a shuffled copy (Fisher–Yates). */
  function shuffle(arr, rnd) {
    const r = rnd || Math.random;
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function pick(arr, rnd) {
    const r = rnd || Math.random;
    return arr[Math.floor(r() * arr.length)];
  }

  function reducedMotion() {
    return !!(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  let dinoIndex = new Map();
  function dinoById(id) {
    return dinoIndex.get(id) || null;
  }

  function escRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function isTypingTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
  }

  function art() {
    return global.DinoArt;
  }

  function sound(name, arg) {
    const s = global.DinoArt && global.DinoArt.DinoSound;
    if (s && typeof s[name] === "function") s[name](arg);
  }

  function progress() {
    return global.DinoProgress;
  }

  function safeCall(fn, label, ...args) {
    if (typeof fn !== "function") return undefined;
    try {
      return fn(...args);
    } catch (err) {
      console.error(`[DinoGames] ${label} failed:`, err);
      return undefined;
    }
  }

  const util = { esc, formatWeight, shuffle, mulberry32, hashString, pick, reducedMotion, dinoById };

  // =========================================================================
  // 2. Arcade shell — banner, personal bests, mode tabs, lazy panels
  // =========================================================================
  const modes = {};
  const shell = {
    ctx: null,
    root: null,
    els: {},
    current: null,
    mounted: new Set(),
    panels: new Map(),
    tabVisible: false,
    pendingShowOpts: null,
    pendingOpen: null,
    unsubscribe: null
  };

  function sortedModeKeys() {
    return Object.keys(modes).sort((a, b) => (modes[a].order || 99) - (modes[b].order || 99));
  }

  function registerMode(key, def) {
    if (!key || !def || typeof def.mount !== "function") {
      console.error(`[DinoGames] registerMode("${key}") needs a def with a mount() function.`);
      return;
    }
    modes[key] = def;
    if (shell.root) renderTabs();
  }

  function init(ctx) {
    shell.ctx = ctx || {};
    DinoGames.ctx = shell.ctx;
    dinoIndex = new Map((shell.ctx.dinos || []).map((d) => [d.id, d]));
    daily.pool = (shell.ctx.dinos || []).slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

    const root = global.document && global.document.getElementById("games-root");
    if (!root) return;
    shell.root = root;
    buildShell();

    const P = progress();
    if (P && typeof P.onChange === "function") {
      shell.unsubscribe = P.onChange(() => renderStatus());
    }

    if (shell.pendingOpen) {
      const { key, opts } = shell.pendingOpen;
      shell.pendingOpen = null;
      openMode(key, opts);
    }
  }

  function buildShell() {
    shell.root.innerHTML = `
      <div class="arcade">
        <section class="arcade-banner" aria-label="Daily Dino Challenge status">
          <div class="arcade-banner-icon" aria-hidden="true">📅</div>
          <div class="arcade-banner-main">
            <div class="arcade-kicker">Daily Dino Challenge</div>
            <div class="arcade-banner-title" data-ref="bannerTitle"></div>
            <div class="arcade-banner-sub" data-ref="bannerSub"></div>
          </div>
          <button type="button" class="btn-fun btn-amber arcade-banner-cta" data-ref="bannerCta">▶ Play Today's Challenge</button>
        </section>
        <div class="arcade-bests" data-ref="bests" aria-label="Your personal bests"></div>
        <div class="arcade-tabs" role="tablist" aria-label="Arcade game modes" data-ref="tabs"></div>
        <div class="arcade-panels" data-ref="panels"></div>
      </div>
    `;
    shell.root.querySelectorAll("[data-ref]").forEach((el) => {
      shell.els[el.getAttribute("data-ref")] = el;
    });

    shell.els.bannerCta.addEventListener("click", () => {
      sound("click");
      openMode("daily", { today: true });
      shell.els.panels.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
    });

    shell.els.tabs.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-mode]");
      if (!btn) return;
      sound("click");
      openMode(btn.getAttribute("data-mode"), {});
    });

    shell.els.tabs.addEventListener("keydown", (e) => {
      const keys = sortedModeKeys();
      const idx = keys.indexOf(shell.current);
      let next = null;
      if (e.key === "ArrowRight") next = keys[(idx + 1) % keys.length];
      else if (e.key === "ArrowLeft") next = keys[(idx - 1 + keys.length) % keys.length];
      else if (e.key === "Home") next = keys[0];
      else if (e.key === "End") next = keys[keys.length - 1];
      if (!next) return;
      e.preventDefault();
      openMode(next, {});
      const btn = shell.els.tabs.querySelector(`[data-mode="${next}"]`);
      if (btn) btn.focus();
    });

    renderTabs();
    renderStatus();
  }

  function renderTabs() {
    if (!shell.els.tabs) return;
    shell.els.tabs.innerHTML = sortedModeKeys()
      .map((key) => {
        const def = modes[key];
        const selected = key === shell.current;
        return `<button type="button" role="tab" class="arcade-tab" id="arcade-tab-${esc(key)}"
            data-mode="${esc(key)}" aria-controls="arcade-panel-${esc(key)}"
            aria-selected="${selected}" tabindex="${selected || (!shell.current && def.order === 1) ? 0 : -1}">
            <span class="arcade-tab-icon" aria-hidden="true">${esc(def.icon || "🎮")}</span>
            <span class="arcade-tab-label">${esc(def.label || key)}</span>
          </button>`;
      })
      .join("");
  }

  function ensurePanel(key) {
    let panel = shell.panels.get(key);
    if (!panel) {
      panel = global.document.createElement("div");
      panel.className = `arcade-panel arcade-panel-${key}`;
      panel.id = `arcade-panel-${key}`;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", `arcade-tab-${key}`);
      panel.hidden = true;
      shell.els.panels.appendChild(panel);
      shell.panels.set(key, panel);
    }
    return panel;
  }

  function openMode(key, opts) {
    const options = opts || {};
    if (!modes[key]) key = modes.daily ? "daily" : sortedModeKeys()[0];
    if (!key) return;
    if (!shell.root) {
      shell.pendingOpen = { key, opts: options };
      return;
    }

    const def = modes[key];
    if (shell.current && shell.current !== key) {
      const prevDef = modes[shell.current];
      const prevPanel = shell.panels.get(shell.current);
      if (prevPanel) prevPanel.hidden = true;
      if (shell.tabVisible && prevDef) safeCall(prevDef.onHide, `${shell.current}.onHide`);
    }
    shell.current = key;
    renderTabs();

    const panel = ensurePanel(key);
    if (!shell.mounted.has(key)) {
      shell.mounted.add(key);
      safeCall(def.mount, `${key}.mount`, panel, shell.ctx);
    }
    panel.hidden = false;

    if (!shell.tabVisible && shell.root.getClientRects().length > 0) shell.tabVisible = true;
    if (shell.tabVisible) {
      shell.pendingShowOpts = null;
      safeCall(def.onShow, `${key}.onShow`, options);
    } else {
      shell.pendingShowOpts = options;
    }

    if (!options.silentUrl && typeof shell.ctx.updateUrlParam === "function") {
      shell.ctx.updateUrlParam("game", key);
    }
  }

  function isVisible(key) {
    return shell.tabVisible && shell.current === key;
  }

  function setTabVisible(visible) {
    const v = !!visible;
    if (v === shell.tabVisible) return;
    shell.tabVisible = v;
    if (!shell.root) return;

    if (v) {
      renderStatus();
      if (!shell.current) {
        // Defer the default so a synchronous deep-link openMode() right after wins.
        Promise.resolve().then(() => {
          if (!shell.current && shell.tabVisible) openMode("daily", { silentUrl: true });
        });
        return;
      }
      const opts = shell.pendingShowOpts || { resume: true };
      shell.pendingShowOpts = null;
      safeCall(modes[shell.current] && modes[shell.current].onShow, `${shell.current}.onShow`, opts);
    } else if (shell.current) {
      safeCall(modes[shell.current] && modes[shell.current].onHide, `${shell.current}.onHide`);
    }
  }

  /** Daily banner + personal-bests strip (re-rendered on every progress change). */
  function renderStatus() {
    if (!shell.els.bannerTitle) return;
    const P = progress();
    const dateKey = utcDateKey(new Date());
    const num = challengeNumber(dateKey);
    const entry = P ? P.getDailyEntry(dateKey) : null;
    const streak = P ? P.getDaily() : { currentStreak: 0, bestStreak: 0, solvedCount: 0 };
    const guesses = entry && Array.isArray(entry.guesses) ? entry.guesses.length : 0;

    let chip;
    let cta;
    if (entry && entry.status === "won") {
      chip = `<span class="arcade-chip is-won">✅ Solved ${guesses}/${MAX_GUESSES}</span>`;
      cta = "🏆 View Today's Result";
    } else if (entry && entry.status === "lost") {
      chip = `<span class="arcade-chip is-lost">❌ Missed today</span>`;
      cta = "🔎 View Today's Answer";
    } else if (guesses > 0) {
      chip = `<span class="arcade-chip is-playing">🟨 In progress ${guesses}/${MAX_GUESSES}</span>`;
      cta = "▶ Continue Today's Challenge";
    } else {
      chip = `<span class="arcade-chip is-open">⏳ Unsolved</span>`;
      cta = "▶ Play Today's Challenge";
    }

    shell.els.bannerTitle.innerHTML = `<span class="arcade-banner-num">#${num}</span>${chip}`;
    shell.els.bannerSub.innerHTML = `
      <span class="arcade-stat">🔥 Streak <strong>${streak.currentStreak || 0}</strong></span>
      <span class="arcade-stat">🏅 Best <strong>${streak.bestStreak || 0}</strong></span>
      <span class="arcade-stat">📚 Solved <strong>${streak.solvedCount || 0}</strong></span>`;
    shell.els.bannerCta.textContent = cta;

    const stat = (k) => (P ? P.getStat(k) : 0);
    const bests = [
      ["📍", "PaleoPin", stat("paleoPinBest")],
      ["⛏️", "Digs", stat("digsCompleted")],
      ["⚡", "Blitz", stat("blitzBest")],
      ["🏃", "Survival", stat("survivalBest")],
      ["🦴", "Detective", stat("detectiveBest")]
    ];
    shell.els.bests.innerHTML =
      `<span class="arcade-bests-label">Personal bests</span>` +
      bests
        .map(([icon, label, val]) => `<span class="arcade-best"><span aria-hidden="true">${icon}</span> ${esc(label)} <strong>${formatNum(val || 0)}</strong></span>`)
        .join("");
  }

  // =========================================================================
  // 3. 📅 Daily Dino Challenge ("Dino-dle")
  // =========================================================================
  const MAX_GUESSES = 6;
  const DAILY_EPOCH_UTC = Date.UTC(2026, 11, 6);
  const DAY_MS = 86400000;
  const SHARE_URL = "https://residualscience.com/studies/dinosaur-atlas/?tab=games&game=daily";
  const TONE_EMOJI = { g: "🟩", y: "🟨", x: "⬜" };
  const TONE_WORD = { g: "match", y: "close", x: "miss" };

  const COLS = [
    { key: "era", label: "Era / Age", abbr: "Era" },
    { key: "continent", label: "Continent", abbr: "Cont." },
    { key: "diet", label: "Diet", abbr: "Diet" },
    { key: "mass", label: "Mass", abbr: "Mass" },
    { key: "bite", label: "Bite Force", abbr: "Bite" },
    { key: "danger", label: "Danger", abbr: "Dngr" }
  ];
  const ERA_ABBR = { Triassic: "Tri.", Jurassic: "Jur.", Cretaceous: "Cret." };
  const CONTINENT_ABBR = {
    "North America": "N. Am.",
    "South America": "S. Am.",
    Europe: "Eur.",
    Africa: "Afr.",
    Asia: "Asia",
    Oceania: "Oce.",
    Antarctica: "Ant."
  };

  const daily = {
    pool: [],
    els: null,
    view: "daily",
    today: null,
    practice: null,
    animateLast: false,
    results: [],
    activeIdx: -1,
    timer: null
  };

  function utcDateKey(date) {
    return date.toISOString().slice(0, 10);
  }

  function dayIndexFor(dateKey) {
    const [y, m, d] = dateKey.split("-").map(Number);
    return Math.floor((Date.UTC(y, m - 1, d) - DAILY_EPOCH_UTC) / DAY_MS);
  }

  function challengeNumber(dateKey) {
    return Math.max(1, dayIndexFor(dateKey) + 1);
  }

  /** Deterministic: FNV-1a(dateKey) mixed with the day index → mulberry32 → species sorted by id. */
  function dailyTargetFor(dateKey) {
    if (!daily.pool.length) return null;
    const seed = (hashString(dateKey) ^ Math.imul(dayIndexFor(dateKey) + 1, 0x9e3779b1)) >>> 0;
    const rnd = mulberry32(seed);
    return daily.pool[Math.floor(rnd() * daily.pool.length)];
  }

  function getDailyInfo(dateKey) {
    const key = dateKey || utcDateKey(new Date());
    const target = dailyTargetFor(key);
    return { dateKey: key, number: challengeNumber(key), targetId: target ? target.id : null };
  }

  function boardStatus(board) {
    if (board.guesses.indexOf(board.target.id) !== -1) return "won";
    if (board.guesses.length >= MAX_GUESSES) return "lost";
    return "playing";
  }

  function loadTodayBoard() {
    const dateKey = utcDateKey(new Date());
    const target = dailyTargetFor(dateKey);
    const P = progress();
    const entry = P ? P.getDailyEntry(dateKey) : null;
    const seen = new Set();
    const guesses = (entry && Array.isArray(entry.guesses) ? entry.guesses : [])
      .filter((id) => dinoById(id) && !seen.has(id) && seen.add(id))
      .slice(0, MAX_GUESSES);
    const hints = entry && entry.hints ? entry.hints : {};
    const board = {
      kind: "daily",
      dateKey,
      number: challengeNumber(dateKey),
      target,
      guesses,
      status: "playing",
      hints: { clade: !!hints.clade, silhouette: !!hints.silhouette }
    };
    board.status = boardStatus(board);
    // completeDaily is idempotent per dateKey — this only repairs an interrupted finish.
    if (board.status !== "playing" && P) P.completeDaily(dateKey, board.status === "won");
    daily.today = board;
  }

  function newPracticeBoard() {
    const exclude = daily.today ? daily.today.target.id : null;
    const pool = daily.pool.filter((d) => d.id !== exclude);
    daily.practice = {
      kind: "practice",
      target: pick(pool),
      guesses: [],
      status: "playing",
      hints: { clade: false, silhouette: false },
      rounds: daily.practice ? daily.practice.rounds + 1 : 1
    };
  }

  function activeBoard() {
    return daily.view === "practice" ? daily.practice : daily.today;
  }

  function saveTodayBoard() {
    const b = daily.today;
    const P = progress();
    if (!P) return;
    P.saveDailyEntry(b.dateKey, { guesses: b.guesses.slice(), status: b.status, hints: Object.assign({}, b.hints) });
  }

  // ---- Comparison rules ----------------------------------------------------
  function ratioTone(a, b) {
    const lo = Math.max(Math.min(a, b), 1e-9);
    const r = Math.max(a, b) / lo;
    if (r <= 1.25) return "g";
    if (r <= 2.2) return "y";
    return "x";
  }

  function arrowFor(tone, targetVal, guessVal, upWord, downWord) {
    if (tone === "g" || targetVal === guessVal) return null;
    return targetVal > guessVal ? { dir: "up", word: upWord } : { dir: "down", word: downWord };
  }

  function compareDinos(g, t) {
    const dMa = Math.abs(g.maStart - t.maStart);
    const sameEra = g.era === t.era;
    const eraTone = sameEra && dMa <= 10 ? "g" : sameEra || dMa <= 20 ? "y" : "x";
    const contTone = g.continent === t.continent ? "g" : "x";
    const dietTone = g.diet === t.diet ? "g" : "x";
    const massTone = ratioTone(g.weightKg, t.weightKg);
    const biteTone = ratioTone(g.biteForceN, t.biteForceN);
    const dDanger = Math.abs(g.dangerScore - t.dangerScore);
    const dangerTone = dDanger <= 8 ? "g" : dDanger <= 18 ? "y" : "x";
    const diet = (art().DIET_META || {})[g.diet] || { emoji: "", label: g.diet };

    return [
      { col: "era", tone: eraTone, full: g.era, abbr: ERA_ABBR[g.era] || g.era, sub: `${g.maStart} Ma`,
        arrow: arrowFor(eraTone, t.maStart, g.maStart, "Older", "Younger") },
      { col: "continent", tone: contTone, full: g.continent, abbr: CONTINENT_ABBR[g.continent] || g.continent, sub: "", arrow: null },
      { col: "diet", tone: dietTone, full: `${diet.emoji} ${diet.label}`, abbr: diet.emoji, sub: "", arrow: null },
      { col: "mass", tone: massTone, full: formatWeight(g.weightKg), abbr: formatWeight(g.weightKg), sub: "",
        arrow: arrowFor(massTone, t.weightKg, g.weightKg, "Heavier", "Lighter") },
      { col: "bite", tone: biteTone, full: `${formatNum(g.biteForceN)} N`, abbr: `${formatNum(g.biteForceN)} N`, sub: "",
        arrow: arrowFor(biteTone, t.biteForceN, g.biteForceN, "Stronger", "Weaker") },
      { col: "danger", tone: dangerTone, full: `${g.dangerScore}/100`, abbr: `${g.dangerScore}`, sub: "",
        arrow: arrowFor(dangerTone, t.dangerScore, g.dangerScore, "Deadlier", "Safer") }
    ];
  }

  // ---- Mount & render -----------------------------------------------------
  function mountDaily(panel) {
    panel.innerHTML = `
      <div class="game-card dd-card">
        <div class="game-head dd-head">
          <div>
            <h3>📅 Daily Dino <span class="dd-num" data-dd="num"></span></h3>
            <div class="arcade-sub">Guess the mystery dinosaur in ${MAX_GUESSES} tries. Every guess compares real era, continent, diet, mass, bite force &amp; danger.</div>
          </div>
          <div class="dd-head-actions">
            <button type="button" class="btn-fun" data-dd="modeBtn"></button>
          </div>
        </div>
        <div class="game-body">
          <div class="dd-modebar" data-dd="modebar"></div>
          <details class="dd-legend">
            <summary>How to read the tiles</summary>
            <ul>
              <li><span class="dd-key dd-g">🟩</span> Match — same era within ±10 Ma · same continent/diet · mass &amp; bite within 1.25× · danger within ±8</li>
              <li><span class="dd-key dd-y">🟨</span> Close — same era <em>or</em> within ±20 Ma · mass &amp; bite within 2.2× · danger within ±18</li>
              <li><span class="dd-key dd-x">⬜</span> Miss — arrows show where the <strong>mystery dino</strong> sits: ⬆️ Older (higher Ma) / Heavier / Stronger / Deadlier, ⬇️ the opposite</li>
            </ul>
          </details>
          <div class="dd-input-row" data-dd="inputRow">
            <div class="dd-combo">
              <label class="dd-sr" for="dd-guess-input">Guess a dinosaur species</label>
              <input id="dd-guess-input" class="dd-input" type="text" autocomplete="off" spellcheck="false"
                role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="dd-guess-list"
                placeholder="Type a dinosaur name…" data-dd="input">
              <ul id="dd-guess-list" class="dd-list" role="listbox" aria-label="Matching species" hidden data-dd="list"></ul>
            </div>
            <button type="button" class="btn-fun btn-emerald" data-dd="guessBtn">Guess</button>
            <span class="dd-count" data-dd="count" aria-live="polite"></span>
          </div>
          <div class="dd-notice" data-dd="notice" role="status" aria-live="polite"></div>
          <div class="dd-grid-wrap">
            <div class="dd-grid" role="table" aria-label="Your guesses compared with the mystery dinosaur" data-dd="grid"></div>
          </div>
          <div class="dd-hints" data-dd="hints"></div>
          <div class="dd-result" data-dd="result" aria-live="polite"></div>
        </div>
      </div>
    `;
    const els = {};
    panel.querySelectorAll("[data-dd]").forEach((el) => {
      els[el.getAttribute("data-dd")] = el;
    });
    daily.els = els;

    els.modeBtn.addEventListener("click", () => {
      sound("click");
      if (daily.view === "practice") {
        daily.view = "daily";
      } else {
        daily.view = "practice";
        if (!daily.practice || daily.practice.status !== "playing") newPracticeBoard();
      }
      renderDaily();
    });

    els.input.addEventListener("input", () => updateSuggestions());
    els.input.addEventListener("focus", () => {
      if (els.input.value.trim()) updateSuggestions();
    });
    els.input.addEventListener("blur", () => {
      global.setTimeout(closeSuggestions, 120);
    });
    els.input.addEventListener("keydown", onComboKeydown);
    els.list.addEventListener("mousedown", (e) => e.preventDefault());
    els.list.addEventListener("click", (e) => {
      const li = e.target.closest("[data-id]");
      if (li) chooseGuess(li.getAttribute("data-id"));
    });
    els.guessBtn.addEventListener("click", () => submitTyped());

    els.hints.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-hint]");
      if (!btn) return;
      const board = activeBoard();
      board.hints[btn.getAttribute("data-hint")] = true;
      sound("tick");
      if (board.kind === "daily") saveTodayBoard();
      renderDailyHints();
    });

    els.result.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const act = btn.getAttribute("data-act");
      const board = activeBoard();
      if (act === "dossier" && typeof shell.ctx.openDossier === "function") {
        sound("click");
        shell.ctx.openDossier(board.target);
      } else if (act === "copy") {
        const P = progress();
        if (P) P.copyText(buildShareText(daily.today), btn);
      } else if (act === "practice") {
        sound("click");
        daily.view = "practice";
        newPracticeBoard();
        renderDaily();
        els.input.focus();
      } else if (act === "today") {
        sound("click");
        daily.view = "daily";
        renderDaily();
      }
    });

    loadTodayBoard();
    renderDaily();
  }

  function onShowDaily(opts) {
    const o = opts || {};
    if (!daily.today || daily.today.dateKey !== utcDateKey(new Date())) loadTodayBoard();
    if (o.today) daily.view = "daily";
    renderDaily();
    startDailyTimer();
  }

  function onHideDaily() {
    stopDailyTimer();
    closeSuggestions();
  }

  function startDailyTimer() {
    stopDailyTimer();
    daily.timer = global.setInterval(tickDaily, 1000);
    tickDaily();
  }

  function stopDailyTimer() {
    if (daily.timer) global.clearInterval(daily.timer);
    daily.timer = null;
  }

  function tickDaily() {
    const now = new Date();
    if (daily.today && utcDateKey(now) !== daily.today.dateKey) {
      loadTodayBoard();
      renderDaily();
      renderStatus();
      return;
    }
    const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const s = Math.max(0, Math.floor((next - now.getTime()) / 1000));
    const pad = (n) => String(n).padStart(2, "0");
    const text = `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
    if (!shell.root) return;
    shell.root.querySelectorAll("[data-countdown]").forEach((el) => {
      el.textContent = text;
    });
  }

  function renderDaily() {
    if (!daily.els || !daily.today) return;
    const els = daily.els;
    const board = activeBoard();
    const isPractice = board.kind === "practice";

    els.num.textContent = isPractice ? "♾️ Practice" : `#${daily.today.number}`;
    els.modeBtn.textContent = isPractice ? `📅 Back to Daily #${daily.today.number}` : "♾️ Practice Mode (Unlimited)";
    els.modeBtn.setAttribute("aria-pressed", String(isPractice));
    els.modebar.className = `dd-modebar ${isPractice ? "is-practice" : "is-daily"}`;
    els.modebar.innerHTML = isPractice
      ? `<span>♾️ <strong>Practice round ${board.rounds}</strong> — random dinosaur, unlimited replays. Your Daily board &amp; 🔥 streak are untouched.</span>`
      : `<span>📅 <strong>Daily #${daily.today.number}</strong> · same dinosaur for everyone today (UTC)</span>
         <span class="dd-next">Next in <strong class="dd-mono" data-countdown>--:--:--</strong></span>`;

    const playing = board.status === "playing";
    els.inputRow.hidden = !playing;
    els.input.disabled = !playing;
    els.guessBtn.disabled = !playing;
    els.count.textContent = `${board.guesses.length}/${MAX_GUESSES}`;
    if (!playing) closeSuggestions();
    els.notice.textContent = "";

    renderDailyGrid(board);
    renderDailyHints();
    renderDailyResult(board);
    daily.animateLast = false;
    tickDaily();
  }

  function renderDailyGrid(board) {
    const animate = daily.animateLast && !reducedMotion();
    const head = `<div class="dd-row dd-row-head" role="row">
        <div class="dd-name" role="columnheader">Species</div>
        <div class="dd-tiles">${COLS.map((c) => `<div class="dd-colhead" role="columnheader"><span class="dd-full">${esc(c.label)}</span><span class="dd-abbr">${esc(c.abbr)}</span></div>`).join("")}</div>
      </div>`;

    const rows = board.guesses
      .map((id, i) => {
        const g = dinoById(id);
        const cells = compareDinos(g, board.target);
        const flip = animate && i === board.guesses.length - 1;
        const tiles = cells
          .map((c, ci) => {
            const arrow = c.arrow ? `<span class="dd-arrow"><span aria-hidden="true">${c.arrow.dir === "up" ? "⬆️" : "⬇️"}</span><span class="dd-arrow-word">${esc(c.arrow.word)}</span></span>` : "";
            const label = `${COLS[ci].label}: ${c.full}${c.sub ? " " + c.sub : ""} — ${TONE_WORD[c.tone]}${c.arrow ? `, mystery dino is ${c.arrow.word.toLowerCase()}` : ""}`;
            return `<div class="dd-tile dd-${c.tone}${flip ? " dd-flip" : ""}" role="cell" aria-label="${esc(label)}"${flip ? ` style="animation-delay:${ci * 110}ms"` : ""}>
                <span class="dd-val"><span class="dd-full">${esc(c.full)}</span><span class="dd-abbr">${esc(c.abbr)}</span></span>
                ${c.sub ? `<span class="dd-sub">${esc(c.sub)}</span>` : ""}
                ${arrow}
              </div>`;
          })
          .join("");
        const solved = id === board.target.id;
        return `<div class="dd-row${solved ? " is-solved" : ""}" role="row">
            <div class="dd-name" role="rowheader"><span class="dd-guess-no">${i + 1}</span>${esc(g.name)}</div>
            <div class="dd-tiles">${tiles}</div>
          </div>`;
      })
      .join("");

    const empties = Array.from({ length: Math.max(0, MAX_GUESSES - board.guesses.length) })
      .map((_, k) => `<div class="dd-row dd-row-empty" role="row" aria-hidden="true">
          <div class="dd-name"><span class="dd-guess-no">${board.guesses.length + k + 1}</span>—</div>
          <div class="dd-tiles">${COLS.map(() => `<div class="dd-tile dd-empty"></div>`).join("")}</div>
        </div>`)
      .join("");

    daily.els.grid.innerHTML = head + rows + empties;
  }

  function renderDailyHints() {
    const board = activeBoard();
    const failed = board.guesses.filter((id) => id !== board.target.id).length;
    const playing = board.status === "playing";
    const t = board.target;
    const parts = [];

    if (board.hints.clade) {
      parts.push(`<div class="dd-hint-card"><span class="dd-hint-kicker">💡 Clade &amp; Formation</span>
        <strong>${esc(t.clade)}</strong> · dug from the <strong>${esc(t.formations[0] || t.region)}</strong></div>`);
    } else if (playing && failed >= 3) {
      parts.push(`<button type="button" class="btn-fun btn-sky dd-hint-btn" data-hint="clade">💡 Reveal Clade &amp; Formation</button>`);
    }

    if (board.hints.silhouette) {
      parts.push(`<div class="dd-hint-card dd-hint-sil"><span class="dd-hint-kicker">🌑 Silhouette</span>
        ${art().getDinoSvg(t.silhouette, { fill: "#1C1917", className: "dd-sil" })}</div>`);
    } else if (playing && failed >= 4) {
      parts.push(`<button type="button" class="btn-fun btn-dark dd-hint-btn" data-hint="silhouette">🌑 Reveal Silhouette</button>`);
    }

    if (!parts.length && playing) {
      const left = Math.max(0, 3 - failed);
      parts.push(`<span class="dd-hint-wait">💡 Optional hints unlock after 3 and 4 missed guesses${left ? ` (${left} to go)` : ""}.</span>`);
    }
    daily.els.hints.innerHTML = parts.join("");
  }

  function renderDailyResult(board) {
    const el = daily.els.result;
    if (board.status === "playing") {
      el.innerHTML = "";
      return;
    }
    const A = art();
    const t = board.target;
    const won = board.status === "won";
    const diet = (A.DIET_META || {})[t.diet] || { emoji: "", label: t.diet };
    const delayed = daily.animateLast && !reducedMotion() ? " dd-result-delayed" : "";
    const P = progress();
    const streak = P ? P.getDaily() : { currentStreak: 0 };
    const isDaily = board.kind === "daily";

    const kicker = won
      ? `🎉 Solved in ${board.guesses.length}/${MAX_GUESSES}!`
      : `🦴 Out of guesses — the mystery dino was…`;
    const actions = isDaily
      ? `<button type="button" class="btn-fun btn-amber" data-act="copy">📋 Copy Result Grid</button>
         <button type="button" class="btn-fun" data-act="practice">♾️ Practice Mode</button>`
      : `<button type="button" class="btn-fun btn-amber" data-act="practice">🔁 New Practice Dino</button>
         <button type="button" class="btn-fun" data-act="today">📅 Today's Daily</button>`;
    const footer = isDaily
      ? `<div class="dd-result-foot">🔥 Daily streak <strong>${streak.currentStreak || 0}</strong> · Next Daily Dino in <strong class="dd-mono" data-countdown>--:--:--</strong></div>`
      : `<div class="dd-result-foot">Practice rounds never affect your Daily board or streak.</div>`;

    el.innerHTML = `
      <div class="dd-result-card ${won ? "is-win" : "is-lose"}${delayed}">
        <div class="dd-result-art">${A.getDinoArtImg(t.silhouette, esc(t.name), { eager: true })}</div>
        <div class="dd-result-body">
          <div class="dd-result-kicker">${kicker}</div>
          <h4 class="dd-result-name">${esc(t.name)}</h4>
          <div class="dd-result-nick">“${esc(t.nickname)}”</div>
          <div class="dd-result-facts">
            <span>🕰️ ${esc(t.era)} · ${t.maStart}–${t.maEnd} Ma</span>
            <span>📍 ${esc(t.continent)}</span>
            <span>${diet.emoji} ${esc(diet.label)}</span>
            <span>⚖️ ${formatWeight(t.weightKg)}</span>
            <span>🦷 ${formatNum(t.biteForceN)} N</span>
            <span>💀 ${t.dangerScore}/100</span>
          </div>
          <div class="dd-result-actions">
            <button type="button" class="btn-fun btn-emerald" data-act="dossier">📖 Open Full Dossier</button>
            ${actions}
          </div>
          ${footer}
        </div>
      </div>`;
  }

  // ---- Autocomplete combobox ----------------------------------------------
  function searchSpecies(query, exclude) {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const scored = [];
    daily.pool.forEach((d) => {
      if (exclude.has(d.id)) return;
      const name = d.name.toLowerCase();
      const nick = String(d.nickname || "").toLowerCase();
      let score = -1;
      if (name.startsWith(q)) score = 0;
      else if (name.split(/\s+/).some((w) => w.startsWith(q))) score = 1;
      else if (name.includes(q)) score = 2;
      else if (nick.includes(q)) score = 3;
      if (score >= 0) scored.push({ d, score });
    });
    scored.sort((a, b) => a.score - b.score || a.d.name.localeCompare(b.d.name));
    return scored.slice(0, 8).map((s) => s.d);
  }

  function updateSuggestions() {
    const els = daily.els;
    const board = activeBoard();
    daily.results = searchSpecies(els.input.value, new Set(board.guesses));
    daily.activeIdx = daily.results.length ? 0 : -1;
    if (!els.input.value.trim()) {
      closeSuggestions();
      return;
    }
    if (!daily.results.length) {
      els.list.innerHTML = `<li class="dd-opt dd-opt-empty" role="option" aria-disabled="true" aria-selected="false">No un-guessed species match “${esc(els.input.value.trim())}”</li>`;
    } else {
      els.list.innerHTML = daily.results
        .map((d, i) => `<li class="dd-opt" role="option" id="dd-opt-${i}" data-id="${esc(d.id)}" aria-selected="${i === daily.activeIdx}">
            <span class="dd-opt-name">${esc(d.name)}</span><span class="dd-opt-nick">${esc(d.nickname)}</span>
          </li>`)
        .join("");
    }
    els.list.hidden = false;
    els.input.setAttribute("aria-expanded", "true");
    syncActiveOption();
  }

  function syncActiveOption() {
    const els = daily.els;
    els.list.querySelectorAll(".dd-opt[data-id]").forEach((li, i) => {
      const on = i === daily.activeIdx;
      li.setAttribute("aria-selected", String(on));
      li.classList.toggle("is-active", on);
      if (on) li.scrollIntoView({ block: "nearest" });
    });
    if (daily.activeIdx >= 0) els.input.setAttribute("aria-activedescendant", `dd-opt-${daily.activeIdx}`);
    else els.input.removeAttribute("aria-activedescendant");
  }

  function closeSuggestions() {
    if (!daily.els) return;
    daily.els.list.hidden = true;
    daily.els.input.setAttribute("aria-expanded", "false");
    daily.els.input.removeAttribute("aria-activedescendant");
  }

  function onComboKeydown(e) {
    const open = !daily.els.list.hidden;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        updateSuggestions();
        return;
      }
      const n = daily.results.length;
      if (!n) return;
      daily.activeIdx = (daily.activeIdx + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
      syncActiveOption();
    } else if (e.key === "Enter") {
      e.preventDefault();
      submitTyped();
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        closeSuggestions();
      } else {
        daily.els.input.value = "";
      }
    }
  }

  function submitTyped() {
    const els = daily.els;
    const board = activeBoard();
    const typed = els.input.value.trim().toLowerCase();
    if (!typed) {
      showNotice("Start typing a dinosaur name, then pick it from the list.");
      return;
    }
    const exact = daily.pool.find((d) => d.name.toLowerCase() === typed);
    if (exact && board.guesses.indexOf(exact.id) !== -1) {
      showNotice(`You already guessed ${exact.name}.`);
      return;
    }
    if (exact) {
      chooseGuess(exact.id);
      return;
    }
    if (els.list.hidden) updateSuggestions();
    const choice = daily.results[daily.activeIdx];
    if (choice) chooseGuess(choice.id);
    else showNotice("No matching species — check the spelling or try a nickname.");
  }

  function showNotice(text) {
    daily.els.notice.textContent = text;
    sound("wrong");
  }

  function chooseGuess(id) {
    const board = activeBoard();
    const d = dinoById(id);
    if (!d || board.status !== "playing") return;
    if (board.guesses.indexOf(id) !== -1) {
      showNotice(`You already guessed ${d.name}.`);
      return;
    }
    board.guesses.push(id);
    board.status = boardStatus(board);
    daily.els.input.value = "";
    closeSuggestions();
    daily.animateLast = true;

    if (board.kind === "daily") saveTodayBoard();
    if (board.status === "playing") sound("tick");
    else finishBoard(board);
    renderDaily();
    if (board.status === "playing") daily.els.input.focus();
  }

  /** Runs exactly once per board, at the moment it is won/lost (never on reload). */
  function finishBoard(board) {
    const won = board.status === "won";
    const P = progress();
    sound(won ? "victory" : "wrong");
    if (!P) return;
    if (board.kind === "daily") {
      P.discoverDino(board.target);
      P.completeDaily(board.dateKey, won);
      if (won) P.addXP(50, "Daily Dino solved");
    } else if (won) {
      P.discoverDino(board.target);
      P.addXP(10, "Practice Dino-dle");
    }
  }

  function buildShareText(board) {
    const P = progress();
    const streak = P ? P.getDaily().currentStreak || 0 : 0;
    const score = board.status === "won" ? board.guesses.length : "X";
    const hintsUsed = (board.hints.clade ? 1 : 0) + (board.hints.silhouette ? 1 : 0);
    const rows = board.guesses.map((id) =>
      compareDinos(dinoById(id), board.target)
        .map((c) => TONE_EMOJI[c.tone])
        .join("")
    );
    const header = `🦖 DINO ATLAS Daily #${board.number}  ${score}/${MAX_GUESSES}${hintsUsed ? `  💡${hintsUsed}` : ""}`;
    return [header, ...rows, `🔥 Streak: ${streak}`, SHARE_URL].join("\n");
  }

  // =========================================================================
  // 4. 🏃 Survive the Encounter! — 20 scenarios, all 7 continents
  // Numbers in every string are verified against data/dinosaurs.json.
  // =========================================================================
  const SURVIVAL_SCENARIOS = [
    {
      dinoId: "tyrannosaurus-rex",
      setting: "A 12.3-meter Tyrannosaurus rex steps out from behind a suburban grocery store at the far end of the parking lot!",
      choices: [
        { text: "🧊 Freeze completely still—its vision is based on movement!", ok: false, why: "MYTH BUSTED! The 'it can't see you if you don't move' idea is pure movie fiction. T. rex had binocular depth perception—standing still just makes you a stationary snack." },
        { text: "🏢 Sprint into the narrow reinforced-concrete stairwell of the parking garage!", ok: true, why: "SMART MOVE! An 8.8-ton, 12.3-meter predator topping out around 27 km/h physically cannot squeeze into a narrow concrete stairwell. Tight, solid spaces beat open ground." },
        { text: "🚗 Hide inside a compact hatchback car!", ok: false, why: "CRUNCH! With 57,000 N of bone-pulverizing bite force, a compact car roof folds flat like a soda can." },
        { text: "🏊 Jump into a small park pond!", ok: false, why: "NOPE! Those massive legs wade straight into shallow water—and a pond gives you nowhere to hide." }
      ]
    },
    {
      dinoId: "carnotaurus-sastrei",
      setting: "A bull-horned Carnotaurus locks onto you across an open Patagonian park field!",
      choices: [
        { text: "🏃 Sprint in a straight line as fast as you can!", ok: false, why: "CAUGHT! Massive caudofemoralis tail muscles powered ~52 km/h drag-racer sprints—faster than Usain Bolt's top speed." },
        { text: "🔀 Zig-zag sharply around trees and concrete bollards!", ok: true, why: "SURVIVED! Biomechanical models suggest the same stiff, muscle-packed tail that made it a straight-line dragster gave it a wide, sluggish turning circle. Sharp cuts around obstacles are your best defense." },
        { text: "🥊 Grab its tiny arms and wrestle it!", ok: false, why: "Its arms were famously useless stubs—which didn't matter at all, because its rapid-snap hatchet jaws did all the work." },
        { text: "🧍 Stare it down motionless!", ok: false, why: "Forward-facing eyes locked right onto you. Standing still in an open field against a 52 km/h sprinter gets you flattened." }
      ]
    },
    {
      dinoId: "spinosaurus-aegyptiacus",
      setting: "A 15-meter sail-backed Spinosaurus rises out of a misty Moroccan river right beside your canoe landing!",
      choices: [
        { text: "🚣 Dive into the river and swim for the opposite bank!", ok: false, why: "FATAL MISTAKE! A paddle-like finned swimming tail, dense diver's-weight-belt bones, and pressure-sensing crocodile jaws made the river its home turf." },
        { text: "⛰️ Sprint UPHILL and far inland, away from the shoreline!", ok: true, why: "GENIUS! Spinosaurus had relatively short hind legs built for wading and swimming and topped out around 22 km/h on land. Dry, rugged ground far from the water is the last place it wants to chase you." },
        { text: "🎣 Toss away your fishing rod and wait on the dock!", ok: false, why: "Giant scythe-like fishing claws on a 15-meter river monster reach right across that dock." },
        { text: "📸 Wade closer to measure its 2-meter back sail!", ok: false, why: "12,500 N crocodile jaws say 'no close-up photos today!'" }
      ]
    },
    {
      dinoId: "stegosaurus-stenops",
      setting: "You accidentally hike up behind a 5-ton Stegosaurus munching ferns in a Colorado canyon!",
      choices: [
        { text: "📸 Sneak right behind its tail for a dramatic rear photo!", ok: false, why: "SKEWERED! Its four 90 cm 'thagomizer' tail spikes were real weapons—behind the tail is the single most dangerous place to stand." },
        { text: "🚶 Jog calmly off to its side and give it plenty of space!", ok: true, why: "SAFE! Stegosaurus was a plant-eater with a ~250 N bite (weaker than a human's ~700 N) and a top speed of ~16 km/h. Brisk-jog out of tail range and simply admire the plates." },
        { text: "🪵 Poke its back plates with a hiking stick!", ok: false, why: "Bad idea—you just turned a chill fern-muncher into a spinning 5-ton medieval mace!" },
        { text: "📢 Blast an airhorn right behind its hips!", ok: false, why: "Startling a 5-ton spiked herbivore from behind triggers exactly what you don't want: a defensive tail swing." }
      ]
    },
    {
      dinoId: "ankylosaurus-magniventris",
      setting: "A 6-ton Ankylosaurus blocks your suburban bike path!",
      choices: [
        { text: "🚲 Ride fast right past its rear tail club!", ok: false, why: "SHINS SHATTERED! Its 40+ kg solid-bone tail club delivered >10,000 N of smash force—easily snapping legs and bike frames." },
        { text: "🚶 Jog a wide loop around its front—it maxes out at 10 km/h!", ok: true, why: "EASY ESCAPE! Ankylosaurus topped out at a brisk human walk (~10 km/h) and only ate plants. Just respect the tail-swing arc." },
        { text: "🪨 Throw pebbles at its eyes!", ok: false, why: "Fun fact: Ankylosaurus had armored eyelids! All you did was make a 6-ton tank grumpy." },
        { text: "🧗 Hop onto its armored back for a ride!", ok: false, why: "You slid straight off its fused osteoderm armor into range of the living wrecking ball." }
      ]
    },
    {
      dinoId: "velociraptor-mongoliensis",
      setting: "A real-life feathered Velociraptor leaps out from behind a Gobi Desert sand dune!",
      choices: [
        { text: "😱 Assume it's taller than you and can open car doors!", ok: false, why: "Hollywood tricked you! Real Velociraptor was turkey-sized (~18 kg) and covered in feathers—but freezing in panic still leaves your calves exposed to its sickle claws." },
        { text: "🎒 Shield your legs with your backpack, make noise, and kick firmly if it leaps!", ok: true, why: "SURVIVED! At ~18 kg, Velociraptor was the size of a big wild turkey. Its 6.5 cm sickle claws are dangerous to bare legs, but a prepared adult defending their shins can fend off a lone one." },
        { text: "🏃 Turn your back and run across open dunes!", ok: false, why: "At ~40 km/h it easily catches your heels from behind." },
        { text: "🐾 Reach down to pet the fluffy 'desert turkey'!", ok: false, why: "A 650 N nip plus razor toe-claws = instant trip to the ER." }
      ]
    },
    {
      dinoId: "argentinosaurus-huinculensis",
      setting: "A 75-ton Argentinosaurus strolls straight down Main Street!",
      choices: [
        { text: "🚶 Calmly step well off to the side and watch in awe!", ok: true, why: "SAFE! At 75 tons it ambled along at ~8 km/h and only cared about treetops. Its danger verdict is literally 'by accident (stepped on)'—just never stand where its feet are coming down." },
        { text: "🚗 Race underneath its belly in a convertible!", ok: false, why: "One earthquake footstep from a 75-ton titan flattens your car without it even noticing the speed bump." },
        { text: "🏃 Sprint away frantically in panic!", ok: false, why: "Total cardio overkill—it walks slower than a light jog and has zero interest in chasing you. Panicked running is how people end up under feet." },
        { text: "🌳 Climb the exact tree it's currently munching!", ok: false, why: "Congratulations, you just volunteered to be an accidental crunchy topping on its salad." }
      ]
    },
    {
      dinoId: "compsognathus-longipes",
      setting: "A single Compsognathus darts out from behind a Bavarian garden hedge!",
      choices: [
        { text: "🥾 Clap loudly and stomp your boots!", ok: true, why: "EASY WIN! Real Compsognathus weighed about 3 kg and hunted fast little lizards—not people. It bolts away at ~60 km/h the moment you stomp." },
        { text: "💉 Panic about its deadly venom!", ok: false, why: "MYTH BUSTED! Venomous 'compies' are pure movie fiction—there is zero fossil evidence of venom in Compsognathus." },
        { text: "🏃 Try to chase it down and catch it bare-handed!", ok: false, why: "It sprints ~60 km/h—faster than any human sprinter. You face-plant into the hedge." },
        { text: "📞 Call in the army!", ok: false, why: "A little excessive for a 3 kg lizard-chasing dinosaur the size of a chicken." }
      ]
    },
    {
      dinoId: "triceratops-horridus",
      setting: "A 9-ton Triceratops snorts at you from a roadside thicket—and you just spotted its calf behind it!",
      choices: [
        { text: "📯 Lean on your car horn to scare it off!", ok: false, why: "FLIPPED! Startle a 9-ton three-horned tank in traffic and its rhino-style charge leads with twin 1-meter brow horns." },
        { text: "🌳 Back away slowly out of its frontal charge cone and climb a sturdy tree or rocky ledge!", ok: true, why: "SURVIVED! Triceratops was a herbivore that wouldn't hunt you—but it could charge at ~30 km/h. Calmly leaving its frontal cone and getting above ground level is the textbook move." },
        { text: "🍼 Walk over to pat the cute baby!", ok: false, why: "Never get between a Triceratops and its calf. Fossil skulls show horn-puncture scars—these animals fought for real." },
        { text: "🛡️ Grab its frill like a steering wheel!", ok: false, why: "That solid-bone shield frill (up to 2.5 m wide) is attached to a 9-ton neck. One head toss and you're airborne." }
      ]
    },
    {
      dinoId: "giganotosaurus-carolinii",
      setting: "A 12.5-meter Giganotosaurus crests a ridge on the open Patagonian steppe—a hunter built to tackle 50-ton titanosaurs!",
      choices: [
        { text: "🏃 Outrun it across the open steppe!", ok: false, why: "CAUGHT! It could hit ~32 km/h—faster than most people can sprint—and open steppe gives you nowhere to hide." },
        { text: "🕳️ Dive into a culvert, cellar, or underground bunker!", ok: true, why: "SURVIVED! A 7.5-ton predator can't follow you underground. Getting below the surface is the only sound plan on open Patagonian ground." },
        { text: "🦖 Wait for a T. rex to show up and fight it!", ok: false, why: "MYTH BUSTED! They never met—Giganotosaurus lived 30 million years earlier and 9,000 kilometers farther south." },
        { text: "🧠 Outsmart it—its brain was banana-sized!", ok: false, why: "Its brain cavity really was about banana-sized—but a 1.6-meter skull packed with serrated steak-knife teeth doesn't need to be clever." }
      ]
    },
    {
      dinoId: "therizinosaurus-cheloniformis",
      setting: "A 5-ton feathered Therizinosaurus rears up in a Mongolian riverside forest, waving 1-meter claws!",
      choices: [
        { text: "🍖 It's obviously a meat-eater—play dead!", ok: false, why: "MYTH BUSTED! Despite the horror-movie claws, Therizinosaurus was a herbivore. Playing dead next to a nervous 5-ton animal still puts you inside swipe range." },
        { text: "🚶 Back away slowly, don't corner it, and stay far outside its arm reach!", ok: true, why: "SURVIVED! It used its record-breaking 1-meter claws mostly to pull down branches and intimidate rivals. Give its 2.5-meter sweeping arm reach plenty of room and it ignores you." },
        { text: "⚔️ Grab a claw—they're known to be fragile!", ok: false, why: "A 2023 stress analysis did find the claws somewhat fragile for digging—not nearly fragile enough to survive grabbing one!" },
        { text: "🧗 Climb the tree it's feeding from!", ok: false, why: "That's literally its lunch tree—you just climbed into its 2.5-meter sweeping arm reach while it pulls branches down." }
      ]
    },
    {
      dinoId: "utahraptor-ostrommaysi",
      setting: "A 500 kg feathered Utahraptor bursts out of the brush beside a Utah riverbed!",
      choices: [
        { text: "🪵 Fight it off with a sturdy stick!", ok: false, why: "Its 24 cm sickle claws were the length of a chef's knife, and it weighed as much as a polar bear. A stick won't help." },
        { text: "🚙 Dive into your running SUV, lock the doors, and drive!", ok: true, why: "SURVIVED! At ~36 km/h and 500 kg, a Utahraptor pins any human on foot. A sealed vehicle with the engine already running is the only realistic escape." },
        { text: "🏃 Sprint across the muddy riverbed!", ok: false, why: "The famous Utahraptor Megablock preserved a whole group trapped in ancient quicksand—sticky riverbeds are a trap, and a 36 km/h pursuer loves a stuck target." },
        { text: "🦃 Shoo it away like a turkey-sized raptor!", ok: false, why: "Wrong raptor! Utahraptor was bigger, heavier, and stockier than the movie raptors, with 5,500 N jaws. This is no turkey." }
      ]
    },
    {
      dinoId: "pachycephalosaurus-wyomingensis",
      setting: "A 450 kg Pachycephalosaurus lowers its domed head and stamps the ground on a Wyoming trail!",
      choices: [
        { text: "🛡️ Brace and block the headbutt with your backpack!", ok: false, why: "FLATTENED! That's a 25 cm thick solid-bone dome behind a 450 kg charge at ~35 km/h. Blocking is not an option." },
        { text: "🌳 Sidestep like a matador and put a stout tree trunk between you!", ok: true, why: "SURVIVED! Its fast bipedal charge was straight and committed. Sidestepping and keeping a solid trunk or car between you and the dome is the move." },
        { text: "🥬 Offer it a salad—it's a vegetarian!", ok: false, why: "Blade-like front teeth suggest it probably snacked on insects and small reptiles too—an omnivore. And a snack won't stop a territorial charge." },
        { text: "🏃 Run straight away in a line!", ok: false, why: "At ~35 km/h it's faster than most people—and it's aiming right at your back." }
      ]
    },
    {
      dinoId: "dilophosaurus-wetherilli",
      setting: "A twin-crested Dilophosaurus steps out of an Arizona desert oasis—and it is NOT the dog-sized movie version!",
      choices: [
        { text: "🕶️ Shield your eyes from its venom spit!", ok: false, why: "MYTH BUSTED! Hollywood invented the venom spitting. There's no evidence for it—the real threat is a 7-meter, 450 kg predator closing in." },
        { text: "⏳ Wait for its neck frill to pop out, then run!", ok: false, why: "MYTH BUSTED! There was no neck frill either. Waiting for one is a fatal mistake." },
        { text: "🏠 Run indoors immediately and shut the door!", ok: true, why: "SURVIVED! Real Dilophosaurus ran ~40 km/h with 4,800 N jaws and a notched prey-locking upper jaw. Solid walls between you and it—right now—is the only safe call." },
        { text: "🐕 It's small—shoo it like a stray dog!", ok: false, why: "It was 7 meters long and weighed 450 kg. The 'dog-sized' version only exists in the movies." }
      ]
    },
    {
      dinoId: "baryonyx-walkeri",
      setting: "A 9-meter crocodile-headed Baryonyx wades out of a Surrey lagoon, just 40 km from London!",
      choices: [
        { text: "🏊 Swim across the lagoon to escape!", ok: false, why: "FISH FOOD! Baryonyx hooked prey out of the water with 31 cm thumb claws and 96 interlocking crocodile-like teeth." },
        { text: "🏙️ Retreat uphill into sturdy buildings, away from the water!", ok: true, why: "SURVIVED! Baryonyx was a river-and-lake hunter. Getting away from rivers, canals, and marshes into solid buildings uphill is exactly right." },
        { text: "🐟 Toss it your fish—it only eats fish!", ok: false, why: "Its stomach preserved fish scales AND bones of a young Iguanodon—a surf-and-turf predator. You're on the menu too." },
        { text: "📷 Creep closer to film it!", ok: false, why: "7,500 N jaws and muscular grappling arms at the water's edge. Stay well back." }
      ]
    },
    {
      dinoId: "microraptor-gui",
      setting: "A four-winged Microraptor glides down from an oak and lands on your picnic table in a Liaoning forest!",
      choices: [
        { text: "🥪 Hold onto your sandwich and enjoy the show!", ok: true, why: "SURVIVED (easily)! At about 1 kg with a 25 N bite, Microraptor is no threat to you—only to your lunch. Fossil melanosomes show it gleamed iridescent blue-black like a crow!" },
        { text: "🏃 Run for your life—it's a raptor!", ok: false, why: "Total overreaction! It's a 0.85-meter, 1 kg glider—and you just abandoned your lunch to it." },
        { text: "📞 Call animal control about a deadly predator!", ok: false, why: "MYTH BUSTED! 'Raptor' doesn't mean giant killer. Microraptor ate birds, lizards, fish, and tiny mammals—never people." },
        { text: "🪶 Grab it by the tail feathers for a selfie!", ok: false, why: "Mini sickle toe-claws—harmless to your life, not to your fingers. Admire, don't grab." }
      ]
    },
    {
      dinoId: "cryolophosaurus-ellioti",
      setting: "A crested Cryolophosaurus—'Elvisaurus'—stalks out of the fog near an Antarctic research station!",
      choices: [
        { text: "🧊 Burrow into a snowdrift—a cold lizard won't follow you!", ok: false, why: "MYTH BUSTED! In its day Antarctica had zero ice caps—it lived in green fern forests—and dinosaurs weren't sluggish cold lizards. A 500 kg agile ambush hunter digs you right out." },
        { text: "🏃 Outrun it across the ice!", ok: false, why: "A 500 kg ambush predator sprinting ~36 km/h. On open ice you have no cover at all." },
        { text: "🏢 Sprint into the research station and lock the door!", ok: true, why: "SURVIVED! Rated 'instantly' dangerous, with 7,500 N serrated slicing jaws, the only plan is solid walls between you and it. Lock yourself inside the station." },
        { text: "🎸 Calm it down by singing Elvis songs!", ok: false, why: "The 'Elvis pompadour' crest was for display—not a music-appreciation organ." }
      ]
    },
    {
      dinoId: "rajasaurus-narmadensis",
      setting: "A 2-ton Rajasaurus with a royal forehead horn emerges from the haze of a fossil park in Gujarat, India!",
      choices: [
        { text: "🥊 Stand tall and out-muscle it!", ok: false, why: "A stocky 2-ton ambush body with bone-gripping short jaws and 5,800 N of bite. Nobody out-muscles that." },
        { text: "🏃 Outrun it on open ground!", ok: false, why: "At ~30 km/h on open ground, a determined ambush hunter runs down most people." },
        { text: "🏛️ Get inside a thick concrete building immediately!", ok: true, why: "SURVIVED! You won't outmuscle or outrun this 2-ton ambush hunter—thick concrete walls are your only friend." },
        { text: "🌋 Lead it toward a volcano to scare it off!", ok: false, why: "Rajasaurus literally hunted beside erupting Deccan lava flows. It's more used to volcanoes than you are!" }
      ]
    },
    {
      dinoId: "parasaurolophus-walkeri",
      setting: "A herd of 3.5-ton Parasaurolophus booms foghorn calls across an Alberta river valley—and something has spooked them toward you!",
      choices: [
        { text: "↔️ Step well aside, out of their escape path, and enjoy the prehistoric symphony!", ok: true, why: "SURVIVED! Parasaurolophus had zero interest in eating you. The only danger is a panicked 3.5-ton herbivore running ~38 km/h—so stay out of its escape path." },
        { text: "🛑 Stand your ground and wave your arms to stop the herd!", ok: false, why: "A 3.5-ton panicked charge doesn't stop for waving arms. Trampled!" },
        { text: "🤿 Follow them into the swamp—they use their crests as snorkels!", ok: false, why: "MYTH BUSTED! The snorkel idea is a debunked 1920s myth. The crest held nearly 3 meters of looping air tubes—a brass instrument for booming herd calls." },
        { text: "🏃 Run straight ahead of the stampede!", ok: false, why: "You can't stay ahead of a ~38 km/h stampede. Step sideways instead!" }
      ]
    },
    {
      dinoId: "australovenator-wintonensis",
      setting: "'Banjo'—a 6-meter Australovenator—sprints out of a Queensland billabong toward your outback campsite!",
      choices: [
        { text: "🏃 Outrun it through the bush!", ok: false, why: "With ~45 km/h sprint speed it could outrun Usain Bolt. You have zero chance on foot." },
        { text: "🚙 Lock yourself in your 4WD and floor it!", ok: true, why: "SURVIVED! The textbook Winton escape: get inside a vehicle and drive. On foot, a 500 kg sprinter with 25 cm hand claws wins every time." },
        { text: "🌳 Climb a tree—meat-eaters have useless little arms!", ok: false, why: "MYTH BUSTED! 3D range-of-motion tests showed its hyper-flexible arms reached forward and pulled prey violently toward its jaws." },
        { text: "💧 Hide in the muddy waterhole!", ok: false, why: "Its own bones were found in an ancient muddy watering hole—a sticky trap, not a hideout." }
      ]
    }
  ];

  const MYTH_IDS = new Set(["velociraptor-mongoliensis", "compsognathus-longipes", "dilophosaurus-wetherilli"]);
  const RUN_HEARTS = 3;
  const XP_RUN = 5;
  const XP_PRACTICE = 3;

  const surv = {
    els: null,
    mode: "run",
    hearts: RUN_HEARTS,
    runScore: 0,
    runXP: 0,
    used: new Set(),
    lifelineUsed: false,
    over: false,
    bestAtStart: 0,
    current: null,
    shuffled: [],
    answered: false,
    intelShown: false,
    practice: { wins: 0, total: 0, streak: 0 }
  };

  function mountSurvival(panel) {
    panel.innerHTML = `
      <div class="game-card surv-card">
        <div class="game-head survival surv-head">
          <div>
            <h3>🏃 Survive the Encounter!</h3>
            <div class="arcade-sub">Pick the biomechanically smart move — 20 encounters across all 7 continents, built from real speed, bite &amp; mass data.</div>
          </div>
          <div class="surv-modes" role="group" aria-label="Survival game mode">
            <button type="button" class="surv-mode" data-surv-mode="practice">🧘 Free Practice</button>
            <button type="button" class="surv-mode" data-surv-mode="run">❤️ 3-Heart Survival Run</button>
          </div>
        </div>
        <div class="game-body">
          <div class="surv-status" data-surv="status" aria-live="polite"></div>
          <div class="scenario-prompt surv-prompt" data-surv="prompt"></div>
          <div class="surv-lifeline-row">
            <button type="button" class="btn-fun btn-sky" data-surv="lifeline"></button>
            <span class="surv-key-hint">Keys <kbd>1</kbd>–<kbd>4</kbd> to choose · <kbd>N</kbd> next</span>
          </div>
          <div class="surv-intel" data-surv="intel" hidden></div>
          <div class="choice-grid surv-choices" data-surv="choices"></div>
          <div class="game-feedback" data-surv="feedback" aria-live="polite"></div>
          <div class="surv-over" data-surv="over" hidden></div>
          <div class="surv-foot">
            <span class="surv-meta" data-surv="meta"></span>
            <button type="button" class="btn-fun btn-amber" data-surv="next">Next Encounter →</button>
          </div>
          <p class="arcade-honesty">🔬 A playful thought experiment: survival tips extrapolate from each species' measured speed, bite force, mass &amp; anatomy in the Atlas dataset.</p>
        </div>
      </div>
    `;
    const els = {};
    panel.querySelectorAll("[data-surv]").forEach((el) => {
      els[el.getAttribute("data-surv")] = el;
    });
    els.modes = Array.from(panel.querySelectorAll("[data-surv-mode]"));
    surv.els = els;

    els.modes.forEach((btn) =>
      btn.addEventListener("click", () => {
        const m = btn.getAttribute("data-surv-mode");
        if (m === surv.mode) return;
        sound("click");
        surv.mode = m;
        startSurvival();
      })
    );
    els.choices.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-idx]");
      if (btn) answerSurvival(Number(btn.getAttribute("data-idx")));
    });
    els.lifeline.addEventListener("click", () => useLifeline());
    els.next.addEventListener("click", () => {
      sound("click");
      nextSurvivalRound();
    });
    els.over.addEventListener("click", (e) => {
      if (e.target.closest("[data-surv-again]")) {
        sound("click");
        startSurvival();
      }
    });
    els.feedback.addEventListener("click", (e) => {
      if (e.target.closest("[data-surv-dossier]") && surv.current && typeof shell.ctx.openDossier === "function") {
        shell.ctx.openDossier(dinoById(surv.current.dinoId));
      }
    });

    global.document.addEventListener("keydown", (e) => {
      if (!isVisible("survival") || isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[1-4]$/.test(e.key) && !surv.answered && !surv.over) {
        e.preventDefault();
        answerSurvival(Number(e.key) - 1);
      } else if ((e.key === "n" || e.key === "N") && surv.answered && !surv.over) {
        e.preventDefault();
        nextSurvivalRound();
      }
    });

    startSurvival();
  }

  function startSurvival() {
    surv.hearts = RUN_HEARTS;
    surv.runScore = 0;
    surv.runXP = 0;
    surv.used = new Set();
    surv.lifelineUsed = false;
    surv.over = false;
    surv.current = null;
    surv.bestAtStart = progress() ? progress().getStat("survivalBest") : 0;
    surv.els.modes.forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-surv-mode") === surv.mode)));
    surv.els.over.hidden = true;
    nextSurvivalRound();
  }

  function nextSurvivalRound() {
    if (surv.over) return;
    if (surv.used.size >= SURVIVAL_SCENARIOS.length) surv.used = new Set();
    const lastId = surv.current ? surv.current.dinoId : null;
    let pool = SURVIVAL_SCENARIOS.filter((s) => !surv.used.has(s.dinoId) && s.dinoId !== lastId);
    if (!pool.length) pool = SURVIVAL_SCENARIOS.filter((s) => s.dinoId !== lastId);
    const sc = pick(pool);
    surv.used.add(sc.dinoId);
    surv.current = sc;
    surv.shuffled = shuffle(sc.choices);
    surv.answered = false;
    surv.intelShown = false;

    const d = dinoById(sc.dinoId);
    const A = art();
    const dm = (A.DIET_META || {})[d.diet] || { color: "var(--ink)" };
    const els = surv.els;
    els.prompt.innerHTML = `
      ${A.getDinoArtImg(d.silhouette, esc(d.name))}
      <div>
        <div class="surv-prompt-meta" style="color:${esc(dm.color)};">${esc(d.name)} · 📍 ${esc(d.continent)} · 💀 Danger ${d.dangerScore}/100</div>
        <div class="surv-prompt-text">${esc(sc.setting)}</div>
      </div>`;
    els.choices.innerHTML = surv.shuffled
      .map((c, i) => `<button type="button" class="choice-btn surv-choice" data-idx="${i}"><span class="surv-choice-key" aria-hidden="true">${i + 1}</span>${esc(c.text)}</button>`)
      .join("");
    els.feedback.className = "game-feedback";
    els.feedback.innerHTML = "";
    els.intel.hidden = true;
    els.intel.innerHTML = "";
    els.next.hidden = true;
    renderSurvivalStatus();
  }

  function useLifeline() {
    if (surv.answered || surv.over || surv.intelShown) return;
    if (surv.mode === "run") {
      if (surv.lifelineUsed) return;
      surv.lifelineUsed = true;
    }
    surv.intelShown = true;
    sound("radar");
    const d = dinoById(surv.current.dinoId);
    const vm = (art().VERDICT_META || {})[d.verdict] || { badge: d.verdict, short: "", color: "var(--ink)", bg: "var(--paper)", border: "var(--ink)" };
    surv.els.intel.innerHTML = `
      <div class="surv-intel-title">🔬 Biomechanics Lifeline — ${esc(d.name)}</div>
      <div class="surv-intel-grid">
        <div class="surv-intel-stat"><span>🏃 Top speed</span><strong>${d.speedKmh} km/h</strong></div>
        <div class="surv-intel-stat"><span>🦷 Bite force</span><strong>${formatNum(d.biteForceN)} N</strong></div>
        <div class="surv-intel-stat"><span>⚖️ Mass</span><strong>${formatWeight(d.weightKg)}</strong></div>
        <div class="surv-intel-stat"><span>📏 Length</span><strong>${d.lengthM} m</strong></div>
      </div>
      <div class="surv-verdict" style="background:${esc(vm.bg)};border-color:${esc(vm.border)};color:${esc(vm.color)};">
        <strong>${esc(vm.badge)}</strong> ${esc(vm.short)} · Survival odds ${d.survivalOddsPct}%
      </div>`;
    surv.els.intel.hidden = false;
    renderSurvivalStatus();
  }

  function answerSurvival(idx) {
    if (surv.answered || surv.over) return;
    const choice = surv.shuffled[idx];
    if (!choice) return;
    surv.answered = true;
    const els = surv.els;
    const d = dinoById(surv.current.dinoId);
    const P = progress();

    els.choices.querySelectorAll("[data-idx]").forEach((b, i) => {
      b.disabled = true;
      if (surv.shuffled[i].ok) b.classList.add("correct");
      else if (i === idx) b.classList.add("wrong");
    });

    let xpNote = "";
    if (choice.ok) {
      sound("victory");
      const xp = surv.mode === "run" ? XP_RUN : XP_PRACTICE;
      if (surv.mode === "run") {
        surv.runScore++;
        surv.runXP += xp;
      } else {
        surv.practice.wins++;
        surv.practice.streak++;
      }
      if (P) {
        P.bumpStat("survivalTotalWins");
        if (MYTH_IDS.has(d.id)) P.bumpStat("mythBusted");
        if (surv.mode === "run") P.setBest("survivalBest", surv.runScore);
        P.discoverDino(d);
        P.addXP(xp, `Survived ${d.name}`, { silent: true });
      }
      xpNote = `<span class="arcade-xp">+${xp} XP</span>`;
      els.feedback.className = "game-feedback visible win";
      els.feedback.innerHTML = `✅ <strong>YOU SURVIVED!</strong> ${xpNote} ${esc(choice.why)}`;
    } else {
      sound("crunch", true);
      if (surv.mode === "run") surv.hearts = Math.max(0, surv.hearts - 1);
      else surv.practice.streak = 0;
      els.feedback.className = "game-feedback visible lose";
      els.feedback.innerHTML = `☠️ <strong>WRONG MOVE!</strong> ${esc(choice.why)}`;
    }
    if (surv.mode === "practice") surv.practice.total++;
    els.feedback.innerHTML += ` <button type="button" class="surv-dossier-link" data-surv-dossier>📖 ${esc(d.name)} dossier</button>`;

    if (surv.mode === "run" && surv.hearts === 0) {
      endSurvivalRun();
    } else {
      els.next.hidden = false;
      els.next.focus({ preventScroll: true });
    }
    renderSurvivalStatus();
  }

  function endSurvivalRun() {
    surv.over = true;
    sound("wrong");
    const P = progress();
    const best = P ? P.getStat("survivalBest") : surv.runScore;
    const isRecord = surv.runScore > surv.bestAtStart;
    surv.els.next.hidden = true;
    surv.els.over.hidden = false;
    surv.els.over.innerHTML = `
      <div class="surv-over-card">
        <div class="surv-over-title">💀 Run Over!</div>
        <div class="surv-over-score">You survived <strong>${surv.runScore}</strong> encounter${surv.runScore === 1 ? "" : "s"} in a row${isRecord ? " — 🏆 new personal best!" : ""}</div>
        <div class="surv-over-stats">
          <span>🏅 Best run <strong>${best}</strong></span>
          <span>⭐ XP earned <strong>+${surv.runXP}</strong></span>
        </div>
        <button type="button" class="btn-fun btn-crimson" data-surv-again>❤️ Play Again</button>
      </div>`;
    surv.els.over.querySelector("[data-surv-again]").focus({ preventScroll: true });
  }

  function renderSurvivalStatus() {
    const els = surv.els;
    const P = progress();
    const best = P ? P.getStat("survivalBest") : 0;
    if (surv.mode === "run") {
      const hearts = Array.from({ length: RUN_HEARTS }, (_, i) => (i < surv.hearts ? "❤️" : "🖤")).join("");
      els.status.innerHTML = `
        <span class="surv-hearts" aria-label="${surv.hearts} of ${RUN_HEARTS} hearts left">${hearts}</span>
        <span class="streak-badge">🔥 Run ${surv.runScore}</span>
        <span class="surv-best">🏅 Best ${best}</span>`;
      els.meta.textContent = `Encounter ${surv.used.size} of ${SURVIVAL_SCENARIOS.length} · no repeats this run`;
      els.lifeline.textContent = surv.lifelineUsed ? "🔬 Lifeline used" : "🔬 Biomechanics Lifeline (1 per run)";
      els.lifeline.disabled = surv.lifelineUsed || surv.answered || surv.over;
    } else {
      els.status.innerHTML = `
        <span class="surv-mode-tag">🧘 Free Practice — no hearts, no pressure</span>
        <span class="streak-badge">🔥 Streak ${surv.practice.streak}</span>
        <span class="surv-best">🏅 Run best ${best}</span>`;
      els.meta.textContent = `Survived ${surv.practice.wins} / ${surv.practice.total}`;
      els.lifeline.textContent = surv.intelShown ? "🔬 Intel revealed" : "🔬 Show Biomechanics Intel";
      els.lifeline.disabled = surv.intelShown || surv.answered;
    }
  }

  // =========================================================================
  // 5. 🦴 Mystery Fossil Detective
  // =========================================================================
  const CLUE_POINTS = [15, 10, 5];
  const STREAK_BONUS = 5;

  const det = {
    els: null,
    score: 0,
    streak: 0,
    solved: 0,
    current: null,
    clueLevel: 1,
    answered: false
  };

  function rankTitle(pts) {
    if (pts >= 80) return "👑 Mesozoic Legend";
    if (pts >= 50) return "🏛️ Museum Director";
    if (pts >= 25) return "⛏️ Lead Paleontologist";
    if (pts >= 10) return "🦴 Fossil Hunter";
    return "🧭 Field Intern";
  }

  function redactName(text, d) {
    const [genus, epithet] = d.name.split(" ");
    let out = text;
    if (epithet) out = out.replace(new RegExp(`\\b${escRegExp(genus[0])}\\.\\s?${escRegExp(epithet)}\\b`, "gi"), "[REDACTED]");
    const stem = genus.length >= 7 ? genus.slice(0, Math.max(5, genus.length - 3)) : genus;
    out = out.replace(new RegExp(`${escRegExp(stem)}[a-z]*`, "gi"), "[REDACTED]");
    if (epithet && epithet.length >= 5) out = out.replace(new RegExp(`\\b${escRegExp(epithet)}\\b`, "gi"), "[REDACTED]");
    return out;
  }

  function mountDetective(panel) {
    panel.innerHTML = `
      <div class="game-card det-card">
        <div class="game-head mystery det-head">
          <div>
            <h3>🦴 Mystery Fossil Detective</h3>
            <div class="arcade-sub">Identify the dinosaur from field clues. Fewer clues = more points; consecutive solves stack a 🔥 streak bonus.</div>
          </div>
          <span class="streak-badge det-rank" data-det="rank"></span>
        </div>
        <div class="game-body">
          <div class="det-status" data-det="status" aria-live="polite"></div>
          <div class="widget-box det-clues" data-det="clues"></div>
          <div class="choice-grid det-choices" data-det="choices"></div>
          <div class="game-feedback" data-det="feedback" aria-live="polite"></div>
          <div class="det-foot">
            <button type="button" class="btn-fun" data-det="hint">💡 Reveal Extra Clue</button>
            <span class="surv-key-hint">Keys <kbd>1</kbd>–<kbd>4</kbd> answer · <kbd>H</kbd> clue · <kbd>N</kbd> next</span>
            <button type="button" class="btn-fun btn-emerald" data-det="next">Next Mystery →</button>
          </div>
        </div>
      </div>
    `;
    const els = {};
    panel.querySelectorAll("[data-det]").forEach((el) => {
      els[el.getAttribute("data-det")] = el;
    });
    det.els = els;

    els.choices.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-id]");
      if (btn) answerDetective(btn.getAttribute("data-id"));
    });
    els.hint.addEventListener("click", () => revealDetectiveClue());
    els.next.addEventListener("click", () => {
      sound("click");
      nextDetectiveRound();
    });
    els.feedback.addEventListener("click", (e) => {
      if (e.target.closest("[data-det-dossier]") && det.current && typeof shell.ctx.openDossier === "function") {
        shell.ctx.openDossier(det.current.answer);
      }
    });

    global.document.addEventListener("keydown", (e) => {
      if (!isVisible("detective") || isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[1-4]$/.test(e.key) && !det.answered) {
        const opt = det.current.options[Number(e.key) - 1];
        if (opt) {
          e.preventDefault();
          answerDetective(opt.id);
        }
      } else if ((e.key === "h" || e.key === "H") && !det.answered) {
        e.preventDefault();
        revealDetectiveClue();
      } else if ((e.key === "n" || e.key === "N") && det.answered) {
        e.preventDefault();
        nextDetectiveRound();
      }
    });

    nextDetectiveRound();
  }

  function nextDetectiveRound() {
    const dinos = shell.ctx.dinos || [];
    const prevId = det.current ? det.current.answer.id : null;
    const answer = pick(dinos.filter((d) => d.id !== prevId));
    const distractors = shuffle(dinos.filter((d) => d.id !== answer.id)).slice(0, 3);
    det.current = {
      answer,
      options: shuffle([answer].concat(distractors)),
      fact: redactName(pick(answer.weirdFacts), answer)
    };
    det.clueLevel = 1;
    det.answered = false;

    det.els.choices.innerHTML = det.current.options
      .map((o, i) => `<button type="button" class="choice-btn det-choice" data-id="${esc(o.id)}">
          <span class="surv-choice-key" aria-hidden="true">${i + 1}</span>${esc(o.name)}
          <span class="det-choice-sub">${esc(o.country)}</span>
        </button>`)
      .join("");
    det.els.feedback.className = "game-feedback";
    det.els.feedback.innerHTML = "";
    det.els.next.hidden = true;
    renderDetectiveClues();
    renderDetectiveStatus();
  }

  function revealDetectiveClue() {
    if (det.answered || det.clueLevel >= 3) return;
    det.clueLevel++;
    sound("click");
    renderDetectiveClues();
    renderDetectiveStatus();
  }

  function renderDetectiveClues() {
    const d = det.current.answer;
    const A = art();
    const dm = (A.DIET_META || {})[d.diet] || { emoji: "", label: d.diet };
    let html = `<div class="det-clue"><span class="det-clue-tag">Clue #1 · Field Fact</span>${esc(det.current.fact)}</div>`;
    if (det.clueLevel >= 2) {
      html += `<div class="det-clue det-clue-sil">
          <div class="det-sil" aria-label="Silhouette of the mystery dinosaur" role="img">${A.getDinoSvg(d.silhouette, { fill: "#1C1917", className: "det-sil-svg" })}</div>
          <div><span class="det-clue-tag">Clue #2 · Biomechanics &amp; Silhouette</span>
            ${dm.emoji} ${esc(dm.label)} · ${d.lengthM} m long · ${formatWeight(d.weightKg)} · 🦷 ${formatNum(d.biteForceN)} N bite · 💀 Danger ${d.dangerScore}/100</div>
        </div>`;
    }
    if (det.clueLevel >= 3) {
      html += `<div class="det-clue"><span class="det-clue-tag">Clue #3 · Dig Site</span>
          ${esc(d.period)} (${d.maStart}–${d.maEnd} Ma) · excavated in <strong>${esc(d.region)}</strong> (${esc(d.formations[0] || "")})</div>`;
    }
    det.els.clues.innerHTML = html;
    det.els.hint.disabled = det.answered || det.clueLevel >= 3;
    det.els.hint.textContent = det.clueLevel >= 3 ? "💡 All clues revealed" : `💡 Reveal Clue #${det.clueLevel + 1} (worth ${CLUE_POINTS[det.clueLevel]} pts)`;
  }

  function answerDetective(id) {
    if (det.answered) return;
    det.answered = true;
    const answer = det.current.answer;
    const els = det.els;
    const P = progress();

    els.choices.querySelectorAll("[data-id]").forEach((b) => {
      b.disabled = true;
      const bid = b.getAttribute("data-id");
      if (bid === answer.id) b.classList.add("correct");
      else if (bid === id) b.classList.add("wrong");
    });

    if (id === answer.id) {
      const base = CLUE_POINTS[det.clueLevel - 1];
      const bonus = det.streak * STREAK_BONUS;
      const pts = base + bonus;
      const xp = Math.max(2, Math.round(pts / 5));
      det.score += pts;
      det.streak++;
      det.solved++;
      sound("victory");
      if (P) {
        P.discoverDino(answer);
        P.setBest("detectiveBest", det.score);
        P.addXP(xp, `Solved ${answer.name}`, { silent: true });
      }
      els.feedback.className = "game-feedback visible win";
      els.feedback.innerHTML = `🎉 <strong>NAILED IT! +${base}${bonus ? ` +${bonus} 🔥 streak` : ""} pts</strong> <span class="arcade-xp">+${xp} XP</span>
        It's <strong>${esc(answer.name)}</strong> (“${esc(answer.nickname)}”) from ${esc(answer.region)}.`;
    } else {
      det.streak = 0;
      sound("crunch", true);
      els.feedback.className = "game-feedback visible lose";
      els.feedback.innerHTML = `🦴 <strong>Fossil mismatch!</strong> That specimen was <strong>${esc(answer.name)}</strong> (“${esc(answer.nickname)}”) from ${esc(answer.region)}. Streak reset.`;
    }
    els.feedback.innerHTML += ` <button type="button" class="surv-dossier-link" data-det-dossier>📖 Open dossier</button>`;
    els.hint.disabled = true;
    els.next.hidden = false;
    els.next.focus({ preventScroll: true });
    renderDetectiveStatus();
  }

  function renderDetectiveStatus() {
    const P = progress();
    const best = P ? P.getStat("detectiveBest") : 0;
    const nextBonus = det.streak * STREAK_BONUS;
    const worth = det.answered ? null : CLUE_POINTS[det.clueLevel - 1] + nextBonus;
    det.els.rank.textContent = `${rankTitle(det.score)} · ${det.score} pts`;
    det.els.status.innerHTML = `
      <span class="det-pill">🏆 Score <strong>${det.score}</strong></span>
      <span class="det-pill det-streak${det.streak ? " is-hot" : ""}">🔥 Streak <strong>×${det.streak}</strong>${nextBonus ? ` <em>+${nextBonus} bonus next</em>` : ""}</span>
      ${worth !== null ? `<span class="det-pill">🎯 This mystery <strong>${worth} pts</strong></span>` : ""}
      <span class="det-pill">🏅 Best <strong>${best}</strong></span>`;
  }

  // =========================================================================
  // 6. Built-in mode registration & public API
  // =========================================================================
  registerMode("daily", {
    label: "Daily Dino",
    icon: "📅",
    blurb: "One mystery dinosaur a day — 6 guesses, emoji result grid.",
    order: 1,
    mount: mountDaily,
    onShow: onShowDaily,
    onHide: onHideDaily
  });

  registerMode("survival", {
    label: "Survive!",
    icon: "🏃",
    blurb: "Pick the biomechanically smart move in 20 real-data encounters.",
    order: 5,
    mount: mountSurvival
  });

  registerMode("detective", {
    label: "Fossil Detective",
    icon: "🦴",
    blurb: "Deduce the species from progressive field clues.",
    order: 6,
    mount: mountDetective
  });

  const DinoGames = {
    init,
    registerMode,
    openMode,
    isVisible,
    setTabVisible,
    getDailyInfo,
    ctx: null,
    util
  };

  global.DinoGames = DinoGames;
})(window);
