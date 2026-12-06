/* =========================================================================
 * DINO ATLAS — VS BATTLE ARENA  (window.DinoArena)
 *
 * Three arena modes rendered into <div id="arena-root">:
 *   📊 Quick Compare        — true-scale head-to-head bars + biome-aware forecast
 *                             + "Predict the Winner" mini-challenge
 *   ⚔️ Tactical Brawl       — 5-round turn-based duel (player = red corner vs AI)
 *   🏆 King of the Mesozoic — 5-bout escalating gauntlet inside a weight division
 *
 * Every number shown is derived from dinosaurs.json fields (weightKg, biteForceN,
 * speedKmh, brainScore, lengthM, diet, silhouette, locomotion) through the
 * formulas documented in the RULES / fighterStats / combatScore sections below
 * and in the on-page "How these stats are derived" panel. The battles are a
 * playful biomechanical thought experiment, not a claim about real fights.
 *
 * Public API:
 *   DinoArena.init(ctx)                      ctx = { dinos, openDossier, switchView, updateUrlParam }
 *   DinoArena.setMatchup(aId, bId, opts?)    opts.mode = "compare" | "brawl" (works before init)
 *   DinoArena.setFighter(side, id)           side = "a" | "b" → shows Quick Compare
 *   DinoArena.setTabVisible(bool)            gates the 1–4 keyboard shortcuts
 *   DinoArena.engine                         pure, DOM-free battle maths (read-only helpers)
 * ========================================================================= */

(function (global) {
  "use strict";

  // -------------------------------------------------------------------------
  // 1. Reference tables & tunable rules
  // -------------------------------------------------------------------------
  const PRESETS = [
    { label: "🦖 T. rex vs Spinosaurus", a: "tyrannosaurus-rex", b: "spinosaurus-aegyptiacus" },
    { label: "🦏 Triceratops vs Giganotosaurus", a: "triceratops-horridus", b: "giganotosaurus-carolinii" },
    { label: "🛡️ Ankylosaurus vs Tarbosaurus", a: "ankylosaurus-magniventris", b: "tarbosaurus-bataar" },
    { label: "⚡ Utahraptor vs Deinonychus", a: "utahraptor-ostrommaysi", b: "deinonychus-antirrhopus" },
    { label: "🗡️ Stegosaurus vs Allosaurus", a: "stegosaurus-stenops", b: "allosaurus-fragilis" },
    { label: "🐂 Carnotaurus vs Albertosaurus", a: "carnotaurus-sastrei", b: "albertosaurus-sarcophagus" },
    { label: "🏔️ Argentinosaurus vs T. rex", a: "argentinosaurus-huinculensis", b: "tyrannosaurus-rex" },
    { label: "✂️ Therizinosaurus vs Maip", a: "therizinosaur-cheloniformis".replace("therizinosaur-", "therizinosaurus-"), b: "maip-macrothorax" }
  ];
  const DEFAULT_A = "tyrannosaurus-rex";
  const DEFAULT_B = "spinosaurus-aegyptiacus";

  /** Morphotypes with osteoderm armour / frills / plates (HP bonus + damage reduction). */
  const ARMORED = new Set(["ankylosaur", "ceratopsian", "stegosaur"]);
  /** Morphotypes carrying a dedicated weapon (club, thagomizer, horns, sickle / scythe claws, bone dome). */
  const WEAPONIZED = new Set(["ankylosaur", "stegosaur", "ceratopsian", "raptor", "therizinosaur", "pachycephalosaur"]);
  const DIET_ATK_BONUS = { carnivore: 8, piscivore: 5, omnivore: 3, herbivore: 0 };

  const RULES = {
    maxRounds: 5,
    staminaMax: 100,
    staminaRegen: 20, // per round, both fighters
    braceStamina: 35, // extra stamina restored by Brace / Intimidate
    braceFactor: 0.55, // Brace = −45% incoming damage this round
    intimidate: 12, // accuracy penalty for attacking a bracing foe
    rattle: 15, // accuracy penalty while rattled
    armor: 0.22, // armoured morphotypes shrug off 22% of damage
    hitMin: 25,
    hitMax: 97,
    rollMin: 0.9, // damage roll 0.90–1.10
    rollSpread: 0.2,
    bleedTurns: 2,
    gauntletRecover: 0.4 // recover 40% of missing HP between gauntlet bouts
  };

  const BIOMES = {
    floodplain: { emoji: "🌴", label: "Open Floodplain", rule: "Neutral baseline" },
    river: { emoji: "🌊", label: "River & Swamp", rule: "Semi-aquatic & fish-eaters +18% · giants > 25 t −12%" },
    forest: { emoji: "🌲", label: "Dense Conifer Forest", rule: "Agile (< 1.5 t, ≥ 35 km/h) +15% · length ≥ 15 m −10%" },
    canyon: { emoji: "🏔️", label: "Rocky Canyon", rule: "Armored ankylosaurs, ceratopsians & stegosaurs +16%" }
  };
  const BIOME_ORDER = ["floodplain", "river", "forest", "canyon"];

  const DIVISIONS = {
    feather: { emoji: "🪶", label: "Featherweight", rule: "< 500 kg", test: (d) => d.weightKg < 500 },
    heavy: { emoji: "🥊", label: "Heavyweight", rule: "500 kg – 10 t", test: (d) => d.weightKg >= 500 && d.weightKg <= 10000 },
    open: { emoji: "🌋", label: "Open Titan", rule: "all species", test: () => true }
  };
  const DIVISION_ORDER = ["feather", "heavy", "open"];
  const DIVISION_DEFAULT_CHAMP = { feather: "velociraptor-mongoliensis", heavy: "tyrannosaurus-rex", open: "tyrannosaurus-rex" };

  const MODES = [
    { key: "compare", label: "📊 Quick Compare" },
    { key: "brawl", label: "⚔️ Tactical Brawl" },
    { key: "gauntlet", label: "🏆 King of the Mesozoic" }
  ];

  /** Power Strike flavour per morphotype; kind decides which real measurement the commentary cites. */
  const STRIKES = {
    tyrannosaur: { name: "crushing bite", kind: "bite" },
    allosaur: { name: "slashing bite", kind: "bite" },
    spinosaur: { name: "croc-jaw snap", kind: "bite" },
    abelisaur: { name: "pitbull bite", kind: "bite" },
    raptor: { name: "killing bite", kind: "bite" },
    small_theropod: { name: "needle-tooth bite", kind: "bite" },
    early_theropod: { name: "serrated bite", kind: "bite" },
    small_ornithopod: { name: "beak bite", kind: "bite" },
    ceratopsian: { name: "horn thrust", kind: "mass" },
    ankylosaur: { name: "armored shoulder bash", kind: "mass" },
    stegosaur: { name: "spiked tail swipe", kind: "mass" },
    sauropod: { name: "whip-tail lash", kind: "mass" },
    brachiosaur: { name: "neck-swing battering", kind: "mass" },
    prosauropod: { name: "thumb-claw slash", kind: "mass" },
    therizinosaur: { name: "claw rake", kind: "mass" },
    ornithomimid: { name: "sprint kick", kind: "mass" },
    hadrosaur: { name: "body slam", kind: "mass" },
    pachycephalosaur: { name: "flank butt", kind: "mass" }
  };

  /**
   * Signature moves (slot 2, 40 stamina). Optional effects:
   *  ignoreArmor · stun (chance) · bleed · vsHeavier (× vs heavier foe) · riverBoost/riverAcc ·
   *  drain (foe stamina) · rattle · pierceBrace · selfDodge (dodge % for the rest of the round)
   * line(d, biome) returns fact-grounded commentary for a landed hit.
   */
  const SEISMIC_STOMP = {
    name: "Seismic Stomp", emoji: "🌋", power: 1.2, acc: 78, stun: 0.25, desc: "25% stun chance",
    line: (d) => `rears up and drops ${formatWeight(d.weightKg)} onto the ground`
  };
  const SIGNATURES = {
    ankylosaur: {
      name: "Tail Club Smash", emoji: "🔨", power: 1.15, acc: 80, ignoreArmor: true, stun: 0.35, desc: "Ignores armor · 35% stun",
      line: (d) => `swings its bony tail club with ${formatWeight(d.weightKg)} of body behind it`
    },
    stegosaur: {
      name: "Thagomizer Whip", emoji: "🌵", power: 1.2, acc: 82, bleed: true, desc: "Spikes cause 2-round bleed",
      line: () => "whips its spiked thagomizer sideways"
    },
    raptor: {
      name: "Sickle-Claw Pounce", emoji: "🦅", power: 1.0, acc: 86, vsHeavier: 1.35, bleed: true, desc: "+35% vs heavier foes · bleed",
      line: (d) => `leaps in at ${d.speedKmh} km/h, sickle claws first`
    },
    spinosaur: {
      name: "Aquatic Ambush", emoji: "🌊", power: 1.15, acc: 80, riverBoost: 1.3, riverAcc: 10, desc: "+30% dmg & +10% hit in River & Swamp",
      line: (d, biome) => (biome === "river" ? "erupts from the shallows — home water!" : "lunges from the waterline")
    },
    ceratopsian: {
      name: "Horn-Lock Charge", emoji: "🦏", power: 1.25, acc: 80, drain: 25, desc: "Drains 25 foe stamina",
      line: (d) => `charges ${formatWeight(d.weightKg)} horns-first`
    },
    sauropod: SEISMIC_STOMP,
    brachiosaur: SEISMIC_STOMP,
    prosauropod: Object.assign({}, SEISMIC_STOMP, { power: 1.05, stun: 0.2, desc: "20% stun chance" }),
    tyrannosaur: {
      name: "Bone-Crush Clamp", emoji: "🦴", power: 1.45, acc: 76, ignoreArmor: true, desc: "Huge damage · pierces armor",
      line: (d) => `clamps down with ${fmtN(d.biteForceN)} N of bone-crushing force`
    },
    allosaur: {
      name: "Hatchet-Jaw Slash", emoji: "🪓", power: 1.1, acc: 86, bleed: true, desc: "Slashing wound bleeds 2 rounds",
      line: (d) => `slashes with a hatchet-like ${fmtN(d.biteForceN)} N bite`
    },
    abelisaur: {
      name: "Horned Sprint Ram", emoji: "🐂", power: 1.15, acc: 84, stun: 0.2, desc: "20% stun chance",
      line: (d) => `rams in at ${d.speedKmh} km/h`
    },
    small_theropod: {
      name: "Nip-and-Dart Flurry", emoji: "🌪️", power: 0.95, acc: 93, rattle: true, desc: "Accurate · rattles foe",
      line: (d) => `darts in and out at ${d.speedKmh} km/h`
    },
    early_theropod: {
      name: "Triassic Ambush Lunge", emoji: "🌑", power: 1.1, acc: 88, pierceBrace: true, desc: "Ignores Brace",
      line: () => "bursts from cover before its target can set its feet"
    },
    therizinosaur: {
      name: "Scythe-Claw Sweep", emoji: "✂️", power: 1.3, acc: 80, bleed: true, desc: "Huge claws · 2-round bleed",
      line: (d) => `sweeps its ${String(d.weapons[0] || "giant claws").toLowerCase()}`
    },
    ornithomimid: {
      name: "Dust-Cloud Dash", emoji: "💨", power: 0.75, acc: 95, rattle: true, selfDodge: 15, desc: "Rattles foe · +15% dodge",
      line: (d) => `kicks up a dust cloud sprinting at ${d.speedKmh} km/h`
    },
    hadrosaur: {
      name: "Stampede Slam", emoji: "🐘", power: 1.1, acc: 85, drain: 20, desc: "Drains 20 foe stamina",
      line: (d) => `slams in with ${formatWeight(d.weightKg)} of stampede momentum`
    },
    pachycephalosaur: {
      name: "Dome Ram", emoji: "🪖", power: 1.25, acc: 82, stun: 0.3, desc: "30% stun chance",
      line: (d) => `lowers its ${String(d.weapons[0] || "bone dome").toLowerCase()} and rams`
    },
    small_ornithopod: {
      name: "Zig-Zag Kick", emoji: "↯", power: 0.85, acc: 92, selfDodge: 12, desc: "Accurate · +12% dodge",
      line: (d) => `zig-zags at ${d.speedKmh} km/h and kicks`
    }
  };

  // -------------------------------------------------------------------------
  // 2. Small utilities
  // -------------------------------------------------------------------------
  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function fmtN(n) {
    return Number(n).toLocaleString("en-US");
  }
  function formatWeight(kg) {
    if (kg >= 1000) return `${(kg / 1000).toFixed(kg >= 10000 ? 0 : 1)} t`;
    if (kg < 10) return `${kg.toFixed(1)} kg`;
    return `${Math.round(kg)} kg`;
  }
  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }
  function genus(d) {
    return d.name.split(" ")[0];
  }
  function reducedMotion() {
    return !!(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function sound(name, arg) {
    const s = global.DinoArt && global.DinoArt.DinoSound;
    if (s && typeof s[name] === "function") s[name](arg);
  }
  /** Calls a DinoProgress method if the progression spine is loaded; returns its result (or undefined). */
  function progress(method) {
    const p = global.DinoProgress;
    if (!p || typeof p[method] !== "function") return undefined;
    return p[method].apply(p, Array.prototype.slice.call(arguments, 1));
  }
  function artImg(d, opts) {
    const art = global.DinoArt;
    return art ? art.getDinoArtImg(d.silhouette, d.name, opts) : "";
  }
  function isFormField(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
  }
  function weightedPick(entries, rng) {
    const total = entries.reduce((s, e) => s + e.w, 0);
    let r = rng() * total;
    for (const e of entries) {
      r -= e.w;
      if (r <= 0) return e.item;
    }
    return entries[entries.length - 1].item;
  }

  // -------------------------------------------------------------------------
  // 3. Pure engine — stats, biome modifiers, forecast, battle resolution
  // -------------------------------------------------------------------------
  /** Original transparent Quick Compare score (unchanged from the v1 arena). */
  function combatScore(d) {
    const massTerm = Math.log10(d.weightKg + 1) * 18;
    const biteTerm = Math.log10(d.biteForceN + 1) * 14;
    const speedTerm = d.speedKmh * 0.32;
    const armorBonus = ARMORED.has(d.silhouette) ? 14 : 0;
    const predBonus = d.diet === "carnivore" ? 12 : d.diet === "piscivore" ? 7 : 0;
    return massTerm + biteTerm + speedTerm + armorBonus + predBonus;
  }

  function isAquatic(d) {
    return d.locomotion === "semi-aquatic" || d.diet === "piscivore";
  }

  /** Biome multiplier for one fighter + human-readable reasons ({pct, text}). */
  function biomeModifier(d, biome) {
    const effects = [];
    if (biome === "river") {
      if (isAquatic(d)) {
        const why = d.locomotion === "semi-aquatic" ? "semi-aquatic swimmer" : "fish-catching piscivore";
        effects.push({ pct: 18, text: `${why} at home in the shallows` });
      }
      if (d.weightKg > 25000) effects.push({ pct: -12, text: `${formatWeight(d.weightKg)} of bulk bogs down in soft mud` });
    } else if (biome === "forest") {
      if (d.weightKg < 1500 && d.speedKmh >= 35) {
        effects.push({ pct: 15, text: `${formatWeight(d.weightKg)} at ${d.speedKmh} km/h weaves between trunks` });
      }
      if (d.lengthM >= 15) effects.push({ pct: -10, text: `a ${d.lengthM} m body can't turn between trunks` });
    } else if (biome === "canyon" && ARMORED.has(d.silhouette)) {
      effects.push({ pct: 16, text: `armored ${d.silhouette} holds the narrow ground` });
    }
    const mult = effects.reduce((m, e) => m * (1 + e.pct / 100), 1);
    return { mult, effects };
  }

  /** Transparent brawl stats from dataset fields (see the formula panel). */
  function fighterStats(d) {
    const massLog = Math.log10(d.weightKg + 10);
    const armored = ARMORED.has(d.silhouette);
    const dietBonus = DIET_ATK_BONUS[d.diet] || 0;
    const weaponBonus = WEAPONIZED.has(d.silhouette) ? 6 : 0;
    return {
      hp: Math.round(90 + massLog * 58 + (armored ? 35 : 0)),
      atk: Math.round(Math.log10(d.biteForceN + 10) * 10 + massLog * 6 + dietBonus + weaponBonus),
      agi: Math.round(d.speedKmh + d.brainScore * 4),
      armored,
      dietBonus,
      weaponBonus
    };
  }

  /** Quick Compare forecast: combat score × biome multiplier → odds. */
  function forecast(a, b, biome) {
    const modA = biomeModifier(a, biome);
    const modB = biomeModifier(b, biome);
    const scoreA = combatScore(a) * modA.mult;
    const scoreB = combatScore(b) * modB.mult;
    const oddsA = Math.round((scoreA / (scoreA + scoreB)) * 100);
    const aWins = scoreA >= scoreB;
    return {
      scoreA, scoreB, modA, modB, oddsA, oddsB: 100 - oddsA,
      winner: aWins ? a : b, loser: aWins ? b : a,
      diff: Math.abs(scoreA - scoreB)
    };
  }

  function movesFor(d, stats, eff) {
    const strike = STRIKES[d.silhouette] || STRIKES.allosaur;
    const sig = SIGNATURES[d.silhouette] || SIGNATURES.allosaur;
    const fact = strike.kind === "bite" ? `${fmtN(d.biteForceN)} N bite` : `${formatWeight(d.weightKg)} of body mass`;
    const dodge = Math.round(8 + eff.agi * 0.22);
    return [
      { key: "power", slot: 1, emoji: "🦷", label: "Power Strike", cost: 35, power: 1.0, acc: 88, strike, fact,
        sub: `${strike.name} · ${fact}` },
      { key: "sig", slot: 2, emoji: "⚔️", label: sig.name, cost: 40, power: sig.power, acc: sig.acc, sig,
        sub: `Signature · ${sig.desc}` },
      { key: "flank", slot: 3, emoji: "⚡", label: "Flank & Evade", cost: 15, power: 0.25 + eff.agi / 240, acc: 95, dodge,
        sub: `+${dodge}% dodge · agile counter` },
      { key: "brace", slot: 4, emoji: "🛡️", label: "Brace / Intimidate", cost: 0, power: 0, acc: 100,
        sub: `+${RULES.braceStamina} stamina · −45% dmg · rattle` }
    ];
  }

  function createFighter(d, side, biome, startHp) {
    const stats = fighterStats(d);
    const mod = biomeModifier(d, biome);
    const eff = { atk: Math.round(stats.atk * mod.mult), agi: Math.round(stats.agi * mod.mult) };
    return {
      d, side, stats, mod, eff,
      moves: movesFor(d, stats, eff),
      maxHp: stats.hp,
      hp: startHp == null ? stats.hp : clamp(Math.round(startHp), 1, stats.hp),
      stamina: RULES.staminaMax,
      bracing: false,
      dodge: 0,
      stunned: false,
      rattledUntil: 0,
      bleed: null
    };
  }

  /** New battle. f[0] = player (red corner), f[1] = AI (blue corner). */
  function createBattle(dA, dB, biome, opts) {
    const o = opts || {};
    return {
      biome,
      context: o.context || "brawl",
      round: 1,
      started: false,
      over: false,
      busy: false,
      result: null,
      f: [createFighter(dA, "a", biome, o.startHp), createFighter(dB, "b", biome, null)]
    };
  }

  function hitChance(battle, att, def, move) {
    if (move.key === "brace") return 100;
    const diff = att.eff.agi - def.eff.agi;
    // Heavy Power Strikes are telegraphed: twice the penalty against faster foes.
    const slope = move.key === "power" && diff < 0 ? 0.5 : 0.25;
    let acc = move.acc + diff * slope;
    if (move.sig && move.sig.riverAcc && battle.biome === "river") acc += move.sig.riverAcc;
    acc -= def.dodge;
    if (def.bracing) acc -= RULES.intimidate;
    if (att.rattledUntil >= battle.round) acc -= RULES.rattle;
    return clamp(Math.round(acc), RULES.hitMin, RULES.hitMax);
  }

  function damageFor(battle, att, def, move, roll) {
    const sig = move.sig;
    const notes = [];
    let dmg = att.eff.atk * move.power * roll;
    if (def.stats.armored) {
      if (sig && sig.ignoreArmor) notes.push("armor bypassed");
      else dmg *= 1 - RULES.armor;
    }
    if (sig && sig.vsHeavier && def.d.weightKg > att.d.weightKg) {
      dmg *= sig.vsHeavier;
      notes.push(`bonus vs heavier prey (${formatWeight(def.d.weightKg)})`);
    }
    if (sig && sig.riverBoost && battle.biome === "river") dmg *= sig.riverBoost;
    if (def.bracing) {
      if (sig && sig.pierceBrace) notes.push("brace ignored");
      else dmg *= RULES.braceFactor;
    }
    return { dmg: Math.max(1, Math.round(dmg)), notes };
  }

  /** Expected (roll = 1) damage × hit chance, used by the AI and the move-button previews. */
  function expectedDamage(battle, att, def, move) {
    if (move.key === "brace") return { dmg: 0, hit: 100, ev: 0 };
    const hit = hitChance(battle, att, def, move);
    const dmg = damageFor(battle, att, def, move, 1).dmg;
    return { dmg, hit, ev: (dmg * hit) / 100 };
  }

  function affordable(f, move) {
    return move.cost <= f.stamina;
  }

  /** Simple-but-not-dumb AI for the blue corner: weights moves by stamina, HP, KO chances & biome. */
  function chooseAiMove(battle, rng) {
    const P = battle.f[0];
    const E = battle.f[1];
    const options = E.moves.filter((m) => affordable(E, m));
    const evs = {};
    options.forEach((m) => (evs[m.key] = expectedDamage(battle, E, P, m)));
    const attackEvs = options.filter((m) => m.key !== "brace").map((m) => evs[m.key].ev);
    const avgEv = attackEvs.length ? attackEvs.reduce((s, v) => s + v, 0) / attackEvs.length : 1;
    const hpE = E.hp / E.maxHp;
    const hpP = P.hp / P.maxHp;
    const base = { power: 3, sig: 3.4, flank: 2, brace: 1 };

    const entries = options.map((m) => {
      let w = base[m.key];
      if (m.key !== "brace") {
        w *= 0.5 + evs[m.key].ev / Math.max(1, avgEv) / 2; // prefer what actually lands damage
        if (evs[m.key].dmg >= P.hp) w *= 3; // a hit here would KO: go for it
      }
      if (m.key === "brace") {
        if (E.stamina < 40) w += 3;
        if (hpE < 0.35 && P.stamina >= 35) w += 1.5;
        if (P.stamina < 35) w *= 0.4; // player can't throw a heavy hit this round
      }
      if (m.key === "flank" && E.eff.agi - P.eff.agi >= 10) w += 2;
      if (m.key === "sig" && m.sig.riverBoost && battle.biome === "river") w += 2;
      if (battle.round === RULES.maxRounds) {
        if (hpE < hpP) w *= m.key === "brace" ? 0.1 : 1.5; // behind on points: swing hard
        else if (m.key === "brace") w += 1.5; // ahead: protect the lead
      }
      return { item: m, w: Math.max(0.05, w) };
    });
    return weightedPick(entries, rng);
  }

  function statusList(f, battle) {
    const out = [];
    if (f.bracing) out.push("🛡️ Bracing");
    if (f.dodge > 0) out.push(`💨 Dodge +${f.dodge}%`);
    if (f.stunned) out.push("💫 Stunned");
    if (f.bleed && f.bleed.turns > 0) out.push(`🩸 Bleeding ${f.bleed.turns}`);
    if (f.rattledUntil >= battle.round) out.push("😵 Rattled");
    return out;
  }

  function snapshot(battle) {
    return {
      round: Math.min(battle.round, RULES.maxRounds),
      hp: battle.f.map((f) => f.hp),
      st: battle.f.map((f) => f.stamina),
      status: battle.f.map((f) => statusList(f, battle))
    };
  }

  function finish(battle, winnerIdx, method) {
    battle.over = true;
    battle.result = {
      winner: winnerIdx,
      method,
      round: Math.min(battle.round, RULES.maxRounds),
      pct: battle.f.map((f) => Math.round((f.hp / f.maxHp) * 100))
    };
  }

  /** Builds the commentary line for a landed hit (plain text; rendered via textContent). */
  function hitLine(battle, att, def, move, dmg, notes, extras) {
    const a = att.d;
    const d = def.d;
    let text;
    if (move.key === "power") {
      text = `🦷 ${genus(a)} lands a ${move.strike.name} — ${move.fact} — for ${dmg} damage.`;
    } else if (move.key === "sig") {
      text = `${move.sig.emoji} ${move.sig.name}! ${genus(a)} ${move.sig.line(a, battle.biome)} for ${dmg} damage.`;
    } else {
      text = `⚡ ${genus(a)} flanks at ${a.speedKmh} km/h (brain ${a.brainScore}/10): dodge +${move.dodge}% and a ${dmg}-damage counter-strike.`;
    }
    const tail = notes.concat(extras.map((x) => x.replace("{D}", genus(d))));
    return tail.length ? `${text} ${tail.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join(". ")}.` : text;
  }

  function execute(battle, att, def, move, rng, events) {
    const a = att.d;
    const d = def.d;
    att.stamina = Math.max(0, att.stamina - move.cost);

    if (move.key === "brace") {
      att.stamina = Math.min(RULES.staminaMax, att.stamina + RULES.braceStamina);
      events.push({
        type: "brace", actor: att.side, target: def.side,
        text: `🛡️ ${genus(a)} plants its ${formatWeight(a.weightKg)} frame and bellows: +${RULES.braceStamina} stamina, incoming damage −45%, ${genus(d)} rattled.`,
        snap: snapshot(battle)
      });
      return;
    }

    const chance = hitChance(battle, att, def, move);
    if (rng() * 100 >= chance) {
      const label = move.key === "power" ? move.strike.name : move.key === "sig" ? move.sig.name : "counter-strike";
      const text = move.key === "flank"
        ? `⚡ ${genus(a)} circles at ${a.speedKmh} km/h (dodge +${move.dodge}%) but the counter-strike just misses.`
        : `💨 ${genus(a)}'s ${label} misses (${chance}% shot) — ${genus(d)} (${d.speedKmh} km/h) slips out of reach.`;
      events.push({ type: "miss", actor: att.side, target: def.side, move: move.key, text, snap: snapshot(battle) });
      return;
    }

    const roll = RULES.rollMin + rng() * RULES.rollSpread;
    const res = damageFor(battle, att, def, move, roll);
    def.hp = Math.max(0, def.hp - res.dmg);

    const extras = [];
    const sig = move.sig;
    if (sig && def.hp > 0) {
      if (sig.stun && rng() < sig.stun) {
        def.stunned = true;
        extras.push("💫 {D} is stunned");
      }
      if (sig.bleed) {
        def.bleed = { dmg: Math.max(2, Math.round(att.eff.atk * 0.12)), turns: RULES.bleedTurns };
        extras.push("🩸 bleeding wound");
      }
      if (sig.drain) {
        def.stamina = Math.max(0, def.stamina - sig.drain);
        extras.push(`{D} loses ${sig.drain} stamina`);
      }
      if (sig.rattle) {
        def.rattledUntil = battle.round + 1;
        extras.push(`{D} is rattled (−${RULES.rattle}% accuracy)`);
      }
    }
    if (sig && sig.selfDodge) att.dodge += sig.selfDodge;

    events.push({
      type: "hit", actor: att.side, target: def.side, move: move.key, dmg: res.dmg,
      heavy: move.key !== "flank" && res.dmg >= def.maxHp * 0.15,
      text: hitLine(battle, att, def, move, res.dmg, res.notes, extras),
      snap: snapshot(battle)
    });
  }

  /**
   * Resolves one full round. playerKey = move key, or null when the player is stunned.
   * Mutates the battle and returns an ordered list of events, each carrying a state snapshot
   * so the UI can replay HP/stamina changes step by step.
   */
  function resolveRound(battle, playerKey, rng) {
    const r = rng || Math.random;
    const P = battle.f[0];
    const E = battle.f[1];
    const events = [];
    battle.started = true;
    events.push({ type: "round", text: `— Round ${battle.round} of ${RULES.maxRounds} —`, snap: snapshot(battle) });

    // Declaration: stances (Brace / Flank) apply for the whole round, whoever acts first.
    const pMove = P.stunned || !playerKey ? null : P.moves.find((m) => m.key === playerKey && affordable(P, m)) || null;
    const eMove = E.stunned ? null : chooseAiMove(battle, r);
    const plan = [
      { actor: P, target: E, move: pMove },
      { actor: E, target: P, move: eMove }
    ];
    plan.forEach((p) => {
      if (!p.move) return;
      if (p.move.key === "brace") p.actor.bracing = true;
      if (p.move.key === "flank") p.actor.dodge = p.move.dodge;
    });
    // Faster (effective agility) acts first; ties go to the red corner.
    if (E.eff.agi > P.eff.agi) plan.reverse();

    for (const p of plan) {
      if (battle.over) break;
      if (p.actor.stunned || !p.move) {
        p.actor.stunned = false;
        events.push({
          type: "stunned", actor: p.actor.side, target: p.target.side,
          text: `💫 ${genus(p.actor.d)} is stunned and loses its action!`, snap: snapshot(battle)
        });
        continue;
      }
      execute(battle, p.actor, p.target, p.move, r, events);
      if (p.target.hp <= 0) {
        finish(battle, p.actor === P ? 0 : 1, "ko");
        events.push({ type: "end", text: `💥 KNOCKOUT! ${genus(p.actor.d)} wins in Round ${battle.round}.`, snap: snapshot(battle) });
      }
    }
    if (battle.over) return events;

    // End of round: bleed ticks, stances clear, stamina regenerates.
    for (const f of battle.f) {
      if (f.bleed && f.bleed.turns > 0) {
        f.hp = Math.max(0, f.hp - f.bleed.dmg);
        f.bleed.turns -= 1;
        events.push({ type: "bleed", actor: f.side, target: f.side, dmg: f.bleed.dmg, text: `🩸 ${genus(f.d)} bleeds for ${f.bleed.dmg}.`, snap: snapshot(battle) });
      }
    }
    const downed = battle.f.findIndex((f) => f.hp <= 0);
    if (downed !== -1) {
      const winner = battle.f[0].hp <= 0 && battle.f[1].hp <= 0 ? null : 1 - downed;
      finish(battle, winner, winner == null ? "draw" : "ko");
      events.push({
        type: "end",
        text: winner == null ? "🤝 Both fighters collapse — a double knockout!" : `💥 KNOCKOUT by blood loss! ${genus(battle.f[winner].d)} wins.`,
        snap: snapshot(battle)
      });
      return events;
    }
    battle.f.forEach((f) => {
      f.bracing = false;
      f.dodge = 0;
      f.stamina = Math.min(RULES.staminaMax, f.stamina + RULES.staminaRegen);
    });

    if (battle.round >= RULES.maxRounds) {
      const pA = P.hp / P.maxHp;
      const pB = E.hp / E.maxHp;
      const winner = Math.abs(pA - pB) < 0.005 ? null : pA > pB ? 0 : 1;
      finish(battle, winner, winner == null ? "draw" : "decision");
      const pct = battle.result.pct;
      events.push({
        type: "end",
        text: winner == null
          ? `🔔 Time! Dead even at ${pct[0]}% vs ${pct[1]}% HP — the judges call a draw.`
          : `🔔 Time! ${genus(battle.f[winner].d)} wins on points — ${pct[winner]}% vs ${pct[1 - winner]}% HP remaining.`,
        snap: snapshot(battle)
      });
      return events;
    }
    battle.round += 1;
    events.push({ type: "regen", text: "", snap: snapshot(battle) });
    return events;
  }

  /** Splits the roster into the 3 live weight divisions. */
  function divisionPool(key) {
    return S.dinos.filter(DIVISIONS[key].test);
  }

  /** 5 escalating opponents: sample around the 15/35/55/75/95th percentile of combat score, no repeats. */
  function buildGauntletOpponents(champ, pool, rng) {
    const r = rng || Math.random;
    const others = pool.filter((d) => d.id !== champ.id).sort((x, y) => combatScore(x) - combatScore(y));
    const n = others.length;
    const used = new Set();
    const picks = [];
    [0.15, 0.35, 0.55, 0.75, 0.95].forEach((t) => {
      if (picks.length >= n) return;
      const center = Math.round(t * (n - 1));
      const spread = Math.max(1, Math.round(n * 0.07));
      const window = [];
      for (let i = Math.max(0, center - spread); i <= Math.min(n - 1, center + spread); i++) {
        if (!used.has(i)) window.push(i);
      }
      let idx = window.length ? window[Math.floor(r() * window.length)] : -1;
      if (idx === -1) {
        // Window exhausted (tiny pools): nearest unused index.
        let best = Infinity;
        for (let i = 0; i < n; i++) {
          if (!used.has(i) && Math.abs(i - center) < best) {
            best = Math.abs(i - center);
            idx = i;
          }
        }
      }
      used.add(idx);
      picks.push(others[idx]);
    });
    return picks.sort((x, y) => combatScore(x) - combatScore(y));
  }

  // -------------------------------------------------------------------------
  // 4. Module state
  // -------------------------------------------------------------------------
  const S = {
    ctx: null,
    dinos: [],
    byId: new Map(),
    sorted: [],
    root: null,
    els: {},
    inited: false,
    tabVisible: false,
    pending: null,
    mode: "compare",
    biome: "floodplain",
    a: DEFAULT_A,
    b: DEFAULT_B,
    revealed: new Set(), // matchup keys whose forecast is revealed this session
    predictions: new Map(), // matchup key → { pickId, correct }
    battle: null, // Tactical Brawl battle
    g: { division: "heavy", champId: DEFAULT_A, run: null } // King of the Mesozoic
  };

  function dino(id) {
    return S.byId.get(id) || null;
  }
  function fighterA() {
    return dino(S.a) || S.dinos[0];
  }
  function fighterB() {
    return dino(S.b) || S.dinos[1];
  }
  function matchupKey(a, b) {
    return [a.id, b.id].sort().join("|");
  }
  function gRunActive() {
    return !!(S.g.run && !S.g.run.finished);
  }
  function brawlInProgress() {
    return !!(S.battle && S.battle.started && !S.battle.over);
  }
  function effectiveBiome() {
    return S.mode === "gauntlet" && gRunActive() ? S.g.run.biome : S.biome;
  }
  function biomeLocked() {
    return (S.mode === "brawl" && brawlInProgress()) || (S.mode === "gauntlet" && gRunActive());
  }

  // -------------------------------------------------------------------------
  // 5. Shell rendering (banner, mode tabs, biome bar, matchup controls, panels)
  // -------------------------------------------------------------------------
  function buildShell() {
    const total = S.dinos.length;
    S.root.innerHTML = `
      <div class="arena-shell">
        <div class="arena-banner">
          <div class="arena-banner-copy">
            <h2>⚔️ Dino VS Battle Arena</h2>
            <div class="arena-banner-sub">Pit any two of our ${total} dinosaurs against each other — compare, brawl, or climb the gauntlet.</div>
            <p class="arena-honesty">🔬 Playful biomechanical thought experiment built on real measurements — not a claim about real fights.</p>
          </div>
          <div class="arena-record" data-el="record" aria-live="polite"></div>
        </div>

        <div class="arena-modebar" role="tablist" aria-label="Arena modes" data-el="modebar">
          ${MODES.map((m) => `
            <button type="button" class="arena-mode-tab" role="tab" id="arena-tab-${m.key}" data-mode="${m.key}"
              aria-controls="arena-panel-${m.key}" aria-selected="false" tabindex="-1">${m.label}</button>`).join("")}
        </div>

        <div class="arena-biomebar">
          <div class="arena-biome-row">
            <span class="pill-label" id="arena-biome-label">🗺️ Battlefield</span>
            <div class="arena-biome-chips" role="group" aria-labelledby="arena-biome-label" data-el="biomes">
              ${BIOME_ORDER.map((k) => `
                <button type="button" class="arena-biome-chip" data-biome="${k}" aria-pressed="false" title="${esc(BIOMES[k].rule)}">
                  ${BIOMES[k].emoji} ${esc(BIOMES[k].label)}
                </button>`).join("")}
            </div>
            <span class="arena-lock-note" data-el="biome-lock" hidden>🔒 Locked mid-fight</span>
          </div>
          <p class="arena-eco-note" data-el="eco" aria-live="polite"></p>
        </div>

        <div class="arena-matchup" data-el="matchup">
          <div class="arena-presets" data-el="presets">
            <span class="pill-label">🔥 Classic Showdowns:</span>
            ${PRESETS.filter((p) => dino(p.a) && dino(p.b)).map((p) => `
              <button type="button" class="city-chip arena-preset" data-a="${esc(p.a)}" data-b="${esc(p.b)}">${esc(p.label)}</button>`).join("")}
            <button type="button" class="btn-fun btn-amber arena-random" data-el="random">🎲 Random Matchup</button>
          </div>
          <div class="arena-selectors">
            <div>
              <label for="arena-select-a" class="arena-corner-label arena-corner-a">🔴 RED CORNER (CHALLENGER A)</label>
              <select id="arena-select-a" class="arena-fighter-select" data-el="selA"></select>
            </div>
            <div class="arena-vs-badge" aria-hidden="true">VS</div>
            <div>
              <label for="arena-select-b" class="arena-corner-label arena-corner-b">🔵 BLUE CORNER (CHALLENGER B)</label>
              <select id="arena-select-b" class="arena-fighter-select" data-el="selB"></select>
            </div>
          </div>
        </div>

        <div class="arena-panel" id="arena-panel-compare" role="tabpanel" aria-labelledby="arena-tab-compare" data-el="panel-compare">
          <div class="arena-stage" data-el="stage"></div>
          <div class="arena-stats-grid">
            <div class="arena-stat-bars" data-el="bars"></div>
            <div class="arena-verdict-box" data-el="verdict" aria-live="polite"></div>
          </div>
        </div>

        <div class="arena-panel" id="arena-panel-brawl" role="tabpanel" aria-labelledby="arena-tab-brawl" data-el="panel-brawl" hidden>
          <div class="arena-brawl-intro">
            <p>You fight as the <strong class="arena-txt-red">🔴 red corner</strong>; the AI answers as <strong class="arena-txt-blue">🔵 blue</strong>.
              Pick one move per round (keys <kbd>1</kbd>–<kbd>4</kbd>). Knock them out, or lead on remaining HP % after ${RULES.maxRounds} rounds.</p>
            <div class="arena-btn-row">
              <button type="button" class="btn-fun" data-el="brawl-swap">🔄 Swap Corners</button>
              <button type="button" class="btn-fun" data-el="brawl-reset">↺ Restart Fight</button>
            </div>
          </div>
          <div data-el="brawl-ring"></div>
        </div>

        <div class="arena-panel" id="arena-panel-gauntlet" role="tabpanel" aria-labelledby="arena-tab-gauntlet" data-el="panel-gauntlet" hidden>
          <div data-el="g-setup"></div>
          <div data-el="g-run" hidden></div>
        </div>
      </div>
    `;
    S.root.querySelectorAll("[data-el]").forEach((el) => {
      S.els[el.getAttribute("data-el")] = el;
    });

    const optsHtml = S.sorted
      .map((d) => `<option value="${esc(d.id)}">${esc(d.name)} (bite ${fmtN(d.biteForceN)} N · ${formatWeight(d.weightKg)})</option>`)
      .join("");
    S.els.selA.innerHTML = optsHtml;
    S.els.selB.innerHTML = optsHtml;
    bindShell();
  }

  function bindShell() {
    const E = S.els;
    E.modebar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-mode]");
      if (btn) setMode(btn.getAttribute("data-mode"), { sound: true });
    });
    E.modebar.addEventListener("keydown", (e) => {
      const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
      if (!keys.includes(e.key)) return;
      e.preventDefault();
      const idx = MODES.findIndex((m) => m.key === S.mode);
      let next = idx;
      if (e.key === "ArrowLeft") next = (idx + MODES.length - 1) % MODES.length;
      if (e.key === "ArrowRight") next = (idx + 1) % MODES.length;
      if (e.key === "Home") next = 0;
      if (e.key === "End") next = MODES.length - 1;
      setMode(MODES[next].key, { sound: true });
      S.root.querySelector(`#arena-tab-${MODES[next].key}`).focus();
    });

    E.biomes.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-biome]");
      if (!btn || btn.disabled) return;
      const key = btn.getAttribute("data-biome");
      if (key === S.biome && !(S.mode === "gauntlet" && gRunActive())) return;
      S.biome = key;
      sound("click");
      onMatchupChanged(false);
    });

    E.presets.addEventListener("click", (e) => {
      const btn = e.target.closest(".arena-preset");
      if (!btn) return;
      S.a = btn.getAttribute("data-a");
      S.b = btn.getAttribute("data-b");
      sound("click");
      onMatchupChanged(true);
    });
    E.random.addEventListener("click", () => {
      const n = S.dinos.length;
      const i = Math.floor(Math.random() * n);
      let j = Math.floor(Math.random() * n);
      if (j === i) j = (i + 1) % n;
      S.a = S.dinos[i].id;
      S.b = S.dinos[j].id;
      sound("victory");
      onMatchupChanged(true);
    });
    E.selA.addEventListener("change", () => {
      S.a = E.selA.value;
      sound("click");
      onMatchupChanged(true);
    });
    E.selB.addEventListener("change", () => {
      S.b = E.selB.value;
      sound("click");
      onMatchupChanged(true);
    });

    E["brawl-swap"].addEventListener("click", () => {
      const t = S.a;
      S.a = S.b;
      S.b = t;
      sound("click");
      onMatchupChanged(true);
    });
    E["brawl-reset"].addEventListener("click", () => {
      sound("click");
      resetBrawl();
      renderBrawl();
      refreshChrome();
    });
  }

  /** Called after any fighter / biome change. fromUser → may sync ?vs= (only if already present). */
  function onMatchupChanged(fromUser) {
    resetBrawl();
    if (S.mode === "gauntlet" && !gRunActive()) renderGauntlet();
    renderActive();
    refreshChrome();
    if (fromUser) syncVsParam();
  }

  function syncVsParam() {
    if (!S.ctx || typeof S.ctx.updateUrlParam !== "function") return;
    let hasVs = false;
    try {
      hasVs = new URLSearchParams(global.location.search).has("vs");
    } catch (e) {
      hasVs = false;
    }
    if (hasVs) S.ctx.updateUrlParam("vs", `${S.a},${S.b}`);
  }

  function setMode(mode, opts) {
    if (!MODES.some((m) => m.key === mode)) return;
    const o = opts || {};
    if (o.sound && mode !== S.mode) sound("click");
    S.mode = mode;
    MODES.forEach((m) => {
      const tab = S.root.querySelector(`#arena-tab-${m.key}`);
      const on = m.key === mode;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
      tab.classList.toggle("active", on);
      S.els[`panel-${m.key}`].hidden = !on;
    });
    S.els.matchup.hidden = mode === "gauntlet";
    renderActive();
    refreshChrome();
  }

  function renderActive() {
    if (S.mode === "compare") renderCompare();
    else if (S.mode === "brawl") renderBrawl();
    else renderGauntlet();
  }

  /** Biome chips, lock states, selects, eco note and the banner record — cheap, safe to call often. */
  function refreshChrome() {
    const E = S.els;
    const biome = effectiveBiome();
    const locked = biomeLocked();
    E.biomes.querySelectorAll("[data-biome]").forEach((btn) => {
      const on = btn.getAttribute("data-biome") === biome;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle("active", on);
      btn.disabled = locked;
    });
    E["biome-lock"].hidden = !locked;

    const matchLocked = S.mode === "brawl" && brawlInProgress();
    E.selA.value = S.a;
    E.selB.value = S.b;
    [E.selA, E.selB, E.random, E["brawl-swap"]].forEach((el) => (el.disabled = matchLocked));
    E.presets.querySelectorAll(".arena-preset").forEach((b) => (b.disabled = matchLocked));

    E.eco.innerHTML = ecoNoteHtml();
    renderRecord();
  }

  function renderRecord() {
    const wins = progress("getStat", "arenaBrawlWins");
    const best = progress("getStat", "gauntletBest");
    if (wins === undefined) {
      S.els.record.hidden = true;
      return;
    }
    S.els.record.hidden = false;
    S.els.record.innerHTML = `
      <span class="arena-record-chip">🏅 Brawl wins <b>${fmtN(wins || 0)}</b></span>
      <span class="arena-record-chip">👑 Gauntlet best <b>${best || 0}/5</b></span>`;
  }

  /** One-line paleoecology note naming who the current biome favours and why. */
  function ecoNoteHtml() {
    const biome = effectiveBiome();
    const meta = BIOMES[biome];
    let fighters;
    if (S.mode === "gauntlet") {
      const run = S.g.run;
      const champ = dino(S.g.champId);
      fighters = gRunActive() && run.opponents[run.index] ? [run.champ, run.opponents[run.index]] : champ ? [champ] : [];
    } else {
      fighters = [fighterA(), fighterB()];
    }
    if (biome === "floodplain") {
      return `<strong>${meta.emoji} Paleoecology note:</strong> Open Floodplain is the neutral baseline — firm ground and open sightlines give no terrain edge, so raw measurements decide.`;
    }
    const parts = [];
    fighters.forEach((d) => {
      biomeModifier(d, biome).effects.forEach((e) => {
        parts.push(`<strong>${esc(genus(d))} ${e.pct > 0 ? "+" : "−"}${Math.abs(e.pct)}%</strong> (${esc(e.text)})`);
      });
    });
    if (!parts.length) {
      const subject = fighters.length === 1 ? `${esc(genus(fighters[0]))} gets` : "neither fighter gets";
      return `<strong>${meta.emoji} Paleoecology note:</strong> ${subject} a ${esc(meta.label)} edge here (${esc(meta.rule)}), so the terrain is neutral for this matchup.`;
    }
    return `<strong>${meta.emoji} Paleoecology note:</strong> ${parts.join("; ")}.`;
  }

  // -------------------------------------------------------------------------
  // 6. Mode A — Quick Compare
  // -------------------------------------------------------------------------
  function renderCompare() {
    const a = fighterA();
    const b = fighterB();
    const E = S.els;

    // True-scale stage: portrait width proportional to body length (min 28% so tiny species stay visible).
    const maxLen = Math.max(a.lengthM, b.lengthM);
    const widthPct = (d) => clamp(Math.round((d.lengthM / maxLen) * 100), 28, 100);
    const visual = (d, side) => `
      <div class="arena-fighter-visual">
        <div class="arena-portrait-frame arena-frame-${side}" style="width:${widthPct(d)}%;">
          ${artImg(d, { eager: true, flip: side === "b" })}
        </div>
        <span class="weapon-chip arena-chip-${side}">${side === "a" ? "🔴" : "🔵"} ${esc(d.name)} (${d.lengthM} m · ${formatWeight(d.weightKg)})</span>
      </div>`;
    E.stage.innerHTML = `${visual(a, "a")}${visual(b, "b")}<span class="arena-scale-note">📏 Portraits scaled by body length</span>`;

    const rows = [
      { label: "🦷 Bite Force", va: a.biteForceN, vb: b.biteForceN, fmt: (v) => `${fmtN(v)} N` },
      { label: "⚖️ Body Mass", va: a.weightKg, vb: b.weightKg, fmt: formatWeight },
      { label: "📏 Length", va: a.lengthM, vb: b.lengthM, fmt: (v) => `${v} m` },
      { label: "⚡ Top Speed", va: a.speedKmh, vb: b.speedKmh, fmt: (v) => `${v} km/h` },
      { label: "🧠 Dino IQ", va: a.brainScore, vb: b.brainScore, fmt: (v) => `${v}/10` },
      { label: "💀 Danger Rating", va: a.dangerScore, vb: b.dangerScore, fmt: (v) => `${v}/100` }
    ];
    E.bars.innerHTML = rows
      .map((r) => {
        const mx = Math.max(r.va, r.vb, 1);
        const pA = Math.max(6, Math.round((r.va / mx) * 100));
        const pB = Math.max(6, Math.round((r.vb / mx) * 100));
        return `
          <div class="cmp-row">
            <div class="cmp-labels">
              <span class="arena-txt-red">${r.fmt(r.va)}</span>
              <span>${r.label}</span>
              <span class="arena-txt-blue">${r.fmt(r.vb)}</span>
            </div>
            <div class="cmp-dual-track" aria-hidden="true">
              <div class="cmp-half left"><div class="cmp-bar-a" style="width:${pA}%"></div></div>
              <div class="cmp-half"><div class="cmp-bar-b" style="width:${pB}%"></div></div>
            </div>
          </div>`;
      })
      .join("");

    renderVerdict(a, b);
  }

  function reasonHtml(winner, loser) {
    if (winner.weightKg > loser.weightKg * 2.5) {
      return `<strong>Weight-class knockout:</strong> At ${formatWeight(winner.weightKg)}, ${esc(winner.name)} outweighs ${esc(loser.name)} (${formatWeight(loser.weightKg)}) by ${(winner.weightKg / loser.weightKg).toFixed(1)}×!`;
    }
    if (winner.biteForceN > loser.biteForceN * 1.8) {
      return `<strong>Jaw dominance:</strong> ${esc(winner.name)}'s ${fmtN(winner.biteForceN)} N bite overwhelms ${esc(loser.name)} (${fmtN(loser.biteForceN)} N) in a close-quarters clash.`;
    }
    if (ARMORED.has(winner.silhouette)) {
      return `<strong>Heavy armor &amp; defensive weaponry:</strong> ${esc(winner.name)}'s ${esc(String(winner.weapons[0]).toLowerCase())} makes closing in dangerously punishing for ${esc(loser.name)}.`;
    }
    return `<strong>Edge in reach &amp; agility:</strong> ${esc(winner.name)} combines ${winner.lengthM} m reach with ${winner.speedKmh} km/h mobility and ${esc(String(winner.weapons[0]).toLowerCase())}.`;
  }

  function realLifeHtml(a, b) {
    const sameEra = Math.max(a.maEnd, b.maEnd) <= Math.min(a.maStart, b.maStart);
    const sameContinent = a.continent === b.continent;
    if (sameEra && sameContinent) {
      const mid = Math.round((Math.max(a.maEnd, b.maEnd) + Math.min(a.maStart, b.maStart)) / 2);
      return `✅ <strong>Real-life neighbors!</strong> Both lived in ${esc(a.continent)} around ${mid} Ma — this encounter could genuinely have happened.`;
    }
    const gap = sameContinent ? "millions of years" : `${esc(a.continent)} vs ${esc(b.continent)}${sameEra ? "" : " and deep time"}`;
    return `🕰️ <strong>Time-Machine Fantasy Brawl!</strong> In reality they were separated by ${gap}.`;
  }

  function renderVerdict(a, b) {
    const box = S.els.verdict;
    const key = matchupKey(a, b);
    const mirror = a.id === b.id;
    const fc = forecast(a, b, S.biome);
    const revealed = mirror || S.revealed.has(key);

    if (!revealed) {
      box.innerHTML = `
        <div class="arena-kicker">🎯 Predict the Winner</div>
        <div class="arena-verdict-title">Who does the forecast favor on the ${BIOMES[S.biome].emoji} ${esc(BIOMES[S.biome].label)}?</div>
        <p class="arena-verdict-text">Study the bars, then make your call before the reveal. A correct first call earns +5 XP.</p>
        <div class="choice-grid arena-predict-grid">
          <button type="button" class="choice-btn arena-predict-a" data-pick="${esc(a.id)}">🔴 ${esc(a.name)}</button>
          <button type="button" class="choice-btn arena-predict-b" data-pick="${esc(b.id)}">🔵 ${esc(b.name)}</button>
        </div>
        <div class="arena-btn-row">
          <button type="button" class="btn-fun" data-act="skip">👀 Skip &amp; Reveal</button>
          <button type="button" class="btn-fun btn-crimson" data-act="fight">⚔️ Fight This Matchup!</button>
        </div>`;
      box.querySelectorAll("[data-pick]").forEach((btn) =>
        btn.addEventListener("click", () => handlePrediction(a, b, btn.getAttribute("data-pick")))
      );
      box.querySelector('[data-act="skip"]').addEventListener("click", () => {
        S.revealed.add(key);
        sound("click");
        renderVerdict(a, b);
      });
      box.querySelector('[data-act="fight"]').addEventListener("click", fightThisMatchup);
      return;
    }

    const pred = S.predictions.get(key);
    const predHtml = pred
      ? `<div class="arena-predict-result ${pred.correct ? "is-correct" : "is-wrong"}">${
          pred.correct
            ? `✅ You called it: ${esc(dino(pred.pickId).name)}!${pred.xp ? " +5 XP" : ""}`
            : `❌ You picked ${esc(dino(pred.pickId).name)} — the numbers favored ${esc(dino(pred.winnerId).name)}.`
        }</div>`
      : "";
    const fmtMult = (m) => (m.mult === 1 ? "" : ` × ${m.mult.toFixed(2)} biome`);

    box.innerHTML = `
      <div class="arena-kicker">🏆 Biomechanical Matchup Forecast · ${BIOMES[S.biome].emoji} ${esc(BIOMES[S.biome].label)}</div>
      <div class="arena-verdict-title">${mirror ? "🪞 Mirror match — a perfect 50/50!" : `${fc.diff < 4 ? "🤝 TOO CLOSE TO CALL! Edge to " : "🏆 Favored Winner: "}${esc(fc.winner.name)}`}</div>
      <div class="arena-odds">
        <span class="arena-txt-red">🔴 ${esc(genus(a))}: ${fc.oddsA}%</span>
        <span aria-hidden="true">·</span>
        <span class="arena-txt-blue">🔵 ${esc(genus(b))}: ${fc.oddsB}%</span>
      </div>
      <div class="arena-odds-track" aria-hidden="true"><div class="arena-odds-a" style="width:${fc.oddsA}%"></div></div>
      ${predHtml}
      ${mirror ? "" : `<p class="arena-verdict-text">${reasonHtml(fc.winner, fc.loser)}</p>`}
      <div class="arena-note-box">${realLifeHtml(a, b)}</div>
      <details class="arena-formula arena-formula-compact">
        <summary>🧮 How the forecast is computed</summary>
        <p>Combat score = 18·log₁₀(mass kg + 1) + 14·log₁₀(bite N + 1) + 0.32·speed km/h + 14 if armored + 12 carnivore / 7 piscivore, then × the biome multiplier. Odds = each score ÷ the sum.</p>
        <p class="arena-mono">🔴 ${esc(genus(a))}: ${combatScore(a).toFixed(1)}${fmtMult(fc.modA)} = ${fc.scoreA.toFixed(1)} · 🔵 ${esc(genus(b))}: ${combatScore(b).toFixed(1)}${fmtMult(fc.modB)} = ${fc.scoreB.toFixed(1)}</p>
      </details>
      <div class="arena-btn-row">
        <button type="button" class="btn-fun btn-crimson" data-act="fight">⚔️ Fight This Matchup!</button>
        <button type="button" class="btn-fun" data-act="open-a">📖 Inspect ${esc(genus(a))}</button>
        <button type="button" class="btn-fun" data-act="open-b">📖 Inspect ${esc(genus(b))}</button>
        <button type="button" class="btn-fun btn-amber" data-act="share">🔗 Copy Battle Link</button>
      </div>`;
    box.querySelector('[data-act="fight"]').addEventListener("click", fightThisMatchup);
    box.querySelector('[data-act="open-a"]').addEventListener("click", () => openDossier(a));
    box.querySelector('[data-act="open-b"]').addEventListener("click", () => openDossier(b));
    box.querySelector('[data-act="share"]').addEventListener("click", (e) => copyBattleLink(a, b, e.currentTarget));
  }

  function handlePrediction(a, b, pickId) {
    const key = matchupKey(a, b);
    if (S.revealed.has(key)) return;
    const fc = forecast(a, b, S.biome);
    const correct = pickId === fc.winner.id;
    S.revealed.add(key);
    S.predictions.set(key, { pickId, winnerId: fc.winner.id, correct, xp: correct });
    if (correct) {
      sound("victory");
      progress("addXP", 5, "Predicted the winner");
    } else {
      sound("wrong");
    }
    renderVerdict(a, b);
  }

  function fightThisMatchup() {
    sound("click");
    resetBrawl();
    setMode("brawl");
    const first = S.els["brawl-ring"].querySelector(".arena-move-btn:not([disabled])");
    if (first) first.focus();
  }

  function openDossier(d) {
    if (S.ctx && typeof S.ctx.openDossier === "function") S.ctx.openDossier(d);
  }

  function copyBattleLink(a, b, btn) {
    const url = `${global.location.origin}${global.location.pathname}?vs=${encodeURIComponent(a.id)},${encodeURIComponent(b.id)}`;
    if (global.DinoProgress && typeof global.DinoProgress.copyText === "function") {
      global.DinoProgress.copyText(url, btn);
    } else if (global.navigator.clipboard) {
      global.navigator.clipboard.writeText(url).catch(() => global.prompt("Copy this battle link:", url));
    } else {
      global.prompt("Copy this battle link:", url);
    }
  }

  // -------------------------------------------------------------------------
  // 7. Battle ring UI (shared by Tactical Brawl and the Gauntlet)
  // -------------------------------------------------------------------------
  /** Stops any pending playback of a battle that is being replaced. */
  function retireBattle(battle) {
    if (!battle) return;
    battle.retired = true;
    clearTimeout(battle.timer);
  }

  function meterHtml(kind, label, value, max) {
    const pct = clamp(Math.round((value / max) * 100), 0, 100);
    return `
      <div class="arena-meter arena-meter-${kind}">
        <div class="arena-meter-label"><span>${label}</span><span class="arena-mono" data-meter-num="${kind}">${value} / ${max}</span></div>
        <div class="arena-meter-track" role="progressbar" aria-label="${kind === "hp" ? "Health" : "Stamina"}"
          aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${value}" data-meter-track="${kind}">
          <div class="arena-meter-fill" data-meter-fill="${kind}" style="width:${pct}%"></div>
        </div>
      </div>`;
  }

  function fighterCardHtml(f, tag) {
    const d = f.d;
    const side = f.side;
    const biomeTxt = f.mod.mult === 1 ? "" : ` · <span class="${f.mod.mult > 1 ? "arena-txt-good" : "arena-txt-bad"}">${f.mod.mult > 1 ? "+" : "−"}${Math.abs(Math.round((f.mod.mult - 1) * 100))}% terrain</span>`;
    return `
      <div class="arena-fcard arena-fcard-${side}" data-fcard="${side}">
        <div class="arena-fcard-top">
          <span class="arena-corner-tag arena-corner-tag-${side}">${side === "a" ? "🔴" : "🔵"} ${esc(tag)}</span>
          <span class="arena-fcard-name">${esc(d.name)}</span>
        </div>
        <div class="arena-portrait-frame arena-ring-portrait arena-frame-${side}" data-portrait="${side}">
          ${artImg(d, { eager: true, flip: side === "b" })}
          <div class="arena-float-layer" aria-hidden="true"></div>
        </div>
        ${meterHtml("hp", "❤️ HP", f.hp, f.maxHp)}
        ${meterHtml("st", "⚡ Stamina", f.stamina, RULES.staminaMax)}
        <div class="arena-fcard-stats arena-mono">ATK ${f.eff.atk} · AGI ${f.eff.agi}${f.stats.armored ? " · 🛡 Armor 22%" : ""}${biomeTxt}</div>
        <div class="arena-status-row" data-status="${side}"></div>
      </div>`;
  }

  function formulaPanelHtml(battle) {
    const row = (f) => {
      const d = f.d;
      return `
        <tr>
          <th scope="row">${f.side === "a" ? "🔴" : "🔵"} ${esc(genus(d))}</th>
          <td>${fmtN(d.weightKg)} kg</td><td>${fmtN(d.biteForceN)} N</td><td>${d.speedKmh} km/h</td><td>${d.brainScore}/10</td>
          <td>${f.stats.hp}</td><td>${f.stats.atk}${f.stats.dietBonus || f.stats.weaponBonus ? `<small> (+${f.stats.dietBonus + f.stats.weaponBonus})</small>` : ""}</td>
          <td>${f.stats.agi}</td><td>× ${f.mod.mult.toFixed(2)}</td><td>${f.eff.atk} / ${f.eff.agi}</td>
        </tr>`;
    };
    return `
      <details class="arena-formula">
        <summary>🧮 How these stats are derived</summary>
        <ul class="arena-formula-list">
          <li><b>Max HP</b> = round(90 + log₁₀(weightKg + 10) × 58 + 35 if armored (ankylosaur · ceratopsian · stegosaur))</li>
          <li><b>Attack</b> = round(log₁₀(biteForceN + 10) × 10 + log₁₀(weightKg + 10) × 6 + diet bonus (carnivore 8 · piscivore 5 · omnivore 3 · herbivore 0) + 6 weapon bonus for clubs, thagomizers, horns, sickle/scythe claws &amp; bone domes)</li>
          <li><b>Agility</b> (speed / evasion) = round(speedKmh + brainScore × 4)</li>
          <li><b>Biome</b> multiplies Attack and Agility (${esc(BIOMES[battle.biome].label)}: ${esc(BIOMES[battle.biome].rule)})</li>
          <li><b>Stamina</b> = ${RULES.staminaMax} max, +${RULES.staminaRegen} each round. Costs: Power Strike 35 · Signature 40 · Flank 15 · Brace restores +${RULES.braceStamina}</li>
          <li><b>Damage</b> = Attack × move power × roll 0.90–1.10 × 0.78 vs armor × 0.55 vs Brace (Power 1.0 · Signature per move · Flank 0.25 + Agility ÷ 240)</li>
          <li><b>Hit %</b> = move accuracy + (your Agility − foe Agility) × 0.25 (Power Strike × 0.5 when the foe is faster) − foe dodge − ${RULES.intimidate} vs a bracing foe − ${RULES.rattle} while rattled, clamped ${RULES.hitMin}–${RULES.hitMax}%</li>
          <li><b>Turn order</b>: higher effective Agility acts first. ${RULES.maxRounds} rounds, then a decision on remaining HP %.</li>
        </ul>
        <div class="arena-table-wrap">
          <table class="arena-formula-table">
            <thead><tr><th scope="col">Fighter</th><th scope="col">Mass</th><th scope="col">Bite</th><th scope="col">Speed</th><th scope="col">Brain</th><th scope="col">HP</th><th scope="col">ATK</th><th scope="col">AGI</th><th scope="col">Biome</th><th scope="col">Eff. ATK/AGI</th></tr></thead>
            <tbody>${row(battle.f[0])}${row(battle.f[1])}</tbody>
          </table>
        </div>
      </details>`;
  }

  /** Renders a fresh ring for `battle` into `container`. hooks.onEnd(battle, view) fires once at the end. */
  function mountRing(container, battle, hooks) {
    const [P, E] = battle.f;
    const tags = hooks.tags || ["YOU", "AI"];
    container.innerHTML = `
      <div class="arena-ring">
        <div class="arena-ring-head">
          <span class="arena-round-label">Round <b data-round>1</b> / ${RULES.maxRounds}</span>
          <span class="arena-round-pips" aria-hidden="true">${Array.from({ length: RULES.maxRounds }, (_, i) => `<i data-pip="${i + 1}"></i>`).join("")}</span>
          <span class="arena-ring-biome">${BIOMES[battle.biome].emoji} ${esc(BIOMES[battle.biome].label)}</span>
        </div>
        <div class="arena-ring-grid">
          ${fighterCardHtml(P, tags[0])}
          <div class="arena-vs-badge arena-ring-vs" aria-hidden="true">VS</div>
          ${fighterCardHtml(E, tags[1])}
        </div>
        <div class="arena-moves" role="group" aria-label="Your moves (keys 1 to 4)" data-moves></div>
        <p class="arena-turn-hint" data-hint></p>
        <div class="arena-result" data-result aria-live="polite" hidden></div>
        <div class="arena-log-wrap">
          <div class="arena-log-title">📜 Play-by-play</div>
          <ol class="arena-log" data-log aria-live="polite" aria-relevant="additions"></ol>
        </div>
        ${formulaPanelHtml(battle)}
      </div>`;
    const q = (sel) => container.querySelector(sel);
    const view = {
      root: container.firstElementChild,
      moves: q("[data-moves]"),
      hint: q("[data-hint]"),
      result: q("[data-result]"),
      log: q("[data-log]"),
      round: q("[data-round]")
    };
    battle.view = view;
    battle.hooks = hooks;

    view.moves.innerHTML = P.moves
      .map((m) => `
        <button type="button" class="arena-move-btn arena-move-${m.key}" data-move="${m.key}" aria-keyshortcuts="${m.slot}">
          <span class="arena-move-key" aria-hidden="true">${m.slot}</span>
          <span class="arena-move-name">${m.emoji} ${esc(m.label)}</span>
          <span class="arena-move-sub">${esc(m.sub)}</span>
          <span class="arena-move-meta arena-mono" data-move-meta></span>
        </button>`)
      .join("");
    view.moves.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-move]");
      if (btn && !btn.disabled) playerMove(battle, btn.getAttribute("data-move"));
    });

    logLine(battle, "intro", `🔔 ${E.d.name} (${formatWeight(E.d.weightKg)}, ${fmtN(E.d.biteForceN)} N bite, ${E.d.speedKmh} km/h) vs ${P.d.name} (${formatWeight(P.d.weightKg)}, ${fmtN(P.d.biteForceN)} N bite, ${P.d.speedKmh} km/h). ${P.eff.agi >= E.eff.agi ? genus(P.d) : genus(E.d)} is quicker and will strike first.`);
    applySnapshot(battle, snapshot(battle));
    updateMoveButtons(battle);
  }

  function logLine(battle, type, text, side) {
    if (!text) return;
    const li = document.createElement("li");
    li.className = `arena-log-${type}${side ? ` arena-log-${side}` : ""}`;
    li.textContent = text;
    battle.view.log.insertBefore(li, battle.view.log.firstChild);
    while (battle.view.log.children.length > 60) battle.view.log.removeChild(battle.view.log.lastChild);
  }

  function applySnapshot(battle, snap) {
    const root = battle.view.root;
    battle.f.forEach((f, i) => {
      const card = root.querySelector(`[data-fcard="${f.side}"]`);
      [["hp", snap.hp[i], f.maxHp], ["st", snap.st[i], RULES.staminaMax]].forEach(([kind, val, max]) => {
        const pct = clamp(Math.round((val / max) * 100), 0, 100);
        const fill = card.querySelector(`[data-meter-fill="${kind}"]`);
        fill.style.width = `${pct}%`;
        if (kind === "hp") fill.classList.toggle("is-low", pct <= 30);
        card.querySelector(`[data-meter-num="${kind}"]`).textContent = `${val} / ${max}`;
        card.querySelector(`[data-meter-track="${kind}"]`).setAttribute("aria-valuenow", String(val));
      });
      card.querySelector(`[data-status="${f.side}"]`).innerHTML = snap.status[i]
        .map((s) => `<span class="arena-status-chip">${esc(s)}</span>`)
        .join("");
    });
    battle.view.round.textContent = String(snap.round);
    root.querySelectorAll("[data-pip]").forEach((pip) => {
      const n = Number(pip.getAttribute("data-pip"));
      pip.classList.toggle("done", n < snap.round || (battle.over && n <= snap.round));
      pip.classList.toggle("current", n === snap.round && !battle.over);
    });
  }

  function updateMoveButtons(battle) {
    const [P, E] = battle.f;
    const view = battle.view;
    view.moves.querySelectorAll("[data-move]").forEach((btn) => {
      const m = P.moves.find((x) => x.key === btn.getAttribute("data-move"));
      const can = affordable(P, m);
      btn.disabled = battle.busy || battle.over || !can;
      const meta = btn.querySelector("[data-move-meta]");
      if (m.key === "brace") {
        meta.textContent = `⚡ +${RULES.braceStamina} · 100% safe`;
      } else {
        const ex = expectedDamage(battle, P, E, m);
        meta.textContent = `⚡ ${m.cost} · ≈${ex.dmg} dmg · ${ex.hit}% hit`;
      }
      btn.title = can ? "" : `Needs ${m.cost} stamina (you have ${P.stamina})`;
    });
    if (battle.over) view.hint.textContent = "";
    else if (battle.busy) view.hint.textContent = "⏳ Resolving the exchange…";
    else view.hint.textContent = `Your move — ⚡ ${P.stamina} stamina. Disabled moves cost more than you have; 🛡️ Brace refills.`;
  }

  function floatText(battle, side, text, tone) {
    const layer = battle.view.root.querySelector(`[data-portrait="${side}"] .arena-float-layer`);
    if (!layer) return;
    const span = document.createElement("span");
    span.className = `arena-float arena-float-${tone}`;
    span.textContent = text;
    layer.appendChild(span);
    setTimeout(() => span.remove(), reducedMotion() ? 900 : 1100);
  }

  function pulse(battle, side, cls) {
    const el = battle.view.root.querySelector(`[data-portrait="${side}"]`);
    if (!el) return;
    el.classList.remove(cls);
    // Force reflow so the animation restarts on consecutive hits.
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 480);
  }

  function animateEvent(battle, ev) {
    const motion = !reducedMotion();
    if (ev.type === "hit") {
      if (motion) pulse(battle, ev.actor, `arena-anim-lunge-${ev.actor}`);
      pulse(battle, ev.target, motion ? "arena-anim-hit" : "arena-flash-hit");
      floatText(battle, ev.target, `−${ev.dmg}`, ev.heavy ? "heavy" : "dmg");
      sound("hit", !!ev.heavy);
    } else if (ev.type === "miss") {
      if (motion) pulse(battle, ev.actor, `arena-anim-lunge-${ev.actor}`);
      floatText(battle, ev.target, "MISS", "miss");
      sound("click");
    } else if (ev.type === "brace") {
      floatText(battle, ev.actor, `+${RULES.braceStamina} ⚡`, "buff");
      sound("click");
    } else if (ev.type === "bleed") {
      floatText(battle, ev.target, `−${ev.dmg} 🩸`, "dmg");
      sound("hit", false);
    } else if (ev.type === "stunned") {
      floatText(battle, ev.actor, "💫", "miss");
    }
  }

  function playerMove(battle, key) {
    if (battle.busy || battle.over || battle.retired) return;
    const m = battle.f[0].moves.find((x) => x.key === key);
    if (!m || !affordable(battle.f[0], m)) return;
    runRound(battle, key);
  }

  function runRound(battle, key) {
    const wasStarted = battle.started;
    battle.busy = true;
    const events = resolveRound(battle, key, Math.random);
    if (!wasStarted) refreshChrome(); // locks biome / fighter pickers mid-fight
    updateMoveButtons(battle);
    playEvents(battle, events);
  }

  function playEvents(battle, events) {
    const fast = reducedMotion();
    let i = 0;
    const step = () => {
      if (battle.retired) return;
      if (i >= events.length) {
        afterPlayback(battle);
        return;
      }
      const ev = events[i++];
      const sideCls = ev.actor || "";
      if (ev.type !== "regen") logLine(battle, ev.type, ev.text, sideCls);
      applySnapshot(battle, ev.snap);
      animateEvent(battle, ev);
      const quick = ev.type === "round" || ev.type === "regen";
      battle.timer = setTimeout(step, quick ? (fast ? 60 : 240) : fast ? 320 : 760);
    };
    step();
  }

  function afterPlayback(battle) {
    battle.busy = false;
    updateMoveButtons(battle);
    if (battle.over) {
      if (!battle.ended) {
        battle.ended = true;
        battle.hooks.onEnd(battle);
      }
      refreshChrome();
      return;
    }
    if (battle.f[0].stunned) {
      battle.busy = true;
      battle.view.hint.textContent = "💫 You're stunned — this round's action is lost…";
      battle.timer = setTimeout(() => {
        if (!battle.retired) runRound(battle, null);
      }, reducedMotion() ? 500 : 1100);
    }
  }

  function tacticalTip(battle) {
    const [P, E] = battle.f;
    if (E.eff.agi > P.eff.agi + 8) {
      return `Tip: ${genus(E.d)}'s agility (${E.eff.agi} vs your ${P.eff.agi}) made Power Strikes miss more — lean on your Signature Move and Brace.`;
    }
    if (E.stats.armored && !(P.moves[1].sig.ignoreArmor)) {
      return `Tip: ${genus(E.d)}'s armor soaks 22% of every hit — bank stamina with Brace so you can chain heavy moves.`;
    }
    return "Tip: Brace when stamina dips below 40 — it refills +35 and blunts their biggest hit in the same round.";
  }

  // -------------------------------------------------------------------------
  // 8. Mode B — Tactical Brawl
  // -------------------------------------------------------------------------
  function resetBrawl() {
    retireBattle(S.battle);
    S.battle = null;
  }

  function renderBrawl() {
    if (S.battle && S.battle.view && S.els["brawl-ring"].contains(S.battle.view.root)) return;
    const battle = createBattle(fighterA(), fighterB(), S.biome, { context: "brawl" });
    S.battle = battle;
    mountRing(S.els["brawl-ring"], battle, { tags: ["YOU", "AI"], onEnd: onBrawlEnd });
  }

  function onBrawlEnd(battle) {
    const res = battle.result;
    const [P, E] = battle.f;
    const won = res.winner === 0;
    const lost = res.winner === 1;
    let rewards = "";
    if (won) {
      const newA = progress("discoverDino", P.d, { silent: true });
      const newB = progress("discoverDino", E.d, { silent: true });
      progress("bumpStat", "arenaBrawlWins");
      progress("addXP", 25, "Brawl victory");
      const logged = [newA && P.d.name, newB && E.d.name].filter(Boolean);
      rewards = `<p class="arena-result-sub">+25 XP · Brawl win recorded${logged.length ? ` · 📒 New in your Field Dex: ${logged.map(esc).join(", ")}` : ""}</p>`;
      sound(res.method === "ko" ? "ko" : "victory");
    } else {
      sound(lost ? "wrong" : "click");
    }
    const winnerName = res.winner == null ? "" : esc(battle.f[res.winner].d.name);
    const headline = won
      ? res.method === "ko" ? `🏆 VICTORY — KO in Round ${res.round}!` : `🏆 VICTORY on points — ${res.pct[0]}% vs ${res.pct[1]}% HP`
      : lost
        ? res.method === "ko" ? `💀 DEFEAT — ${winnerName} knocks you out in Round ${res.round}` : `💀 DEFEAT on points — ${res.pct[0]}% vs ${res.pct[1]}% HP`
        : `🤝 DRAW — ${res.pct[0]}% vs ${res.pct[1]}% HP`;
    const view = battle.view;
    view.result.hidden = false;
    view.result.className = `arena-result ${won ? "is-win" : lost ? "is-loss" : "is-draw"}`;
    view.result.innerHTML = `
      <div class="arena-result-title">${headline}</div>
      ${rewards}
      ${won ? "" : `<p class="arena-result-sub">${esc(tacticalTip(battle))}</p>`}
      <div class="arena-btn-row">
        <button type="button" class="btn-fun btn-crimson" data-act="rematch">🔁 Rematch</button>
        <button type="button" class="btn-fun" data-act="swap">🔄 Swap Corners</button>
        <button type="button" class="btn-fun" data-act="compare">📊 Back to Compare</button>
        <button type="button" class="btn-fun" data-act="open-a">📖 ${esc(genus(P.d))}</button>
        <button type="button" class="btn-fun" data-act="open-b">📖 ${esc(genus(E.d))}</button>
      </div>`;
    const on = (act, fn) => view.result.querySelector(`[data-act="${act}"]`).addEventListener("click", fn);
    on("rematch", () => {
      sound("click");
      resetBrawl();
      renderBrawl();
      refreshChrome();
      focusFirstMove(S.els["brawl-ring"]);
    });
    on("swap", () => S.els["brawl-swap"].click());
    on("compare", () => setMode("compare", { sound: true }));
    on("open-a", () => openDossier(P.d));
    on("open-b", () => openDossier(E.d));
  }

  function focusFirstMove(container) {
    const btn = container.querySelector(".arena-move-btn:not([disabled])");
    if (btn) btn.focus();
  }

  // -------------------------------------------------------------------------
  // 9. Mode C — King of the Mesozoic gauntlet
  // -------------------------------------------------------------------------
  function renderGauntlet() {
    const E = S.els;
    const running = !!S.g.run;
    E["g-setup"].hidden = running;
    E["g-run"].hidden = !running;
    if (running) {
      renderGauntletRun();
      return;
    }
    renderGauntletSetup();
  }

  function renderGauntletSetup() {
    const g = S.g;
    const pool = divisionPool(g.division);
    if (!pool.some((d) => d.id === g.champId)) {
      const pref = DIVISION_DEFAULT_CHAMP[g.division];
      g.champId = pool.some((d) => d.id === S.a) ? S.a : pool.some((d) => d.id === pref) ? pref : pool[0].id;
    }
    const champ = dino(g.champId);
    const stats = fighterStats(champ);
    const mod = biomeModifier(champ, S.biome);
    const best = progress("getStat", "gauntletBest");
    const options = pool
      .slice()
      .sort((x, y) => x.name.localeCompare(y.name))
      .map((d) => `<option value="${esc(d.id)}"${d.id === champ.id ? " selected" : ""}>${esc(d.name)} (bite ${fmtN(d.biteForceN)} N · ${formatWeight(d.weightKg)})</option>`)
      .join("");

    S.els["g-setup"].innerHTML = `
      <div class="arena-g-setup">
        <div class="arena-g-intro">
          <div class="arena-kicker">🏆 King of the Mesozoic · 5-bout survival gauntlet</div>
          <p>Pick a weight division and a champion, then beat <strong>5 escalating opponents</strong> from that division (ranked by combat score) on the ${BIOMES[S.biome].emoji} ${esc(BIOMES[S.biome].label)}.
            Damage carries over — between wins you recover <strong>40% of missing HP</strong> and stamina resets. Clear all 5 for +80 XP and the 👑 badge.</p>
        </div>
        <div class="arena-division-chips" role="group" aria-label="Weight division">
          ${DIVISION_ORDER.map((k) => {
            const div = DIVISIONS[k];
            const on = k === g.division;
            return `<button type="button" class="arena-division-chip${on ? " active" : ""}" data-division="${k}" aria-pressed="${on}">
              <span class="arena-division-name">${div.emoji} ${esc(div.label)}</span>
              <span class="arena-division-meta arena-mono">${esc(div.rule)} · ${divisionPool(k).length} species</span>
            </button>`;
          }).join("")}
        </div>
        <div class="arena-g-pick">
          <div class="arena-g-pick-col">
            <label for="arena-g-champ" class="arena-corner-label arena-corner-a">🔴 YOUR CHAMPION (${pool.length} in division)</label>
            <select id="arena-g-champ" class="arena-fighter-select" data-g="champ">${options}</select>
            <div class="arena-g-stats arena-mono">
              <span>❤️ HP ${stats.hp}</span><span>⚔️ ATK ${Math.round(stats.atk * mod.mult)}</span><span>💨 AGI ${Math.round(stats.agi * mod.mult)}</span>${stats.armored ? "<span>🛡 Armor 22%</span>" : ""}
            </div>
            <div class="arena-btn-row">
              <button type="button" class="btn-fun btn-crimson" data-g="begin">🏆 Begin the Gauntlet</button>
              <button type="button" class="btn-fun" data-g="random">🎲 Random Champion</button>
            </div>
            ${best === undefined ? "" : `<p class="arena-g-best">Personal best: <strong>${best || 0}/5</strong> bouts cleared</p>`}
          </div>
          <div class="arena-portrait-frame arena-frame-a arena-g-portrait">${artImg(champ, { eager: true })}</div>
        </div>
      </div>`;

    const root = S.els["g-setup"];
    root.querySelectorAll("[data-division]").forEach((btn) =>
      btn.addEventListener("click", () => {
        g.division = btn.getAttribute("data-division");
        sound("click");
        renderGauntletSetup();
        refreshChrome();
        root.querySelector(`[data-division="${g.division}"]`).focus();
      })
    );
    root.querySelector('[data-g="champ"]').addEventListener("change", (e) => {
      g.champId = e.target.value;
      sound("click");
      renderGauntletSetup();
      refreshChrome();
      root.querySelector('[data-g="champ"]').focus();
    });
    root.querySelector('[data-g="random"]').addEventListener("click", () => {
      g.champId = pool[Math.floor(Math.random() * pool.length)].id;
      sound("click");
      renderGauntletSetup();
      refreshChrome();
      root.querySelector('[data-g="random"]').focus();
    });
    root.querySelector('[data-g="begin"]').addEventListener("click", startGauntletRun);
  }

  function startGauntletRun() {
    const g = S.g;
    const champ = dino(g.champId);
    const champStats = fighterStats(champ);
    g.run = {
      champ,
      biome: S.biome,
      division: g.division,
      opponents: buildGauntletOpponents(champ, divisionPool(g.division)),
      index: 0,
      cleared: 0,
      hp: champStats.hp,
      maxHp: champStats.hp,
      finished: false,
      outcome: null,
      battle: null,
      lastRecovery: 0
    };
    sound("victory");
    renderGauntlet();
    refreshChrome();
    focusFirstMove(S.els["g-run"]);
  }

  function ladderHtml(run) {
    return `
      <ol class="arena-ladder" aria-label="Gauntlet progress">
        ${run.opponents.map((d, i) => {
          const state = i < run.cleared ? "done" : i === run.index && !run.finished ? "current" : run.finished && run.outcome === "lost" && i === run.index ? "lost" : "upcoming";
          const icon = state === "done" ? "✅" : state === "lost" ? "💀" : state === "current" ? "⚔️" : `${i + 1}`;
          return `
            <li class="arena-ladder-node is-${state}"${state === "current" ? ' aria-current="step"' : ""}>
              <span class="arena-ladder-num" aria-hidden="true">${icon}</span>
              <span class="arena-ladder-art">${artImg(d, { flip: true })}</span>
              <span class="arena-ladder-name">Bout ${i + 1}: ${esc(genus(d))}</span>
              <span class="arena-ladder-meta arena-mono">${formatWeight(d.weightKg)} · score ${Math.round(combatScore(d))}</span>
            </li>`;
        }).join("")}
      </ol>`;
  }

  function renderGauntletRun() {
    const run = S.g.run;
    const root = S.els["g-run"];
    root.innerHTML = `
      <div class="arena-g-runhead">
        <div>
          <div class="arena-kicker">${DIVISIONS[run.division].emoji} ${esc(DIVISIONS[run.division].label)} gauntlet · ${BIOMES[run.biome].emoji} ${esc(BIOMES[run.biome].label)}</div>
          <div class="arena-g-champ">🔴 Champion: <strong>${esc(run.champ.name)}</strong> · <span class="arena-mono">${run.cleared}/5 cleared</span></div>
        </div>
        <button type="button" class="btn-fun" data-g="abandon"${run.finished ? " hidden" : ""}>🏳️ Abandon Run</button>
      </div>
      ${ladderHtml(run)}
      <div class="arena-g-status" data-g="status" aria-live="polite"></div>
      <div data-g="ring"></div>`;

    const abandon = root.querySelector('[data-g="abandon"]');
    abandon.addEventListener("click", () => {
      if (abandon.getAttribute("data-confirm") !== "1") {
        abandon.setAttribute("data-confirm", "1");
        abandon.textContent = "⚠️ Confirm abandon?";
        setTimeout(() => {
          if (abandon.isConnected) {
            abandon.removeAttribute("data-confirm");
            abandon.textContent = "🏳️ Abandon Run";
          }
        }, 3500);
        return;
      }
      endGauntletRun("abandoned");
    });

    if (run.finished) {
      renderGauntletStatus();
      if (run.battle) remountFinishedRing(run);
      return;
    }
    if (run.battle && !run.battle.retired && run.battle.over) {
      remountFinishedRing(run);
      renderGauntletStatus();
      return;
    }
    if (!run.battle || run.battle.retired) startBout();
    else remountLiveRing(run);
    renderGauntletStatus();
  }

  /** Re-attaches the current bout's existing ring DOM after a gauntlet re-render. */
  function remountLiveRing(run) {
    const ring = S.els["g-run"].querySelector('[data-g="ring"]');
    ring.appendChild(run.ringEl);
  }
  function remountFinishedRing(run) {
    remountLiveRing(run);
  }

  function startBout() {
    const run = S.g.run;
    const opp = run.opponents[run.index];
    retireBattle(run.battle);
    const battle = createBattle(run.champ, opp, run.biome, { context: "gauntlet", startHp: run.hp });
    run.battle = battle;
    const ring = S.els["g-run"].querySelector('[data-g="ring"]');
    run.ringEl = document.createElement("div");
    ring.appendChild(run.ringEl);
    mountRing(run.ringEl, battle, { tags: ["CHAMPION", `BOUT ${run.index + 1}/5`], onEnd: onBoutEnd });
  }

  function onBoutEnd(battle) {
    const run = S.g.run;
    if (!run || run.battle !== battle) return;
    const res = battle.result;
    const champF = battle.f[0];
    if (res.winner === 0) {
      run.cleared += 1;
      progress("discoverDino", battle.f[1].d, { silent: true });
      if (run.cleared >= 5) {
        endGauntletRun("won");
        return;
      }
      const missing = champF.maxHp - champF.hp;
      run.lastRecovery = Math.round(missing * RULES.gauntletRecover);
      run.hp = champF.hp + run.lastRecovery;
      run.index += 1;
      sound("victory");
      battle.view.result.hidden = false;
      battle.view.result.className = "arena-result is-win";
      battle.view.result.innerHTML = `<div class="arena-result-title">✅ Bout ${run.cleared} cleared${res.method === "ko" ? ` by KO in Round ${res.round}` : ` on points (${res.pct[0]}% vs ${res.pct[1]}%)`}!</div>`;
      renderGauntletRunKeepRing();
    } else {
      endGauntletRun("lost");
    }
  }

  /** Refreshes ladder + status while keeping the finished bout's ring visible. */
  function renderGauntletRunKeepRing() {
    renderGauntletRun();
    refreshChrome();
    const next = S.els["g-run"].querySelector('[data-g="next"]');
    if (next) next.focus();
  }

  function renderGauntletStatus() {
    const run = S.g.run;
    const box = S.els["g-run"].querySelector('[data-g="status"]');
    const battle = run.battle;
    if (run.finished) {
      const best = progress("getStat", "gauntletBest");
      const msg = {
        won: `<div class="arena-result-title">👑 KING OF THE MESOZOIC! ${esc(run.champ.name)} cleared all 5 bouts.</div><p class="arena-result-sub">+80 XP · Gauntlet record 5/5 · the 👑 King of the Mesozoic badge is yours.</p>`,
        lost: `<div class="arena-result-title">💀 Eliminated in Bout ${run.index + 1} by ${esc(run.opponents[run.index].name)}.</div><p class="arena-result-sub">${run.cleared}/5 bouts cleared${best !== undefined ? ` · personal best ${best || 0}/5` : ""}. ${battle && battle.result && battle.result.winner == null ? "A draw isn't enough — a champion must win outright. " : ""}${battle ? esc(tacticalTip(battle)) : ""}</p>`,
        abandoned: `<div class="arena-result-title">🏳️ Run abandoned after ${run.cleared}/5 bouts.</div>${best !== undefined ? `<p class="arena-result-sub">Personal best ${best || 0}/5.</p>` : ""}`
      }[run.outcome];
      box.className = `arena-g-status arena-result ${run.outcome === "won" ? "is-win" : "is-loss"}`;
      box.innerHTML = `
        ${msg}
        <div class="arena-btn-row">
          <button type="button" class="btn-fun btn-crimson" data-g="again">🔁 Run It Back (same champion)</button>
          <button type="button" class="btn-fun" data-g="new">🎯 New Champion</button>
          <button type="button" class="btn-fun" data-g="open">📖 Inspect ${esc(genus(run.champ))}</button>
        </div>`;
      box.querySelector('[data-g="again"]').addEventListener("click", () => {
        S.g.champId = run.champ.id;
        S.g.division = run.division;
        retireBattle(run.battle);
        S.g.run = null;
        startGauntletRun();
      });
      box.querySelector('[data-g="new"]').addEventListener("click", () => {
        sound("click");
        retireBattle(run.battle);
        S.g.run = null;
        renderGauntlet();
        refreshChrome();
      });
      box.querySelector('[data-g="open"]').addEventListener("click", () => openDossier(run.champ));
      return;
    }
    if (battle && battle.over && battle.result.winner === 0) {
      const next = run.opponents[run.index];
      box.className = "arena-g-status arena-g-between";
      box.innerHTML = `
        <p>🩹 Recovered <strong>+${run.lastRecovery} HP</strong> (40% of missing) → <strong>${run.hp} / ${run.maxHp}</strong>. Stamina resets to ${RULES.staminaMax}.</p>
        <p>Next up: <strong>${esc(next.name)}</strong> — ${formatWeight(next.weightKg)}, ${fmtN(next.biteForceN)} N bite, ${next.speedKmh} km/h.</p>
        <button type="button" class="btn-fun btn-crimson" data-g="next">▶ Start Bout ${run.index + 1}: vs ${esc(genus(next))}</button>`;
      box.querySelector('[data-g="next"]').addEventListener("click", () => {
        sound("click");
        retireBattle(run.battle);
        run.battle = null;
        renderGauntletRun();
        refreshChrome();
        focusFirstMove(S.els["g-run"]);
      });
      return;
    }
    const opp = run.opponents[run.index];
    box.className = "arena-g-status";
    box.innerHTML = `<p>⚔️ <strong>Bout ${run.index + 1} of 5</strong>: ${esc(run.champ.name)} (${run.hp}/${run.maxHp} HP) vs ${esc(opp.name)}. Win to advance — a draw ends the run.</p>`;
  }

  function endGauntletRun(outcome) {
    const run = S.g.run;
    if (!run || run.finished) return;
    run.finished = true;
    run.outcome = outcome;
    if (outcome === "abandoned") retireBattle(run.battle);
    progress("discoverDino", run.champ, { silent: true });
    if (outcome === "lost") progress("discoverDino", run.opponents[run.index], { silent: true });
    progress("setBest", "gauntletBest", run.cleared);
    if (outcome === "won") {
      progress("addXP", 80, "King of the Mesozoic");
      sound("ko");
    } else if (outcome === "lost") {
      sound("wrong");
    }
    renderGauntletRun();
    refreshChrome();
    const again = S.els["g-run"].querySelector('[data-g="again"]');
    if (again) again.focus({ preventScroll: true });
  }

  // -------------------------------------------------------------------------
  // 10. Keyboard shortcuts (1–4) — only when the arena tab is visible
  // -------------------------------------------------------------------------
  function activeBattle() {
    if (S.mode === "brawl") return S.battle;
    if (S.mode === "gauntlet" && S.g.run && !S.g.run.finished) return S.g.run.battle;
    return null;
  }

  function onKeydown(e) {
    if (!S.tabVisible || !S.inited) return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (!/^[1-4]$/.test(e.key)) return;
    if (isFormField(e.target)) return;
    // Ignore keys while focus sits in another surface (e.g. an open dossier dialog).
    const active = document.activeElement;
    if (active && active !== document.body && !S.root.contains(active)) return;
    const battle = activeBattle();
    if (!battle || battle.over || battle.busy || battle.retired || !battle.view) return;
    const move = battle.f[0].moves.find((m) => String(m.slot) === e.key);
    if (!move || !affordable(battle.f[0], move)) return;
    e.preventDefault();
    playerMove(battle, move.key);
  }

  // -------------------------------------------------------------------------
  // 11. Public API
  // -------------------------------------------------------------------------
  function init(ctx) {
    if (S.inited) return;
    S.ctx = ctx || {};
    S.dinos = (S.ctx.dinos || []).slice();
    S.root = document.getElementById("arena-root");
    if (!S.root || S.dinos.length < 2) {
      if (!S.root) console.error("DinoArena: #arena-root not found");
      return;
    }
    S.byId = new Map(S.dinos.map((d) => [d.id, d]));
    S.sorted = S.dinos.slice().sort((x, y) => x.name.localeCompare(y.name));
    if (!dino(S.a)) S.a = S.dinos[0].id;
    if (!dino(S.b)) S.b = S.dinos[1].id;

    buildShell();
    S.inited = true;
    document.addEventListener("keydown", onKeydown);
    progress("onChange", () => renderRecord());

    const pending = S.pending;
    S.pending = null;
    if (pending) {
      applyMatchup(pending.aId, pending.bId, pending.opts);
    } else {
      setMode("compare");
    }
  }

  function applyMatchup(aId, bId, opts) {
    if (dino(aId)) S.a = aId;
    if (dino(bId)) S.b = bId;
    resetBrawl();
    setMode(opts && opts.mode === "brawl" ? "brawl" : "compare");
  }

  function setMatchup(aId, bId, opts) {
    if (!S.inited) {
      S.pending = { aId, bId, opts: opts || {} };
      return;
    }
    applyMatchup(aId, bId, opts || {});
  }

  function setFighter(side, id) {
    if (!S.inited) {
      const p = S.pending || { aId: S.a, bId: S.b, opts: {} };
      if (side === "b") p.bId = id;
      else p.aId = id;
      p.opts = { mode: "compare" };
      S.pending = p;
      return;
    }
    if (!dino(id)) return;
    if (side === "b") S.b = id;
    else S.a = id;
    resetBrawl();
    setMode("compare");
  }

  function setTabVisible(visible) {
    S.tabVisible = !!visible;
  }

  global.DinoArena = {
    init,
    setMatchup,
    setFighter,
    setTabVisible,
    /** Pure, DOM-free helpers behind every number the arena shows (handy for audits & tests). */
    engine: Object.freeze({
      RULES,
      BIOMES,
      DIVISIONS,
      combatScore,
      biomeModifier,
      fighterStats,
      forecast,
      createBattle,
      resolveRound,
      chooseAiMove,
      buildGauntletOpponents
    })
  };
})(window);
