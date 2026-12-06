/* =========================================================================
 * DINO ART & AUDIO ENGINE
 * 18 Custom SVG Dinosaur Morphotype Silhouettes + Scale Reference Objects +
 * Web Audio Tactile Sound FX (incl. gamification cues) + Web Speech Pronunciation Engine
 * ========================================================================= */

(function (global) {
  "use strict";

  const DIET_META = {
    carnivore: {
      label: "Carnivore",
      emoji: "🥩",
      color: "#E11D48",
      bg: "#FFE4E6",
      dark: "#9F1239",
      pinStroke: "#FFF1F2"
    },
    herbivore: {
      label: "Herbivore",
      emoji: "🌿",
      color: "#059669",
      bg: "#D1FAE5",
      dark: "#065F46",
      pinStroke: "#ECFDF5"
    },
    piscivore: {
      label: "Piscivore",
      emoji: "🐟",
      color: "#0284C7",
      bg: "#E0F2FE",
      dark: "#075985",
      pinStroke: "#F0F9FF"
    },
    omnivore: {
      label: "Omnivore",
      emoji: "🫐",
      color: "#7C3AED",
      bg: "#EDE9FE",
      dark: "#5B21B6",
      pinStroke: "#F5F3FF"
    }
  };

  const VERDICT_META = {
    "INSTANTLY": {
      badge: "☠️ INSTANTLY",
      short: "Instant Doom",
      color: "#E11D48",
      bg: "#FFE4E6",
      border: "#BE123C"
    },
    "VERY LIKELY": {
      badge: "🩸 VERY LIKELY",
      short: "Lethal Threat",
      color: "#EA580C",
      bg: "#FFEDD5",
      border: "#C2410C"
    },
    "ONLY IF PROVOKED": {
      badge: "⚠️ IF PROVOKED",
      short: "Don't Poke It",
      color: "#D97706",
      bg: "#FEF3C7",
      border: "#B45309"
    },
    "BY ACCIDENT (STEPPED ON)": {
      badge: "🦶 BY ACCIDENT",
      short: "Watch Your Step",
      color: "#0284C7",
      bg: "#E0F2FE",
      border: "#0369A1"
    },
    "PROBABLY NOT": {
      badge: "😎 PROBABLY NOT",
      short: "Mostly Chill",
      color: "#059669",
      bg: "#D1FAE5",
      border: "#047857"
    }
  };

  // All 18 custom silhouettes designed in a clean 200x110 viewBox, facing RIGHT,
  // with expressive anatomy (sails, horns, plates, tail clubs, feathers, huge necks!).
  const SILHOUETTES = {
    tyrannosaur: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M12 66 Q40 58 70 52 Q86 44 106 38 Q122 31 134 21 Q146 12 167 13 Q182 14 186 24 L173 28 L184 31 Q180 41 163 40 L147 39 Q142 46 135 50 L145 55 L142 58 L131 54 Q124 62 111 66 L116 88 L124 98 L113 100 L105 90 L100 72 L91 72 L96 92 L104 101 L91 102 L84 91 L82 70 Q50 74 12 66 Z"/>
        <circle cx="158" cy="21" r="2.2" fill="#FFF8EB"/>
        <path d="M167 27 L170 31 L173 27 L176 31 L179 27" fill="none" stroke="#FFF8EB" stroke-width="1.4" stroke-linecap="round"/>
      `
    },
    allosaur: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M8 64 Q44 58 76 52 Q95 45 114 38 Q131 32 142 22 L149 16 L154 20 Q168 18 184 22 Q188 26 184 30 L170 31 L182 35 Q176 42 158 40 L141 42 Q137 51 129 55 L142 62 L148 67 L143 70 L134 65 L125 60 Q117 67 106 70 L112 91 L120 100 L109 101 L101 91 L96 73 L87 73 L92 92 L100 101 L88 102 L81 91 L79 70 Q46 72 8 64 Z"/>
        <circle cx="159" cy="24" r="2.1" fill="#FFF8EB"/>
      `
    },
    spinosaur: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M4 66 Q24 44 46 58 Q62 56 76 52 Q84 14 108 12 Q128 14 134 45 Q148 39 164 33 L192 27 Q196 31 191 36 L172 40 L189 41 Q183 47 162 47 L142 52 L148 64 L154 71 L147 73 L137 66 L128 60 Q116 68 106 71 L111 91 L120 99 L109 101 L101 91 L96 74 L87 74 L91 92 L99 100 L88 101 L81 91 L78 71 Q46 77 4 66 Z"/>
        <circle cx="163" cy="36" r="2" fill="#FFF8EB"/>
      `
    },
    abelisaur: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M10 64 Q44 57 78 51 Q98 44 120 39 Q136 33 145 21 L148 11 L153 20 Q168 18 175 26 Q177 35 170 40 L153 41 Q146 49 138 54 L141 60 L137 61 L132 57 Q122 66 109 69 L116 92 L125 100 L113 102 L105 92 L99 72 L90 72 L95 93 L103 101 L91 102 L84 91 L82 70 Q46 72 10 64 Z"/>
        <circle cx="157" cy="25" r="2.2" fill="#FFF8EB"/>
      `
    },
    raptor: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M6 52 Q42 52 78 52 Q98 48 115 44 Q130 39 141 25 Q150 18 172 20 Q180 23 176 28 L161 30 L173 33 Q167 39 152 38 L143 44 Q137 54 128 57 L144 63 L152 72 L145 73 L135 67 L124 63 Q115 69 104 71 L111 91 L122 93 L118 86 L124 96 L112 101 L101 91 L96 73 L87 73 L92 92 L101 100 L90 101 L82 91 L80 68 Q44 62 6 52 Z"/>
        <path d="M128 60 Q140 69 149 69" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity="0.55"/>
        <circle cx="156" cy="24" r="2" fill="#FFF8EB"/>
      `
    },
    small_theropod: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M6 56 Q44 50 82 54 Q102 52 120 46 Q132 39 141 25 Q148 18 166 20 Q173 23 169 29 L154 32 Q146 43 137 51 L146 61 L141 64 L132 57 Q122 65 110 68 L116 92 L124 100 L114 101 L106 91 L101 71 L92 71 L96 92 L103 100 L93 101 L86 90 L84 68 Q45 64 6 56 Z"/>
        <circle cx="153" cy="24" r="2" fill="#FFF8EB"/>
      `
    },
    early_theropod: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M6 62 Q42 54 78 52 Q100 48 118 43 Q134 36 144 25 Q155 18 175 21 Q180 25 176 30 L158 34 Q146 45 135 53 L147 63 L142 66 L130 59 Q119 67 107 70 L113 92 L121 100 L111 101 L103 91 L98 73 L89 73 L93 92 L101 100 L90 101 L83 91 L81 69 Q44 68 6 62 Z"/>
        <circle cx="159" cy="25" r="2" fill="#FFF8EB"/>
      `
    },
    therizinosaur: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M22 74 Q48 66 70 58 Q86 42 108 32 Q122 20 132 11 Q140 8 152 13 L147 20 Q138 22 132 32 Q132 45 129 55 L147 62 L166 78 L161 81 L147 70 L162 84 L156 86 L142 73 L152 86 L146 87 L133 71 L122 65 Q116 77 104 82 L109 98 L119 102 L105 103 L96 95 L93 82 L83 82 L87 97 L96 102 L82 103 L75 94 L74 79 Q48 82 22 74 Z"/>
        <circle cx="141" cy="14" r="1.9" fill="#FFF8EB"/>
      `
    },
    ornithomimid: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M6 54 Q44 48 82 52 Q102 48 118 40 Q130 28 139 14 Q146 10 163 14 Q167 18 161 22 L147 23 Q139 36 131 48 L144 60 L140 63 L127 56 Q117 65 106 68 L115 94 L124 101 L113 102 L104 91 L98 70 L90 70 L96 93 L104 101 L92 102 L85 90 L82 66 Q44 62 6 54 Z"/>
        <circle cx="148" cy="16" r="2" fill="#FFF8EB"/>
      `
    },
    sauropod: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M4 72 Q32 66 56 54 Q76 42 98 44 Q118 46 138 36 Q156 26 174 16 Q183 12 192 16 Q195 21 189 24 L179 25 Q161 38 144 50 Q132 60 124 66 L126 98 L115 99 L112 72 L96 72 L94 98 L83 99 L81 71 L69 72 L67 98 L56 99 L54 71 Q30 75 4 72 Z"/>
        <circle cx="184" cy="18" r="1.8" fill="#FFF8EB"/>
      `
    },
    brachiosaur: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M12 78 Q38 72 58 60 Q78 46 102 42 Q122 36 136 18 Q144 8 156 8 Q165 9 167 15 L157 18 Q146 28 136 46 Q128 58 122 66 L124 100 L113 100 L110 69 L92 72 L91 100 L80 100 L79 73 L66 76 L65 100 L55 100 L54 75 Q34 81 12 78 Z"/>
        <circle cx="157" cy="12" r="1.8" fill="#FFF8EB"/>
      `
    },
    prosauropod: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M8 68 Q40 62 72 54 Q94 46 116 40 Q134 32 148 20 Q157 14 170 18 Q174 23 168 27 L156 28 Q145 40 135 50 L146 61 L141 65 L129 58 Q118 67 107 70 L112 94 L120 101 L109 102 L101 92 L97 73 L88 73 L91 93 L99 101 L88 102 L81 91 L79 71 Q44 74 8 68 Z"/>
        <circle cx="160" cy="20" r="1.9" fill="#FFF8EB"/>
      `
    },
    ceratopsian: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M16 74 Q36 66 56 54 Q78 42 104 44 Q120 44 128 24 Q138 14 148 22 Q154 28 153 38 L178 24 L181 28 L160 44 L177 45 L182 37 L186 46 Q188 58 176 62 L152 60 Q144 68 135 72 L138 97 L127 98 L123 76 L104 76 L103 97 L92 98 L90 76 L72 76 L70 97 L59 98 L58 75 Q36 80 16 74 Z"/>
        <circle cx="158" cy="46" r="2.2" fill="#FFF8EB"/>
      `
    },
    stegosaur: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M10 66 L2 52 L14 60 L12 46 L24 58 Q46 52 62 46 L68 24 L79 41 L88 16 L100 38 L111 19 L121 42 L132 30 L138 48 Q154 52 174 56 Q184 59 182 65 L164 67 Q150 67 139 71 L141 97 L130 98 L127 75 L108 75 L107 97 L96 98 L94 74 L74 75 L72 97 L61 98 L60 72 Q36 74 10 66 Z"/>
        <circle cx="171" cy="60" r="1.9" fill="#FFF8EB"/>
      `
    },
    ankylosaur: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M6 67 Q10 56 22 57 Q30 58 32 63 L56 61 L64 46 L74 52 L84 42 L95 50 L107 42 L118 50 L130 45 L140 54 Q158 54 176 58 Q186 63 183 72 L162 75 Q150 77 141 79 L142 97 L131 98 L128 81 L108 81 L107 97 L96 98 L94 81 L74 81 L72 97 L62 98 L60 77 L32 71 Q26 78 16 77 Q6 76 6 67 Z"/>
        <circle cx="169" cy="64" r="2" fill="#FFF8EB"/>
      `
    },
    hadrosaur: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M8 66 Q42 58 76 50 Q98 44 120 44 Q138 40 150 28 L138 14 L145 12 L162 27 Q176 28 186 35 Q188 42 178 44 L158 45 Q148 55 138 62 L144 96 L133 97 L128 70 L108 72 L113 96 L102 97 L95 74 L84 74 L88 96 L77 97 L72 72 Q40 76 8 66 Z"/>
        <circle cx="164" cy="34" r="2.1" fill="#FFF8EB"/>
      `
    },
    pachycephalosaur: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M12 64 Q48 58 84 52 Q106 47 126 42 Q140 35 150 24 Q162 12 176 22 Q184 29 180 39 L164 41 Q154 50 144 56 L151 66 L145 68 L135 61 Q124 68 112 70 L117 94 L125 101 L114 102 L106 92 L101 73 L92 73 L96 93 L104 101 L92 102 L85 91 L83 70 Q46 72 12 64 Z"/>
        <circle cx="166" cy="30" r="2" fill="#FFF8EB"/>
      `
    },
    small_ornithopod: {
      viewBox: "0 0 200 110",
      aspect: 1.82,
      paths: `
        <path d="M8 58 Q46 52 84 54 Q106 50 124 44 Q138 36 148 25 Q158 19 172 25 Q176 31 170 36 L154 38 Q145 48 136 56 L146 65 L141 68 L131 61 Q121 68 110 70 L115 94 L123 101 L113 102 L105 92 L100 72 L91 72 L95 93 L102 101 L92 102 L85 91 L83 69 Q44 66 8 58 Z"/>
        <circle cx="158" cy="28" r="2.1" fill="#FFF8EB"/>
      `
    }
  };

  function getDinoArtUrl(silhouetteKey) {
    const key = SILHOUETTES[silhouetteKey] ? silhouetteKey : "allosaur";
    return `./art/${key}.webp`;
  }

  function getDinoArtImg(silhouetteKey, altText, opts) {
    const o = opts || {};
    const url = getDinoArtUrl(silhouetteKey);
    const cls = o.className ? ` class="${o.className}"` : "";
    const style = o.flip ? ' style="transform:scaleX(-1);"' : "";
    const loading = o.eager ? "eager" : "lazy";
    return `<img src="${url}" alt="${String(altText || "Dinosaur illustration").replace(/"/g, "&quot;")}"${cls}${style} loading="${loading}" decoding="async">`;
  }

  function getDinoSvg(silhouetteKey, opts) {
    const o = opts || {};
    const s = SILHOUETTES[silhouetteKey] || SILHOUETTES.allosaur;
    const fill = o.fill || "currentColor";
    const cls = o.className ? ` class="${o.className}"` : "";
    const flip = o.flip ? ' transform="scale(-1,1) translate(-200,0)"' : "";
    return `<svg viewBox="${s.viewBox}"${cls} aria-hidden="true"><g fill="${fill}"${flip}>${s.paths}</g></svg>`;
  }

  function getHumanSvg(fill) {
    const c = fill || "#1C1917";
    return `<svg viewBox="0 0 40 100" aria-hidden="true"><g fill="${c}">
      <circle cx="20" cy="11" r="8"/>
      <path d="M10 24 Q20 20 30 24 L33 52 L28 53 L26 34 L26 60 L29 98 L22 98 L20 66 L18 98 L11 98 L14 60 L14 34 L12 53 L7 52 Z"/>
    </g></svg>`;
  }

  function getRefSvg(refKey) {
    if (refKey === "human") {
      return {
        label: "Average Human",
        heightM: 1.75,
        lengthM: 0.6,
        svg: getHumanSvg("#0EA5E9")
      };
    }
    if (refKey === "car") {
      return {
        label: "Family SUV",
        heightM: 1.8,
        lengthM: 4.8,
        svg: `<svg viewBox="0 0 180 70" aria-hidden="true"><g fill="#64748B">
          <path d="M12 48 L16 28 L42 24 L64 10 L132 10 L152 26 L172 30 L174 48 L160 48 A14 14 0 0 0 132 48 L54 48 A14 14 0 0 0 26 48 Z"/>
          <circle cx="40" cy="50" r="11" fill="#1C1917"/><circle cx="146" cy="50" r="11" fill="#1C1917"/>
          <rect x="68" y="16" width="26" height="12" rx="2" fill="#FFF8EB"/>
          <rect x="100" y="16" width="28" height="12" rx="2" fill="#FFF8EB"/>
        </g></svg>`
      };
    }
    if (refKey === "bus") {
      return {
        label: "School Bus",
        heightM: 3.1,
        lengthM: 12.0,
        svg: `<svg viewBox="0 0 240 75" aria-hidden="true"><g fill="#F59E0B">
          <rect x="10" y="12" width="218" height="44" rx="7" stroke="#1C1917" stroke-width="3"/>
          <rect x="22" y="20" width="24" height="14" rx="2" fill="#FFF8EB"/>
          <rect x="52" y="20" width="24" height="14" rx="2" fill="#FFF8EB"/>
          <rect x="82" y="20" width="24" height="14" rx="2" fill="#FFF8EB"/>
          <rect x="112" y="20" width="24" height="14" rx="2" fill="#FFF8EB"/>
          <rect x="142" y="20" width="24" height="14" rx="2" fill="#FFF8EB"/>
          <rect x="172" y="20" width="24" height="14" rx="2" fill="#FFF8EB"/>
          <rect x="202" y="20" width="18" height="14" rx="2" fill="#FFF8EB"/>
          <circle cx="52" cy="58" r="11" fill="#1C1917"/><circle cx="188" cy="58" r="11" fill="#1C1917"/>
        </g></svg>`
      };
    }
    if (refKey === "elephant") {
      return {
        label: "African Elephant",
        heightM: 3.3,
        lengthM: 6.5,
        svg: `<svg viewBox="0 0 180 110" aria-hidden="true"><g fill="#64748B">
          <path d="M22 46 Q32 22 68 20 Q106 18 128 28 Q144 32 152 46 Q156 64 166 78 Q170 84 162 87 Q150 82 146 66 L138 64 L138 98 L124 98 L122 68 L96 68 L94 98 L80 98 L79 66 L54 68 L52 98 L38 98 L38 64 Q26 62 22 46 Z"/>
          <path d="M144 58 Q164 62 174 52" fill="none" stroke="#FFF8EB" stroke-width="4" stroke-linecap="round"/>
          <circle cx="136" cy="40" r="2.5" fill="#FFF8EB"/>
        </g></svg>`
      };
    }
    // trex_ref
    return {
      label: "T. rex (12.3 m)",
      heightM: 3.9,
      lengthM: 12.3,
      svg: getDinoSvg("tyrannosaur", { fill: "#E11D48" })
    };
  }

  // -------------------------------------------------------------------------
  // Tactile Web Audio Sound FX + Pronunciation Synthesizer
  // -------------------------------------------------------------------------
  const DinoSound = {
    enabled: true,
    ctx: null,
    _getCtx() {
      if (!this.enabled) return null;
      if (!this.ctx && (global.AudioContext || global.webkitAudioContext)) {
        const AC = global.AudioContext || global.webkitAudioContext;
        this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    click() {
      const ctx = this._getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    },
    radar() {
      const ctx = this._getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(1120, now + 0.14);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    },
    crunch(isCrushed) {
      const ctx = this._getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isCrushed ? "sawtooth" : "sine";
      osc.frequency.setValueAtTime(isCrushed ? 150 : 280, now);
      osc.frequency.exponentialRampToValueAtTime(isCrushed ? 45 : 340, now + 0.16);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    },
    victory() {
      const ctx = this._getCtx();
      if (!ctx) return;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((f, idx) => {
        const now = ctx.currentTime + idx * 0.075;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
      });
    },
    asteroid() {
      const ctx = this._getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.55);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.62);
    },
    // ---- Gamification cues (all low-volume, short, synthesized; no audio files) ----
    // Internal helper: one enveloped oscillator voice.
    _tone(ctx, { type = "sine", from, to, start = 0, dur = 0.12, vol = 0.07 }) {
      const t0 = ctx.currentTime + start;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t0);
      if (to && to !== from) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    },
    // Internal helper: short filtered noise burst (rock taps, crunches, impacts).
    _noise(ctx, { start = 0, dur = 0.06, vol = 0.08, freq = 2400, q = 0.9, type = "bandpass" }) {
      const t0 = ctx.currentTime + start;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(freq, t0);
      filter.Q.setValueAtTime(q, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    },
    /** Rubber-stamp thump + high pop (species logged, continent / era stamps). */
    stamp() {
      const ctx = this._getCtx();
      if (!ctx) return;
      this._tone(ctx, { type: "sine", from: 180, to: 60, dur: 0.12, vol: 0.12 });
      this._noise(ctx, { dur: 0.05, vol: 0.06, freq: 900, q: 0.7 });
      this._tone(ctx, { type: "triangle", from: 1320, to: 1760, start: 0.07, dur: 0.07, vol: 0.05 });
    },
    /** 4-note ascending explorer fanfare C5–E5–G5–C6 (badge unlocked / rank up). */
    badge() {
      const ctx = this._getCtx();
      if (!ctx) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this._tone(ctx, { type: "triangle", from: f, start: i * 0.09, dur: i === 3 ? 0.32 : 0.15, vol: 0.065 });
      });
    },
    /** Crisp short rock tap (brush / hammer exposing bone). */
    digChip() {
      const ctx = this._getCtx();
      if (!ctx) return;
      this._noise(ctx, { dur: 0.035, vol: 0.07, freq: 3200, q: 1.4 });
      this._tone(ctx, { type: "triangle", from: 1500, to: 900, dur: 0.04, vol: 0.035 });
    },
    /** Dull low crunch (specimen integrity damage). */
    digCrack() {
      const ctx = this._getCtx();
      if (!ctx) return;
      this._noise(ctx, { dur: 0.16, vol: 0.12, freq: 420, q: 0.6, type: "lowpass" });
      this._tone(ctx, { type: "sawtooth", from: 140, to: 48, dur: 0.16, vol: 0.06 });
    },
    /** Impact thud for the Tactical Brawl (heavy = bigger, lower). */
    hit(heavy) {
      const ctx = this._getCtx();
      if (!ctx) return;
      this._tone(ctx, { type: "sine", from: heavy ? 150 : 230, to: heavy ? 42 : 90, dur: heavy ? 0.22 : 0.12, vol: heavy ? 0.16 : 0.1 });
      this._noise(ctx, { dur: heavy ? 0.1 : 0.05, vol: heavy ? 0.08 : 0.05, freq: heavy ? 600 : 1400, q: 0.8 });
    },
    /** Knock-out: descending boom followed by a triumph chord. */
    ko() {
      const ctx = this._getCtx();
      if (!ctx) return;
      this._tone(ctx, { type: "sawtooth", from: 220, to: 40, dur: 0.5, vol: 0.11 });
      [523.25, 659.25, 783.99].forEach((f) => {
        this._tone(ctx, { type: "triangle", from: f, start: 0.48, dur: 0.45, vol: 0.05 });
      });
    },
    /** Short low muted double-buzz (wrong answer). */
    wrong() {
      const ctx = this._getCtx();
      if (!ctx) return;
      this._tone(ctx, { type: "square", from: 160, to: 150, dur: 0.08, vol: 0.035 });
      this._tone(ctx, { type: "square", from: 130, to: 118, start: 0.11, dur: 0.11, vol: 0.035 });
    },
    /** Subtle metronome click (Blitz countdown). */
    tick() {
      const ctx = this._getCtx();
      if (!ctx) return;
      this._tone(ctx, { type: "square", from: 1800, dur: 0.018, vol: 0.025 });
    },
    speak(text) {
      if (!global.speechSynthesis) return false;
      try {
        global.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.rate = 0.9;
        u.pitch = 1.0;
        global.speechSynthesis.speak(u);
        return true;
      } catch (e) {
        return false;
      }
    }
  };

  global.DinoArt = {
    DIET_META,
    VERDICT_META,
    SILHOUETTES,
    getDinoArtUrl,
    getDinoArtImg,
    getDinoSvg,
    getHumanSvg,
    getRefSvg,
    DinoSound
  };
})(window);
