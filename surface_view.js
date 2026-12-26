// ============================================================================
// PLANETARY SURFACE VIEWER (surface_view.js)
// Detailed Biome Sync: Radius (R⊕) + Temperature (K) + Orbital Angles (i, θ)
// + Multi-band Sky Rings + Realistic Craters/Mountains + Water Swells
// + Stellar Composition/Luminosity/Distance Lighting
// ============================================================================

(function () {
  if (window.__HZ_SURFACE_VIEW_LOADED__) return;
  window.__HZ_SURFACE_VIEW_LOADED__ = true;

  const state = {
    active: false,
    planet: null,
    system: null,
    biome: "temperate_rocky",
    seed: 1,
    yaw: 0.45,
    pitch: 0.22,
    dragging: false,
    lastX: 0,
    lastY: 0,
    pointerId: null,
    time: 0,
    rafId: null,
    wasPlayingBeforeOpen: false,
    cameraPreset: "horizon",
    hudVisible: true,
    textures: null,
    scene: null,
    camera: null,
    renderer: null,
    skyMesh: null,
    ringSkyGroup: null,
    terrainMesh: null,
    terrainBaseY: null,
    waterMesh: null,
    waterBasePos: null,
    cloudMesh: null,
    lavaMesh: null,
    sunMesh: null,
    sunHalo: null,
    sunLight: null,
    hemiLight: null,
    stars: null,
    structures: [],
    lightMetrics: null
  };

  function isEn() {
    return typeof currentLang !== "undefined" && currentLang === "en";
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || "world");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967296;
  }

  function seededRandom(seed) {
    let s = (seed * 2147483647) | 0;
    if (s <= 0) s = 1234567;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function extractNum(val) {
    if (typeof val === "number" && isFinite(val)) return val;
    if (val === null || val === undefined) return NaN;
    const m = String(val).match(/-?[0-9]+(?:\.[0-9]+)?/);
    return m ? parseFloat(m[0]) : NaN;
  }

  function parseTempK(planet) {
    if (!planet) return 288;
    if (typeof planet.tempK === "number" && isFinite(planet.tempK)) return planet.tempK;
    const raw = String(planet.temp || "");
    const m = raw.match(/([0-9]+(?:\.[0-9]+)?)/);
    if (m) {
      const val = parseFloat(m[1]);
      if (/°?\s*C/i.test(raw)) return val + 273.15;
      return val;
    }
    if (planet.habitable) return 280;
    const au = Number(planet.realDistAU || planet._resolvedAU || 1);
    return au > 0 ? Math.max(45, Math.min(2400, 279 / Math.sqrt(au))) : 300;
  }

  function parseRadiusEarth(planet) {
    if (!planet) return 1;
    if (typeof planet._parsedEarthR === "number" && planet._parsedEarthR > 0) return planet._parsedEarthR;
    if (typeof parsePlanetEarthRadius === "function") return parsePlanetEarthRadius(planet);
    const val = parseFloat(planet.realRadiusEarth || planet.pl_rade || 1);
    return isFinite(val) && val > 0 ? val : 1;
  }

  function tempToBlackbodyHex(tempK) {
    const t = Math.max(1800, Math.min(30000, tempK || 5778)) / 100;
    let r, g, b;
    if (t <= 66) {
      r = 255;
      g = 99.4708025861 * Math.log(t) - 161.1195681661;
      b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
    } else {
      r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
      g = 288.122169528 * Math.pow(t - 60, -0.0755148492);
      b = 255;
    }
    const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
    return (clamp(r) << 16) | (clamp(g) << 8) | clamp(b);
  }

  function computeStellarLightMetrics(planet, sys) {
    const star = sys?.star || {};
    const starTempK = extractNum(star.st_teff ?? star.temp);
    const validTempK = isFinite(starTempK) && starTempK > 1200 ? starTempK : 5778;

    let solarR = extractNum(star._parsedSolarR ?? star.realRadiusSolar ?? star.st_rad ?? star.radius);
    if (!isFinite(solarR) || solarR <= 0.01) {
      solarR = typeof parseStarSolarRadius === "function" ? parseStarSolarRadius(sys) : 1.0;
    }
    solarR = Math.max(0.05, Math.min(200, solarR));

    let lumSolar = extractNum(star.st_lum ?? star.luminositySolar ?? star.luminosity);
    if (!isFinite(lumSolar) || lumSolar <= 0) {
      // L / Lsun = (R / Rsun)^2 * (T / Tsun)^4
      lumSolar = Math.pow(solarR, 2) * Math.pow(validTempK / 5778, 4);
    }
    lumSolar = Math.max(1e-5, Math.min(1e6, lumSolar));

    let distAU = extractNum(planet?.realDistAU ?? planet?.pl_orbsmax ?? planet?._resolvedAU);
    if (!isFinite(distAU) || distAU <= 0.001) {
      distAU = typeof resolvePlanetAU === "function" && sys ? resolvePlanetAU(sys, planet) : 1.0;
    }
    distAU = Math.max(0.005, distAU);

    // Relative irradiance compared to Earth (1.0 = Earth flux)
    const fluxEarth = lumSolar / (distAU * distAU);
    const logFlux = Math.log10(Math.max(1e-4, fluxEarth));
    const normLight = Math.max(0.12, Math.min(2.4, 0.95 + logFlux * 0.42));

    let starColorHex = null;
    if (star.color && /^#?[0-9a-f]{6}$/i.test(String(star.color).trim())) {
      const clean = String(star.color).trim().replace(/^#/, "");
      starColorHex = parseInt(clean, 16);
    } else {
      starColorHex = tempToBlackbodyHex(validTempK);
    }

    const starColor = new THREE.Color(starColorHex);
    const sunTint = starColor.clone().lerp(new THREE.Color(0xffffff), 0.35);

    // Angular radius proxy scaled cleanly for sky dome
    const angularFactor = Math.atan2(solarR * 0.00465, distAU) * 180 / Math.PI;
    const sunRadius = Math.max(5.5, Math.min(44, 12 + angularFactor * 14));

    return {
      starTempK: validTempK,
      solarR,
      lumSolar,
      distAU,
      fluxEarth,
      normLight,
      starColorHex,
      sunTint,
      sunRadius
    };
  }

  function inferBiomeFromData(planet, sys) {
    if (typeof analyzePlanetComposition === "function") {
      const comp = analyzePlanetComposition(planet, sys);
      if (comp && comp.biome) return comp.biome;
    }
    const id = String(planet?.id || "").toLowerCase();
    const name = `${planet?.name || ""} ${planet?.nameEn || ""}`.toLowerCase();
    const r = parseRadiusEarth(planet);
    const tK = parseTempK(planet);
    const incDeg = Math.abs(Number(planet?._incDeg ?? 0));

    if (id === "earth" || /\bearth\b|โลก/.test(name)) return "earth";
    if (id === "mars" || /\bmars\b|อังคาร/.test(name)) return "mars";
    if (id === "venus" || /\bvenus\b|ศุกร์/.test(name)) return "venus";
    if (id === "mercury" || /\bmercury\b|พุธ/.test(name)) return "cratered";
    if (id === "jupiter" || /\bjupiter\b|พฤหัส/.test(name)) return "jupiter";
    if (id === "saturn" || /\bsaturn\b|เสาร์/.test(name)) return "saturn";
    if (id === "uranus" || /\buranus\b|ยูเรนัส/.test(name)) return incDeg >= 14 ? "high_tilt_ice_giant" : "uranus";
    if (id === "neptune" || /\bneptune\b|เนปจูน/.test(name)) return "neptune";
    if (r >= 6.2) {
      if (tK >= 1900) return "ultra_hot_jupiter";
      if (tK >= 1000) return "hot_jupiter";
      if (tK >= 400) return "warm_jupiter";
      return "gas_giant";
    }
    if (r >= 2.2) return incDeg >= 14 ? "high_tilt_ice_giant" : "ice_giant";
    if (tK >= 900) return "lava";
    if (tK > 470) return "venus";
    if (tK <= 165) return "ice_world";
    if (planet?.habitable) return "temperate_rocky";
    return "rocky";
  }

  function getSurfaceProfile(biome, planet, sys) {
    const tempK = Math.round(parseTempK(planet));
    const radiusE = parseRadiusEarth(planet);
    const incDeg = Number(planet?._incDeg ?? 0);
    const phaseDeg = (((Number(planet?.angle || 0) * 180 / Math.PI) % 360) + 360) % 360;
    const starColor = sys?.star?.color || "#ffd27d";

    const profiles = {
      earth: {
        labelTh: "โลก (Earth-like • ฟ้าคราม & พื้นดิน)",
        labelEn: "Earth-like (Azure Sky & Continents)",
        skyTop: 0x0b3d91, skyHorizon: 0x7cc6fe, fogColor: 0x6cb4ee, fogDensity: 0.0042,
        terrainLow: 0x2d6a4f, terrainMid: 0x4f772d, terrainHigh: 0x6c757d, snowColor: 0xf8fafc,
        waterColor: 0x0e5a8a, waterOpacity: 0.86, roughness: 0.78, hasWater: true, hasClouds: true,
        cloudOpacity: 0.34, sunSize: 16, starTint: 0xfff5dc, hasTerrain: true, hasSkyRings: false,
        structureType: "none"
      },
      ocean_world: {
        labelTh: "ดาวมหาสมุทร (Ocean World)",
        labelEn: "Ocean World (Deep Pelagic)",
        skyTop: 0x073b5c, skyHorizon: 0x4ea8de, fogColor: 0x3b8ec4, fogDensity: 0.0045,
        terrainLow: 0x0b4f6c, terrainMid: 0x1b6ca8, terrainHigh: 0x3a6073, snowColor: 0xe0f2fe,
        waterColor: 0x084c61, waterOpacity: 0.93, roughness: 0.65, hasWater: true, hasClouds: true,
        cloudOpacity: 0.42, sunSize: 15, starTint: 0xfff4d6, hasTerrain: true, hasSkyRings: false,
        structureType: "waves"
      },
      hycean_world: {
        labelTh: "ดาวไฮเชียน (Hycean • มหาสมุทรใต้ไฮโดรเจน)",
        labelEn: "Hycean World (H2 Ocean)",
        skyTop: 0x0c2d48, skyHorizon: 0x2e8bc0, fogColor: 0x246a96, fogDensity: 0.0052,
        terrainLow: 0x082032, terrainMid: 0x145374, terrainHigh: 0x2c3e50, snowColor: 0xbae6fd,
        waterColor: 0x063970, waterOpacity: 0.94, roughness: 0.58, hasWater: true, hasClouds: true,
        cloudOpacity: 0.30, sunSize: 17, starTint: 0xffd8a8, hasTerrain: true, hasSkyRings: false,
        structureType: "waves"
      },
      eyeball_world: {
        labelTh: "ดาวล็อกไทดัลแบบลูกตา (Eyeball World)",
        labelEn: "Tidally Locked Eyeball World",
        skyTop: 0x172554, skyHorizon: 0x60a5fa, fogColor: 0x475569, fogDensity: 0.0055,
        terrainLow: 0x1e3a5f, terrainMid: 0x4b5563, terrainHigh: 0xe2e8f0, snowColor: 0xf8fafc,
        waterColor: 0x0f4c81, waterOpacity: 0.76, roughness: 0.82, hasWater: true, hasClouds: true,
        cloudOpacity: 0.48, sunSize: 22, starTint: 0xffb38a, hasTerrain: true, hasSkyRings: false,
        structureType: "waves"
      },
      temperate_rocky: {
        labelTh: "ดาวหินเขตอบอุ่น (Temperate Rocky)",
        labelEn: "Temperate Rocky World",
        skyTop: 0x134e6f, skyHorizon: 0x79addc, fogColor: 0x6398c4, fogDensity: 0.0046,
        terrainLow: 0x3b6e5c, terrainMid: 0x6d6875, terrainHigh: 0x8d99ae, snowColor: 0xf1f5f9,
        waterColor: 0x1d5c7a, waterOpacity: 0.82, roughness: 0.82, hasWater: true, hasClouds: true,
        cloudOpacity: 0.28, sunSize: 15, starTint: 0xfff0cc, hasTerrain: true, hasSkyRings: false,
        structureType: "mountains"
      },
      arid_terran: {
        labelTh: "ดาวหินแห้งแล้ง (Arid Terrestrial)",
        labelEn: "Arid Terrestrial World",
        skyTop: 0x5c3a21, skyHorizon: 0xd4a373, fogColor: 0xc69463, fogDensity: 0.0062,
        terrainLow: 0x9c6644, terrainMid: 0xb07d4f, terrainHigh: 0x7f5539, snowColor: 0xede0d4,
        waterColor: 0x2b5b6c, waterOpacity: 0.65, roughness: 0.92, hasWater: false, hasClouds: true,
        cloudOpacity: 0.14, sunSize: 18, starTint: 0xffe4b5, hasTerrain: true, hasSkyRings: false,
        structureType: "mountains"
      },
      tundra_world: {
        labelTh: "ดาวหินเขตทุนดรา (Tundra World)",
        labelEn: "Tundra World",
        skyTop: 0x1e3a5f, skyHorizon: 0x94a3b8, fogColor: 0x7c8fa6, fogDensity: 0.0056,
        terrainLow: 0x475569, terrainMid: 0x64748b, terrainHigh: 0xcbd5e1, snowColor: 0xf8fafc,
        waterColor: 0x1e4e68, waterOpacity: 0.78, roughness: 0.86, hasWater: true, hasClouds: true,
        cloudOpacity: 0.35, sunSize: 13, starTint: 0xe2e8f0, hasTerrain: true, hasSkyRings: false,
        structureType: "ice_ridges"
      },
      mars: {
        labelTh: "ดาวอังคาร (Mars-like • ฝุ่นสนิมเหล็ก)",
        labelEn: "Mars-like (Iron Oxide Dunes)",
        skyTop: 0x4a251d, skyHorizon: 0xc97a54, fogColor: 0xb86b48, fogDensity: 0.0068,
        terrainLow: 0x6e2c1b, terrainMid: 0x9e472a, terrainHigh: 0x5c2b20, snowColor: 0xf1d5c8,
        waterColor: 0x3b231d, waterOpacity: 0.0, roughness: 0.94, hasWater: false, hasClouds: true,
        cloudOpacity: 0.12, sunSize: 10, starTint: 0xffd1b3, hasTerrain: true, hasSkyRings: false,
        structureType: "craters"
      },
      venus: {
        labelTh: "ดาวศุกร์ (Super-Venus • เรือนกระจก)",
        labelEn: "Super-Venus (Dense Greenhouse)",
        skyTop: 0x5c3c10, skyHorizon: 0xd9a13b, fogColor: 0xc9922e, fogDensity: 0.0115,
        terrainLow: 0x593a1e, terrainMid: 0x7d532b, terrainHigh: 0x9c6b3b, snowColor: 0xe6be73,
        waterColor: 0x593a1e, waterOpacity: 0.0, roughness: 0.92, hasWater: false, hasClouds: true,
        cloudOpacity: 0.65, sunSize: 24, starTint: 0xffcf70, hasTerrain: true, hasSkyRings: false,
        structureType: "mountains"
      },
      lava: {
        labelTh: "ดาวลาวา (Lava World • พื้นผิวหลอมเหลว)",
        labelEn: "Lava World (Molten Crust)",
        skyTop: 0x1a0505, skyHorizon: 0x7f1d1d, fogColor: 0x450a0a, fogDensity: 0.0075,
        terrainLow: 0x18181b, terrainMid: 0x27272a, terrainHigh: 0x3f3f46, snowColor: 0xf97316,
        waterColor: 0xff4500, waterOpacity: 0.95, roughness: 0.88, hasWater: false, hasClouds: true,
        cloudOpacity: 0.22, sunSize: 28, starTint: 0xff6b3d, hasTerrain: true, hasLava: true, hasSkyRings: false,
        structureType: "mountains"
      },
      cratered: {
        labelTh: "พื้นผิวหลุมอุกกาบาต (Airless Cratered)",
        labelEn: "Airless Cratered Surface",
        skyTop: 0x02040a, skyHorizon: 0x0f172a, fogColor: 0x050811, fogDensity: 0.0012,
        terrainLow: 0x3f3f46, terrainMid: 0x52525b, terrainHigh: 0x71717a, snowColor: 0xa1a1aa,
        waterColor: 0x000000, waterOpacity: 0, roughness: 0.96, hasWater: false, hasClouds: false,
        cloudOpacity: 0, sunSize: 20, starTint: 0xfff8e7, hasTerrain: true, hasSkyRings: false,
        structureType: "craters"
      },
      rocky: {
        labelTh: "ดาวเคราะห์หิน (Rocky World)",
        labelEn: "Rocky World",
        skyTop: 0x0f172a, skyHorizon: 0x475569, fogColor: 0x334155, fogDensity: 0.0045,
        terrainLow: 0x3f3f46, terrainMid: 0x57534e, terrainHigh: 0x78716c, snowColor: 0xd6d3d1,
        waterColor: 0x1e3a5f, waterOpacity: 0.0, roughness: 0.9, hasWater: false, hasClouds: false,
        cloudOpacity: 0, sunSize: 16, starTint: 0xfff2d6, hasTerrain: true, hasSkyRings: false,
        structureType: "craters"
      },
      ice_world: {
        labelTh: "โลกน้ำแข็ง (Ice World • ที่ราบธารน้ำแข็ง)",
        labelEn: "Ice World (Cryo Plains & Ridges)",
        skyTop: 0x0b2a4a, skyHorizon: 0x9be7ff, fogColor: 0x79cce8, fogDensity: 0.0048,
        terrainLow: 0x3a9ec9, terrainMid: 0x89d6f2, terrainHigh: 0xd8f5ff, snowColor: 0xffffff,
        waterColor: 0x0077b6, waterOpacity: 0.55, roughness: 0.42, hasWater: false, hasClouds: true,
        cloudOpacity: 0.24, sunSize: 12, starTint: 0xdff6ff, hasTerrain: true, hasSkyRings: false,
        structureType: "ice_ridges"
      },
      cryo_ocean_world: {
        labelTh: "มหาสมุทรใต้น้ำแข็ง (Cryo-Ocean World)",
        labelEn: "Cryo-Ocean World",
        skyTop: 0x0f2942, skyHorizon: 0x7dd3fc, fogColor: 0x67b7dc, fogDensity: 0.005,
        terrainLow: 0x38bdf8, terrainMid: 0x7dd3fc, terrainHigh: 0xe0f2fe, snowColor: 0xffffff,
        waterColor: 0x0369a1, waterOpacity: 0.72, roughness: 0.38, hasWater: true, hasClouds: true,
        cloudOpacity: 0.26, sunSize: 12, starTint: 0xe0f2fe, hasTerrain: true, hasSkyRings: false,
        structureType: "ice_ridges"
      },
      sub_neptune: {
        labelTh: "มินิเนปจูน (Sub-Neptune Cloud Deck)",
        labelEn: "Sub-Neptune Cloud Deck",
        skyTop: 0x162a4a, skyHorizon: 0x4f86c6, fogColor: 0x3a6ea5, fogDensity: 0.0072,
        terrainLow: 0x264653, terrainMid: 0x2a9d8f, terrainHigh: 0x8ecae6, snowColor: 0xcaf0f8,
        waterColor: 0x1d3557, waterOpacity: 0.0, roughness: 0.6, hasWater: false, hasClouds: true,
        cloudOpacity: 0.55, sunSize: 15, starTint: 0xbde0fe, hasTerrain: false, hasSkyRings: true,
        ringColor: 0x9be3ec, structureType: "bands"
      },
      uranus: {
        labelTh: "ชั้นเมฆดาวยูเรนัส (Uranian Rings)",
        labelEn: "Uranian Cyan Sky & Rings",
        skyTop: 0x164e63, skyHorizon: 0x67e8f9, fogColor: 0x38bdf8, fogDensity: 0.0058,
        terrainLow: 0x0e7490, terrainMid: 0x22d3ee, terrainHigh: 0xa5f3fc, snowColor: 0xecfeff,
        waterColor: 0x0891b2, waterOpacity: 0.0, roughness: 0.55, hasWater: false, hasClouds: true,
        cloudOpacity: 0.45, sunSize: 10, starTint: 0xcffafe, hasTerrain: false, hasSkyRings: true,
        ringColor: 0x9be3ec, structureType: "bands"
      },
      high_tilt_ice_giant: {
        labelTh: "ดาวน้ำแข็งยักษ์วงโคจรเอียงสูง (High-Tilt Ice Giant)",
        labelEn: "High-Tilt Ice Giant & Rings",
        skyTop: 0x134e4a, skyHorizon: 0x5eead4, fogColor: 0x2dd4bf, fogDensity: 0.006,
        terrainLow: 0x0f766e, terrainMid: 0x2dd4bf, terrainHigh: 0xccfbf1, snowColor: 0xf0fdfa,
        waterColor: 0x0d9488, waterOpacity: 0.0, roughness: 0.55, hasWater: false, hasClouds: true,
        cloudOpacity: 0.48, sunSize: 11, starTint: 0xccfbf1, hasTerrain: false, hasSkyRings: true,
        ringColor: 0x99f6e4, structureType: "bands"
      },
      neptune: {
        labelTh: "ชั้นเมฆดาวเนปจูน (Neptunian Storms)",
        labelEn: "Neptunian Storm Deck & Rings",
        skyTop: 0x0f172a, skyHorizon: 0x2563eb, fogColor: 0x1d4ed8, fogDensity: 0.0062,
        terrainLow: 0x1e3a8a, terrainMid: 0x2563eb, terrainHigh: 0x60a5fa, snowColor: 0xdbeafe,
        waterColor: 0x172554, waterOpacity: 0.0, roughness: 0.55, hasWater: false, hasClouds: true,
        cloudOpacity: 0.52, sunSize: 9, starTint: 0xbfdbfe, hasTerrain: false, hasSkyRings: true,
        ringColor: 0x93c5fd, structureType: "bands"
      },
      ice_giant: {
        labelTh: "ชั้นเมฆดาวน้ำแข็งยักษ์ (Ice Giant)",
        labelEn: "Ice Giant Cloud Deck & Rings",
        skyTop: 0x0c4a6e, skyHorizon: 0x38bdf8, fogColor: 0x0284c7, fogDensity: 0.0062,
        terrainLow: 0x075985, terrainMid: 0x0ea5e9, terrainHigh: 0x7dd3fc, snowColor: 0xe0f2fe,
        waterColor: 0x0369a1, waterOpacity: 0.0, roughness: 0.58, hasWater: false, hasClouds: true,
        cloudOpacity: 0.46, sunSize: 12, starTint: 0xe0f2fe, hasTerrain: false, hasSkyRings: true,
        ringColor: 0xbae6fd, structureType: "bands"
      },
      jupiter: {
        labelTh: "ชั้นเมฆดาวพฤหัสบดี (Jovian Bands & Rings)",
        labelEn: "Jovian Cloud Bands & Rings",
        skyTop: 0x451a03, skyHorizon: 0xd97706, fogColor: 0xb45309, fogDensity: 0.0065,
        terrainLow: 0x78350f, terrainMid: 0xd97706, terrainHigh: 0xfde68a, snowColor: 0xfef3c7,
        waterColor: 0x92400e, waterOpacity: 0.0, roughness: 0.62, hasWater: false, hasClouds: true,
        cloudOpacity: 0.56, sunSize: 11, starTint: 0xffedd5, hasTerrain: false, hasSkyRings: true,
        ringColor: 0xf5d0a9, structureType: "bands"
      },
      warm_jupiter: {
        labelTh: "ดาวพฤหัสอุ่น (Warm Jupiter Bands)",
        labelEn: "Warm Jupiter Cloud Deck & Rings",
        skyTop: 0x3f2e21, skyHorizon: 0xc27849, fogColor: 0x9c5d36, fogDensity: 0.0068,
        terrainLow: 0x5c3a21, terrainMid: 0xb06d42, terrainHigh: 0xe6be9a, snowColor: 0xf7e6d5,
        waterColor: 0x7c4d2b, waterOpacity: 0.0, roughness: 0.64, hasWater: false, hasClouds: true,
        cloudOpacity: 0.54, sunSize: 18, starTint: 0xffe4c4, hasTerrain: false, hasSkyRings: true,
        ringColor: 0xe6be9a, structureType: "bands"
      },
      hot_jupiter: {
        labelTh: "ดาวพฤหัสร้อนจัด (Hot Jupiter)",
        labelEn: "Hot Jupiter Atmosphere & Rings",
        skyTop: 0x4c1d1d, skyHorizon: 0xea580c, fogColor: 0xc2410c, fogDensity: 0.0072,
        terrainLow: 0x431407, terrainMid: 0x9a3412, terrainHigh: 0xfb923c, snowColor: 0xffedd5,
        waterColor: 0x7c2d12, waterOpacity: 0.0, roughness: 0.68, hasWater: false, hasClouds: true,
        cloudOpacity: 0.52, sunSize: 28, starTint: 0xff9a56, hasTerrain: false, hasSkyRings: true,
        ringColor: 0xfdba74, structureType: "bands"
      },
      ultra_hot_jupiter: {
        labelTh: "ดาวพฤหัสอุณหภูมิสุดขั้ว (Ultra-Hot Jupiter)",
        labelEn: "Ultra-Hot Jupiter Plasma Deck",
        skyTop: 0x3b0d1b, skyHorizon: 0xff5722, fogColor: 0xd84315, fogDensity: 0.0076,
        terrainLow: 0x2a0812, terrainMid: 0xb71c1c, terrainHigh: 0xffab40, snowColor: 0xfff3e0,
        waterColor: 0x880e4f, waterOpacity: 0.0, roughness: 0.72, hasWater: false, hasClouds: true,
        cloudOpacity: 0.5, sunSize: 34, starTint: 0xff7043, hasTerrain: false, hasSkyRings: true,
        ringColor: 0xffcc80, structureType: "bands"
      },
      saturn: {
        labelTh: "ชั้นเมฆดาวเสาร์ (Saturnian Sky & Rings)",
        labelEn: "Saturnian Golden Sky & Rings",
        skyTop: 0x422006, skyHorizon: 0xeab308, fogColor: 0xca8a04, fogDensity: 0.0062,
        terrainLow: 0x713f12, terrainMid: 0xeab308, terrainHigh: 0xfef08a, snowColor: 0xfef9c3,
        waterColor: 0x854d0e, waterOpacity: 0.0, roughness: 0.62, hasWater: false, hasClouds: true,
        cloudOpacity: 0.52, sunSize: 10, starTint: 0xfef08a, hasTerrain: false, hasSkyRings: true,
        ringColor: 0xf6e2b3, structureType: "bands"
      },
      gas_giant: {
        labelTh: "ดาวแก๊สยักษ์ (Gas Giant Cloud Deck & Rings)",
        labelEn: "Gas Giant Cloud Deck & Rings",
        skyTop: 0x311042, skyHorizon: 0xc084fc, fogColor: 0x9333ea, fogDensity: 0.0068,
        terrainLow: 0x581c87, terrainMid: 0xa855f7, terrainHigh: 0xe9d5ff, snowColor: 0xf3e8ff,
        waterColor: 0x6b21a8, waterOpacity: 0.0, roughness: 0.65, hasWater: false, hasClouds: true,
        cloudOpacity: 0.52, sunSize: 16, starTint: 0xf3e8ff, hasTerrain: false, hasSkyRings: true,
        ringColor: 0xe9d5ff, structureType: "bands"
      }
    };

    const profile = profiles[biome] || profiles.temperate_rocky;
    const isRingedBiome = Boolean(profile.hasSkyRings || planet?.hasRing);
    return {
      ...profile,
      hasSkyRings: isRingedBiome,
      ringColor: profile.ringColor || 0xf3dfb6,
      tempK,
      radiusE,
      incDeg,
      phaseDeg,
      starColor
    };
  }

  function createSkyRingTexture(profile) {
    const width = 1024;
    const height = 64;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(width, height);
    const data = img.data;

    const base = new THREE.Color(profile.ringColor || 0xf6e2b3);
    const bright = base.clone().lerp(new THREE.Color(0xffffff), 0.45);
    const dark = base.clone().multiplyScalar(0.38);

    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      // Multi-band Saturn-inspired ring profile with Cassini & Encke gaps
      let density = 0;
      let mixBright = 0.35;

      if (u < 0.14) {
        // C ring (translucent inner)
        density = 0.16 + 0.12 * Math.sin(u * 120);
        mixBright = 0.15;
      } else if (u < 0.52) {
        // B ring (dense, bright)
        const ripple = 0.5 + 0.5 * Math.sin(u * 290) * Math.cos(u * 95);
        density = 0.72 + ripple * 0.25;
        mixBright = 0.65 + ripple * 0.3;
      } else if (u < 0.585) {
        // Cassini Division gap
        density = 0.03;
      } else if (u < 0.86) {
        // A ring with Encke gap
        const encke = Math.exp(-Math.pow((u - 0.79) / 0.011, 2));
        const ripple = 0.5 + 0.5 * Math.sin(u * 240);
        density = (0.52 + ripple * 0.24) * (1 - encke * 0.88);
        mixBright = 0.45 + ripple * 0.25;
      } else if (u < 0.90) {
        density = 0.04;
      } else if (u < 0.96) {
        // F ring narrow strand
        density = Math.exp(-Math.pow((u - 0.93) / 0.018, 2)) * 0.68;
        mixBright = 0.8;
      }

      const col = dark.clone().lerp(base, 0.5).lerp(bright, Math.max(0, Math.min(1, mixBright)));
      const r = Math.round(col.r * 255);
      const g = Math.round(col.g * 255);
      const b = Math.round(col.b * 255);
      const a = Math.max(0, Math.min(255, Math.round(density * 235)));

      for (let y = 0; y < height; y++) {
        const edgeFade = Math.sin((y / (height - 1)) * Math.PI);
        const idx = (y * width + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = Math.round(a * (0.65 + 0.35 * edgeFade));
      }
    }

    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  function buildGasGiantSkyRings(profile, sunPos, lightMetrics) {
    if (!profile.hasSkyRings || !state.scene) return;
    const group = new THREE.Group();
    const ringTex = createSkyRingTexture(profile);

    // Wide curved annular sky ring spanning across the dome like standing on Saturn's cloud deck
    const innerR = 115;
    const outerR = 470;
    const geo = new THREE.RingGeometry(innerR, outerR, 144, 8);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const v = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const dist = Math.hypot(v.x, v.z);
      const radialT = Math.max(0, Math.min(1, (dist - innerR) / (outerR - innerR)));
      // Slight dome curvature so rings arch naturally over the horizon
      const archY = Math.sin(radialT * Math.PI) * 14;
      pos.setY(i, archY);
      uv.setXY(i, radialT, 0.5);
    }
    geo.computeVertexNormals();

    const sunDir = sunPos.clone().normalize();
    const lightBoost = Math.max(0.45, Math.min(1.35, lightMetrics?.normLight || 1.0));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uMap: { value: ringTex },
        uSunDir: { value: sunDir },
        uLightBoost: { value: lightBoost },
        uTime: { value: 0 }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform sampler2D uMap;
        uniform vec3 uSunDir;
        uniform float uLightBoost;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          vec3 dir = normalize(vWorldPos);
          // Forward scattering glow near the star + subtle shadow bands
          float scatter = pow(max(0.0, dot(dir, normalize(uSunDir))), 3.0) * 0.45;
          float horizonFade = smoothstep(-0.08, 0.25, dir.y + 0.22);
          float shimmer = 0.96 + 0.04 * sin(vUv.x * 180.0 + uTime * 0.25);
          vec3 col = tex.rgb * (0.72 + 0.45 * uLightBoost) * shimmer + tex.rgb * scatter;
          float alpha = tex.a * (0.58 + 0.26 * horizonFade);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
        }
      `
    });

    const ringMesh = new THREE.Mesh(geo, mat);
    ringMesh.rotation.x = Math.PI * 0.39;
    ringMesh.rotation.z = ((profile.incDeg || 18) * Math.PI) / 180 * 0.45;
    ringMesh.position.set(0, 48, -90);
    group.add(ringMesh);

    // Secondary delicate outer dust halo for depth
    const haloGeo = new THREE.RingGeometry(outerR * 0.96, outerR * 1.18, 96, 1);
    const haloMat = new THREE.MeshBasicMaterial({
      color: profile.ringColor,
      transparent: true,
      opacity: 0.09 * lightBoost,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.rotation.copy(ringMesh.rotation);
    haloMesh.position.copy(ringMesh.position);
    group.add(haloMesh);

    state.ringSkyGroup = group;
    state.scene.add(group);
  }

  function createTerrainTextures(profile, seed) {
    const rng = seededRandom(seed);
    const size = 512;
    const colorCanvas = document.createElement("canvas");
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cctx = colorCanvas.getContext("2d");

    const bumpCanvas = document.createElement("canvas");
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext("2d");

    const cImg = cctx.createImageData(size, size);
    const bImg = bctx.createImageData(size, size);

    const low = new THREE.Color(profile.terrainLow);
    const mid = new THREE.Color(profile.terrainMid);
    const high = new THREE.Color(profile.terrainHigh);
    const snow = new THREE.Color(profile.snowColor);

    const craters = [];
    const craterCount = profile.structureType === "craters" ? 34 : (profile.structureType === "ice_ridges" ? 8 : 10);
    for (let i = 0; i < craterCount; i++) {
      craters.push({
        x: rng() * size,
        y: rng() * size,
        r: 14 + rng() * (profile.structureType === "craters" ? 68 : 42),
        depth: 0.45 + rng() * 0.55,
        rim: 0.25 + rng() * 0.35
      });
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const ny = y / size;

        let hVal = 0.5;
        if (profile.structureType === "bands") {
          const wave = Math.sin(ny * Math.PI * 14 + Math.sin(nx * Math.PI * 4) * 0.45) * 0.5 + 0.5;
          const fine = Math.sin(ny * Math.PI * 42 + nx * 6) * 0.15 + 0.15;
          hVal = wave * 0.78 + fine * 0.22;
        } else if (profile.structureType === "ice_ridges") {
          const ridge1 = 1.0 - Math.abs(Math.sin(nx * 18.0 + ny * 9.0 + seed * 3.1));
          const ridge2 = 1.0 - Math.abs(Math.cos(nx * 37.0 - ny * 24.0 + seed * 1.7));
          const n = Math.sin(nx * 9.0 + seed) * Math.cos(ny * 9.0 - seed) * 0.5 + 0.5;
          hVal = Math.max(0, Math.min(1, n * 0.45 + Math.pow(ridge1, 2.2) * 0.38 + Math.pow(ridge2, 2.5) * 0.17));
        } else {
          // Ridged mountain noise + realistic bowl craters (no flat ring stamps)
          const n1 = Math.sin(nx * 10.5 + seed * 5.2) * Math.cos(ny * 10.5 - seed * 3.7) * 0.5 + 0.5;
          const ridge = 1.0 - Math.abs(Math.sin(nx * 19.0 + ny * 14.0 + seed * 2.1));
          const micro = Math.sin(nx * 54.0 - ny * 49.0 + seed * 7.3) * 0.5 + 0.5;
          hVal = n1 * 0.38 + Math.pow(ridge, 1.8) * 0.44 + micro * 0.18;

          for (let c = 0; c < craters.length; c++) {
            const cr = craters[c];
            let dx = Math.abs(x - cr.x);
            let dy = Math.abs(y - cr.y);
            if (dx > size * 0.5) dx = size - dx;
            if (dy > size * 0.5) dy = size - dy;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < cr.r * 1.45) {
              const t = dist / cr.r;
              if (t < 0.82) {
                const bowl = (1 - (t / 0.82) * (t / 0.82)) * 0.36 * cr.depth;
                hVal -= bowl;
              } else {
                const rimProfile = Math.exp(-Math.pow((t - 1.0) / 0.18, 2)) * 0.28 * cr.rim;
                hVal += rimProfile;
              }
            }
          }
        }

        hVal = Math.max(0, Math.min(1, hVal));
        const col = new THREE.Color();
        if (hVal < 0.42) col.lerpColors(low, mid, hVal / 0.42);
        else if (hVal < 0.76) col.lerpColors(mid, high, (hVal - 0.42) / 0.34);
        else col.lerpColors(high, snow, (hVal - 0.76) / 0.24);

        const idx = (y * size + x) * 4;
        cImg.data[idx] = Math.round(col.r * 255);
        cImg.data[idx + 1] = Math.round(col.g * 255);
        cImg.data[idx + 2] = Math.round(col.b * 255);
        cImg.data[idx + 3] = 255;

        const bByte = Math.round(hVal * 255);
        bImg.data[idx] = bByte;
        bImg.data[idx + 1] = bByte;
        bImg.data[idx + 2] = bByte;
        bImg.data[idx + 3] = 255;
      }
    }

    cctx.putImageData(cImg, 0, 0);
    bctx.putImageData(bImg, 0, 0);

    const map = new THREE.CanvasTexture(colorCanvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(5, 5);

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(5, 5);

    return { map, bumpMap };
  }

  function createSkyTexture(profile, lightMetrics) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    const boost = Math.max(0.45, Math.min(1.35, lightMetrics?.normLight || 1.0));
    const top = new THREE.Color(profile.skyTop).multiplyScalar(boost);
    const hor = new THREE.Color(profile.skyHorizon).multiplyScalar(boost);
    const low = new THREE.Color(profile.terrainLow).multiplyScalar(Math.max(0.35, boost * 0.8));

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#" + top.getHexString());
    grad.addColorStop(0.55, "#" + hor.getHexString());
    grad.addColorStop(1, "#" + low.getHexString());
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    return new THREE.CanvasTexture(canvas);
  }

  function disposeSceneObjects() {
    if (!state.scene) return;
    while (state.scene.children.length > 0) {
      const child = state.scene.children[0];
      state.scene.remove(child);
      child.traverse?.(node => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach(m => {
            if (m.map) m.map.dispose();
            if (m.bumpMap) m.bumpMap.dispose();
            m.dispose();
          });
        }
      });
    }
    state.structures = [];
    state.ringSkyGroup = null;
    state.terrainBaseY = null;
    state.waterBasePos = null;
  }

  function buildSurfaceScene(planet, sys) {
    const container = document.getElementById("surface-canvas-container");
    if (!container || typeof THREE === "undefined") return;

    if (!state.renderer) {
      state.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      state.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      state.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
      state.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      state.renderer.toneMappingExposure = 1.05;
      container.appendChild(state.renderer.domElement);
    }

    state.scene = new THREE.Scene();
    state.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      1400
    );

    state.biome = inferBiomeFromData(planet, sys);
    state.seed = hashString(planet?.id || planet?.name || "world");
    const profile = getSurfaceProfile(state.biome, planet, sys);
    const lightMetrics = computeStellarLightMetrics(planet, sys);
    state.lightMetrics = lightMetrics;

    state.renderer.toneMappingExposure = Math.max(0.65, Math.min(1.45, 0.85 + lightMetrics.normLight * 0.25));
    state.scene.fog = new THREE.FogExp2(profile.fogColor, profile.fogDensity);

    const skyGeo = new THREE.SphereGeometry(720, 36, 24);
    const skyMat = new THREE.MeshBasicMaterial({ map: createSkyTexture(profile, lightMetrics), side: THREE.BackSide, fog: false });
    state.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    state.scene.add(state.skyMesh);

    const sunAzimuth = ((profile.phaseDeg || 45) * Math.PI) / 180;
    const sunElevation = 0.34 + Math.sin((profile.incDeg || 0) * Math.PI / 180) * 0.14;
    const sunDist = 420;
    const sunPos = new THREE.Vector3(
      Math.cos(sunAzimuth) * Math.cos(sunElevation) * sunDist,
      Math.sin(sunElevation) * sunDist,
      Math.sin(sunAzimuth) * Math.cos(sunElevation) * sunDist
    );

    buildGasGiantSkyRings(profile, sunPos, lightMetrics);

    state.hemiLight = new THREE.HemisphereLight(
      lightMetrics.sunTint.clone().lerp(new THREE.Color(profile.skyHorizon), 0.55),
      profile.terrainLow,
      Math.max(0.35, Math.min(1.6, 0.72 * lightMetrics.normLight))
    );
    state.scene.add(state.hemiLight);

    state.sunLight = new THREE.DirectionalLight(lightMetrics.sunTint, Math.max(0.5, Math.min(3.8, 2.0 * lightMetrics.normLight)));
    state.sunLight.position.copy(sunPos);
    state.scene.add(state.sunLight);

    const sunGeo = new THREE.SphereGeometry(lightMetrics.sunRadius, 24, 24);
    const sunMat = new THREE.MeshBasicMaterial({ color: lightMetrics.sunTint, fog: false });
    state.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    state.sunMesh.position.copy(sunPos);
    state.scene.add(state.sunMesh);

    const textures = createTerrainTextures(profile, state.seed);
    const planeGeo = new THREE.PlaneGeometry(560, 560, 144, 144);
    planeGeo.rotateX(-Math.PI / 2);

    const pos = planeGeo.attributes.position;
    const baseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const distFromCenter = Math.sqrt(x * x + z * z);
      const flatten = Math.min(1, distFromCenter / 24);
      const mountain = Math.abs(Math.sin(x * 0.024 + state.seed * 6.1) * Math.cos(z * 0.022 - state.seed * 4.3)) * 18.0;
      const ridge = Math.sin(x * 0.065 + z * 0.052 + state.seed * 9.0) * 4.2;
      const craterBowl = -Math.exp(-Math.pow((Math.hypot(x - 65, z + 80) - 38) / 14, 2)) * 5.2;
      const y = profile.hasTerrain ? (mountain + ridge + craterBowl) * flatten - 2.5 : Math.sin(z * 0.035) * 2.0;
      pos.setY(i, y);
      baseY[i] = y;
    }
    planeGeo.computeVertexNormals();
    state.terrainBaseY = baseY;

    const terrainMat = new THREE.MeshStandardMaterial({
      map: textures.map,
      bumpMap: textures.bumpMap,
      bumpScale: profile.hasTerrain ? (profile.structureType === "craters" ? 3.8 : 2.8) : 0.4,
      roughness: profile.roughness,
      metalness: profile.structureType === "ice_ridges" ? 0.14 : 0.05
    });
    state.terrainMesh = new THREE.Mesh(planeGeo, terrainMat);
    state.scene.add(state.terrainMesh);

    if (profile.hasWater) {
      const waterGeo = new THREE.PlaneGeometry(560, 560, 96, 96);
      waterGeo.rotateX(-Math.PI / 2);
      const wPos = waterGeo.attributes.position;
      state.waterBasePos = new Float32Array(wPos.count * 3);
      for (let i = 0; i < wPos.count; i++) {
        state.waterBasePos[i * 3] = wPos.getX(i);
        state.waterBasePos[i * 3 + 1] = wPos.getY(i);
        state.waterBasePos[i * 3 + 2] = wPos.getZ(i);
      }
      const waterMat = new THREE.MeshStandardMaterial({
        color: profile.waterColor,
        transparent: true,
        opacity: profile.waterOpacity,
        roughness: 0.16,
        metalness: 0.42
      });
      state.waterMesh = new THREE.Mesh(waterGeo, waterMat);
      state.waterMesh.position.y = -0.8;
      state.scene.add(state.waterMesh);
    }

    if (profile.hasLava) {
      const lavaGeo = new THREE.PlaneGeometry(560, 560, 48, 48);
      lavaGeo.rotateX(-Math.PI / 2);
      const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5722, transparent: true, opacity: 0.72 });
      state.lavaMesh = new THREE.Mesh(lavaGeo, lavaMat);
      state.lavaMesh.position.y = -1.2;
      state.scene.add(state.lavaMesh);
    }

    updateHudInfo(planet, sys, profile, lightMetrics);
  }

  function updateHudInfo(planet, sys, profile, lightMetrics) {
    const titleEl = document.getElementById("surface-title");
    const subEl = document.getElementById("surface-subtitle");
    const metaEl = document.getElementById("surface-meta");
    const pName = typeof getDisplayPlanetName === "function" ? getDisplayPlanetName(planet) : (planet?.name || "Planet");
    const sName = sys && typeof getDisplayStarName === "function" ? getDisplayStarName(sys) : (sys?.star?.name || "Star");

    if (titleEl) titleEl.textContent = pName;
    if (subEl) subEl.textContent = isEn() ? profile.labelEn : profile.labelTh;
    if (metaEl) {
      const rStr = `${profile.radiusE.toFixed(2)} R⊕`;
      const tStr = `${profile.tempK} K`;
      const aStr = `i=${profile.incDeg.toFixed(1)}° • θ=${profile.phaseDeg.toFixed(0)}°`;
      const lStr = lightMetrics ? `Flux=${lightMetrics.fluxEarth.toFixed(2)}x` : "";
      metaEl.textContent = `${sName} • ${rStr} • ${tStr} • ${aStr}${lStr ? " • " + lStr : ""}`;
    }
  }

  function ensureOverlayDom() {
    if (document.getElementById("surface-viewer-overlay")) return;

    const overlay = document.createElement("div");
    overlay.id = "surface-viewer-overlay";
    overlay.className = "fixed inset-0 z-[120] hidden bg-black select-none";
    overlay.innerHTML = `
      <div id="surface-canvas-container" class="absolute inset-0 w-full h-full touch-none"></div>
      <div id="surface-hud" class="pointer-events-none fixed top-3 left-3 right-3 z-10 flex flex-wrap items-start justify-between gap-2">
        <div class="pointer-events-auto glass-panel rounded-2xl px-4 py-2.5 border border-slate-700/70 max-w-md">
          <div class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-cyan-400"></span>
            <h3 id="surface-title" class="font-display text-sm md:text-base font-bold text-white">-</h3>
          </div>
          <p id="surface-subtitle" class="text-xs text-cyan-300 mt-0.5">-</p>
          <p id="surface-meta" class="text-[11px] text-slate-400 font-mono mt-0.5">-</p>
        </div>
        <div class="pointer-events-auto flex items-center gap-2">
          <button id="surface-btn-preset" class="px-3 py-2 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 font-semibold">
            <i class="fa-solid fa-eye mr-1"></i><span id="surface-preset-label">Horizon</span>
          </button>
          <button id="surface-btn-close" class="px-3.5 py-2 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-semibold shadow-lg">
            <i class="fa-solid fa-xmark mr-1"></i><span>${isEn() ? "Exit" : "ออก"}</span>
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const container = document.getElementById("surface-canvas-container");
    container.addEventListener("pointerdown", e => {
      state.dragging = true;
      state.pointerId = e.pointerId;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
    });
    window.addEventListener("pointermove", e => {
      if (!state.dragging || e.pointerId !== state.pointerId) return;
      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.yaw -= dx * 0.0055;
      state.pitch = Math.max(-0.45, Math.min(1.15, state.pitch - dy * 0.0045));
    });
    window.addEventListener("pointerup", e => {
      if (e.pointerId === state.pointerId) {
        state.dragging = false;
        state.pointerId = null;
      }
    });

    document.getElementById("surface-btn-close").addEventListener("click", closeSurfaceView);
    document.getElementById("surface-btn-preset").addEventListener("click", () => {
      state.cameraPreset = state.cameraPreset === "horizon" ? "elevated" : "horizon";
      const lbl = document.getElementById("surface-preset-label");
      if (lbl) lbl.textContent = state.cameraPreset === "horizon" ? "Horizon" : "Elevated";
    });
  }

  function animateWaterWaves(t) {
    if (!state.waterMesh || !state.waterBasePos) return;
    const pos = state.waterMesh.geometry.attributes.position;
    const base = state.waterBasePos;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const z = base[i * 3 + 2];
      // Sparse organic swells + subtle cross ripples
      const swell1 = Math.sin(x * 0.045 + z * 0.025 + t * 1.35) * 0.72;
      const swell2 = Math.cos(x * 0.02 - z * 0.055 - t * 0.95) * 0.45;
      const ripple = Math.sin(x * 0.16 + t * 2.6) * Math.sin(z * 0.14 - t * 2.1) * 0.16;
      pos.setY(i, base[i * 3 + 1] + swell1 + swell2 + ripple);
    }
    pos.needsUpdate = true;
    state.waterMesh.geometry.computeVertexNormals();
  }

  function renderSurfaceLoop() {
    if (!state.active) return;
    state.rafId = requestAnimationFrame(renderSurfaceLoop);
    state.time += 0.016;

    if (state.camera) {
      const yHeight = state.cameraPreset === "elevated" ? 38 : 9.5;
      state.camera.position.set(0, yHeight, 0);
      const lookX = Math.sin(state.yaw) * Math.cos(state.pitch) * 120;
      const lookY = yHeight + Math.sin(state.pitch) * 120;
      const lookZ = -Math.cos(state.yaw) * Math.cos(state.pitch) * 120;
      state.camera.lookAt(lookX, lookY, lookZ);
    }

    if (state.ringSkyGroup) {
      state.ringSkyGroup.children.forEach(ch => {
        if (ch.material?.uniforms?.uTime) ch.material.uniforms.uTime.value = state.time;
      });
    }

    animateWaterWaves(state.time);

    if (state.renderer && state.scene && state.camera) {
      state.renderer.render(state.scene, state.camera);
    }
  }

  function openSurfaceView(planet, sys) {
    if (!planet) return;
    ensureOverlayDom();
    const overlay = document.getElementById("surface-viewer-overlay");
    if (!overlay) return;

    state.planet = planet;
    state.system = sys || (typeof systemsData !== "undefined" && typeof currentSystemId !== "undefined" ? systemsData[currentSystemId] : null);
    state.active = true;

    if (typeof isPlaying !== "undefined") {
      state.wasPlayingBeforeOpen = isPlaying;
      isPlaying = false;
      if (typeof syncToolbarStates === "function") syncToolbarStates();
    }

    overlay.classList.remove("hidden");
    disposeSceneObjects();
    buildSurfaceScene(planet, state.system);

    const container = document.getElementById("surface-canvas-container");
    if (state.renderer && container) {
      state.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
      state.camera.aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
      state.camera.updateProjectionMatrix();
    }

    if (state.rafId) cancelAnimationFrame(state.rafId);
    renderSurfaceLoop();
  }

  function closeSurfaceView() {
    state.active = false;
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    const overlay = document.getElementById("surface-viewer-overlay");
    if (overlay) overlay.classList.add("hidden");
    disposeSceneObjects();

    if (typeof isPlaying !== "undefined" && state.wasPlayingBeforeOpen) {
      isPlaying = true;
      if (typeof syncToolbarStates === "function") syncToolbarStates();
    }
  }

  function injectSurfaceButtonIntoDrawer() {
    const drawer = document.getElementById("planet-drawer");
    if (!drawer || document.getElementById("btn-surface-view-drawer")) return;
    const trackBtn = document.getElementById("btn-track-drawer");
    if (!trackBtn || !trackBtn.parentElement) return;

    const btn = document.createElement("button");
    btn.id = "btn-surface-view-drawer";
    btn.type = "button";
    btn.className = "px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1 bg-cyan-950/70 hover:bg-cyan-700/40 border-cyan-500/50 text-cyan-200";
    btn.innerHTML = `<i class="fa-solid fa-mountain-sun"></i><span>${isEn() ? "Surface" : "ผิว"}</span>`;
    btn.addEventListener("click", () => {
      const target = typeof selectedObject !== "undefined" ? selectedObject : null;
      const sys = typeof systemsData !== "undefined" && typeof currentSystemId !== "undefined" ? systemsData[currentSystemId] : null;
      if (target && sys && target !== sys.star) openSurfaceView(target, sys);
    });
    trackBtn.insertAdjacentElement("beforebegin", btn);
  }

  const origShowInfoDrawer = typeof window.showInfoDrawer === "function" ? window.showInfoDrawer : null;
  if (origShowInfoDrawer) {
    window.showInfoDrawer = function (item, type) {
      origShowInfoDrawer(item, type);
      injectSurfaceButtonIntoDrawer();
      const btn = document.getElementById("btn-surface-view-drawer");
      if (btn) btn.classList.toggle("hidden", type === "star");
    };
  }

  window.openSurfaceView = openSurfaceView;
  window.closeSurfaceView = closeSurfaceView;
  window.HZSurfaceView = { open: openSurfaceView, close: closeSurfaceView, inferBiome: inferBiomeFromData };
})();
