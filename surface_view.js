// ============================================================================
// SURFACE VIEW MODE — Data-driven planetary surface explorer (Synced)
// Reads NASA_COLAB_SYSTEMS / planet & star metadata + inverse-square flux
// ============================================================================
(function () {
  "use strict";

  const AU_KM = 149597870.7;
  const R_SUN_KM = 695700;
  const T_SUN = 5778;

  let surfaceActive = false;
  let surfaceRenderer = null;
  let surfaceScene = null;
  let surfaceCamera = null;
  let surfaceCanvas = null;
  let surfaceAnimId = null;

  let lookYaw = 0;
  let lookPitch = 0.12;
  let isDragging = false;
  let lastPointer = { x: 0, y: 0 };
  const keysPressed = new Set();

  let clouds = [];
  let dustParticles = null;
  let rainParticles = null;
  let trees = [];
  let props = [];
  let waveMesh = null;
  let stormBands = [];
  let windOffset = 0;
  let currentProfile = null;
  let currentGroundMesh = null;
  let boundLookCleanup = null;

  // --------------------------------------------------------------------------
  // 1. Data Sync Helpers (nasa_data.js + engine.js globals)
  // --------------------------------------------------------------------------
  function syncSystemAndPlanet(planet, sys) {
    const catalog = window.NASA_COLAB_SYSTEMS || {};
    let resolvedSys = sys || window.currentSystem || window.activeSystem || null;

    if (!resolvedSys && planet?.id) {
      for (const key of Object.keys(catalog)) {
        const candidate = catalog[key];
        if (candidate?.planets?.some((p) => p.id === planet.id || p.name === planet.name)) {
          resolvedSys = candidate;
          break;
        }
      }
    }

    let resolvedPlanet = planet || {};
    if (resolvedSys?.planets && planet) {
      const matched = resolvedSys.planets.find(
        (p) => (planet.id && p.id === planet.id) || (planet.name && p.name === planet.name)
      );
      if (matched) {
        resolvedPlanet = Object.assign({}, matched, planet);
      }
    }

    return { planet: resolvedPlanet, sys: resolvedSys };
  }

  function parseNumber(val, fallback) {
    if (typeof val === "number" && Number.isFinite(val)) return val;
    if (!val) return fallback;
    const m = String(val).replace(/,/g, "").match(/-?\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : fallback;
  }

  function parseLuminositySolar(star) {
    if (!star) return null;
    if (typeof star.luminositySolar === "number" && Number.isFinite(star.luminositySolar)) {
      return star.luminositySolar;
    }
    if (typeof star.desc === "string") {
      const m = star.desc.match(/([\d.]+)\s*L☉/i);
      if (m) return parseFloat(m[1]);
    }
    return null;
  }

  function tempToSpectralColor(tempK, fallbackHex) {
    if (!Number.isFinite(tempK) || tempK <= 0) return fallbackHex || "#ffbe33";
    if (tempK >= 30000) return "#9bb0ff";
    if (tempK >= 10000) return "#cad7ff";
    if (tempK >= 7500)  return "#f8f7ff";
    if (tempK >= 6000)  return "#fff4ea";
    if (tempK >= 5200)  return "#ffd2a1";
    if (tempK >= 3700)  return "#ffcc6f";
    return "#ff6b3d";
  }

  function inferBiomeFromData(planet, sys) {
    // ดาวร้อนจัดขนาดเล็ก (เช่น 55 Cnc e) ให้เป็นดาวลาวา ไม่ใช่ดาวยักษ์
    if (parseNumber(planet?.temp, 0) >= 1100 && parseNumber(planet?.realRadiusEarth ?? planet?.radius, 99) < 3.5) return "lava";
    if (typeof analyzePlanetComposition === "function") {
      const comp = analyzePlanetComposition(planet);
      if (comp?.biome) return comp.biome;
    }

    const name = String(planet?.name || planet?.id || "").toLowerCase();
    const radiusEarth = parseNumber(planet?.realRadiusEarth ?? planet?.radius, 1);
    const tempK = parseNumber(planet?.temp, 288);

    if (name === "earth" || name.includes("โลก")) return "earth";
    if (name.includes("mars") || name.includes("อังคาร")) return "mars";
    if (name.includes("venus") || name.includes("ศุกร์")) return "venus";
    if (name.includes("mercury") || name.includes("พุธ") || name === "moon") return "cratered";
    if (name.includes("jupiter") || name.includes("พฤหัส")) return "jupiter";
    if (name.includes("saturn") || name.includes("เสาร์")) return "saturn";
    if (name.includes("uranus") || name.includes("ยูเรนัส")) return "uranus";
    if (name.includes("neptune") || name.includes("เนปจูน")) return "neptune";

    if (radiusEarth >= 6.5) {
      return tempK < 180 ? "ice_giant" : "gas_giant";
    }
    if (tempK >= 1100) return "lava";
    if (tempK < 190) return "ice_world";
    if (planet?.hasRing && radiusEarth >= 4) return "gas_giant";
    if (radiusEarth >= 0.85 && radiusEarth <= 1.6 && tempK >= 255 && tempK <= 325 && !planet?.hasRing) {
      return "ocean_world";
    }
    if (tempK > 450) return "arid_terran";
    return "rocky";
  }

  function resolveAU(planet, sys) {
    if (typeof planet?._resolvedAU === "number" && planet._resolvedAU > 0) return planet._resolvedAU;
    if (typeof resolvePlanetAU === "function" && sys) {
      const au = resolvePlanetAU(sys, planet);
      if (typeof au === "number" && au > 0) return au;
    }
    const direct = parseNumber(planet?.realDistAU, NaN);
    if (Number.isFinite(direct) && direct > 0) return direct;
    if (sys?.realAuScale && planet?.dist) return planet.dist / sys.realAuScale;
    return 1.0;
  }

  // --------------------------------------------------------------------------
  // 2. Physics & Surface Profile Builder
  // --------------------------------------------------------------------------
  function getSurfaceProfile(rawPlanet, rawSys) {
    const { planet, sys } = syncSystemAndPlanet(rawPlanet, rawSys);
    const biome = inferBiomeFromData(planet, sys);
    const isEarth = biome === "earth";

    const au = Math.max(0.004, resolveAU(planet, sys));
    const star = sys?.star || {};
    const starTemp = parseNumber(star.temp, 5778);
    const spectralColor = tempToSpectralColor(starTemp, star.color || "#ffbe33");
    const starColor = blendHex(spectralColor, star.color || spectralColor, 0.35);

    const starRadiusSolar = Math.max(0.05, parseNumber(star.realRadiusSolar, 1.0));
    const lumFromData = parseLuminositySolar(star);
    const relLuminosity = lumFromData !== null
      ? Math.max(0.0001, lumFromData)
      : Math.max(0.0001, Math.pow(starRadiusSolar, 2) * Math.pow(starTemp / T_SUN, 4));

    // True inverse-square irradiance relative to Earth at 1 AU around Sun (1 L_sun)
    // Neptune (~30 AU) -> ~1/900 of Earth's sunlight
    const irradianceRatio = relLuminosity / (au * au);

    // Angular diameter of star in degrees (2 * atan(R / d))
    const starRadiusKm = starRadiusSolar * R_SUN_KM;
    const distKm = au * AU_KM;
    const angularRadius = Math.atan(starRadiusKm / distKm);
    const angularDiameterDeg = angularRadius * 2 * (180 / Math.PI);

    const planetTempK = parseNumber(planet?.temp, biome === "cratered" ? 440 : 288);
    const planetColor = planet?.color || null;

    const baseProfiles = {
      earth:           { ground: "#3d6e2c", secondary: "#595449", sky: "#3b82dc", skyHorizon: "#a9d4f8", atmosphere: "N2/O2",     solid: true,  oceanOnly: false, hasTrees: true,  hasWaves: true,  hasClouds: true,  hasDust: false, hasRain: false, hasStorm: false, hasCraters: false, wind: 0.45, terrainAmp: 3.4 },
      ocean_world:     { ground: "#0b3554", secondary: "#114d75", sky: "#2f6db8", skyHorizon: "#7fb2e3", atmosphere: "H2O",       solid: true,  oceanOnly: true,  hasTrees: false, hasWaves: true,  hasClouds: true,  hasDust: false, hasRain: true,  hasStorm: false, hasCraters: false, wind: 0.75, terrainAmp: 0.0 },
      tundra_world:    { ground: "#8d9296", secondary: "#c9d6df", sky: "#6f8aa6", skyHorizon: "#c3d2df", atmosphere: "thin", solid: true, oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: true, hasDust: false, hasCraters: true, wind: 0.4 },
      temperate_rocky: { ground: "#635c52", secondary: "#47433d", sky: "#6286ab", skyHorizon: "#b3c7db", atmosphere: "thin",      solid: true,  oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: true,  hasDust: true,  hasRain: false, hasStorm: false, hasCraters: true,  wind: 0.35, terrainAmp: 4.5 },
      arid_terran:     { ground: "#966137", secondary: "#6e4324", sky: "#b59163", skyHorizon: "#dec097", atmosphere: "dust",      solid: true,  oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: false, hasDust: true,  hasRain: false, hasStorm: false, hasCraters: true,  wind: 0.95, terrainAmp: 5.4 },
      mars:            { ground: "#944326", secondary: "#5e2b1a", sky: "#b57054", skyHorizon: "#dfa48a", atmosphere: "CO2 thin",  solid: true,  oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: false, hasDust: true,  hasRain: false, hasStorm: false, hasCraters: true,  wind: 1.15, terrainAmp: 5.0 },
      venus:           { ground: "#8f562b", secondary: "#5e381c", sky: "#bf8437", skyHorizon: "#e3b166", atmosphere: "CO2 thick", solid: true,  oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: true,  hasDust: true,  hasRain: false, hasStorm: false, hasCraters: false, wind: 0.35, terrainAmp: 3.2 },
      cratered:        { ground: "#6e6d73", secondary: "#46454a", sky: "#020306", skyHorizon: "#0c0e14", atmosphere: "none",      solid: true,  oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: false, hasDust: false, hasRain: false, hasStorm: false, hasCraters: true,  wind: 0.0,  terrainAmp: 4.6 },
      rocky:           { ground: "#635549", secondary: "#423932", sky: "#4b647d", skyHorizon: "#859cb3", atmosphere: "thin",      solid: true,  oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: false, hasDust: true,  hasRain: false, hasStorm: false, hasCraters: true,  wind: 0.4,  terrainAmp: 5.0 },
      ice_world:       { ground: "#b6cedc", secondary: "#7f9fb3", sky: "#8fb3cc", skyHorizon: "#cfe3f0", atmosphere: "thin",      solid: true,  oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: true,  hasDust: false, hasRain: false, hasStorm: false, hasCraters: true,  wind: 0.45, terrainAmp: 3.9 },
      lava:            { ground: "#361613", secondary: "#7a2414", sky: "#3b130e", skyHorizon: "#943218", atmosphere: "hot",       solid: true,  oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: false, hasDust: true,  hasRain: false, hasStorm: false, hasCraters: true,  wind: 0.6,  terrainAmp: 5.8 },
      jupiter:         { ground: "#a87446", secondary: "#c99e6b", sky: "#c49660", skyHorizon: "#e3bf92", atmosphere: "H/He",      solid: false, oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: true,  hasDust: true,  hasRain: false, hasStorm: true,  hasCraters: false, wind: 1.6,  terrainAmp: 0.0 },
      gas_giant:       { ground: "#996d42", secondary: "#bd9364", sky: "#b58a5b", skyHorizon: "#d9b589", atmosphere: "H/He",      solid: false, oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: true,  hasDust: true,  hasRain: false, hasStorm: true,  hasCraters: false, wind: 1.4,  terrainAmp: 0.0 },
      saturn:          { ground: "#bfa069", secondary: "#d9c293", sky: "#d1b786", skyHorizon: "#ebd9b7", atmosphere: "H/He",      solid: false, oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: true,  hasDust: true,  hasRain: false, hasStorm: true,  hasCraters: false, wind: 1.3,  terrainAmp: 0.0 },
      uranus:          { ground: "#57a6c2", secondary: "#84c4d9", sky: "#68b0c9", skyHorizon: "#a6d6e6", atmosphere: "H/He/CH4",  solid: false, oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: true,  hasDust: true,  hasRain: false, hasStorm: true,  hasCraters: false, wind: 1.0,  terrainAmp: 0.0 },
      neptune:         { ground: "#234285", secondary: "#3b65bd", sky: "#264e99", skyHorizon: "#5379bf", atmosphere: "H/He/CH4",  solid: false, oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: true,  hasDust: true,  hasRain: false, hasStorm: true,  hasCraters: false, wind: 1.15, terrainAmp: 0.0 },
      ice_giant:       { ground: "#386b99", secondary: "#6394bf", sky: "#4279a8", skyHorizon: "#7faed1", atmosphere: "H/He/CH4",  solid: false, oceanOnly: false, hasTrees: false, hasWaves: false, hasClouds: true,  hasDust: true,  hasRain: false, hasStorm: true,  hasCraters: false, wind: 1.05, terrainAmp: 0.0 }
    };

    const base = Object.assign({}, baseProfiles[biome] || baseProfiles.rocky);

    // Blend with planet's own composition color for exoplanets/custom bodies
    if (!isEarth && biome !== "cratered" && biome !== "ice_world" && biome !== "tundra_world" && planetColor && /^#[0-9a-f]{6}$/i.test(planetColor)) {
      base.ground = blendHex(base.ground, planetColor, base.solid ? 0.22 : 0.35);
      if (!base.solid) {
        base.sky = blendHex(base.sky, planetColor, 0.35);
        base.skyHorizon = blendHex(base.skyHorizon, planetColor, 0.25);
      }
    }

    // Tint sky subtly by star spectrum (only when atmosphere exists)
    let sky = base.sky;
    let skyHorizon = base.skyHorizon;
    if (base.atmosphere !== "none") {
      if (starTemp > 6500) {
        sky = blendHex(sky, "#9ec5ff", 0.22);
        skyHorizon = blendHex(skyHorizon, "#cfe3ff", 0.16);
      } else if (starTemp < 3800) {
        sky = blendHex(sky, "#9e4733", 0.3);
        skyHorizon = blendHex(skyHorizon, "#d98d73", 0.22);
      } else if (starTemp < 5200) {
        sky = blendHex(sky, "#c47c45", 0.16);
        skyHorizon = blendHex(skyHorizon, "#e3be96", 0.14);
      }
    }

    // True inverse-square light scale with perceptual floor so distant worlds aren't pitch black
    // Example: Earth (1.0) -> 1.0, Mercury (~0.15 AU) -> ~44x (clamped for HDR), Neptune (~30 AU) -> ~0.0011 (dimmed strongly)
    const rawLightScale = irradianceRatio;
    // แสงบนพื้นผิว: พลังงานจากดาวฤกษ์ (ขนาด อุณหภูมิ ระยะห่าง) × การส่องผ่านชั้นบรรยากาศตามองค์ประกอบ
    const air = { "none": [1.0, 0.35], "thin": [0.92, 0.7], "CO2 thin": [0.9, 0.7], "N2/O2": [0.8, 1.0], "H2O": [0.72, 1.0],
      "dust": [0.65, 1.0], "hot": [0.45, 0.9], "CO2 thick": [0.25, 1.15], "H/He": [0.55, 1.0], "H/He/CH4": [0.5, 1.0] }[base.atmosphere] || [0.85, 0.8];
    const directLightIntensity = Math.max(0.05, Math.min(2.4, 1.35 * Math.pow(irradianceRatio, 0.3))) * air[0];
    const ambientLightIntensity = Math.max(0.1, Math.min(0.75, 0.45 * Math.pow(irradianceRatio, 0.22))) * air[1];
    const exposure = Math.max(0.65, Math.min(1.05, 0.9 + 0.12 * Math.log10(irradianceRatio + 0.05)));

    const ringStyle = biome === "saturn" ? { opacity: 0.95, color: "#e8d3a6" }
      : biome === "jupiter" ? { opacity: 0.22, color: "#b9987a" }
      : biome === "uranus" ? { opacity: 0.45, color: "#b8dbe6" }
      : biome === "neptune" ? { opacity: 0.25, color: "#a9bfe8" }
      : (!base.solid && planet?.hasRing) ? { opacity: 0.85, color: "#dcc9a4" } : null;

    return {
      ...base,
      walkLimit: 600,
      ringStyle,
      seedName: String(planet?.id || planet?.name || biome),
      biome,
      isEarth,
      isGas: !base.solid,
      hasTrees: isEarth && Boolean(base.hasTrees),
      au,
      starTemp,
      starColor,
      spectralColor,
      relLuminosity,
      irradianceRatio,
      angularDiameterDeg,
      angularRadius,
      planetTempK,
      sky,
      skyHorizon,
      directLightIntensity,
      ambientLightIntensity,
      exposure,
      planetName: typeof getDisplayPlanetName === "function" ? getDisplayPlanetName(planet) : (planet?.name || "Unknown")
    };
  }

  function blendHex(a, b, t) {
    const pa = hexToRgb(a);
    const pb = hexToRgb(b);
    const r = Math.round(pa.r + (pb.r - pa.r) * t);
    const g = Math.round(pa.g + (pb.g - pa.g) * t);
    const bl = Math.round(pa.b + (pb.b - pa.b) * t);
    return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
  }

  function hexToRgb(hex) {
    const n = parseInt(String(hex || "#888888").replace("#", ""), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  // --------------------------------------------------------------------------
  // 3. Procedural Textures (Ground, Craters, Clouds, Fog/Mist, Halo)
  // --------------------------------------------------------------------------
  function createGroundTexture(profile) {
    const size = 512;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");

    const baseRgb = hexToRgb(profile.ground);
    const secRgb = hexToRgb(profile.secondary || profile.ground);

    ctx.fillStyle = `rgb(${baseRgb.r},${baseRgb.g},${baseRgb.b})`;
    ctx.fillRect(0, 0, size, size);

    // Fine dust / sand / rock grain
    const img = ctx.getImageData(0, 0, size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 34;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);

    // Secondary patches (grass/soil on Earth, sediment on Mars, glow on lava)
    const patchCount = profile.isEarth ? 45 : 28;
    for (let i = 0; i < patchCount; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 20 + Math.random() * 85;
      const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
      const alpha = profile.biome === "lava" ? 0.55 : 0.24;
      g.addColorStop(0, `rgba(${secRgb.r},${secRgb.g},${secRgb.b},${alpha})`);
      g.addColorStop(1, `rgba(${secRgb.r},${secRgb.g},${secRgb.b},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // รอยแตกบนผิวน้ำแข็ง
    if (profile.biome === "ice_world" || profile.biome === "tundra_world") {
      for (let i = 0; i < 70; i++) {
        let x = Math.random() * size, y = Math.random() * size, a = Math.random() * Math.PI * 2;
        ctx.strokeStyle = i % 3 ? "rgba(70,130,175,0.45)" : "rgba(255,255,255,0.6)";
        ctx.lineWidth = 0.6 + Math.random() * 1.6;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 6; k++) { a += (Math.random() - 0.5) * 1.1; x += Math.cos(a) * 14; y += Math.sin(a) * 14; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(18, 18);
    tex.needsUpdate = true;
    return tex;
  }

  function createRadialHaloTexture(hex) {
    const n = 256, data = new Uint8Array(n * n * 4), c = hexToRgb(hex);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - 127.5, y - 127.5) / 127.5, k = Math.max(0, 1 - r), w = Math.max(0, 1 - r / 0.4);
      data.set([c.r + (255 - c.r) * w, c.g + (255 - c.g) * w, c.b + (255 - c.b) * w, 255 * Math.pow(k, 2.2)], (y * n + x) * 4);
    }
    const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  function createCloudTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d");
    const puffs = [
      [128, 66, 58, 0.58],
      [80, 72, 44, 0.44],
      [176, 72, 46, 0.44],
      [110, 52, 40, 0.36],
      [150, 54, 38, 0.36]
    ];
    for (const [px, py, pr, alpha] of puffs) {
      const grad = ctx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
      grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // --------------------------------------------------------------------------
  // 4. Terrain & Props
  // --------------------------------------------------------------------------
  const TERRAIN = { // [ความสูงภูเขา, จำนวนหลุมอุกกาบาต]
    cratered: [30, 110], mars: [38, 30], rocky: [42, 24], tundra_world: [34, 12], temperate_rocky: [36, 6],
    arid_terran: [32, 8], ice_world: [46, 14], lava: [36, 4], venus: [22, 5], earth: [24, 0]
  };

  function seededRandom(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  }

  function valueNoise(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const rnd = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    const u = fx * fx * (3 - 2 * fx), w = fz * fz * (3 - 2 * fz);
    const top = rnd(ix, iz) + (rnd(ix + 1, iz) - rnd(ix, iz)) * u;
    const bottom = rnd(ix, iz + 1) + (rnd(ix + 1, iz + 1) - rnd(ix, iz + 1)) * u;
    return top + (bottom - top) * w;
  }

  function getTerrainFeatures(profile) {
    if (profile.features) return profile.features;
    const rand = seededRandom(profile.seedName || profile.biome);
    const [mountain, count] = TERRAIN[profile.biome] || [26, 8];
    const craters = [];
    for (let i = 0; i < count; i++) {
      const radius = 6 + Math.pow(rand(), 2.6) * 55;
      const x = (rand() - 0.5) * 760, z = (rand() - 0.5) * 760;
      if (Math.hypot(x, z) < radius * 1.5 + 10) continue;
      craters.push({ x, z, radius, depth: radius * (0.13 + rand() * 0.14) });
    }
    // หลุมระยะใกล้ด้านหน้าผู้ชม ให้มองเห็นขอบและก้นหลุมชัด
    const near = count >= 90 ? 16 : count >= 20 ? 8 : count >= 10 ? 4 : 0;
    for (let i = 0; i < near; i++) {
      const radius = 6 + rand() * 15;
      const x = (rand() - 0.5) * 150, z = -28 - rand() * 120;
      if (Math.hypot(x, z) < radius * 1.5 + 6) continue;
      craters.push({ x, z, radius, depth: radius * (0.2 + rand() * 0.12) });
    }
    profile.features = { mountain, craters, ox: rand() * 100, oz: rand() * 100 };
    return profile.features;
  }

  const WATER_Y = 0.2;
  const riverOffset = (x, z) => Math.abs(x - Math.sin(z * 0.025) * 14 - Math.sin(z * 0.008) * 22);
  const timeUniform = { value: 0 };

  function sampleTerrainHeight(x, z, profile) {
    if (profile.oceanOnly || profile.isGas) return 0;
    const f = getTerrainFeatures(profile);
    const dist = Math.hypot(x, z);
    const flatten = Math.min(1, Math.max(0, (dist - 12) / 45));

    let h = (Math.sin(x * 0.045 + z * 0.031) * 1.1 + (valueNoise(x * 0.07 + f.ox, z * 0.07 + f.oz) - 0.5) * 2.4) * (0.25 + 0.75 * flatten);

    const ridge = (s) => 1 - Math.abs(valueNoise(x * s + f.ox, z * s + f.oz) * 2 - 1);
    const range = Math.max(0, valueNoise(x * 0.006 + f.oz, z * 0.006 + f.ox) - 0.38) / 0.62;
    const far = Math.min(1, Math.max(0, (dist - 55) / 150));
    h += f.mountain * far * range * (Math.pow(ridge(0.016), 2) * 1.25 + Math.pow(ridge(0.045), 2) * 0.3);

    for (const c of f.craters) {
      const dx = x - c.x, dz = z - c.z;
      if (Math.abs(dx) > c.radius * 1.7 || Math.abs(dz) > c.radius * 1.7) continue;
      const t = Math.hypot(dx, dz) / c.radius;
      if (t < 1) h -= c.depth * (1 - t * t);
      h += c.depth * 0.38 * Math.exp(-Math.pow((t - 1) / 0.24, 2));
    }
    if (profile.isEarth) {
      const k = Math.min(1, Math.max(0, (riverOffset(x, z) - 9) / 12));
      h = -1.6 + (Math.max(h, 1.1) + 1.6) * k * k * (3 - 2 * k);
    }
    return h;
  }

  // แรเงาพื้นตามความสูง: ก้นหลุมเข้มกว่า ยอดเขาสว่างกว่า
  function paintTerrain(geo, profile) {
    const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
    const snowy = profile.biome === "ice_world" || profile.biome === "tundra_world" || profile.biome === "earth";
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getZ(i);
      let v = Math.max(0.55, Math.min(1.18, 0.95 + h * 0.012)), b = v;
      if (snowy && h > 14) { const k = Math.min(1, (h - 14) / 12); v += k * 0.9; b += k * 1.2; }
      colors.set([v, v, b], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }

  function createIceShard(rand) {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xcfefff, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.88, emissive: 0x2a6f8f, flatShading: true });
    const n = 3 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i++) {
      const height = 1.5 + rand() * 8;
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.35 + rand() * 1.1, height, 5), mat);
      shard.position.set((rand() - 0.5) * 4, height * 0.4, (rand() - 0.5) * 4);
      shard.rotation.set((rand() - 0.5) * 0.5, rand() * 6, (rand() - 0.5) * 0.5);
      group.add(shard);
    }
    return group;
  }

  // คลื่นละเอียดบนผิวน้ำ (normal map แบบต่อกันได้ไร้รอย) และฟองคลื่นประปราย
  function createWaterTextures() {
    const size = 256, normal = document.createElement("canvas"), foam = document.createElement("canvas");
    normal.width = normal.height = foam.width = foam.height = size;
    const nctx = normal.getContext("2d"), fctx = foam.getContext("2d");
    const img = nctx.createImageData(size, size), col = fctx.createImageData(size, size);
    const waves = [[3, 7, 1.0], [-5, 9, 0.7], [11, 13, 0.45], [-17, 15, 0.3], [2, 23, 0.25]];
    const k = (Math.PI * 2) / size;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let dx = 0, dy = 0, h = 0;
        for (const [fx, fy, a] of waves) {
          const phase = (fx * x + fy * y) * k + a * 9, len = Math.hypot(fx, fy);
          dx += Math.cos(phase) * a * (fx / len); dy += Math.cos(phase) * a * (fy / len); h += Math.sin(phase) * a;
        }
        const i = (y * size + x) * 4, nx = -dx * 0.38, ny = -dy * 0.38, m = Math.hypot(nx, ny, 1);
        img.data.set([(nx / m * 0.5 + 0.5) * 255, (ny / m * 0.5 + 0.5) * 255, (1 / m * 0.5 + 0.5) * 255, 255], i);
        const white = h > 1.9 && Math.random() > 0.45;
        col.data.set(white ? [255, 255, 255, 255] : [150, 165, 175, 255], i);
      }
    }
    nctx.putImageData(img, 0, 0); fctx.putImageData(col, 0, 0);
    return [normal, foam].map((c) => {
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(34, 34);
      return t;
    });
  }

  function createCloudDeckTexture(profile) {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = profile.ground; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 520; i++) {
      const x = Math.random() * 512, y = Math.random() * 512;
      ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.13)" : i % 3 === 1 ? profile.secondary + "55" : "rgba(0,0,0,0.09)";
      ctx.beginPath(); ctx.ellipse(x, y, 20 + Math.random() * 90, 3 + Math.random() * 12, 0, 0, Math.PI * 2); ctx.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5, 5);
    return t;
  }

  // วงแหวนพาดฟ้า เหมือนมองจากละติจูดกลางของดาว (ศูนย์กลางวงอยู่ใต้ผู้สังเกต)
  function createRingArch(profile) {
    const R = 320, inner = R * 1.28, outer = R * 2.25, lat = 36 * Math.PI / 180;
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false,
      uniforms: { uColor: { value: new THREE.Color(profile.ringStyle.color) }, uOpacity: { value: profile.ringStyle.opacity },
        uInner: { value: inner }, uOuter: { value: outer } },
      vertexShader: `
        varying float vR; varying float vY;
        void main() {
          vR = length(position.xy);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vY = wp.y;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uOpacity; uniform float uInner; uniform float uOuter;
        varying float vR; varying float vY;
        void main() {
          float t = (vR - uInner) / (uOuter - uInner);
          float bands = 0.62 + 0.2 * sin(t * 90.0) + 0.12 * sin(t * 233.0 + 1.3) + 0.1 * sin(t * 37.0);
          float body = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.93, 1.0, t));
          body *= 1.0 - 0.9 * smoothstep(0.60, 0.62, t) * (1.0 - smoothstep(0.665, 0.685, t));
          body *= mix(0.4, 1.0, smoothstep(0.18, 0.3, t));
          vec3 col = uColor * (0.75 + 0.45 * sin(t * 14.0 + 0.6) * 0.5 + 0.2 * bands);
          float haze = smoothstep(-4.0, 70.0, vY);
          gl_FragColor = vec4(col, clamp(body * bands * 1.3, 0.0, 1.0) * uOpacity * haze);
        }`
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 256, 8), mat);
    ring.rotation.x = -lat;
    ring.position.set(0, -R, 0);
    const holder = new THREE.Group();
    holder.rotation.y = -0.32;
    holder.add(ring);
    return holder;
  }

  function createTree() {
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.24, 1.9, 7),
      new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.95 })
    );
    trunk.position.y = 0.95;
    group.add(trunk);

    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(1.25 + Math.random() * 0.4, 2.8 + Math.random() * 0.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x2d6a32, roughness: 0.9 })
    );
    crown.position.y = 2.8;
    group.add(crown);
    return group;
  }

  function createRock(profile) {
    const geo = new THREE.DodecahedronGeometry(1 + Math.random() * 2.2, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: profile.secondary || profile.ground,
      roughness: 0.95,
      metalness: 0.05
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(1 + Math.random() * 0.6, 0.5 + Math.random() * 0.7, 1 + Math.random() * 0.6);
    return mesh;
  }

  // --------------------------------------------------------------------------
  // 5. Scene Lifecycle
  // --------------------------------------------------------------------------
  function enterSurfaceView(planet, sys) {
    if (surfaceActive) exitSurfaceView();
    surfaceActive = true;

    clouds = [];
    trees = [];
    props = [];
    stormBands = [];
    dustParticles = null;
    rainParticles = null;
    waveMesh = null;
    currentGroundMesh = null;
    windOffset = 0;

    const profile = getSurfaceProfile(planet, sys);
    currentProfile = profile;

    surfaceCanvas = document.createElement("canvas");
    surfaceCanvas.id = "surface-view-canvas";
    surfaceCanvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:80;background:#000;touch-action:none;cursor:grab;";
    document.body.appendChild(surfaceCanvas);

    const exitBtn = document.createElement("button");
    exitBtn.id = "btn-exit-surface";
    exitBtn.innerHTML = `<i class="fa-solid fa-arrow-left"></i> กลับสู่ระบบดาว`;
    exitBtn.className = "fixed top-4 left-4 z-[85] px-4 py-2 rounded-xl bg-slate-900/90 border border-slate-600 text-white text-sm font-semibold flex items-center gap-2 hover:bg-slate-800 transition-all";
    exitBtn.onclick = exitSurfaceView;
    document.body.appendChild(exitBtn);

    const info = document.createElement("div");
    info.id = "surface-info-overlay";
    info.className = "fixed top-4 right-4 z-[85] glass-panel px-4 py-3 rounded-xl text-xs text-slate-200 max-w-xs pointer-events-none";
    info.innerHTML = `
      <div class="font-bold text-white text-sm mb-1">${profile.planetName}</div>
      <div class="text-[11px] text-cyan-300">${profile.biome} • ${profile.atmosphere} • ${profile.au.toFixed(3)} AU</div>
      <div class="text-[11px] text-slate-300 mt-1">
        แสงเทียบโลก: ${(profile.irradianceRatio * 100).toFixed(profile.irradianceRatio < 0.01 ? 4 : 1)}%
        • ดาวฤกษ์ ≈ ${profile.angularDiameterDeg.toFixed(2)}°
      </div>
      <div class="text-[10px] text-slate-400 mt-1">ภูมิประเทศและสภาพพื้นผิวเป็นภาพจำลอง</div>
      <div class="text-[10px] text-slate-400 mt-1">ลากเพื่อมอง • จอยสติ๊ก / WASD / ลูกศรเพื่อเดิน</div>
    `;
    document.body.appendChild(info);

    initSurfaceScene(profile);
    startSurfaceLoop();
    bindLookControls();
    createJoystick();
  }

  function exitSurfaceView() {
    document.getElementById("surface-joystick")?.remove();
    stick.x = stick.y = 0;
    wallMesh = null;
    skyScene?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    skyScene = null;
    surfaceActive = false;
    if (surfaceAnimId) cancelAnimationFrame(surfaceAnimId);
    if (typeof boundLookCleanup === "function") {
      boundLookCleanup();
      boundLookCleanup = null;
    }
    keysPressed.clear();
    window.removeEventListener("resize", onSurfaceResize);

    if (surfaceScene) {
      surfaceScene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
    if (surfaceRenderer) {
      surfaceRenderer.dispose();
      surfaceRenderer = null;
    }
    surfaceCanvas?.remove();
    document.getElementById("btn-exit-surface")?.remove();
    document.getElementById("surface-info-overlay")?.remove();

    surfaceCanvas = null;
    surfaceScene = null;
    surfaceCamera = null;
    currentProfile = null;
    currentGroundMesh = null;
    lookYaw = 0;
    lookPitch = 0.12;
    clouds = [];
    trees = [];
    props = [];
    stormBands = [];
  }

  const NOISE_GLSL = `
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.0), f.x), f.y); }
    float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<4;i++){ v += a*noise(p); p *= 2.07; a *= 0.5; } return v; }
  `;

  function createFlowMaterial(profile, isLava) {
    const light = Math.max(0.4, Math.min(1, Math.pow(profile.irradianceRatio, 0.2)));
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: timeUniform, uSeed: { value: Math.random() * 100 }, uLight: { value: light },
        uA: { value: new THREE.Color(profile.ground) }, uB: { value: new THREE.Color(profile.secondary) },
        uFog: { value: new THREE.Color(profile.skyHorizon) }
      },
      vertexShader: NOISE_GLSL + `
        uniform float uTime, uSeed;
        varying vec3 vW; varying vec3 vView;
        void main(){
          vec3 p = position;
          ${isLava ? "" : "p.z += (fbm(p.xy * 0.035 + uSeed + vec2(uTime * 0.12, 0.0)) - 0.5) * 3.6;"}
          vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
          vec4 mv = viewMatrix * w; vView = mv.xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: NOISE_GLSL + (isLava ? `
        uniform float uTime, uSeed;
        uniform vec3 uFog;
        varying vec3 vW; varying vec3 vView;
        void main(){
          vec2 p = vW.xz * 0.09 + uSeed;
          p += vec2(fbm(p * 0.8), fbm(p * 0.8 + 7.3)) * 1.6;
          vec2 i = floor(p), f = fract(p);
          float d1 = 8.0, d2 = 8.0;
          for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
            vec2 g = vec2(x, y), o = vec2(hash(i+g), hash(i+g+19.7));
            float d = length(g + o - f);
            if(d < d1){ d2 = d1; d1 = d; } else if(d < d2) d2 = d;
          }
          float crack = 1.0 - smoothstep(0.02, 0.22, d2 - d1);
          float river = 1.0 - smoothstep(0.015, 0.07, abs(fbm(p * 0.22 + 3.0) - 0.5));
          float flow = fbm(p * 2.5 - vec2(uTime * 0.25, uTime * 0.12));
          float hot = max(crack * (0.45 + flow), river * (0.7 + flow * 0.8));
          vec3 rock = vec3(0.07, 0.035, 0.03) * (0.6 + fbm(p * 6.0));
          vec3 lava = mix(vec3(0.75, 0.07, 0.0), vec3(1.0, 0.75, 0.15), smoothstep(0.5, 1.2, hot));
          vec3 col = mix(rock, lava, clamp(hot, 0.0, 1.0));
          float fog = 1.0 - exp(-pow(length(vView) * 0.0018, 2.0));
          gl_FragColor = vec4(mix(col, uFog, fog), 1.0);
        }` : `
        uniform float uTime, uSeed, uLight;
        uniform vec3 uA, uB, uFog;
        varying vec3 vW; varying vec3 vView;
        void main(){
          vec2 p = vW.xz * 0.018 + uSeed;
          vec2 q = vec2(fbm(p + uTime * 0.05), fbm(p + 5.2 - uTime * 0.04));
          float n = fbm(p + q * 2.5 + vec2(uTime * 0.09, 0.0));
          float band = 0.5 + 0.5 * sin(p.y * 3.0 + n * 6.0);
          vec3 col = mix(uA * 0.65, uB, band);
          col = mix(col, vec3(1.0, 0.95, 0.85), smoothstep(0.55, 0.8, n) * 0.55);
          float fog = 1.0 - exp(-pow(length(vView) * 0.0021, 2.0));
          gl_FragColor = vec4(mix(col * uLight, uFog * uLight, fog), 1.0);
        }`)
    });
  }

  let wallMesh = null;
  const stick = { x: 0, y: 0 };

  let skyScene = null, skyCamera = null;

  function widePlane(segments, textureSpan) {
    const geo = new THREE.PlaneGeometry(2, 2, segments, segments);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    const warp = (u) => 2200 * (0.35 * u + 0.65 * u * u * u);
    for (let i = 0; i < pos.count; i++) {
      const x = warp(pos.getX(i)), y = warp(pos.getY(i));
      pos.setXY(i, x, y);
      uv.setXY(i, x / textureSpan + 0.5, y / textureSpan + 0.5);
    }
    return geo;
  }

  function initSurfaceScene(profile) {
    const w = window.innerWidth;
    const h = window.innerHeight;

    surfaceRenderer = new THREE.WebGLRenderer({ canvas: surfaceCanvas, antialias: true });
    surfaceRenderer.setSize(w, h);
    surfaceRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    surfaceRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    surfaceRenderer.toneMappingExposure = profile.exposure;

    surfaceScene = new THREE.Scene();
    skyScene = new THREE.Scene();
    surfaceRenderer.autoClear = false;
    const fogDensity = profile.atmosphere === "none"
      ? 0.00035
      : profile.isGas
        ? 0.0021
        : profile.oceanOnly
          ? 0.0018
          : 0.0022;
    surfaceScene.fog = new THREE.FogExp2(new THREE.Color(profile.skyHorizon), fogDensity);
    skyScene.fog = surfaceScene.fog;

    surfaceCamera = new THREE.PerspectiveCamera(72, w / h, 0.1, 2400);
    const startY = sampleTerrainHeight(0, 0, profile) + (profile.oceanOnly ? 2.4 : profile.biome === "cratered" ? 9 : 4.2);
    surfaceCamera.position.set(0, startY, 0);

    // === GROUND / OCEAN ===
    const groundTex = createGroundTexture(profile);
    if (!profile.oceanOnly) {
      const groundSegments = profile.isGas ? 300 : 360;
      const groundGeo = widePlane(groundSegments, 1400);
      const pos = groundGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const worldX = pos.getX(i);
        const worldZ = -pos.getY(i);
        pos.setZ(i, sampleTerrainHeight(worldX, worldZ, profile));
      }
      groundGeo.computeVertexNormals();
      if (!profile.isGas) paintTerrain(groundGeo, profile);

      const groundMat = profile.isGas || profile.biome === "lava"
        ? createFlowMaterial(profile, !profile.isGas)
        : new THREE.MeshStandardMaterial({
        map: groundTex,
        vertexColors: true,
        roughness: profile.isGas ? 0.98 : 0.9,
        metalness: profile.biome === "lava" ? 0.15 : 0.03,
        emissive: profile.biome === "lava" ? new THREE.Color(0x6b1d0b) : new THREE.Color(0x000000),
        emissiveIntensity: profile.biome === "lava" ? 0.65 : 0
      });
      if (profile.biome === "ice_world" || profile.biome === "tundra_world") {
        const ice = profile.biome === "ice_world";
        groundMat.color.setRGB(ice ? 2.1 : 1.45, ice ? 2.35 : 1.6, ice ? 2.6 : 1.8);
        groundMat.emissive.setHex(ice ? 0x223f55 : 0x0f1d28);
        groundMat.emissiveIntensity = 1;
      }
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      surfaceScene.add(ground);
      currentGroundMesh = ground;
    }

    if (profile.hasWaves) {
      const waveGeo = widePlane(180, 1400);
      const waveMat = new THREE.MeshStandardMaterial({
        color: profile.oceanOnly ? 0x0e4f7a : 0x165a8a,
        transparent: !profile.oceanOnly,
        opacity: profile.oceanOnly ? 1.0 : 0.72,
        roughness: 0.34,
        metalness: 0.18
      });
      const [waterNormal, waterFoam] = createWaterTextures();
      waveMat.normalMap = waterNormal;
      waveMat.normalScale.set(0.9, 0.9);
      waveMat.map = waterFoam;
      waveMat.color.multiplyScalar(1.55);
      if (profile.isEarth) { // น้ำแม่น้ำ: ใส ระลอกเล็ก สะท้อนสีฟ้า
        waveMat.map = null;
        waveMat.color.set(0x2f6f73);
        waveMat.emissive.set(profile.skyHorizon).multiplyScalar(0.12);
        waveMat.roughness = 0.14;
        waveMat.metalness = 0.3;
        waveMat.opacity = 0.8;
        waveMat.normalScale.set(0.35, 0.35);
        waterNormal.repeat.set(110, 110);
      }
      waveMesh = new THREE.Mesh(waveGeo, waveMat);
      waveMesh.rotation.x = -Math.PI / 2;
      waveMesh.position.y = profile.oceanOnly ? 0 : 0.2;
      surfaceScene.add(waveMesh);
    }

    // === TREES (Earth only) ===
    if (profile.hasTrees) {
      for (let i = 0; i < 260; i++) {
        const tx = (Math.random() - 0.5) * 1400;
        const tz = (Math.random() - 0.5) * 1400;
        if (Math.hypot(tx, tz) < 16 || riverOffset(tx, tz) < 20) continue;
        const tree = createTree();
        tree.position.set(tx, sampleTerrainHeight(tx, tz, profile), tz);
        surfaceScene.add(tree);
        trees.push(tree);
      }
    }

    // === ROCKS (Solid non-ocean, non-Earth) ===
    if (profile.solid && !profile.oceanOnly && !profile.isEarth) {
      for (let i = 0; i < 190; i++) {
        const rx = (Math.random() - 0.5) * 1300;
        const rz = (Math.random() - 0.5) * 1300;
        if (Math.hypot(rx, rz) < 14) continue;
        const rock = createRock(profile);
        rock.scale.multiplyScalar(0.55);
        rock.position.set(rx, sampleTerrainHeight(rx, rz, profile) + 0.3, rz);
        surfaceScene.add(rock);
        props.push(rock);
      }
    }

    // === ICE SPIRES ===
    if (profile.biome === "ice_world" || profile.biome === "tundra_world") {
      const rand = seededRandom("ice" + profile.seedName);
      const count = profile.biome === "ice_world" ? 220 : 80;
      for (let i = 0; i < count; i++) {
        const x = (rand() - 0.5) * 1100, z = (rand() - 0.5) * 1100;
        if (Math.hypot(x, z) < 18) continue;
        const shard = createIceShard(rand);
        shard.position.set(x, sampleTerrainHeight(x, z, profile) - 0.4, z);
        surfaceScene.add(shard);
        props.push(shard);
      }
    }

    // === SKY ===
    const skyGeo = new THREE.SphereGeometry(1100, 44, 32);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(profile.sky) },
        uHorizon: { value: new THREE.Color(profile.skyHorizon) },
        uBottom: { value: new THREE.Color(profile.isGas ? profile.sky : "#05070d") },
        uIrradiance: { value: profile.atmosphere === "none" ? 0.05 : Math.max(0.08, Math.min(1.0, Math.pow(profile.irradianceRatio, 0.25))) }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uBottom;
        uniform float uIrradiance;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = h > 0.0
            ? mix(uHorizon, uTop, pow(max(h, 0.0), 0.45))
            : mix(uHorizon, uBottom, pow(max(-h, 0.0), 0.35));
          gl_FragColor = vec4(col * uIrradiance, 1.0);
        }
      `
    });
    skyScene.add(new THREE.Mesh(skyGeo, skyMat));

    // === STAR (proportional angular size + inverse-square halo) ===
    const starDist = 560;
    const clampedDeg = Math.max(0.18, Math.min(24, profile.angularDiameterDeg || 0.53));
    const starRadius = Math.max(2.2, starDist * Math.tan((clampedDeg * 0.5) * (Math.PI / 180)));
    const starCoreColor = new THREE.Color(profile.starColor).lerp(new THREE.Color(0xffffff), 0.85);

    const star = new THREE.Mesh(
      new THREE.SphereGeometry(starRadius, 32, 24),
      new THREE.MeshBasicMaterial({ color: starCoreColor, fog: false, toneMapped: false, transparent: true, depthWrite: false })
    );
    star.position.set(0, 155, -starDist);
    skyScene.add(star);

    const haloTex = createRadialHaloTexture(profile.starColor);
    const haloOpacity = Math.max(0.08, Math.min(0.88, 0.25 + Math.log10(1 + profile.irradianceRatio * 10) * 0.35));
    const haloSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      opacity: haloOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false
    }));
    haloSprite.scale.set(starRadius * 5.2, starRadius * 5.2, 1);
    haloSprite.position.copy(star.position);
    skyScene.add(haloSprite);
    const core = new THREE.Sprite(haloSprite.material.clone()); // แสงจ้ารอบดวง
    core.material.opacity = 0.9;
    core.scale.set(starRadius * 2.8, starRadius * 2.8, 1);
    core.position.copy(star.position);
    skyScene.add(core);
    star.renderOrder = 2;
    haloSprite.renderOrder = core.renderOrder = 3;

    // === LIGHTING ===
    const sunLight = new THREE.DirectionalLight(new THREE.Color(profile.starColor).lerp(new THREE.Color(0xffffff), 0.45), profile.directLightIntensity);
    sunLight.position.copy(star.position);
    surfaceScene.add(sunLight);

    const ambientColor = profile.atmosphere === "none" ? 0x2a2e38 : 0x7a8a9c;
    surfaceScene.add(new THREE.AmbientLight(ambientColor, profile.ambientLightIntensity));

    // === CLOUDS / GAS MIST ===
    if (profile.hasClouds) {
      const cloudTex = createCloudTexture();
      const count = profile.isGas ? 36 : 24;
      for (let i = 0; i < count; i++) {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: cloudTex,
          color: profile.isGas
            ? new THREE.Color(profile.secondary || profile.skyHorizon)
            : profile.biome === "venus"
              ? 0xf2c879
              : 0xf4f7fb,
          transparent: true,
          opacity: profile.isGas ? 0.32 + Math.random() * 0.2 : 0.22 + Math.random() * 0.16,
          depthWrite: false
        }));
        const cw = profile.isGas ? 180 + Math.random() * 240 : 95 + Math.random() * 145;
        const ch = profile.isGas ? 48 + Math.random() * 65 : 22 + Math.random() * 30;
        sprite.scale.set(cw, ch, 1);
        sprite.position.set(
          (Math.random() - 0.5) * 760,
          profile.isGas ? 18 + Math.random() * 140 : 75 + Math.random() * 95,
          -90 - Math.random() * 540
        );
        sprite.userData.speed = (0.18 + Math.random() * 0.34) * (profile.wind || 0.3);
        skyScene.add(sprite);
        clouds.push(sprite);
      }
    }

    // === RING ARCH ===
    if (profile.ringStyle) skyScene.add(createRingArch(profile));

    // === DUST / POWDER PARTICLES ===
    if (profile.hasDust && !profile.isGas) {
      const dustGeo = new THREE.BufferGeometry();
      const dustCount = profile.isGas ? 1800 : 1200;
      const dustPos = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3] = (Math.random() - 0.5) * 520;
        dustPos[i * 3 + 1] = Math.random() * (profile.isGas ? 85 : 38);
        dustPos[i * 3 + 2] = (Math.random() - 0.5) * 520;
      }
      dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
      const dustMat = new THREE.PointsMaterial({
        color: profile.isGas
          ? new THREE.Color(profile.skyHorizon)
          : profile.biome === "mars"
            ? 0xc77a52
            : 0xb5956b,
        size: 0.3,
        map: createRadialHaloTexture("#ffffff"),
        depthWrite: false,
        transparent: true,
        opacity: profile.isGas ? 0.45 : 0.38
      });
      dustParticles = new THREE.Points(dustGeo, dustMat);
      surfaceScene.add(dustParticles);
    }

    // === RAIN ===
    if (profile.hasRain) {
      const rainGeo = new THREE.BufferGeometry();
      const rainCount = 950;
      const rainPos = new Float32Array(rainCount * 3);
      for (let i = 0; i < rainCount; i++) {
        rainPos[i * 3] = (Math.random() - 0.5) * 350;
        rainPos[i * 3 + 1] = Math.random() * 75;
        rainPos[i * 3 + 2] = (Math.random() - 0.5) * 350;
      }
      rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
      const rainMat = new THREE.PointsMaterial({
        color: 0xb8d4eb,
        size: 0.16,
        transparent: true,
        opacity: 0.45
      });
      rainParticles = new THREE.Points(rainGeo, rainMat);
      surfaceScene.add(rainParticles);
    }

    wallMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(profile.walkLimit + 2, profile.walkLimit + 2, 90, 96, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    surfaceScene.add(wallMesh);

    window.addEventListener("resize", onSurfaceResize);
  }

  function onSurfaceResize() {
    if (!surfaceRenderer || !surfaceCamera) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    surfaceCamera.aspect = w / h;
    surfaceCamera.updateProjectionMatrix();
    surfaceRenderer.setSize(w, h);
  }

  function createJoystick() {
    if (!("ontouchstart" in window) && !navigator.maxTouchPoints) return;
    const base = document.createElement("div"), knob = document.createElement("div");
    base.id = "surface-joystick";
    base.style.cssText = "position:fixed;left:calc(24px + env(safe-area-inset-left,0px));bottom:calc(28px + env(safe-area-inset-bottom,0px));width:128px;height:128px;border-radius:50%;background:rgba(15,23,42,.45);border:2px solid rgba(255,255,255,.35);z-index:85;touch-action:none;user-select:none;-webkit-user-select:none;";
    knob.style.cssText = "position:absolute;left:36px;top:36px;width:52px;height:52px;border-radius:50%;background:rgba(255,255,255,.75);pointer-events:none;";
    base.appendChild(knob);
    let id = null;
    const move = (e) => {
      if (e.pointerId !== id) return;
      const r = base.getBoundingClientRect();
      let x = (e.clientX - r.left - 64) / 48, y = (e.clientY - r.top - 64) / 48;
      const m = Math.max(1, Math.hypot(x, y));
      stick.x = x / m; stick.y = y / m;
      knob.style.transform = `translate(${stick.x * 40}px,${stick.y * 40}px)`;
    };
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null; stick.x = stick.y = 0; knob.style.transform = "";
    };
    base.addEventListener("pointerdown", (e) => { e.preventDefault(); id = e.pointerId; base.setPointerCapture(id); move(e); });
    base.addEventListener("pointermove", move);
    base.addEventListener("pointerup", end);
    base.addEventListener("pointercancel", end);
    document.body.appendChild(base);
  }

  function bindLookControls() {
    const el = surfaceCanvas;
    if (!el) return;

    const onDown = (e) => {
      isDragging = true;
      const p = e.targetTouches ? e.targetTouches[0] : e;
      lastPointer.x = p.clientX;
      lastPointer.y = p.clientY;
      el.style.cursor = "grabbing";
    };
    const onMove = (e) => {
      if (!isDragging) return;
      const p = e.targetTouches ? e.targetTouches[0] : e;
      const dx = p.clientX - lastPointer.x;
      const dy = p.clientY - lastPointer.y;
      lookYaw += dx * 0.004;
      lookPitch = Math.max(-0.65, Math.min(1.15, lookPitch - dy * 0.003));
      lastPointer.x = p.clientX;
      lastPointer.y = p.clientY;
    };
    const onUp = () => {
      isDragging = false;
      if (el) el.style.cursor = "grab";
    };
    const onKeyDown = (e) => keysPressed.add(e.code);
    const onKeyUp = (e) => keysPressed.delete(e.code);

    el.addEventListener("mousedown", onDown);
    el.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    el.addEventListener("touchstart", onDown, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    boundLookCleanup = () => {
      el.removeEventListener("mousedown", onDown);
      el.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      el.removeEventListener("touchstart", onDown);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }

  function startSurfaceLoop() {
    let t = 0;
    function loop() {
      if (!surfaceActive || !surfaceRenderer) return;
      surfaceAnimId = requestAnimationFrame(loop);
      t += 0.016;
      timeUniform.value = t;
      windOffset += 0.02;

      const profile = currentProfile;
      const cy = Math.cos(lookYaw);
      const sy = Math.sin(lookYaw);
      const cp = Math.cos(lookPitch);
      const sp = Math.sin(lookPitch);
      const forward = new THREE.Vector3(sy, 0, -cy).normalize();
      const right = new THREE.Vector3(cy, 0, sy).normalize();

      const moveSpeed = 0.45;
      if (keysPressed.has("KeyW") || keysPressed.has("ArrowUp")) surfaceCamera.position.addScaledVector(forward, moveSpeed);
      if (keysPressed.has("KeyS") || keysPressed.has("ArrowDown")) surfaceCamera.position.addScaledVector(forward, -moveSpeed);
      if (keysPressed.has("KeyD") || keysPressed.has("ArrowRight")) surfaceCamera.position.addScaledVector(right, moveSpeed);
      if (keysPressed.has("KeyA") || keysPressed.has("ArrowLeft")) surfaceCamera.position.addScaledVector(right, -moveSpeed);

      surfaceCamera.position.addScaledVector(forward, -stick.y * moveSpeed);
      surfaceCamera.position.addScaledVector(right, stick.x * moveSpeed);

      if (profile) {
        const p = surfaceCamera.position, d = Math.hypot(p.x, p.z), lim = profile.walkLimit;
        if (d > lim) { p.x *= lim / d; p.z *= lim / d; }
        if (wallMesh) wallMesh.material.opacity = Math.max(0, Math.min(1, (d - lim + 15) / 15)) * 0.16;
        const groundY = sampleTerrainHeight(surfaceCamera.position.x, surfaceCamera.position.z, profile);
        const eyeHeight = profile.oceanOnly ? 2.4 : profile.biome === "cratered" ? 9 : 4.2;
        surfaceCamera.position.y = profile.isEarth ? Math.max(groundY, WATER_Y) + 2.4 : groundY + eyeHeight;
      }

      clouds.forEach((c) => {
        c.position.x += c.userData.speed * 0.35;
        if (c.position.x > 460) c.position.x = -460;
      });

      if (waveMesh) {
        const wp = waveMesh.geometry.attributes.position;
        const amp = profile?.oceanOnly ? 0.75 : 0.06;
        const maps = waveMesh.material;
        if (maps.normalMap) { maps.normalMap.offset.set(profile.isEarth ? 0 : t * 0.012, profile.isEarth ? t * 0.45 : t * 0.028);
          if (maps.map) maps.map.offset.copy(maps.normalMap.offset); }
        for (let i = 0; i < wp.count; i++) {
          const x = wp.getX(i);
          const z = -wp.getY(i);
          wp.setZ(i, (Math.sin(x * 0.11 + t * 1.3) * Math.cos(z * 0.09 + t * 0.9) + 0.55 * Math.sin((x + z) * 0.21 + t * 2.1)) * amp);
        }
        wp.needsUpdate = true;
        waveMesh.geometry.computeVertexNormals();
      }

      if (dustParticles) {
        const dp = dustParticles.geometry.attributes.position;
        for (let i = 0; i < dp.count; i++) {
          dp.setX(i, dp.getX(i) + 0.14);
          if (dp.getX(i) > 260) dp.setX(i, -260);
          dp.setY(i, dp.getY(i) + Math.sin(t + i) * 0.015);
        }
        dp.needsUpdate = true;
      }

      if (rainParticles) {
        const rp = rainParticles.geometry.attributes.position;
        for (let i = 0; i < rp.count; i++) {
          rp.setY(i, rp.getY(i) - 0.9);
          if (rp.getY(i) < 0) rp.setY(i, 70 + Math.random() * 20);
        }
        rp.needsUpdate = true;
      }

      stormBands.forEach((b) => {
        b.position.x += b.userData.speed * 0.3;
        if (b.position.x > 260) b.position.x = -260;
      });

      const dir = new THREE.Vector3(sy * cp, sp, -cy * cp);
      surfaceCamera.lookAt(
        surfaceCamera.position.x + dir.x,
        surfaceCamera.position.y + dir.y,
        surfaceCamera.position.z + dir.z
      );

      if (!skyCamera) skyCamera = new THREE.PerspectiveCamera();
      skyCamera.copy(surfaceCamera);
      skyCamera.position.set(0, surfaceCamera.position.y, 0);
      skyCamera.updateMatrixWorld();
      [dustParticles, rainParticles].forEach((o) => o && o.position.set(surfaceCamera.position.x, 0, surfaceCamera.position.z));
      surfaceRenderer.clear();
      surfaceRenderer.render(skyScene, skyCamera);
      surfaceRenderer.clearDepth();
      surfaceRenderer.render(surfaceScene, surfaceCamera);
    }
    loop();
  }

  window.enterSurfaceView = enterSurfaceView;
  window.exitSurfaceView = exitSurfaceView;
})();
