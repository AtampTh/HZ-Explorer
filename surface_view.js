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
    if (!isEarth && biome !== "cratered" && planetColor && /^#[0-9a-f]{6}$/i.test(planetColor)) {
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
    const directLightIntensity = Math.max(0.015, Math.min(8.5, rawLightScale * 2.4));
    const ambientLightIntensity = base.atmosphere === "none"
      ? Math.max(0.04, Math.min(0.45, Math.pow(irradianceRatio, 0.35) * 0.28))
      : Math.max(0.08, Math.min(0.95, Math.pow(irradianceRatio, 0.28) * 0.55));
    const exposure = Math.max(0.32, Math.min(1.35, 0.52 + Math.log10(1 + irradianceRatio * 3.0) * 0.42));

    return {
      ...base,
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

    // Craters for cratered/rocky/mars/ice worlds
    if (profile.hasCraters) {
      const craters = profile.biome === "cratered" ? 36 : 14;
      for (let i = 0; i < craters; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const r = 8 + Math.random() * 34;
        ctx.strokeStyle = "rgba(0,0,0,0.32)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.beginPath();
        ctx.arc(x - r * 0.15, y - r * 0.15, r * 0.92, Math.PI * 0.8, Math.PI * 1.8);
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
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d");
    const rgb = hexToRgb(hex);
    const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.25, `rgba(${rgb.r},${rgb.g},${rgb.b},0.55)`);
    g.addColorStop(0.65, `rgba(${rgb.r},${rgb.g},${rgb.b},0.16)`);
    g.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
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
  function sampleTerrainHeight(x, z, profile) {
    if (profile.oceanOnly || profile.isGas) return 0;

    const dist = Math.hypot(x, z);
    const amp = profile.terrainAmp ?? 3.5;

    let h = 0;
    h += Math.sin(x * 0.018) * Math.cos(z * 0.016) * (amp * 0.55);
    h += Math.sin(x * 0.055 + z * 0.047) * (amp * 0.22);
    h += Math.cos(x * 0.13 - z * 0.11) * (amp * 0.08);

    const flatten = Math.min(1, Math.max(0, (dist - 14) / 38));
    h *= (0.2 + 0.8 * flatten);

    if (profile.hasCraters) {
      for (let c = 0; c < 8; c++) {
        const cx = Math.sin(c * 13.1) * 280;
        const cz = Math.cos(c * 10.3) * 280;
        const cd = Math.hypot(x - cx, z - cz);
        const r = 28 + c * 9;
        if (cd < r) {
          const t = cd / r;
          h -= Math.cos(t * Math.PI * 0.5) * (profile.biome === "cratered" ? 4.2 : 2.1);
        }
      }
    }
    return h;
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
      <div class="text-[10px] text-slate-400 mt-1">ลากเพื่อมอง • WASD / ลูกศรเพื่อเดิน</div>
    `;
    document.body.appendChild(info);

    initSurfaceScene(profile);
    startSurfaceLoop();
    bindLookControls();
  }

  function exitSurfaceView() {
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

  function initSurfaceScene(profile) {
    const w = window.innerWidth;
    const h = window.innerHeight;

    surfaceRenderer = new THREE.WebGLRenderer({ canvas: surfaceCanvas, antialias: true });
    surfaceRenderer.setSize(w, h);
    surfaceRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    surfaceRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    surfaceRenderer.toneMappingExposure = profile.exposure;

    surfaceScene = new THREE.Scene();
    const fogDensity = profile.atmosphere === "none"
      ? 0.00035
      : profile.isGas
        ? 0.0038
        : profile.oceanOnly
          ? 0.0018
          : 0.0022;
    surfaceScene.fog = new THREE.FogExp2(new THREE.Color(profile.skyHorizon), fogDensity);

    surfaceCamera = new THREE.PerspectiveCamera(72, w / h, 0.1, 2400);
    const startY = sampleTerrainHeight(0, 0, profile) + (profile.oceanOnly ? 2.4 : 4.2);
    surfaceCamera.position.set(0, startY, 0);

    // === GROUND / OCEAN ===
    const groundTex = createGroundTexture(profile);
    if (!profile.oceanOnly) {
      const groundGeo = new THREE.PlaneGeometry(1400, 1400, 140, 140);
      const pos = groundGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const worldX = pos.getX(i);
        const worldZ = -pos.getY(i);
        pos.setZ(i, sampleTerrainHeight(worldX, worldZ, profile));
      }
      groundGeo.computeVertexNormals();

      const groundMat = new THREE.MeshStandardMaterial({
        map: groundTex,
        roughness: profile.isGas ? 0.98 : 0.9,
        metalness: profile.biome === "lava" ? 0.15 : 0.03,
        emissive: profile.biome === "lava" ? new THREE.Color(0x6b1d0b) : new THREE.Color(0x000000),
        emissiveIntensity: profile.biome === "lava" ? 0.65 : 0
      });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      surfaceScene.add(ground);
      currentGroundMesh = ground;
    }

    if (profile.hasWaves) {
      const waveGeo = new THREE.PlaneGeometry(1400, 1400, 96, 96);
      const waveMat = new THREE.MeshStandardMaterial({
        color: profile.oceanOnly ? 0x0e4f7a : 0x165a8a,
        transparent: !profile.oceanOnly,
        opacity: profile.oceanOnly ? 1.0 : 0.72,
        roughness: 0.22,
        metalness: 0.18
      });
      waveMesh = new THREE.Mesh(waveGeo, waveMat);
      waveMesh.rotation.x = -Math.PI / 2;
      waveMesh.position.y = profile.oceanOnly ? 0 : 0.2;
      surfaceScene.add(waveMesh);
    }

    // === TREES (Earth only) ===
    if (profile.hasTrees) {
      for (let i = 0; i < 65; i++) {
        const tx = (Math.random() - 0.5) * 650;
        const tz = (Math.random() - 0.5) * 650;
        if (Math.hypot(tx, tz) < 16) continue;
        const tree = createTree();
        tree.position.set(tx, sampleTerrainHeight(tx, tz, profile), tz);
        surfaceScene.add(tree);
        trees.push(tree);
      }
    }

    // === ROCKS (Solid non-ocean, non-Earth) ===
    if (profile.solid && !profile.oceanOnly && !profile.isEarth) {
      for (let i = 0; i < 45; i++) {
        const rx = (Math.random() - 0.5) * 520;
        const rz = (Math.random() - 0.5) * 520;
        if (Math.hypot(rx, rz) < 14) continue;
        const rock = createRock(profile);
        rock.position.set(rx, sampleTerrainHeight(rx, rz, profile) + 0.3, rz);
        surfaceScene.add(rock);
        props.push(rock);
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
        uIrradiance: { value: profile.atmosphere === "none" ? 0.05 : Math.max(0.08, Math.min(1.4, Math.pow(profile.irradianceRatio, 0.25))) }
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
    surfaceScene.add(new THREE.Mesh(skyGeo, skyMat));

    // === STAR (proportional angular size + inverse-square halo) ===
    const starDist = 560;
    const clampedDeg = Math.max(0.18, Math.min(24, profile.angularDiameterDeg || 0.53));
    const starRadius = Math.max(2.2, starDist * Math.tan((clampedDeg * 0.5) * (Math.PI / 180)));
    const starCoreColor = new THREE.Color(profile.starColor).lerp(new THREE.Color(0xffffff), 0.45);

    const star = new THREE.Mesh(
      new THREE.SphereGeometry(starRadius, 32, 24),
      new THREE.MeshBasicMaterial({ color: starCoreColor, fog: false })
    );
    star.position.set(0, 155, -starDist);
    surfaceScene.add(star);

    const haloTex = createRadialHaloTexture(profile.starColor);
    const haloOpacity = Math.max(0.08, Math.min(0.88, 0.25 + Math.log10(1 + profile.irradianceRatio * 10) * 0.35));
    const haloSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      opacity: haloOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    }));
    haloSprite.scale.set(starRadius * 5.2, starRadius * 5.2, 1);
    haloSprite.position.copy(star.position);
    surfaceScene.add(haloSprite);

    // === LIGHTING ===
    const sunLight = new THREE.DirectionalLight(profile.starColor, profile.directLightIntensity);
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
        surfaceScene.add(sprite);
        clouds.push(sprite);
      }
    }

    // === GAS STORM BANDS ===
    if (profile.hasStorm) {
      for (let i = 0; i < 8; i++) {
        const band = new THREE.Mesh(
          new THREE.PlaneGeometry(920, 30 + Math.random() * 38),
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(profile.ground).offsetHSL(0, 0, (Math.random() - 0.5) * 0.2),
            transparent: true,
            opacity: 0.32 + Math.random() * 0.18,
            side: THREE.DoubleSide
          })
        );
        band.rotation.x = -Math.PI / 2;
        band.position.set(0, 14 + i * 14, -80 - i * 55);
        band.userData.speed = (0.35 + Math.random() * 0.55) * (profile.wind || 1);
        surfaceScene.add(band);
        stormBands.push(band);
      }
    }

    // === DUST / POWDER PARTICLES ===
    if (profile.hasDust) {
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
        size: profile.isGas ? 0.95 : 0.45,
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

  function bindLookControls() {
    const el = surfaceCanvas;
    if (!el) return;

    const onDown = (e) => {
      isDragging = true;
      const p = e.touches ? e.touches[0] : e;
      lastPointer.x = p.clientX;
      lastPointer.y = p.clientY;
      el.style.cursor = "grabbing";
    };
    const onMove = (e) => {
      if (!isDragging) return;
      const p = e.touches ? e.touches[0] : e;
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

      if (profile) {
        const groundY = sampleTerrainHeight(surfaceCamera.position.x, surfaceCamera.position.z, profile);
        const eyeHeight = profile.oceanOnly ? 2.4 : 4.2;
        surfaceCamera.position.y = groundY + eyeHeight;
      }

      clouds.forEach((c) => {
        c.position.x += c.userData.speed * 0.35;
        if (c.position.x > 460) c.position.x = -460;
      });

      if (waveMesh) {
        const wp = waveMesh.geometry.attributes.position;
        const amp = profile?.oceanOnly ? 0.55 : 0.25;
        for (let i = 0; i < wp.count; i++) {
          const x = wp.getX(i);
          const z = -wp.getY(i);
          wp.setZ(i, Math.sin(x * 0.05 + t * 1.1) * Math.cos(z * 0.04 + t * 0.8) * amp);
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

      surfaceRenderer.render(surfaceScene, surfaceCamera);
    }
    loop();
  }

  window.enterSurfaceView = enterSurfaceView;
  window.exitSurfaceView = exitSurfaceView;
})();
