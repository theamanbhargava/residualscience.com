/* =========================================================================
 * DINO ATLAS — Zero-Dependency Interactive Vector World Map,
 * TopoJSON Decoder, Prehistoric Radar Scanner & Time-Machine Engine
 * ========================================================================= */

(function (global) {
  "use strict";

  const MAP_W = 1000;
  const MAP_H = 540;
  const LAT_MAX = 84;
  const LAT_MIN = -86;

  function project(lat, lng) {
    const x = ((lng + 180) / 360) * MAP_W;
    const clampedLat = Math.max(LAT_MIN, Math.min(LAT_MAX, lat));
    const y = ((LAT_MAX - clampedLat) / (LAT_MAX - LAT_MIN)) * MAP_H;
    return [x, y];
  }

  function unproject(x, y) {
    const lng = (x / MAP_W) * 360 - 180;
    const lat = LAT_MAX - (y / MAP_H) * (LAT_MAX - LAT_MIN);
    return [Math.max(-89, Math.min(89, lat)), Math.max(-180, Math.min(180, lng))];
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  // Decode TopoJSON (world-atlas 110m) into GeoJSON-like country features
  function decodeTopoJson(topology, objectName) {
    const tf = topology.transform;
    const scale = tf ? tf.scale : [1, 1];
    const translate = tf ? tf.translate : [0, 0];

    const decodedArcs = topology.arcs.map((arc) => {
      let x = 0;
      let y = 0;
      return arc.map((pt) => {
        x += pt[0];
        y += pt[1];
        return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
      });
    });

    function stitchRing(arcIndices) {
      const coords = [];
      for (const idx of arcIndices) {
        const arc = idx >= 0 ? decodedArcs[idx] : decodedArcs[~idx].slice().reverse();
        for (let i = 0; i < arc.length; i++) {
          if (i === 0 && coords.length > 0) continue;
          coords.push(arc[i]);
        }
      }
      return coords;
    }

    function ringToSvgPath(ring) {
      if (!ring || ring.length < 3) return "";
      let d = "";
      let prevLng = null;
      let started = false;
      for (let i = 0; i < ring.length; i++) {
        const lng = ring[i][0];
        const lat = ring[i][1];
        const [px, py] = project(lat, lng);
        if (!started || (prevLng !== null && Math.abs(lng - prevLng) > 170)) {
          d += `M${px.toFixed(1)},${py.toFixed(1)}`;
          started = true;
        } else {
          d += `L${px.toFixed(1)},${py.toFixed(1)}`;
        }
        prevLng = lng;
      }
      // Only close cleanly if first & last points don't cross the antimeridian
      if (ring.length > 2 && Math.abs(ring[0][0] - ring[ring.length - 1][0]) < 170) {
        d += "Z";
      }
      return d;
    }

    const geoms = topology.objects[objectName].geometries;
    return geoms.map((g) => {
      let pathD = "";
      let sumLat = 0;
      let sumLng = 0;
      let count = 0;

      const handlePolygon = (polyArcs) => {
        for (const ringArcs of polyArcs) {
          const ring = stitchRing(ringArcs);
          pathD += ringToSvgPath(ring) + " ";
          for (const pt of ring) {
            sumLng += pt[0];
            sumLat += pt[1];
            count++;
          }
        }
      };

      if (g.type === "Polygon") {
        handlePolygon(g.arcs);
      } else if (g.type === "MultiPolygon") {
        for (const poly of g.arcs) handlePolygon(poly);
      }

      return {
        id: g.id,
        name: (g.properties && g.properties.name) || "Region",
        path: pathD.trim(),
        centerLat: count ? sumLat / count : 0,
        centerLng: count ? sumLng / count : 0
      };
    });
  }

  // Stylized Mesozoic Seaways (educational paleogeographic overlay on modern Earth!)
  const MESOZOIC_SEAWAYS = [
    {
      name: "WESTERN INTERIOR SEAWAY",
      sub: "Split North America in two (100–68 Ma)",
      coords: [
        [70, -135], [64, -120], [56, -110], [49, -104], [42, -103], [35, -102], [28, -98],
        [28, -92], [35, -94], [43, -95], [51, -96], [60, -98], [69, -115]
      ]
    },
    {
      name: "TETHYS SEAWAY",
      sub: "Warm tropical ocean separating Europe & Africa",
      coords: [
        [45, 0], [43, 18], [41, 36], [36, 52], [32, 68], [26, 70],
        [24, 52], [29, 34], [33, 15], [35, -3]
      ]
    },
    {
      name: "EROMANGA INLAND SEA",
      sub: "Flooded Outback Australia (120–98 Ma)",
      coords: [
        [-16, 138], [-19, 145], [-26, 148], [-31, 142], [-27, 134], [-20, 134]
      ]
    }
  ];

  // -------------------------------------------------------------------------
  // Landmark formation → species resolver
  // Several labels in formations.json are composite ("Nemegt & Djadochta (Gobi)",
  // "Jehol Biota (Yixian)", "Candeleros & Huincul" …), so we match explicit
  // stratigraphic keyword tokens against every species' formation list and
  // fossil-locality formations, falling back to a 750 km Haversine radius
  // only when no token matches (never mixing neighbouring formations).
  // -------------------------------------------------------------------------
  const FORMATION_TOKENS = {
    "Hell Creek Formation": ["hell creek"],
    "Morrison Formation": ["morrison"],
    "Dinosaur Park Formation": ["dinosaur park"],
    "Prince Creek Formation": ["prince creek"],
    "Kem Kem Group": ["kem kem"],
    "Bahariya Formation": ["bahariya"],
    "Tendaguru Formation": ["tendaguru"],
    "Nemegt & Djadochta (Gobi)": ["nemegt", "djadochta", "baruungoyot"],
    "Jehol Biota (Yixian)": ["yixian", "jiufotang", "jehol"],
    "Lameta Formation": ["lameta"],
    "Candeleros & Huincul": ["candeleros", "huincul"],
    "Ischigualasto & Santa Maria": ["ischigualasto", "santa maria"],
    "Weald & Wessex (UK)": ["weald", "wessex"],
    "Solnhofen Limestone": ["solnhofen"],
    "Lourinhã Formation": ["lourinha"],
    "Winton Formation": ["winton"],
    "Hanson Formation": ["hanson"],
    "Chicxulub Impact Crater": []
  };
  const GENERIC_STRAT_WORDS = /\b(formation|group|limestone|biota|beds?|clays?|member|the)\b/g;

  /** Lowercase + strip diacritics so "Lourinhã" matches "lourinha". */
  function normName(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function formationTokens(name) {
    if (Object.prototype.hasOwnProperty.call(FORMATION_TOKENS, name)) return FORMATION_TOKENS[name];
    // Generic fallback for any future label: split composites on "&", ",", "/", "(", ")".
    return normName(name)
      .split(/[&,/()]+/)
      .map((t) => t.replace(GENERIC_STRAT_WORDS, "").replace(/\s+/g, " ").trim())
      .filter((t) => t.length >= 3);
  }

  function isImpactFormation(f) {
    return normName(f && f.name).includes("chicxulub");
  }

  /**
   * @param {object|string} formation formations.json entry (or its name, resolved via cache)
   * @param {object[]} allDinos full species list
   * @param {{radiusKm?: number}} [opts]
   * @returns {object[]} species sorted by danger (desc) then name
   */
  function getDinosForFormation(formation, allDinos, opts) {
    const f = typeof formation === "string" ? cache.formations.find((x) => x.name === formation) || { name: formation } : formation;
    if (!f || !f.name || isImpactFormation(f)) return [];
    const list = allDinos || [];
    const tokens = formationTokens(f.name).map(normName);
    let hits = [];
    if (tokens.length) {
      hits = list.filter((d) => {
        const names = (d.formations || []).concat((d.locations || []).map((l) => l.formation)).map(normName);
        return names.some((n) => tokens.some((t) => n.includes(t)));
      });
    }
    if (!hits.length && typeof f.lat === "number" && typeof f.lng === "number") {
      const radius = (opts && opts.radiusKm) || 750;
      hits = list.filter((d) => (d.locations || []).some((l) => haversineKm(f.lat, f.lng, l.lat, l.lng) <= radius));
    }
    return hits.slice().sort((a, b) => b.dangerScore - a.dangerScore || a.name.localeCompare(b.name));
  }

  // Shared decoded geometry so the PaleoPin mini-map reuses the main map's work.
  const cache = { countries: [], formations: [] };

  class DinoWorldMap {
    constructor(opts) {
      this.svg = opts.svg;
      this.viewport = opts.viewport;
      this.tooltip = opts.tooltip;
      this.onSelectDino = opts.onSelectDino;
      this.onRadarScan = opts.onRadarScan;
      this.onSelectFormation = opts.onSelectFormation;
      this.discovered = new Set(); // species ids logged in the Field Dex
      this.huntMode = false; // when on, undiscovered species render as amber "?" pins

      this.countries = [];
      this.allDinos = [];
      this.filteredDinos = [];
      this.formations = [];

      this.layers = {
        pins: true,
        heatmap: false,
        ranges: true,
        seaways: false,
        formations: false
      };
      this.colorMode = "diet"; // 'diet' | 'danger'
      this.timeFilterMa = null; // null = All Eras, or number 66..233
      this.radarTarget = null; // { lat, lng, label, radiusKm, matches: [] }
      this.selectedDinoId = null;

      // Pan / zoom camera in viewBox coordinates
      this.zoom = 1;
      this.tx = 0;
      this.ty = 0;
      this._dragging = false;
      this._dragMoved = false;
      this._dragStartX = 0;
      this._dragStartY = 0;
      this._startTx = 0;
      this._startTy = 0;

      this._initSvgStructure();
      this._bindInteractions();
    }

    _initSvgStructure() {
      this.svg.setAttribute("viewBox", `0 0 ${MAP_W} ${MAP_H}`);
      this.svg.innerHTML = `
        <defs>
          <radialGradient id="heatGradHigh" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FF1E56" stop-opacity="0.72"/>
            <stop offset="55%" stop-color="#F97316" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="heatGradMed" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#F59E0B" stop-opacity="0.52"/>
            <stop offset="65%" stop-color="#FBBF24" stop-opacity="0.20"/>
            <stop offset="100%" stop-color="#FBBF24" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="chicxulubGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.95"/>
            <stop offset="40%" stop-color="#F97316" stop-opacity="0.65"/>
            <stop offset="100%" stop-color="#E11D48" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <g id="map-camera">
          <g id="layer-graticule"></g>
          <g id="layer-countries"></g>
          <g id="layer-seaways"></g>
          <g id="layer-ranges"></g>
          <g id="layer-heatmap"></g>
          <g id="layer-radar"></g>
          <g id="layer-formations"></g>
          <g id="layer-impact"></g>
          <g id="layer-pins"></g>
        </g>
      `;

      this.gCamera = this.svg.querySelector("#map-camera");
      this.gGraticule = this.svg.querySelector("#layer-graticule");
      this.gCountries = this.svg.querySelector("#layer-countries");
      this.gSeaways = this.svg.querySelector("#layer-seaways");
      this.gRanges = this.svg.querySelector("#layer-ranges");
      this.gHeatmap = this.svg.querySelector("#layer-heatmap");
      this.gRadar = this.svg.querySelector("#layer-radar");
      this.gFormations = this.svg.querySelector("#layer-formations");
      this.gImpact = this.svg.querySelector("#layer-impact");
      this.gPins = this.svg.querySelector("#layer-pins");

      this._drawGraticule();
      this._drawSeaways();
    }

    _drawGraticule() {
      let html = "";
      for (let lng = -150; lng <= 150; lng += 30) {
        const [x] = project(0, lng);
        html += `<line class="map-graticule" x1="${x.toFixed(1)}" y1="0" x2="${x.toFixed(1)}" y2="${MAP_H}"/>`;
      }
      for (let lat = -60; lat <= 60; lat += 30) {
        const [, y] = project(lat, 0);
        const cls = lat === 0 ? "map-equator" : "map-graticule";
        html += `<line class="${cls}" x1="0" y1="${y.toFixed(1)}" x2="${MAP_W}" y2="${y.toFixed(1)}"/>`;
      }
      this.gGraticule.innerHTML = html;
    }

    _drawSeaways() {
      let html = "";
      for (const sw of MESOZOIC_SEAWAYS) {
        const pts = sw.coords.map(([lat, lng]) => project(lat, lng));
        const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("") + "Z";
        const cx = pts.reduce((a, b) => a + b[0], 0) / pts.length;
        const cy = pts.reduce((a, b) => a + b[1], 0) / pts.length;
        html += `<path class="seaway-poly" d="${d}"/>`;
        html += `<text class="seaway-label" x="${cx.toFixed(1)}" y="${cy.toFixed(1)}">${sw.name}</text>`;
      }
      this.gSeaways.innerHTML = html;
      this.gSeaways.style.display = this.layers.seaways ? "" : "none";
    }

    loadWorld(topology, dinos, formations) {
      this.countries = decodeTopoJson(topology, "countries");
      this.allDinos = dinos;
      this.filteredDinos = dinos;
      this.formations = formations || [];
      cache.countries = this.countries;
      cache.formations = this.formations;
      this._formationDinos = new Map(this.formations.map((f) => [f.name, getDinosForFormation(f, dinos)]));
      this._renderCountries();
      this._renderFormations();
      this.renderDataLayers();
    }

    _renderCountries() {
      // Tag countries that host at least one dino in our dataset
      const dinoCountryNames = new Set();
      for (const d of this.allDinos) {
        const c = d.country.toLowerCase();
        if (c.includes("united states")) dinoCountryNames.add("united states of america");
        if (c.includes("united kingdom")) dinoCountryNames.add("united kingdom");
        if (c.includes("canada")) dinoCountryNames.add("canada");
        if (c.includes("mexico")) dinoCountryNames.add("mexico");
        if (c.includes("argentina")) dinoCountryNames.add("argentina");
        if (c.includes("brazil")) dinoCountryNames.add("brazil");
        if (c.includes("chile")) dinoCountryNames.add("chile");
        if (c.includes("colombia")) dinoCountryNames.add("colombia");
        if (c.includes("venezuela")) dinoCountryNames.add("venezuela");
        if (c.includes("france")) dinoCountryNames.add("france");
        if (c.includes("germany")) dinoCountryNames.add("germany");
        if (c.includes("spain")) dinoCountryNames.add("spain");
        if (c.includes("portugal")) dinoCountryNames.add("portugal");
        if (c.includes("italy")) dinoCountryNames.add("italy");
        if (c.includes("belgium")) dinoCountryNames.add("belgium");
        if (c.includes("switzerland")) dinoCountryNames.add("switzerland");
        if (c.includes("romania")) dinoCountryNames.add("romania");
        if (c.includes("poland")) dinoCountryNames.add("poland");
        if (c.includes("morocco")) dinoCountryNames.add("morocco");
        if (c.includes("egypt")) dinoCountryNames.add("egypt");
        if (c.includes("algeria")) dinoCountryNames.add("algeria");
        if (c.includes("niger")) dinoCountryNames.add("niger");
        if (c.includes("tanzania")) dinoCountryNames.add("tanzania");
        if (c.includes("south africa")) dinoCountryNames.add("south africa");
        if (c.includes("madagascar")) dinoCountryNames.add("madagascar");
        if (c.includes("zimbabwe")) dinoCountryNames.add("zimbabwe");
        if (c.includes("malawi")) dinoCountryNames.add("malawi");
        if (c.includes("mongolia")) dinoCountryNames.add("mongolia");
        if (c.includes("china")) dinoCountryNames.add("china");
        if (c.includes("india")) dinoCountryNames.add("india");
        if (c.includes("japan")) dinoCountryNames.add("japan");
        if (c.includes("south korea")) dinoCountryNames.add("south korea");
        if (c.includes("thailand")) dinoCountryNames.add("thailand");
        if (c.includes("uzbekistan")) dinoCountryNames.add("uzbekistan");
        if (c.includes("russia")) dinoCountryNames.add("russia");
        if (c.includes("saudi arabia")) dinoCountryNames.add("saudi arabia");
        if (c.includes("australia")) dinoCountryNames.add("australia");
        if (c.includes("new zealand")) dinoCountryNames.add("new zealand");
        if (c.includes("antarctica")) dinoCountryNames.add("antarctica");
        if (c.includes("greenland")) dinoCountryNames.add("greenland");
      }

      const frag = this.countries
        .map((c, idx) => {
          const has = dinoCountryNames.has(c.name.toLowerCase()) ? " has-dinos" : "";
          return `<path class="map-country${has}" data-cidx="${idx}" d="${c.path}"/>`;
        })
        .join("");
      this.gCountries.innerHTML = frag;
    }

    _renderFormations() {
      const s = 1 / Math.sqrt(this.zoom);
      let html = "";
      this.formations.forEach((f, idx) => {
        const [x, y] = project(f.lat, f.lng);
        const isImpact = isImpactFormation(f);
        const species = (this._formationDinos && this._formationDinos.get(f.name)) || [];
        const found = species.filter((d) => this.discovered.has(d.id)).length;
        const complete = species.length > 0 && found === species.length;
        const label = isImpact
          ? `☄️ ${f.name} · 66 Ma`
          : `${complete ? "✓ " : ""}${f.name} · ${found}/${species.length}`;
        const w = Math.max(54, label.length * 4.2 + 8);
        const aria = isImpact
          ? `${f.name}: jump the Time Machine to the 66 million year impact`
          : `${f.name}: ${found} of ${species.length} species discovered. Open formation quest`;
        html += `
          <g class="formation-tag-group${isImpact ? " impact" : ""}${complete ? " complete" : ""}" data-fidx="${idx}" role="button" tabindex="${this.layers.formations ? 0 : -1}" aria-label="${aria.replace(/"/g, "&quot;")}" transform="translate(${x.toFixed(1)},${(y - 10 * s).toFixed(1)}) scale(${s.toFixed(3)})">
            <rect class="formation-tag-bg" x="${(-w / 2).toFixed(1)}" y="-7" width="${w.toFixed(1)}" height="12" rx="3"/>
            <text class="formation-tag-text" y="1.5">${label.replace(/&/g, "&amp;")}</text>
          </g>
        `;
      });
      this.gFormations.innerHTML = html;
      this.gFormations.style.display = this.layers.formations ? "" : "none";
    }

    /** Field Dex sync: logged species get a golden halo; Hunt Mode reveals only these. */
    setDiscovered(ids) {
      this.discovered = ids instanceof Set ? ids : new Set(ids || []);
      this.renderDataLayers();
    }

    setHuntMode(on) {
      this.huntMode = !!on;
      this.renderDataLayers();
    }

    setFilteredDinos(dinos, timeMa) {
      this.filteredDinos = dinos;
      this.timeFilterMa = timeMa;
      this.renderDataLayers();
    }

    setLayer(layerKey, enabled) {
      this.layers[layerKey] = enabled;
      this.gSeaways.style.display = this.layers.seaways ? "" : "none";
      this.gRanges.style.display = this.layers.ranges ? "" : "none";
      this.gHeatmap.style.display = this.layers.heatmap ? "" : "none";
      this.gFormations.style.display = this.layers.formations ? "" : "none";
      this.gPins.style.display = this.layers.pins ? "" : "none";
      if (layerKey === "formations") this._renderFormations(); // refresh keyboard tab stops
    }

    setColorMode(mode) {
      this.colorMode = mode;
      this.renderDataLayers();
    }

    setSelectedDino(id) {
      this.selectedDinoId = id;
      this.gPins.querySelectorAll(".dino-pin-group").forEach((el) => {
        el.classList.toggle("selected", el.getAttribute("data-id") === id);
      });
    }

    _pinColor(d) {
      if (this.colorMode === "danger") {
        if (d.dangerScore >= 85) return "#E11D48";
        if (d.dangerScore >= 65) return "#EA580C";
        if (d.dangerScore >= 40) return "#F59E0B";
        return "#10B981";
      }
      const dm = global.DinoArt.DIET_META[d.diet] || global.DinoArt.DIET_META.herbivore;
      return dm.color;
    }

    renderDataLayers() {
      const invScale = 1 / Math.sqrt(this.zoom);

      // 1. Territory range halos
      let rangesHtml = "";
      for (const d of this.filteredDinos) {
        const col = this._pinColor(d);
        const rPx = Math.min(48, Math.max(14, (d.rangeKm / 40000) * MAP_W * 0.72));
        for (const loc of d.locations) {
          const [x, y] = project(loc.lat, loc.lng);
          rangesHtml += `<circle class="territory-halo" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rPx.toFixed(1)}" fill="${col}" fill-opacity="0.11" stroke="${col}" stroke-opacity="0.24" stroke-width="0.6"/>`;
        }
      }
      this.gRanges.innerHTML = rangesHtml;
      this.gRanges.style.display = this.layers.ranges ? "" : "none";

      // 2. Danger heatmap clouds
      let heatHtml = "";
      for (const d of this.filteredDinos) {
        if (d.dangerScore < 45) continue;
        const grad = d.dangerScore >= 80 ? "url(#heatGradHigh)" : "url(#heatGradMed)";
        const rad = d.dangerScore >= 85 ? 36 : 24;
        for (const loc of d.locations) {
          const [x, y] = project(loc.lat, loc.lng);
          heatHtml += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad}" fill="${grad}" style="pointer-events:none;"/>`;
        }
      }
      this.gHeatmap.innerHTML = heatHtml;
      this.gHeatmap.style.display = this.layers.heatmap ? "" : "none";

      // 3. Chicxulub asteroid impact shockwave when time-slider is near 66–67 Ma!
      if (this.timeFilterMa !== null && this.timeFilterMa <= 67.5) {
        const [ix, iy] = project(21.4, -89.5);
        this.gImpact.innerHTML = `
          <g transform="translate(${ix.toFixed(1)},${iy.toFixed(1)})">
            <circle r="32" fill="url(#chicxulubGrad)"/>
            <circle class="chicxulub-wave" r="14"/>
            <circle r="5" fill="#FEF08A" stroke="#1C1917" stroke-width="1.2"/>
            <text y="-14" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8" font-weight="800" fill="#FEF08A" stroke="#431407" stroke-width="2" paint-order="stroke">☄️ CHICXULUB IMPACT (66.0 Ma)</text>
          </g>
        `;
      } else {
        this.gImpact.innerHTML = "";
      }

      // 4. Dinosaur Pins (sorted so highest-danger apex predators render cleanly on top,
      //    with tiny deterministic jitter when multiple species share the exact same quarry!)
      const sorted = this.filteredDinos.slice().sort((a, b) => a.dangerScore - b.dangerScore);
      const coordBuckets = new Map();
      let pinsHtml = "";

      for (const d of sorted) {
        const [rawX, rawY] = project(d.lat, d.lng);
        const key = `${Math.round(rawX / 4)}_${Math.round(rawY / 4)}`;
        const n = coordBuckets.get(key) || 0;
        coordBuckets.set(key, n + 1);
        const angle = n * 2.39996; // golden angle spiral offset so overlapping quarries fan out beautifully!
        const dist = n === 0 ? 0 : Math.min(13, 3.8 * Math.sqrt(n)) * invScale;
        const x = rawX + Math.cos(angle) * dist;
        const y = rawY + Math.sin(angle) * dist;

        const r = (d.dangerScore >= 90 ? 6.4 : d.weightKg >= 20000 ? 6.0 : 5.0) * invScale;
        const isSel = d.id === this.selectedDinoId ? " selected" : "";
        const logged = this.discovered.has(d.id);

        if (this.huntMode && !logged) {
          // Uncharted specimen: amber mystery pin, identity redacted until investigated.
          pinsHtml += `
            <g class="dino-pin-group mystery${isSel}" data-id="${d.id}">
              <circle class="dino-pin-circle" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 1.05).toFixed(2)}" fill="#F59E0B"/>
              <text class="dino-pin-qmark" x="${x.toFixed(1)}" y="${(y + r * 0.42).toFixed(1)}" font-size="${(r * 1.25).toFixed(2)}">?</text>
            </g>
          `;
          continue;
        }

        const col = this._pinColor(d);
        const pulse =
          d.dangerScore >= 94
            ? `<circle class="dino-pin-pulse" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 1.15).toFixed(2)}" stroke="${col}"/>`
            : "";
        const halo = logged
          ? `<circle class="dino-pin-logged" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r + 2.1 * invScale).toFixed(2)}" stroke-width="${(1.5 * invScale).toFixed(2)}"/>`
          : "";

        pinsHtml += `
          <g class="dino-pin-group${isSel}${logged ? " logged" : ""}" data-id="${d.id}">
            ${pulse}
            ${halo}
            <circle class="dino-pin-circle" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${col}"/>
            <circle cx="${(x - r * 0.28).toFixed(1)}" cy="${(y - r * 0.28).toFixed(1)}" r="${(r * 0.24).toFixed(2)}" fill="#FFFDF7" opacity="0.7" style="pointer-events:none;"/>
          </g>
        `;
      }

      this.gPins.innerHTML = pinsHtml;
      this.gPins.style.display = this.layers.pins ? "" : "none";
      this._renderFormations();
      this._renderRadarOverlay();
    }

    setRadarTarget(target) {
      this.radarTarget = target;
      this._renderRadarOverlay();
    }

    _renderRadarOverlay() {
      if (!this.radarTarget) {
        this.gRadar.innerHTML = "";
        return;
      }
      const t = this.radarTarget;
      const [cx, cy] = project(t.lat, t.lng);
      const rPx = Math.max(14, (t.radiusKm / 40000) * MAP_W);
      const inv = 1 / Math.sqrt(this.zoom);

      let tethers = "";
      const topMatches = (t.matches || []).slice(0, 10);
      for (const m of topMatches) {
        const [dx, dy] = project(m.nearestLoc.lat, m.nearestLoc.lng);
        tethers += `<line class="radar-tether" x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${dx.toFixed(1)}" y2="${dy.toFixed(1)}"/>`;
      }

      this.gRadar.innerHTML = `
        ${tethers}
        <circle class="radar-ring" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rPx.toFixed(1)}"/>
        <circle class="radar-sweep" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rPx.toFixed(1)}"/>
        <g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) scale(${inv.toFixed(3)})">
          <circle r="7.5" fill="#FBBF24" stroke="#1C1917" stroke-width="2"/>
          <circle r="2.6" fill="#1C1917"/>
        </g>
      `;
    }

    // ---------- Camera Transform & Fly-To ----------
    _applyCamera() {
      // Clamp panning so the map stays inside viewport bounds
      const maxTx = 0;
      const minTx = MAP_W - MAP_W * this.zoom;
      const maxTy = 0;
      const minTy = MAP_H - MAP_H * this.zoom;
      this.tx = Math.min(maxTx, Math.max(minTx, this.tx));
      this.ty = Math.min(maxTy, Math.max(minTy, this.ty));
      this.gCamera.setAttribute(
        "transform",
        `translate(${this.tx.toFixed(2)},${this.ty.toFixed(2)}) scale(${this.zoom.toFixed(4)})`
      );
      this.renderDataLayers();
    }

    zoomBy(factor, pivotSvgX, pivotSvgY) {
      const px = pivotSvgX !== undefined ? pivotSvgX : MAP_W / 2;
      const py = pivotSvgY !== undefined ? pivotSvgY : MAP_H / 2;
      const newZoom = Math.max(1, Math.min(9, this.zoom * factor));
      const worldX = (px - this.tx) / this.zoom;
      const worldY = (py - this.ty) / this.zoom;
      this.zoom = newZoom;
      this.tx = px - worldX * this.zoom;
      this.ty = py - worldY * this.zoom;
      this._applyCamera();
    }

    resetView() {
      this.zoom = 1;
      this.tx = 0;
      this.ty = 0;
      this._applyCamera();
    }

    flyTo(lat, lng, targetZoom) {
      const [wx, wy] = project(lat, lng);
      this.zoom = Math.max(1, Math.min(8, targetZoom || 3.2));
      this.tx = MAP_W / 2 - wx * this.zoom;
      this.ty = MAP_H / 2 - wy * this.zoom;
      this._applyCamera();
    }

    _clientToSvg(clientX, clientY) {
      const rect = this.svg.getBoundingClientRect();
      const sx = ((clientX - rect.left) / rect.width) * MAP_W;
      const sy = ((clientY - rect.top) / rect.height) * MAP_H;
      return [sx, sy];
    }

    _showTooltip(html, clientX, clientY) {
      const rect = this.viewport.getBoundingClientRect();
      let left = clientX - rect.left + 14;
      let top = clientY - rect.top - 14;
      if (left + 265 > rect.width) left = clientX - rect.left - 275;
      if (top + 130 > rect.height) top = rect.height - 140;
      if (top < 8) top = 8;
      if (left < 8) left = 8;
      this.tooltip.innerHTML = html;
      this.tooltip.style.left = `${left}px`;
      this.tooltip.style.top = `${top}px`;
      this.tooltip.classList.add("visible");
    }

    _hideTooltip() {
      this.tooltip.classList.remove("visible");
    }

    _bindInteractions() {
      // Wheel zoom
      this.viewport.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          const [sx, sy] = this._clientToSvg(e.clientX, e.clientY);
          const factor = e.deltaY < 0 ? 1.24 : 0.8;
          this.zoomBy(factor, sx, sy);
        },
        { passive: false }
      );

      // Drag pan
      this.viewport.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        this._dragging = true;
        this._dragMoved = false;
        this._dragStartX = e.clientX;
        this._dragStartY = e.clientY;
        this._startTx = this.tx;
        this._startTy = this.ty;
        this.viewport.classList.add("dragging");
      });

      window.addEventListener("pointermove", (e) => {
        if (this._dragging) {
          const dx = e.clientX - this._dragStartX;
          const dy = e.clientY - this._dragStartY;
          if (Math.hypot(dx, dy) > 5) this._dragMoved = true;
          const rect = this.svg.getBoundingClientRect();
          this.tx = this._startTx + (dx / rect.width) * MAP_W;
          this.ty = this._startTy + (dy / rect.height) * MAP_H;
          this._applyCamera();
          this._hideTooltip();
        }
      });

      window.addEventListener("pointerup", () => {
        if (this._dragging) {
          this._dragging = false;
          this.viewport.classList.remove("dragging");
        }
      });

      // Hover tooltip (dinosaurs OR countries!)
      this.svg.addEventListener("mousemove", (e) => {
        if (this._dragging) return;
        const pinEl = e.target.closest(".dino-pin-group");
        if (pinEl) {
          const id = pinEl.getAttribute("data-id");
          const d = this.allDinos.find((x) => x.id === id);
          if (d) {
            const logged = this.discovered.has(d.id);
            if (this.huntMode && !logged) {
              this._showTooltip(
                `
                <div class="tt-name">❓ Uncharted Specimen</div>
                <div class="tt-sub">${escHtml(d.period)} · ${escHtml(d.continent)}</div>
                <div class="tt-hunt">Click to Investigate &amp; Log in your Field Dex!</div>
              `,
                e.clientX,
                e.clientY
              );
              return;
            }
            const vm = global.DinoArt.VERDICT_META[d.verdict] || {};
            const dm = global.DinoArt.DIET_META[d.diet] || {};
            const html = `
              <div class="tt-head">
                <div class="tt-sil" style="color:${dm.color}">${global.DinoArt.getDinoSvg(d.silhouette)}</div>
                <div>
                  <div class="tt-name">${escHtml(d.name)}</div>
                  <div class="tt-sub">${escHtml(d.period)} · ${escHtml(d.country)}</div>
                </div>
              </div>
              <div class="tt-metrics">
                <div class="tt-metric-pill" style="background:${vm.bg};color:${vm.color};">${vm.badge || escHtml(d.verdict)}</div>
                <div class="tt-metric-pill">💀 Danger ${d.dangerScore}/100</div>
                <div class="tt-metric-pill">🦷 ${d.biteForceN.toLocaleString()} N</div>
                <div class="tt-metric-pill">📏 ${d.lengthM} m · ${d.speedKmh} km/h</div>
              </div>
              ${logged ? '<div class="tt-logged">✓ LOGGED IN FIELD DEX</div>' : ""}
            `;
            this._showTooltip(html, e.clientX, e.clientY);
            return;
          }
        }

        const formEl = e.target.closest(".formation-tag-group");
        if (formEl) {
          const f = this.formations[Number(formEl.getAttribute("data-fidx"))];
          if (f) {
            const species = (this._formationDinos && this._formationDinos.get(f.name)) || [];
            const found = species.filter((d) => this.discovered.has(d.id)).length;
            this._showTooltip(
              `
              <div class="tt-name">🪨 ${escHtml(f.name)}</div>
              <div class="tt-sub">${escHtml(f.age)} · ${escHtml(f.vibe)}</div>
              <div class="tt-hunt">${
                isImpactFormation(f)
                  ? "Click to jump the Time Machine to the 66.0 Ma impact!"
                  : `Formation Quest: ${found}/${species.length} species discovered — click to explore!`
              }</div>
            `,
              e.clientX,
              e.clientY
            );
            return;
          }
        }

        const countryEl = e.target.closest(".map-country");
        if (countryEl) {
          const idx = Number(countryEl.getAttribute("data-cidx"));
          const c = this.countries[idx];
          if (c) {
            const [sx, sy] = this._clientToSvg(e.clientX, e.clientY);
            const wx = (sx - this.tx) / this.zoom;
            const wy = (sy - this.ty) / this.zoom;
            const [lat, lng] = unproject(wx, wy);
            const html = `
              <div class="tt-name">📍 ${c.name}</div>
              <div class="tt-sub">${lat.toFixed(1)}°, ${lng.toFixed(1)}°</div>
              <div style="margin-top:0.35rem;font-size:0.75rem;font-weight:700;color:#B45309;">
                Click anywhere here to scan Mesozoic dinosaurs!
              </div>
            `;
            this._showTooltip(html, e.clientX, e.clientY);
            return;
          }
        }
        this._hideTooltip();
      });

      this.svg.addEventListener("mouseleave", () => this._hideTooltip());

      // Click handler: click pin -> open encyclopedia dossier; click anywhere else -> run Backyard Radar Scan!
      this.svg.addEventListener("click", (e) => {
        if (this._dragMoved) return;
        const formEl = e.target.closest(".formation-tag-group");
        if (formEl) {
          this._selectFormation(formEl);
          return;
        }
        const pinEl = e.target.closest(".dino-pin-group");
        if (pinEl) {
          const id = pinEl.getAttribute("data-id");
          const d = this.allDinos.find((x) => x.id === id);
          if (d && this.onSelectDino) {
            global.DinoArt.DinoSound.click();
            this.onSelectDino(d);
          }
          return;
        }
        const [sx, sy] = this._clientToSvg(e.clientX, e.clientY);
        const wx = (sx - this.tx) / this.zoom;
        const wy = (sy - this.ty) / this.zoom;
        const [lat, lng] = unproject(wx, wy);

        let label = `${lat >= 0 ? lat.toFixed(1) + "°N" : (-lat).toFixed(1) + "°S"}, ${lng >= 0 ? lng.toFixed(1) + "°E" : (-lng).toFixed(1) + "°W"}`;
        const countryEl = e.target.closest(".map-country");
        if (countryEl) {
          const c = this.countries[Number(countryEl.getAttribute("data-cidx"))];
          if (c) label = c.name;
        }
        if (this.onRadarScan) {
          global.DinoArt.DinoSound.radar();
          this.onRadarScan(lat, lng, label);
        }
      });

      // Keyboard access for formation tags (role=button inside the SVG).
      this.svg.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const formEl = e.target.closest && e.target.closest(".formation-tag-group");
        if (!formEl) return;
        e.preventDefault();
        this._selectFormation(formEl);
      });
    }

    _selectFormation(formEl) {
      const f = this.formations[Number(formEl.getAttribute("data-fidx"))];
      if (!f || !this.onSelectFormation) return;
      global.DinoArt.DinoSound.click();
      this._hideTooltip();
      this.onSelectFormation(f, (this._formationDinos && this._formationDinos.get(f.name)) || []);
    }
  }

  function escHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // -------------------------------------------------------------------------
  // Lightweight shared mini-map (PaleoPin): same Natural Earth geometry,
  // fixed whole-world framing, click / keyboard pin drop, result tether.
  // -------------------------------------------------------------------------
  const SVG_NS = "http://www.w3.org/2000/svg";

  function createMiniMap(opts) {
    const o = opts || {};
    const svg = o.svg;
    if (!svg) throw new Error("createMiniMap: opts.svg is required");
    const countries = o.countries && o.countries.length ? o.countries : cache.countries;
    let locked = false;
    let guess = null;

    svg.setAttribute("viewBox", `0 0 ${MAP_W} ${MAP_H}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.setAttribute("tabindex", "0");
    svg.setAttribute("role", "application");
    if (!svg.getAttribute("aria-label")) {
      svg.setAttribute("aria-label", "World map: click to drop your guess pin, or use the arrow keys to move it (Shift for big steps)");
    }
    svg.classList.add("mini-map-svg");

    let grat = "";
    for (let lng = -150; lng <= 150; lng += 30) {
      const [x] = project(0, lng);
      grat += `<line class="map-graticule" x1="${x.toFixed(1)}" y1="0" x2="${x.toFixed(1)}" y2="${MAP_H}"/>`;
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const [, y] = project(lat, 0);
      grat += `<line class="${lat === 0 ? "map-equator" : "map-graticule"}" x1="0" y1="${y.toFixed(1)}" x2="${MAP_W}" y2="${y.toFixed(1)}"/>`;
    }
    svg.innerHTML = `
      <rect class="mini-map-ocean" x="0" y="0" width="${MAP_W}" height="${MAP_H}"/>
      <g class="mini-map-grat">${grat}</g>
      <g class="mini-map-countries">${countries.map((c) => `<path class="mini-map-country" d="${c.path}"/>`).join("")}</g>
      <g class="mini-map-result"></g>
      <g class="mini-map-guess"></g>
    `;
    const gResult = svg.querySelector(".mini-map-result");
    const gGuess = svg.querySelector(".mini-map-guess");

    // viewBox units per CSS pixel, so markers keep a constant on-screen size.
    const unit = () => {
      const w = svg.getBoundingClientRect().width || MAP_W;
      return Math.max(0.6, MAP_W / w);
    };

    function toLatLng(clientX, clientY) {
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const p = pt.matrixTransform(ctm.inverse());
      if (p.x < 0 || p.x > MAP_W || p.y < 0 || p.y > MAP_H) return null;
      return unproject(p.x, p.y);
    }

    function drawGuess() {
      if (!guess) {
        gGuess.innerHTML = "";
        return;
      }
      const u = unit();
      const [x, y] = project(guess.lat, guess.lng);
      const h = 26 * u;
      const w = 9 * u;
      gGuess.innerHTML = `
        <g class="mini-map-pin" transform="translate(${x.toFixed(1)},${y.toFixed(1)})">
          <path d="M0 0 C ${(-w * 0.35).toFixed(1)} ${(-h * 0.45).toFixed(1)} ${(-w).toFixed(1)} ${(-h * 0.55).toFixed(1)} ${(-w).toFixed(1)} ${(-h * 0.72).toFixed(1)} A ${w.toFixed(1)} ${w.toFixed(1)} 0 1 1 ${w.toFixed(1)} ${(-h * 0.72).toFixed(1)} C ${w.toFixed(1)} ${(-h * 0.55).toFixed(1)} ${(w * 0.35).toFixed(1)} ${(-h * 0.45).toFixed(1)} 0 0 Z" stroke-width="${(2 * u).toFixed(2)}"/>
          <circle cy="${(-h * 0.72).toFixed(1)}" r="${(3.2 * u).toFixed(1)}" class="mini-map-pin-dot"/>
        </g>
      `;
    }

    function setGuess(lat, lng) {
      guess = { lat: Math.max(-85, Math.min(83, lat)), lng: ((((lng + 180) % 360) + 360) % 360) - 180 };
      drawGuess();
    }

    function pick(lat, lng) {
      setGuess(lat, lng);
      if (typeof o.onPick === "function") o.onPick(guess.lat, guess.lng);
    }

    const onClick = (e) => {
      if (locked) return;
      const ll = toLatLng(e.clientX, e.clientY);
      if (!ll) return;
      pick(ll[0], ll[1]);
    };

    const onKey = (e) => {
      if (locked) return;
      const step = e.shiftKey ? 10 : 2;
      const cur = guess || { lat: 20, lng: 0 };
      let { lat, lng } = cur;
      if (e.key === "ArrowUp") lat += step;
      else if (e.key === "ArrowDown") lat -= step;
      else if (e.key === "ArrowLeft") lng -= step;
      else if (e.key === "ArrowRight") lng += step;
      else return;
      e.preventDefault();
      pick(lat, lng);
    };

    const onResize = () => drawGuess();
    svg.addEventListener("click", onClick);
    svg.addEventListener("keydown", onKey);
    global.addEventListener("resize", onResize);

    function showResult(res) {
      const r = res || {};
      const u = unit();
      let html = "";
      for (const s of r.others || []) {
        const [ox, oy] = project(s.lat, s.lng);
        html += `<circle class="mini-map-site" cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="${(4 * u).toFixed(1)}" stroke-width="${(1.5 * u).toFixed(2)}"/>`;
      }
      if (r.target) {
        const [tx, ty] = project(r.target.lat, r.target.lng);
        if (r.guess) {
          const [gx, gy] = project(r.guess.lat, r.guess.lng);
          html += `<line class="mini-map-tether" x1="${gx.toFixed(1)}" y1="${gy.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke-width="${(2.4 * u).toFixed(2)}" stroke-dasharray="${(7 * u).toFixed(1)} ${(5 * u).toFixed(1)}"/>`;
        }
        html += `
          <circle class="mini-map-target-glow" cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="${(16 * u).toFixed(1)}"/>
          <circle class="mini-map-target" cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="${(8 * u).toFixed(1)}" stroke-width="${(3 * u).toFixed(2)}"/>
          <circle class="mini-map-target-dot" cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="${(3 * u).toFixed(1)}"/>
        `;
        if (r.target.label) {
          const anchor = tx > MAP_W * 0.7 ? "end" : tx < MAP_W * 0.3 ? "start" : "middle";
          html += `<text class="mini-map-label" x="${tx.toFixed(1)}" y="${(ty - 14 * u).toFixed(1)}" text-anchor="${anchor}" font-size="${(12 * u).toFixed(1)}" stroke-width="${(3 * u).toFixed(2)}">${escHtml(r.target.label)}</text>`;
        }
      }
      gResult.innerHTML = html;
      if (r.guess) setGuess(r.guess.lat, r.guess.lng);
      locked = true;
      svg.classList.add("locked");
    }

    function reset() {
      guess = null;
      gGuess.innerHTML = "";
      gResult.innerHTML = "";
      locked = false;
      svg.classList.remove("locked");
    }

    return {
      setGuess,
      clearGuess() {
        guess = null;
        drawGuess();
      },
      getGuess: () => (guess ? { lat: guess.lat, lng: guess.lng } : null),
      showResult,
      reset,
      setLocked(v) {
        locked = !!v;
        svg.classList.toggle("locked", locked);
      },
      destroy() {
        svg.removeEventListener("click", onClick);
        svg.removeEventListener("keydown", onKey);
        global.removeEventListener("resize", onResize);
        svg.innerHTML = "";
      }
    };
  }

  global.DinoMapEngine = {
    DinoWorldMap,
    haversineKm,
    project,
    unproject,
    createMiniMap,
    getDinosForFormation,
    FORMATION_TOKENS,
    getCountries: () => cache.countries,
    getFormations: () => cache.formations
  };
})(window);
