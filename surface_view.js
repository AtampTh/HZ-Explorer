// ============================================================================
// PLANETARY SURFACE VIEWER (surface_view.js)
// Detailed Biome Sync: Radius (R⊕) + Temperature (K) + Orbital Angles (i, θ)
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
    scene: null,
    camera: null,
    renderer: null,
    skyMesh: null,
    terrainMesh: null,
    terrainBaseY: null,
    waterMesh: null,
    waterBasePos: null,
    lavaMesh: null,
    ringArcGroup: null,
    sunMesh: null,
    sunLight: null,
    hemiLight: null,
    boulders: null,
    insolationEarth: 1.0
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

  function computeInsolationEarth(planet, sys) {
    // 1) Use explicit insolation if present on planet data
    const directCandidates = [planet?.insolation, planet?.pl_insol, planet?.fluxEarth];
    for (const c of directCandidates) {
      if (typeof c === "number" && isFinite(c) && c > 0) return c;
      if (typeof c === "string") {
        const m = c.match(/([0-9]+(?:\.[0-9]+)?)/);
        if (m) {
          const v = parseFloat(m[1]);
          if (isFinite(v) && v > 0) return v;
        }
      }
    }

    // 2) Fallback: L_star / d^2 using star radius, star temp, and orbital AU
    const au = Math.max(0.005, Number(planet?._resolvedAU || planet?.realDistAU || planet?.pl_orbsmax || 1.0));
    const starR = sys && typeof parseStarSolarRadius === "function"
      ? (sys.star?._parsedSolarR || parseStarSolarRadius(sys))
      : Number(sys?.star?.realRadiusSolar || 1.0);
    const starTempRaw = String(sys?.star?.temp || sys?.star?.st_teff || "5778");
    const tm = starTempRaw.match(/([0-9]+(?:\.[0-9]+)?)/);
    const starTempK = tm ? Math.max(1800, Math.min(35000, parseFloat(tm[1]))) : 5778;
    const lumSolar = Math.pow(Math.max(0.05, starR), 2) * Math.pow(starTempK / 5778, 4);
    return Math.max(0.001, Math.min(5000, lumSolar / (au * au)));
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
    const insolation = computeInsolationEarth(planet, sys);
    const hasRing = Boolean(planet?.hasRing);

    const profiles = {
      earth: {
        labelTh: "โลก (Earth-like • ฟ้าคราม & พื้นดิน)",
        labelEn: "Earth-like (Azure Sky & Continents)",
        skyTop: 0x0b3d91, skyHorizon: 0x7cc6fe, fogColor: 0x6cb4ee, fogDensity: 0.0042,
        terrainLow: 0x2d6a4f, terrainMid: 0x4f772d, terrainHigh: 0x6c757d, snowColor: 0xf8fafc,
        waterColor: 0x0e5a8a, waterOpacity: 0.86, roughness: 0.78, hasWater: true, hasTerrain: true,
        sunSize: 16, starTint: 0xfff5dc, structureType: "mountains", hasSkyRing: hasRing
      },
      ocean_world: {
        labelTh: "ดาวมหาสมุทร (Ocean World)",
        labelEn: "Ocean World (Deep Pelagic)",
        skyTop: 0x073b5c, skyHorizon: 0x4ea8de, fogColor: 0x3b8ec4, fogDensity: 0.0045,
        terrainLow: 0x0b4f6c, terrainMid: 0x1b6ca8, terrainHigh: 0x3a6073, snowColor: 0xe0f2fe,
        waterColor: 0x085f8c, waterOpacity: 0.94, roughness: 0.65, hasWater: true, hasTerrain: true,
        sunSize: 15, starTint: 0xfff4d6, structureType: "waves", hasSkyRing: hasRing
      },
      hycean_world: {
        labelTh: "ดาวไฮเชียน (Hycean • มหาสมุทรใต้ไฮโดรเจน)",
        labelEn: "Hycean World (H2 Ocean)",
        skyTop: 0x0c2d48, skyHorizon: 0x2e8bc0, fogColor: 0x246a96, fogDensity: 0.0052,
        terrainLow: 0x082032, terrainMid: 0x145374, terrainHigh: 0x2c3e50, snowColor: 0xbae6fd,
        waterColor: 0x0a4d8c, waterOpacity: 0.95, roughness: 0.58, hasWater: true, hasTerrain: true,
        sunSize: 17, starTint: 0xffd8a8, structureType: "waves", hasSkyRing: hasRing
      },
      eyeball_world: {
        labelTh: "ดาวล็อกไทดัลแบบลูกตา (Eyeball World)",
        labelEn: "Tidally Locked Eyeball World",
        skyTop: 0x172554, skyHorizon: 0x60a5fa, fogColor: 0x475569, fogDensity: 0.0055,
        terrainLow: 0x1e3a5f, terrainMid: 0x4b5563, terrainHigh: 0xe2e8f0, snowColor: 0xf8fafc,
        waterColor: 0x0f4c81, waterOpacity: 0.78, roughness: 0.82, hasWater: true, hasTerrain: true,
        sunSize: 22, starTint: 0xffb38a, structureType: "mountains", hasSkyRing: hasRing
      },
      temperate_rocky: {
        labelTh: "ดาวหินเขตอบอุ่น (Temperate Rocky)",
        labelEn: "Temperate Rocky World",
        skyTop: 0x134e6f, skyHorizon: 0x79addc, fogColor: 0x6398c4, fogDensity: 0.0046,
        terrainLow: 0x3b6e5c, terrainMid: 0x6d6875, terrainHigh: 0x8d99ae, snowColor: 0xf1f5f9,
        waterColor: 0x1d5c7a, waterOpacity: 0.82, roughness: 0.82, hasWater: true, hasTerrain: true,
        sunSize: 15, starTint: 0xfff0cc, structureType: "mountains", hasSkyRing: hasRing
      },
      arid_terran: {
        labelTh: "ดาวหินแห้งแล้ง (Arid Terrestrial)",
        labelEn: "Arid Terrestrial World",
        skyTop: 0x5c3a21, skyHorizon: 0xd4a373, fogColor: 0xc69463, fogDensity: 0.0062,
        terrainLow: 0x9c6644, terrainMid: 0xb07d4f, terrainHigh: 0x7f5539, snowColor: 0xede0d4,
        waterColor: 0x2b5b6c, waterOpacity: 0.0, roughness: 0.92, hasWater: false, hasTerrain: true,
        sunSize: 18, starTint: 0xffe4b5, structureType: "mountains", hasSkyRing: hasRing
      },
      tundra_world: {
        labelTh: "ดาวหินเขตทุนดรา (Tundra World)",
        labelEn: "Tundra World",
        skyTop: 0x1e3a5f, skyHorizon: 0x94a3b8, fogColor: 0x7c8fa6, fogDensity: 0.0056,
        terrainLow: 0x475569, terrainMid: 0x64748b, terrainHigh: 0xcbd5e1, snowColor: 0xf8fafc,
        waterColor: 0x1e4e68, waterOpacity: 0.72, roughness: 0.86, hasWater: true, hasTerrain: true,
        sunSize: 13, starTint: 0xe2e8f0, structureType: "mountains", hasSkyRing: hasRing
      },
      mars: {
        labelTh: "ดาวอังคาร (Mars-like • ฝุ่นสนิมเหล็ก)",
        labelEn: "Mars-like (Iron Oxide Dunes)",
        skyTop: 0x4a251d, skyHorizon: 0xc97a54, fogColor: 0xb86b48, fogDensity: 0.0068,
        terrainLow: 0x6e2c1b, terrainMid: 0x9e472a, terrainHigh: 0x5c2b20, snowColor: 0xf1d5c8,
        waterColor: 0x3b231d, waterOpacity: 0.0, roughness: 0.94, hasWater: false, hasTerrain: true,
        sunSize: 10, starTint: 0xffd1b3, structureType: "craters", hasSkyRing: hasRing
      },
      venus: {
        labelTh: "ดาวศุกร์ (Super-Venus • เรือนกระจก)",
        labelEn: "Super-Venus (Dense Greenhouse)",
        skyTop: 0x5c3c10, skyHorizon: 0xd9a13b, fogColor: 0xc9922e, fogDensity: 0.0115,
        terrainLow: 0x593a1e, terrainMid: 0x7d532b, terrainHigh: 0x9c6b3b, snowColor: 0xe6be73,
        waterColor: 0x593a1e, waterOpacity: 0.0, roughness: 0.92, hasWater: false, hasTerrain: true,
        sunSize: 24, starTint: 0xffcf70, structureType: "mountains", hasSkyRing: hasRing
      },
      lava: {
        labelTh: "ดาวลาวา (Lava World • พื้นผิวหลอมเหลว)",
        labelEn: "Lava World (Molten Crust)",
        skyTop: 0x1a0505, skyHorizon: 0x7f1d1d, fogColor: 0x450a0a, fogDensity: 0.0075,
        terrainLow: 0x18181b, terrainMid: 0x27272a, terrainHigh: 0x3f3f46, snowColor: 0xf97316,
        waterColor: 0xff4500, waterOpacity: 0.0, roughness: 0.88, hasWater: false, hasTerrain: true, hasLava: true,
        sunSize: 28, starTint: 0xff6b3d, structureType: "mountains", hasSkyRing: hasRing
      },
      cratered: {
        labelTh: "พื้นผิวหลุมอุกกาบาต & ภูเขาหิน (Cratered & Ridged)",
        labelEn: "Cratered & Ridged Surface",
        skyTop: 0x02040a, skyHorizon: 0x141b2d, fogColor: 0x070b14, fogDensity: 0.0014,
        terrainLow: 0x3b3532, terrainMid: 0x6b5b52, terrainHigh: 0x968276, snowColor: 0xc2b2a6,
        waterColor: 0x000000, waterOpacity: 0, roughness: 0.96, hasWater: false, hasTerrain: true,
        sunSize: 20, starTint: 0xfff8e7, structureType: "craters", hasSkyRing: hasRing
      },
      rocky: {
        labelTh: "ดาวเคราะห์หิน (Rocky World)",
        labelEn: "Rocky World",
        skyTop: 0x0f172a, skyHorizon: 0x475569, fogColor: 0x334155, fogDensity: 0.0045,
        terrainLow: 0x3f3f46, terrainMid: 0x57534e, terrainHigh: 0x78716c, snowColor: 0xd6d3d1,
        waterColor: 0x1e3a5f, waterOpacity: 0.0, roughness: 0.9, hasWater: false, hasTerrain: true,
        sunSize: 16, starTint: 0xfff2d6, structureType: "craters", hasSkyRing: hasRing
      },
      ice_world: {
        labelTh: "โลกน้ำแข็ง (Ice World • รอยแยกธารน้ำแข็ง)",
        labelEn: "Ice World (Cryo Rifts & Ridges)",
        skyTop: 0x0c2d48, skyHorizon: 0x90e0ef, fogColor: 0x72c6dc, fogDensity: 0.0052,
        terrainLow: 0x38bdf8, terrainMid: 0xbae6fd, terrainHigh: 0xe0f2fe, snowColor: 0xffffff,
        waterColor: 0x0284c7, waterOpacity: 0.0, roughness: 0.35, hasWater: false, hasTerrain: true,
        sunSize: 12, starTint: 0xdff6ff, structureType: "ice", hasSkyRing: hasRing
      },
      cryo_ocean_world: {
        labelTh: "มหาสมุทรใต้น้ำแข็ง (Cryo-Ocean World)",
        labelEn: "Cryo-Ocean World",
        skyTop: 0x0f2942, skyHorizon: 0x7dd3fc, fogColor: 0x67b7dc, fogDensity: 0.005,
        terrainLow: 0x38bdf8, terrainMid: 0x7dd3fc, terrainHigh: 0xe0f2fe, snowColor: 0xffffff,
        waterColor: 0x0369a1, waterOpacity: 0.72, roughness: 0.38, hasWater: true, hasTerrain: true,
        sunSize: 12, starTint: 0xe0f2fe, structureType: "ice", hasSkyRing: hasRing
      },
      sub_neptune: {
        labelTh: "มินิเนปจูน (Sub-Neptune Cloud Deck)",
        labelEn: "Sub-Neptune Cloud Deck",
        skyTop: 0x162a4a, skyHorizon: 0x4f86c6, fogColor: 0x3a6ea5, fogDensity: 0.009,
        terrainLow: 0x264653, terrainMid: 0x2a9d8f, terrainHigh: 0x8ecae6, snowColor: 0xcaf0f8,
        waterColor: 0x1d3557, waterOpacity: 0.0, roughness: 0.6, hasWater: false, hasTerrain: false,
        sunSize: 15, starTint: 0xbde0fe, structureType: "bands", hasSkyRing: true
      },
      uranus: {
        labelTh: "ชั้นเมฆดาวยูเรนัส & วงแหวนบนฟ้า",
        labelEn: "Uranian Sky & Ring Arc",
        skyTop: 0x164e63, skyHorizon: 0x67e8f9, fogColor: 0x38bdf8, fogDensity: 0.008,
        terrainLow: 0x0e7490, terrainMid: 0x22d3ee, terrainHigh: 0xa5f3fc, snowColor: 0xecfeff,
        waterColor: 0x0891b2, waterOpacity: 0.0, roughness: 0.55, hasWater: false, hasTerrain: false,
        sunSize: 10, starTint: 0xcffafe, structureType: "bands", hasSkyRing: true
      },
      high_tilt_ice_giant: {
        labelTh: "ดาวน้ำแข็งยักษ์วงโคจรเอียงสูง & วงแหวน",
        labelEn: "High-Tilt Ice Giant & Ring Arc",
        skyTop: 0x134e4a, skyHorizon: 0x5eead4, fogColor: 0x2dd4bf, fogDensity: 0.0082,
        terrainLow: 0x0f766e, terrainMid: 0x2dd4bf, terrainHigh: 0xccfbf1, snowColor: 0xf0fdfa,
        waterColor: 0x0d9488, waterOpacity: 0.0, roughness: 0.55, hasWater: false, hasTerrain: false,
        sunSize: 11, starTint: 0xccfbf1, structureType: "bands", hasSkyRing: true
      },
      neptune: {
        labelTh: "ชั้นเมฆดาวเนปจูน (Neptunian Storms)",
        labelEn: "Neptunian Storm Deck",
        skyTop: 0x0f172a, skyHorizon: 0x2563eb, fogColor: 0x1d4ed8, fogDensity: 0.0085,
        terrainLow: 0x1e3a8a, terrainMid: 0x2563eb, terrainHigh: 0x60a5fa, snowColor: 0xdbeafe,
        waterColor: 0x172554, waterOpacity: 0.0, roughness: 0.55, hasWater: false, hasTerrain: false,
        sunSize: 9, starTint: 0xbfdbfe, structureType: "bands", hasSkyRing: true
      },
      ice_giant: {
        labelTh: "ชั้นเมฆดาวน้ำแข็งยักษ์ (Ice Giant)",
        labelEn: "Ice Giant Cloud Deck",
        skyTop: 0x0c4a6e, skyHorizon: 0x38bdf8, fogColor: 0x0284c7, fogDensity: 0.0085,
        terrainLow: 0x075985, terrainMid: 0x0ea5e9, terrainHigh: 0x7dd3fc, snowColor: 0xe0f2fe,
        waterColor: 0x0369a1, waterOpacity: 0.0, roughness: 0.58, hasWater: false, hasTerrain: false,
        sunSize: 12, starTint: 0xe0f2fe, structureType: "bands", hasSkyRing: true
      },
      jupiter: {
        labelTh: "ชั้นเมฆดาวพฤหัสบดี & วงแหวนบนฟ้า",
        labelEn: "Jovian Bands & Sky Ring",
        skyTop: 0x451a03, skyHorizon: 0xd97706, fogColor: 0xb45309, fogDensity: 0.009,
        terrainLow: 0x78350f, terrainMid: 0xd97706, terrainHigh: 0xfde68a, snowColor: 0xfef3c7,
        waterColor: 0x92400e, waterOpacity: 0.0, roughness: 0.62, hasWater: false, hasTerrain: false,
        sunSize: 11, starTint: 0xffedd5, structureType: "bands", hasSkyRing: true
      },
      warm_jupiter: {
        labelTh: "ดาวพฤหัสอุ่น & วงแหวนบนฟ้า",
        labelEn: "Warm Jupiter & Sky Ring",
        skyTop: 0x3f2e21, skyHorizon: 0xc27849, fogColor: 0x9c5d36, fogDensity: 0.0095,
        terrainLow: 0x5c3a21, terrainMid: 0xb06d42, terrainHigh: 0xe6be9a, snowColor: 0xf7e6d5,
        waterColor: 0x7c4d2b, waterOpacity: 0.0, roughness: 0.64, hasWater: false, hasTerrain: false,
        sunSize: 18, starTint: 0xffe4c4, structureType: "bands", hasSkyRing: true
      },
      hot_jupiter: {
        labelTh: "ดาวพฤหัสร้อนจัด & วงแหวนบนฟ้า",
        labelEn: "Hot Jupiter & Sky Ring",
        skyTop: 0x4c1d1d, skyHorizon: 0xea580c, fogColor: 0xc2410c, fogDensity: 0.0105,
        terrainLow: 0x431407, terrainMid: 0x9a3412, terrainHigh: 0xfb923c, snowColor: 0xffedd5,
        waterColor: 0x7c2d12, waterOpacity: 0.0, roughness: 0.68, hasWater: false, hasTerrain: false,
        sunSize: 28, starTint: 0xff9a56, structureType: "bands", hasSkyRing: true
      },
      ultra_hot_jupiter: {
        labelTh: "ดาวพฤหัสอุณหภูมิสุดขั้ว & วงแหวนบนฟ้า",
        labelEn: "Ultra-Hot Jupiter & Sky Ring",
        skyTop: 0x3b0d1b, skyHorizon: 0xff5722, fogColor: 0xd84315, fogDensity: 0.011,
        terrainLow: 0x2a0812, terrainMid: 0xb71c1c, terrainHigh: 0xffab40, snowColor: 0xfff3e0,
        waterColor: 0x880e4f, waterOpacity: 0.0, roughness: 0.72, hasWater: false, hasTerrain: false,
        sunSize: 34, starTint: 0xff7043, structureType: "bands", hasSkyRing: true
      },
      saturn: {
        labelTh: "ชั้นเมฆดาวเสาร์ & วงแหวนบนฟ้า",
        labelEn: "Saturnian Sky & Ring Arc",
        skyTop: 0x422006, skyHorizon: 0xeab308, fogColor: 0xca8a04, fogDensity: 0.009,
        terrainLow: 0x713f12, terrainMid: 0xeab308, terrainHigh: 0xfef08a, snowColor: 0xfef9c3,
        waterColor: 0x854d0e, waterOpacity: 0.0, roughness: 0.62, hasWater: false, hasTerrain: false,
        sunSize: 10, starTint: 0xfef08a, structureType: "bands", hasSkyRing: true
      },
      gas_giant: {
        labelTh: "ดาวแก๊สยักษ์ & วงแหวนบนฟ้า",
        labelEn: "Gas Giant & Sky Ring",
        skyTop: 0x311042, skyHorizon: 0xc084fc, fogColor: 0x9333ea, fogDensity: 0.0095,
        terrainLow: 0x581c87, terrainMid: 0xa855f7, terrainHigh: 0xe9d5ff, snowColor: 0xf3e8ff,
        waterColor: 0x6b21a8, waterOpacity: 0.0, roughness: 0.65, hasWater: false, hasTerrain: false,
        sunSize: 16, starTint: 0xf3e8ff, structureType: "bands", hasSkyRing: true
      }
    };

    const profile = profiles[biome] || profiles.temperate_rocky;
    const lightMult = Math.max(0.28, Math.min(2.4, Math.pow(insolation, 0.22)));

    return {
      ...profile,
      tempK,
      radiusE,
      incDeg,
      phaseDeg,
      starColor,
      insolation,
      lightMult
    };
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
    const craterCount = profile.structureType === "craters" ? 36 : 8;
    for (let i = 0; i < craterCount; i++) {
      craters.push({
        x: rng() * size,
        y: rng() * size,
        r: 14 + rng() * 58,
        depth: 0.45 + rng() * 0.55
      });
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = x / size;
        const ny = y / size;

        let hVal = 0.5;
        let ejecta = 0;

        if (profile.structureType === "bands") {
          const wave = Math.sin(ny * Math.PI * 14 + Math.sin(nx * Math.PI * 4) * 0.45) * 0.5 + 0.5;
          const fine = Math.sin(ny * Math.PI * 42 + nx * 6) * 0.15 + 0.15;
          hVal = wave * 0.78 + fine * 0.22;
        } else if (profile.structureType === "ice") {
          const rift = Math.abs(Math.sin(nx * 18.0 + Math.cos(ny * 9.0 + seed * 5) * 1.4));
          const crack = Math.pow(1.0 - Math.min(1, rift * 4.5), 2.0);
          const ridge = Math.sin(nx * 9.5 + seed) * Math.cos(ny * 11.2 - seed) * 0.5 + 0.5;
          hVal = Math.max(0, Math.min(1, ridge * 0.75 + 0.25 - crack * 0.55));
        } else {
          const n1 = Math.sin(nx * 11.0 + seed * 8) * Math.cos(ny * 11.0 - seed * 5) * 0.5 + 0.5;
          const n2 = Math.sin(nx * 27.0 - ny * 21.0 + seed * 13) * 0.5 + 0.5;
          const n3 = Math.sin(nx * 62.0 + ny * 57.0) * 0.5 + 0.5;
          hVal = n1 * 0.48 + n2 * 0.34 + n3 * 0.18;

          for (let c = 0; c < craters.length; c++) {
            const cr = craters[c];
            const dx = x - cr.x;
            const dy = y - cr.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < cr.r * 2.1) {
              const t = dist / cr.r;
              if (t < 0.78) {
                const bowl = Math.cos((t / 0.78) * Math.PI * 0.5);
                hVal -= bowl * 0.44 * cr.depth;
              } else if (t < 1.16) {
                const rim = Math.exp(-Math.pow((t - 0.96) / 0.13, 2));
                hVal += rim * 0.34 * cr.depth;
              } else {
                const ang = Math.atan2(dy, dx);
                const ray = Math.max(0, Math.cos(ang * (5 + (c % 5)) + c));
                ejecta += ray * (1 - (t - 1.16) / 0.94) * 0.14 * cr.depth;
              }
            }
          }
        }

        hVal = Math.max(0, Math.min(1, hVal + ejecta * 0.4));
        const col = new THREE.Color();
        if (hVal < 0.42) col.lerpColors(low, mid, hVal / 0.42);
        else if (hVal < 0.76) col.lerpColors(mid, high, (hVal - 0.42) / 0.34);
        else col.lerpColors(high, snow, (hVal - 0.76) / 0.24);

        if (ejecta > 0.02) {
          col.lerp(snow, Math.min(0.45, ejecta * 1.8));
        }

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

  function createSkyTexture(profile) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    const topCol = new THREE.Color(profile.skyTop).multiplyScalar(Math.min(1.35, 0.55 + profile.lightMult * 0.45));
    const horCol = new THREE.Color(profile.skyHorizon).multiplyScalar(Math.min(1.3, 0.55 + profile.lightMult * 0.42));
    grad.addColorStop(0, "#" + topCol.getHexString());
    grad.addColorStop(0.56, "#" + horCol.getHexString());
    grad.addColorStop(1, "#" + new THREE.Color(profile.terrainLow).getHexString());
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    return new THREE.CanvasTexture(canvas);
  }

  function createSkyRingTexture(profile) {
    const width = 512;
    const height = 64;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(width, height);
    const data = img.data;
    const base = new THREE.Color(profile.skyHorizon).lerp(new THREE.Color(0xfff5dc), 0.55);

    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      // Multi-band Saturn-like arc with Cassini gap & soft outer fade
      let alpha = 0;
      if (u > 0.06 && u < 0.94) {
        const band1 = Math.sin(u * 38.0) * 0.14 + 0.55;
        const band2 = Math.cos(u * 95.0) * 0.10;
        const cassiniGap = Math.exp(-Math.pow((u - 0.64) / 0.032, 2));
        const edgeFade = Math.sin(((u - 0.06) / 0.88) * Math.PI);
        alpha = Math.max(0, (band1 + band2) * (1.0 - cassiniGap * 0.88) * Math.pow(edgeFade, 0.65));
      }
      for (let y = 0; y < height; y++) {
        const v = (y / (height - 1)) * 2 - 1;
        const vFade = Math.exp(-v * v * 3.2);
        const idx = (y * width + x) * 4;
        data[idx] = Math.round(base.r * 255);
        data[idx + 1] = Math.round(base.g * 255);
        data[idx + 2] = Math.round(base.b * 255);
        data[idx + 3] = Math.round(Math.min(1, alpha * vFade) * 210);
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  function buildSkyRingArc(profile, sunPos) {
    if (!profile.hasSkyRing) return;
    const group = new THREE.Group();
    const ringTex = createSkyRingTexture(profile);

    // Curved 3D ring arc sweeping across the sky dome like viewing Saturn's rings from a moon/upper deck
    const radii = [245, 290, 335];
    radii.forEach((r, idx) => {
      const geo = new THREE.RingGeometry(r - 16, r + 16, 128, 1, -Math.PI * 0.42, Math.PI * 0.84);
      geo.rotateX(-Math.PI * 0.46);
      const mat = new THREE.MeshBasicMaterial({
        map: ringTex,
        transparent: true,
        opacity: (0.68 - idx * 0.16) * Math.min(1.15, 0.55 + profile.lightMult * 0.45),
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: true
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 78, -140);
      mesh.rotation.z = (profile.incDeg * Math.PI) / 180 * 0.45 + (idx - 1) * 0.02;
      group.add(mesh);
    });

    // Align subtly toward sun azimuth
    const az = Math.atan2(sunPos.x, -sunPos.z);
    group.rotation.y = az * 0.25;

    state.ringArcGroup = group;
    state.scene.add(group);
  }

  function buildMountainsAndBoulders(profile, seed) {
    if (!profile.hasTerrain || profile.structureType === "waves") return;
    const rng = seededRandom(seed + 0.37);
    const group = new THREE.Group();

    // Scattered mountains along mid-distance horizon
    const peakCount = profile.structureType === "craters" ? 26 : 18;
    const peakMat = new THREE.MeshStandardMaterial({
      color: profile.terrainHigh,
      roughness: profile.roughness,
      metalness: 0.06
    });

    for (let i = 0; i < peakCount; i++) {
      const angle = (i / peakCount) * Math.PI * 2 + (rng() - 0.5) * 0.22;
      const dist = 125 + rng() * 115;
      const radius = 14 + rng() * 26;
      const height = 16 + rng() * 36;
      const geo = new THREE.ConeGeometry(radius, height, 7);
      const mesh = new THREE.Mesh(geo, peakMat);
      mesh.position.set(Math.cos(angle) * dist, height * 0.32 - 3, Math.sin(angle) * dist);
      mesh.rotation.y = rng() * Math.PI;
      group.add(mesh);
    }

    // Scattered foreground rocks / ice chunks
    const rockCount = profile.structureType === "ice" ? 24 : 32;
    const rockMat = new THREE.MeshStandardMaterial({
      color: profile.structureType === "ice" ? profile.snowColor : profile.terrainMid,
      roughness: profile.roughness,
      metalness: profile.structureType === "ice" ? 0.22 : 0.08
    });

    for (let i = 0; i < rockCount; i++) {
      const angle = rng() * Math.PI * 2;
      const dist = 16 + rng() * 75;
      const s = 0.6 + Math.pow(rng(), 2.2) * 3.4;
      const geo = new THREE.DodecahedronGeometry(s, 0);
      const mesh = new THREE.Mesh(geo, rockMat);
      mesh.position.set(Math.cos(angle) * dist, s * 0.35 - 1.2, Math.sin(angle) * dist);
      mesh.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      group.add(mesh);
    }

    state.boulders = group;
    state.scene.add(group);
  }

  function disposeSceneObjects() {
    if (!state.scene) return;
    while (state.scene.children.length > 0) {
      const child = state.scene.children[0];
      state.scene.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (child.material.map) child.material.map.dispose();
        if (child.material.bumpMap) child.material.bumpMap.dispose();
        child.material.dispose();
      }
    }
    state.terrainBaseY = null;
    state.waterBasePos = null;
    state.waterMesh = null;
    state.terrainMesh = null;
    state.ringArcGroup = null;
    state.boulders = null;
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
    state.insolationEarth = computeInsolationEarth(planet, sys);
    const profile = getSurfaceProfile(state.biome, planet, sys);

    state.scene.fog = new THREE.FogExp2(profile.fogColor, profile.fogDensity);

    const skyGeo = new THREE.SphereGeometry(720, 32, 24);
    const skyMat = new THREE.MeshBasicMaterial({ map: createSkyTexture(profile), side: THREE.BackSide, fog: false });
    state.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    state.scene.add(state.skyMesh);

    state.hemiLight = new THREE.HemisphereLight(profile.skyHorizon, profile.terrainLow, 0.72 * profile.lightMult);
    state.scene.add(state.hemiLight);

    const sunAzimuth = ((profile.phaseDeg || 45) * Math.PI) / 180;
    const sunElevation = 0.28 + Math.sin((profile.incDeg || 0) * Math.PI / 180) * 0.14;
    const sunDist = 420;
    const sunPos = new THREE.Vector3(
      Math.cos(sunAzimuth) * Math.cos(sunElevation) * sunDist,
      Math.sin(sunElevation) * sunDist,
      Math.sin(sunAzimuth) * Math.cos(sunElevation) * sunDist
    );

    state.sunLight = new THREE.DirectionalLight(profile.starTint, 2.1 * profile.lightMult);
    state.sunLight.position.copy(sunPos);
    state.scene.add(state.sunLight);

    const sunGeo = new THREE.SphereGeometry(profile.sunSize, 24, 24);
    const sunMat = new THREE.MeshBasicMaterial({ color: profile.starTint, fog: false });
    state.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    state.sunMesh.position.copy(sunPos);
    state.scene.add(state.sunMesh);

    buildSkyRingArc(profile, sunPos);

    const textures = createTerrainTextures(profile, state.seed);
    const planeGeo = new THREE.PlaneGeometry(580, 580, 144, 144);
    planeGeo.rotateX(-Math.PI / 2);

    const pos = planeGeo.attributes.position;
    const rng = seededRandom(state.seed + 0.91);
    const craters3D = [];
    const cCount = profile.structureType === "craters" ? 16 : 4;
    for (let i = 0; i < cCount; i++) {
      craters3D.push({
        x: (rng() - 0.5) * 340,
        z: (rng() - 0.5) * 340,
        r: 18 + rng() * 44,
        depth: 6 + rng() * 10
      });
    }

    const baseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const distFromCenter = Math.sqrt(x * x + z * z);
      const ridge = Math.sin(x * 0.032 + state.seed * 6) * Math.cos(z * 0.032 - state.seed * 4) * 11.5;
      const detail = Math.sin(x * 0.11 + z * 0.09) * 2.4;
      const flatten = Math.min(1, distFromCenter / 22);

      let y = profile.hasTerrain ? (ridge + detail) * flatten : Math.sin(z * 0.04) * 2.5;
      if (profile.structureType === "craters" && profile.hasTerrain) {
        for (let c = 0; c < craters3D.length; c++) {
          const cr = craters3D[c];
          const d = Math.hypot(x - cr.x, z - cr.z);
          if (d < cr.r * 1.55) {
            const t = d / cr.r;
            if (t < 0.82) y -= Math.cos((t / 0.82) * Math.PI * 0.5) * cr.depth;
            else y += Math.exp(-Math.pow((t - 1.0) / 0.16, 2)) * cr.depth * 0.55;
          }
        }
      }
      pos.setY(i, y);
      baseY[i] = y;
    }
    planeGeo.computeVertexNormals();
    state.terrainBaseY = baseY;

    const terrainMat = new THREE.MeshStandardMaterial({
      map: textures.map,
      bumpMap: textures.bumpMap,
      bumpScale: profile.hasTerrain ? (profile.structureType === "ice" ? 3.2 : 2.8) : 0.4,
      roughness: profile.roughness,
      metalness: profile.structureType === "ice" ? 0.25 : 0.06
    });
    state.terrainMesh = new THREE.Mesh(planeGeo, terrainMat);
    state.scene.add(state.terrainMesh);

    buildMountainsAndBoulders(profile, state.seed);

    if (profile.hasWater) {
      const waterGeo = new THREE.PlaneGeometry(580, 580, 96, 96);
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
        roughness: 0.14,
        metalness: 0.55
      });
      state.waterMesh = new THREE.Mesh(waterGeo, waterMat);
      state.waterMesh.position.y = -1.4;
      state.scene.add(state.waterMesh);
    }

    if (profile.hasLava) {
      const lavaGeo = new THREE.PlaneGeometry(580, 580, 32, 32);
      lavaGeo.rotateX(-Math.PI / 2);
      const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5722, transparent: true, opacity: 0.72 });
      state.lavaMesh = new THREE.Mesh(lavaGeo, lavaMat);
      state.lavaMesh.position.y = -1.2;
      state.scene.add(state.lavaMesh);
    }

    updateHudInfo(planet, sys, profile);
  }

  function updateHudInfo(planet, sys, profile) {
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
      const fluxStr = `${profile.insolation.toFixed(2)}× Earth flux`;
      metaEl.textContent = `${sName} • ${rStr} • ${tStr} • ${fluxStr}`;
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

  function renderSurfaceLoop() {
    if (!state.active) return;
    state.rafId = requestAnimationFrame(renderSurfaceLoop);
    state.time += 0.016;

    if (state.camera) {
      const yHeight = state.cameraPreset === "elevated" ? 38 : 8.5;
      state.camera.position.set(0, yHeight, 0);
      const lookX = Math.sin(state.yaw) * Math.cos(state.pitch) * 120;
      const lookY = yHeight + Math.sin(state.pitch) * 120;
      const lookZ = -Math.cos(state.yaw) * Math.cos(state.pitch) * 120;
      state.camera.lookAt(lookX, lookY, lookZ);
    }

    if (state.waterMesh && state.waterBasePos) {
      const pos = state.waterMesh.geometry.attributes.position;
      const base = state.waterBasePos;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const bz = base[i * 3 + 2];
        const wave =
          Math.sin(bx * 0.14 + state.time * 2.1) * 0.42 +
          Math.cos(bz * 0.18 - state.time * 1.7) * 0.32 +
          Math.sin((bx + bz) * 0.31 + state.time * 3.0) * 0.14;
        pos.setY(i, wave);
      }
      pos.needsUpdate = true;
      state.waterMesh.geometry.computeVertexNormals();
    }

    if (state.lavaMesh) {
      state.lavaMesh.material.opacity = 0.62 + Math.sin(state.time * 2.2) * 0.12;
    }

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
