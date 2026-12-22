// ============================================================================
// MODULE 3: CORE SIMULATION & 2D/3D RENDERING ENGINE (engine.js)
// ============================================================================

// --- Safe Astronomical Constants Fallbacks ---
const SAFE_AU_BASE_PX = typeof REAL_AU_BASE_PX !== "undefined" ? REAL_AU_BASE_PX : 260;
const SAFE_SOLAR_RADIUS_PX = typeof REAL_SOLAR_RADIUS_PX !== "undefined" ? REAL_SOLAR_RADIUS_PX : 1.21;
const SAFE_EARTH_RADIUS_PX = typeof REAL_EARTH_RADIUS_PX !== "undefined" ? REAL_EARTH_RADIUS_PX : 0.0111;
const SAFE_SOLAR_TO_EARTH = typeof SOLAR_TO_EARTH_RADII !== "undefined" ? SOLAR_TO_EARTH_RADII : 109.1;
const SAFE_I18N = typeof I18N !== "undefined" ? I18N : { th: {}, en: {} };
const SAFE_FAMOUS_META = typeof FAMOUS_SYSTEMS_META !== "undefined" ? FAMOUS_SYSTEMS_META : [];

// --- Global UI Layer & Preloader Safety ---
function forceDismissPreloader() {
  const preloader = document.getElementById("hz-preloader");
  if (!preloader) return;
  preloader.style.opacity = "0";
  preloader.style.visibility = "hidden";
  preloader.style.pointerEvents = "none";
  setTimeout(() => { preloader.style.display = "none"; }, 350);
}

// --- Localization Helpers ---
let currentLang = localStorage.getItem("hz_explorer_lang") === "en" ? "en" : "th";

function t(key) {
  return (SAFE_I18N[currentLang] && SAFE_I18N[currentLang][key]) || (SAFE_I18N.th && SAFE_I18N.th[key]) || key;
}

function getDisplaySystemName(sys) {
  if (!sys) return "";
  if (sys.id === "sol") return t("solarSystemName");
  return sys.name;
}

function getDisplayStarName(sys) {
  if (!sys || !sys.star) return "";
  if (sys.id === "sol") return t("sunName");
  return sys.star.name;
}

function getDisplayPlanetName(p) {
  if (!p) return "";
  if (currentLang === "en" && p.nameEn) return p.nameEn;
  return p.name;
}

function getDisplayDesc(item, sys) {
  if (!item) return "-";
  if (currentLang === "en") {
    if (item.descEn) return item.descEn;
    if (item.realDistAU !== undefined && sys) {
      return `Confirmed exoplanet in the ${sys.name} system orbiting at ${Number(item.realDistAU).toFixed(3)} AU (NASA Exoplanet Archive).`;
    }
    if (sys && sys.hzMinAU !== undefined && sys.hzMaxAU !== undefined) {
      return `Host star of ${sys.name} • Habitable Zone: ${sys.hzMinAU} – ${sys.hzMaxAU} AU.`;
    }
  }
  return item.desc || "-";
}

function getDisplayFunFact(item, sys) {
  if (!item) return t("noMoreInfo");
  if (currentLang === "en") {
    if (item.funFactEn) return item.funFactEn;
    if (item.periodDays !== undefined && sys) {
      return `Completes one full orbit around ${sys.name} every ${Number(item.periodDays).toFixed(1)} Earth days.`;
    }
  }
  return item.funFact || t("noMoreInfo");
}

function getDisplayDistance(item, type, sys) {
  if (type === "star") return t("starCenterLabel");
  const au = item._resolvedAU || resolvePlanetAU(sys, item);
  if (!au || isNaN(au) || au <= 0) return "-";
  const millionKm = au * 149.598;
  const auText = au < 0.1 ? au.toFixed(4) : (au < 10 ? au.toFixed(2) : au.toFixed(1));
  const kmText = millionKm < 10 ? millionKm.toFixed(2) : (millionKm < 100 ? millionKm.toFixed(1) : Math.round(millionKm).toLocaleString());
  const baseText = `${auText} AU (${kmText} ${t("millionKmUnit")})`;
  const ecc = item._realEccentricity !== undefined ? item._realEccentricity : (item._eccentricity || 0);
  if (ecc >= 0.005) {
    return `${baseText} • e = ${ecc.toFixed(3)}`;
  }
  return baseText;
}

function getDisplayRotation(item, type, sys) {
  if (type === "star") {
    if (currentLang === "en" && item.rotationEn) return item.rotationEn;
    if (item.rotation) return item.rotation;
    return currentLang === "en" ? "~25.4 days (Equator)" : "ประมาณ 25.4 วัน (เส้นศูนย์สูตร)";
  }
  if (currentLang === "en" && item.rotationEn) return item.rotationEn;
  if (item.rotation) return item.rotation;

  const au = item._resolvedAU || resolvePlanetAU(sys, item);
  const period = Number(item.periodDays) || 0;
  const isCoolStar = isRedOrCoolDwarfStar(sys);
  const tidalLockThresholdAU = isCoolStar ? 0.25 : 0.15;

  if ((au > 0 && au <= tidalLockThresholdAU) || (period > 0 && period <= 35)) {
    return t("tidallyLockedText");
  }

  const earthR = item._parsedEarthR || parsePlanetEarthRadius(item);
  if (earthR >= 6.0) {
    return `${t("estimatedRotationPrefix")} 10–17 ${t("hoursUnit")}`;
  }
  return `${t("estimatedRotationPrefix")} 18–36 ${t("hoursUnit")}`;
}

function getFeaturedMeta(sys) {
  if (!sys || !sys.name || sys.id === "sol") return null;
  const cleanName = sys.name.trim();
  for (const item of SAFE_FAMOUS_META) {
    if (item.key === sys.id || (item.match && item.match.test(cleanName))) {
      return item;
    }
  }
  return null;
}

function getFeaturedTag(feat) {
  if (!feat) return "";
  return currentLang === "en" ? feat.tagEn : feat.tagTh;
}

function getFeaturedNote(feat) {
  if (!feat) return "";
  return currentLang === "en" ? feat.noteEn : feat.noteTh;
}

function setLanguage(lang) {
  currentLang = lang === "en" ? "en" : "th";
  localStorage.setItem("hz_explorer_lang", currentLang);
  document.documentElement.lang = currentLang;

  const btnTh = document.getElementById("btn-lang-th");
  const btnEn = document.getElementById("btn-lang-en");
  if (btnTh && btnEn) {
    btnTh.className = currentLang === "th"
      ? "py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all flex items-center justify-center gap-1.5"
      : "py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all flex items-center justify-center gap-1.5";
    btnEn.className = currentLang === "en"
      ? "py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all flex items-center justify-center gap-1.5"
      : "py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all flex items-center justify-center gap-1.5";
  }

  const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setTxt("header-featured-badge-text", t("featuredBadge"));
  setTxt("btn-toggle-systems-text", currentLang === "en" ? "Systems" : "ระบบดาว");
  setTxt("settings-btn-label", t("settingsBtn"));
  setTxt("settings-modal-title", t("settingsTitle"));
  setTxt("settings-lang-label", t("langLabel"));
  setTxt("settings-bg-label", t("bgLabel"));
  setTxt("settings-bg-stars-text", t("bgStars"));
  setTxt("settings-bg-black-text", t("bgBlack"));
  setTxt("settings-light-label", t("lightLabel"));
  setTxt("settings-light-desc", t("lightDesc"));
  setTxt("btn-light-normal", t("lightNormal"));
  setTxt("btn-light-realistic", t("lightRealistic"));
  setTxt("sidebar-title-text", t("sidebarTitle"));
  setTxt("filter-label-text", currentLang === "en" ? "Quick filter:" : "ตัวกรองด่วน:");
  setTxt("btn-add-system-text", t("addSystemBtn"));
  setTxt("info-featured-title", t("featuredInfoTitle"));
  setTxt("info-mass-label", t("massLabel"));
  setTxt("info-radius-label", t("radiusLabel"));
  setTxt("info-period-label", t("periodLabel"));
  setTxt("info-temp-label", t("tempLabel"));
  setTxt("info-distance-label", t("distanceLabel"));
  setTxt("info-rotation-label", t("rotationLabel"));
  setTxt("info-funfact-label", t("funFactLabel"));
  setTxt("tracking-prefix-text", t("trackingBannerPrefix"));
  setTxt("tracking-cancel-text", t("cancelBtn"));
  setTxt("mini-planet-strip-label", currentLang === "en" ? "Planets & Speed" : "แถบดาว & ความเร็ว");
  setTxt("modal-add-title", t("modalAddTitle"));
  setTxt("modal-sys-name-label", t("modalSysName"));
  setTxt("modal-sys-year-label", t("modalSysYear"));
  setTxt("modal-star-section-title", t("modalStarTitle"));
  setTxt("modal-star-name-label", t("modalStarName"));
  setTxt("modal-star-color-label", t("modalStarColor"));
  setTxt("modal-planets-section-title", t("modalPlanetsTitle"));
  setTxt("modal-btn-add-planet", t("modalAddPlanetBtn"));
  setTxt("modal-btn-cancel", t("cancelBtn"));
  setTxt("modal-btn-submit", t("modalSubmitBtn"));

  const gridBtnLabel = document.getElementById("gravity-grid-btn-label");
  if (gridBtnLabel) {
    gridBtnLabel.textContent = currentLang === "en" ? "Spacetime Grid" : "ตารางแรงโน้มถ่วง";
  }

  const rulerBtnLabel = document.getElementById("orbit-ruler-btn-label");
  if (rulerBtnLabel) {
    rulerBtnLabel.textContent = currentLang === "en" ? "Orbit Ruler" : "ไม้บรรทัดวงโคจร";
  }

  const searchInput = document.getElementById("system-search-input");
  if (searchInput) {
    searchInput.placeholder = currentLang === "en" ? "Search system..." : "ค้นหาชื่อระบบ...";
  }

  const sys = systemsData[currentSystemId];
  if (sys) {
    const feat = sys._featured;
    const subtitleEl = document.getElementById("current-system-subtitle");
    if (subtitleEl) {
      const yearStr = sys.discoveryYear ? ` (${sys.discoveryYear})` : "";
      subtitleEl.innerText = currentSystemId === "sol"
        ? `${t("ourSolarTag")} • 8 ${t("planetUnit")}`
        : feat
          ? `${getDisplaySystemName(sys)} • ${getFeaturedTag(feat)}${yearStr}`
          : `${getDisplaySystemName(sys)} • ${sys.type || ""}${yearStr}`;
    }
  }

  if (typeof renderPrefixFilterChips === "function") renderPrefixFilterChips();
  if (typeof renderSystemList === "function") renderSystemList();
  updateTrackingUI();

  if (selectedObject && sys) {
    const isStar = selectedObject === sys.star;
    showInfoDrawer(selectedObject, isStar ? "star" : "planet");
  }

  if (starLabel3D && sys) {
    const sName = getDisplayStarName(sys);
    starLabel3D.textContent = sys._featured ? `★ ${sName}` : sName;
  }
  planetLabels3D.forEach(item => {
    item.el.textContent = getDisplayPlanetName(item.data);
  });
}

// --- Preloader Controller ---
function startPreloaderSequence() {
  const preloader = document.getElementById("hz-preloader");
  const progressBar = document.getElementById("loader-progress-bar");
  const statusText = document.getElementById("loader-status-text");
  const percentText = document.getElementById("loader-percent-text");
  const subDetail = document.getElementById("loader-sub-detail");

  if (!preloader) return;

  setTimeout(forceDismissPreloader, 2200);

  const totalSystemCount = Object.keys(systemsData).length;
  const featuredCount = Object.values(systemsData).filter(s => s._featured).length;
  const totalDurationMs = 1400;
  const startTime = performance.now();

  const stages = currentLang === "en" ? [
    { maxPct: 35, label: "assets & textures", detail: "Computing planetary composition & spectral textures..." },
    { maxPct: 70, label: "NASA exoplanet archive", detail: `Loaded ${totalSystemCount} Habitable Zone systems (${featuredCount} featured)...` },
    { maxPct: 100, label: "Ready", detail: `Launching HZ Explorer (${totalSystemCount} systems)...` }
  ] : [
    { maxPct: 35, label: "assets & textures", detail: "กำลังคำนวณองค์ประกอบทางเคมีและพื้นผิวดาวเคราะห์..." },
    { maxPct: 70, label: "NASA exoplanet archive", detail: `โหลดข้อมูลระบบดาวในโซนเอื้อต่อสิ่งมีชีวิต (${totalSystemCount} ระบบ)...` },
    { maxPct: 100, label: "ระบบทั้งหมดเสร็จสมบูรณ์", detail: `พร้อมเข้าสู่ HZ Explorer (${totalSystemCount} ระบบดาว)...` }
  ];

  function updateLoader(now) {
    const elapsed = now - startTime;
    const rawProgress = Math.min(1, elapsed / totalDurationMs);
    const pct = Math.min(100, Math.floor(rawProgress * 100));
    if (progressBar) progressBar.style.width = `${pct}%`;
    if (percentText) percentText.textContent = `${pct}%`;

    const currentStage = stages.find(s => pct <= s.maxPct) || stages[stages.length - 1];
    if (statusText) statusText.textContent = currentStage.label;
    if (subDetail) subDetail.textContent = currentStage.detail;

    if (rawProgress < 1) {
      requestAnimationFrame(updateLoader);
    } else {
      setTimeout(forceDismissPreloader, 80);
    }
  }

  requestAnimationFrame(updateLoader);
}

// --- Merge Catalog Data + NASA Data + Default Solar System ---
const fallbackSolSystem = {
  id: "sol",
  name: "Solar System",
  discoveryYear: "Ancient",
  type: "G2V Main Sequence",
  hzMinAU: 0.95,
  hzMaxAU: 1.67,
  star: { name: "ดวงอาทิตย์ (Sun)", radius: 22, realRadiusSolar: 1.0, color: "#fdb813", mass: "1.0 M☉", displayRadius: "1.00 R☉", temp: "5,778 K" },
  planets: [
    { id: "mercury", name: "ดาวพุธ", nameEn: "Mercury", realDistAU: 0.39, realRadiusEarth: 0.38, periodDays: 88, color: "#9ca3af", habitable: false },
    { id: "venus", name: "ดาวศุกร์", nameEn: "Venus", realDistAU: 0.72, realRadiusEarth: 0.95, periodDays: 224.7, color: "#eab308", habitable: false },
    { id: "earth", name: "โลก (Earth)", nameEn: "Earth", realDistAU: 1.0, realRadiusEarth: 1.0, periodDays: 365.25, color: "#3b82f6", habitable: true },
    { id: "mars", name: "ดาวอังคาร", nameEn: "Mars", realDistAU: 1.52, realRadiusEarth: 0.53, periodDays: 687, color: "#ef4444", habitable: true },
    { id: "jupiter", name: "ดาวพฤหัสบดี", nameEn: "Jupiter", realDistAU: 5.2, realRadiusEarth: 11.2, periodDays: 4333, color: "#d97706", habitable: false },
    { id: "saturn", name: "ดาวเสาร์", nameEn: "Saturn", realDistAU: 9.58, realRadiusEarth: 9.45, periodDays: 10759, color: "#fde047", hasRing: true, habitable: false },
    { id: "uranus", name: "ดาวยูเรนัส", nameEn: "Uranus", realDistAU: 19.2, realRadiusEarth: 4.0, periodDays: 30687, color: "#38bdf8", habitable: false },
    { id: "neptune", name: "ดาวเนปจูน", nameEn: "Neptune", realDistAU: 30.05, realRadiusEarth: 3.88, periodDays: 60190, color: "#2563eb", habitable: false }
  ]
};

const catalogData = (typeof defaultSystemsData !== "undefined" && defaultSystemsData)
  || (typeof systemsCatalog !== "undefined" && systemsCatalog)
  || window.DEFAULT_SYSTEMS_DATA
  || { sol: fallbackSolSystem };

const colabSystems = window.NASA_COLAB_SYSTEMS || window.NASA_SYSTEMS || {};
let systemsData = {
  sol: catalogData.sol || fallbackSolSystem,
  ...catalogData,
  ...colabSystems
};

const savedCustomSystems = localStorage.getItem("custom_stellar_systems");
if (savedCustomSystems) {
  try {
    const parsed = JSON.parse(savedCustomSystems);
    systemsData = { ...systemsData, ...parsed };
  } catch (e) { console.error("Error loading saved systems", e); }
}

// --- NASA Elliptical Orbits Lookup ---
const NASA_ORBITS_MAP = (() => {
  const raw = window.NASA_ORBITS_DATA || window.ORBITS_DATA || {};
  const normalized = {};
  Object.keys(raw).forEach(k => {
    const cleanKey = String(k).trim().toLowerCase();
    normalized[cleanKey] = raw[k];
    normalized[cleanKey.replace(/\s+/g, "")] = raw[k];
  });
  return normalized;
})();

function resolvePlanetOrbitalElements(p) {
  if (!p) return { e: 0, omegaRad: 0, incRad: 0 };

  const candidates = [p.id, p.nameEn, p.name].filter(Boolean).map(s => String(s).trim().toLowerCase());
  let match = null;
  for (const cand of candidates) {
    if (NASA_ORBITS_MAP[cand]) { match = NASA_ORBITS_MAP[cand]; break; }
    const compact = cand.replace(/\s+/g, "");
    if (NASA_ORBITS_MAP[compact]) { match = NASA_ORBITS_MAP[compact]; break; }
  }

  const rawE = match && match.e !== undefined ? Number(match.e) : Number(p.eccentricity || p.pl_orbeccen || 0);
  const e = isNaN(rawE) ? 0 : Math.max(0, Math.min(0.92, rawE));

  const rawOmega = match && match.omega !== undefined ? Number(match.omega) : Number(p.omega || p.pl_orblper || 0);
  const omegaDeg = isNaN(rawOmega) ? 0 : rawOmega;

  const rawInc = match && match.inc !== undefined ? Number(match.inc) : Number(p.inclination || 0);
  const incDeg = isNaN(rawInc) ? 0 : Math.max(-35, Math.min(35, rawInc));

  return {
    e,
    omegaRad: (omegaDeg * Math.PI) / 180,
    incRad: (incDeg * Math.PI) / 180
  };
}

// --- Physics & Orbital Calibration Helpers ---
function isRedOrCoolDwarfStar(sys) {
  if (!sys || !sys.star) return false;
  const s = sys.star;
  const sysName = (sys.name || "").toLowerCase();
  const specType = String(s.type || s.st_spectype || "").toUpperCase();
  const colorHex = String(s.color || "").toLowerCase();

  if (/trappist|proxima|gj\s*\d+|gl\s*\d+|lhs\s*\d+|lp\s*\d+|wolf\s*\d+|ross\s*\d+|barnard|teegarden|luyten|k2-18|toi-700|kepler-186|kepler-1649|kepler-1229|kepler-296/.test(sysName)) {
    return true;
  }
  if (/^M\d|RED\s*DWARF|ULTRA-?COOL|M-DWARF/.test(specType)) {
    return true;
  }
  if (colorHex.startsWith("#") && colorHex.length === 7) {
    const r = parseInt(colorHex.slice(1, 3), 16);
    const g = parseInt(colorHex.slice(3, 5), 16);
    const b = parseInt(colorHex.slice(5, 7), 16);
    if (r >= 180 && g <= 130 && b <= 110) return true;
  }
  return false;
}

function getStarSpectralClass(sys) {
  if (!sys || !sys.star) return "G";
  if (sys.id === "sol") return "G";
  const spec = String(sys.star.type || sys.star.st_spectype || "").trim().toUpperCase();
  const m = spec.match(/^([OBAFGKM])/);
  if (m) return m[1];
  if (isRedOrCoolDwarfStar(sys)) return "M";

  const tempVal = extractNumberFromField(sys.star.st_teff || sys.star.temp, false);
  if (tempVal) {
    if (tempVal >= 7500) return "A";
    if (tempVal >= 6000) return "F";
    if (tempVal >= 5200) return "G";
    if (tempVal >= 3700) return "K";
    return "M";
  }
  return "G";
}

function extractNumberFromField(val, isJupiterUnitCheck = false) {
  if (val === undefined || val === null) return null;
  if (typeof val === "number" && !isNaN(val) && val > 0) return val;
  const str = String(val).trim();
  const m = str.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (m) {
    const num = parseFloat(m[1]);
    if (!isNaN(num) && num > 0) {
      if (isJupiterUnitCheck && /R_?J|M_?J|Jup/i.test(str)) {
        return num * 11.209;
      }
      return num;
    }
  }
  return null;
}

function parseStarSolarRadius(sys) {
  if (!sys || !sys.star) return 1.0;
  const s = sys.star;
  const sysName = (sys.name || "").toLowerCase();
  const isCoolRedDwarf = isRedOrCoolDwarfStar(sys);

  if (/trappist-?1/.test(sysName)) return 0.1192;
  if (/proxima\s*cen/.test(sysName)) return 0.1542;

  const directCandidates = [s.realRadiusSolar, s.st_rad, s.starRadiusSolar, s.radiusSolar];
  for (const cand of directCandidates) {
    if (cand === undefined || cand === null) continue;
    const str = String(cand);
    const val = extractNumberFromField(cand, false);
    if (val !== null && val > 0.02 && val < 500) {
      if (/R_?⊕|Earth/i.test(str) || (isCoolRedDwarf && val > 2.5)) {
        return parseFloat((val / SAFE_SOLAR_TO_EARTH).toFixed(4));
      }
      return val;
    }
  }

  const textFields = [s.displayRadius, s.radiusText, s.desc, s.funFact];
  for (const txt of textFields) {
    if (!txt) continue;
    const str = String(txt);
    const earthUnitMatch = str.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:R⊕|R_?⊕|R_?Earth|Earth\s*Radii)/i);
    if (earthUnitMatch) {
      const eVal = parseFloat(earthUnitMatch[1]);
      if (eVal > 1.0 && eVal < 50000) return parseFloat((eVal / SAFE_SOLAR_TO_EARTH).toFixed(4));
    }
    const solarMatch = str.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:R☉|R_?Sun|Solar\s*Radii|R_?☉)/i);
    if (solarMatch) {
      const v = parseFloat(solarMatch[1]);
      if (v > 0.02 && v < 500) {
        if (isCoolRedDwarf && v > 2.5) return parseFloat((v / SAFE_SOLAR_TO_EARTH).toFixed(4));
        return v;
      }
    }
  }

  const massCandidates = [s.st_mass, s.mass];
  for (const mCand of massCandidates) {
    if (!mCand) continue;
    const mVal = extractNumberFromField(String(mCand), false);
    if (mVal !== null && mVal > 0.05 && mVal < 150) {
      const exp = mVal < 0.6 ? 0.88 : 0.80;
      return parseFloat(Math.pow(mVal, exp).toFixed(4));
    }
  }

  const tempVal = extractNumberFromField(s.st_teff || s.temp, false);
  if (tempVal !== null && tempVal >= 2200 && tempVal <= 15000) {
    if (tempVal < 2700) return 0.12;
    if (tempVal < 3100) return 0.16;
    if (tempVal < 3500) return 0.28;
    if (tempVal < 3900) return 0.45;
    if (tempVal < 5200) return 0.74;
    if (tempVal < 6000) return 1.00;
    return 1.35;
  }

  if (isCoolRedDwarf) return 0.24;
  return 0.85;
}

function parseStarSolarMass(sys) {
  if (!sys || !sys.star) return 1.0;
  if (sys.id === "sol") return 1.0;
  const s = sys.star;
  const candidates = [s.st_mass, s.mass];
  for (const c of candidates) {
    if (!c) continue;
    const val = extractNumberFromField(String(c), false);
    if (val !== null && val > 0.04 && val < 150) return val;
  }
  const rSolar = s._parsedSolarR || parseStarSolarRadius(sys);
  return Math.max(0.08, Math.pow(rSolar, 1.15));
}

function parsePlanetEarthRadius(p) {
  if (!p) return 1.0;

  const earthCandidates = [p.realRadiusEarth, p.pl_rade, p.radiusEarth, p.earthRadius];
  for (const cand of earthCandidates) {
    const val = extractNumberFromField(cand, false);
    if (val !== null && val > 0.1 && val < 50) return val;
  }

  const jupVal = extractNumberFromField(p.pl_radj, false);
  if (jupVal !== null && jupVal > 0.01 && jupVal < 5) {
    return parseFloat((jupVal * 11.209).toFixed(3));
  }

  const textFields = [p.radius, p.radiusText, p.desc, p.funFact];
  for (const txt of textFields) {
    if (!txt) continue;
    const str = String(txt);
    const jupMatch = str.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:R_?J|Rjup|Jupiter)/i);
    if (jupMatch) {
      const v = parseFloat(jupMatch[1]);
      if (v > 0.01 && v < 5) return parseFloat((v * 11.209).toFixed(3));
    }
    const earthMatch = str.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:R⊕|R_?⊕|R_?Earth|Earth\s*Radii)/i);
    if (earthMatch) {
      const v = parseFloat(earthMatch[1]);
      if (v > 0.1 && v < 50) return v;
    }
    if (txt === p.radius) {
      const num = extractNumberFromField(str, true);
      if (num !== null && num > 0.1 && num < 50) return num;
    }
  }

  const massCandidates = [p.pl_bmasse, p.mass];
  for (const mCand of massCandidates) {
    if (!mCand) continue;
    const str = String(mCand);
    let earthMass = extractNumberFromField(str, false);
    if (earthMass !== null && earthMass > 0) {
      if (/M_?J|Mjup|Jupiter/i.test(str) || mCand === p.pl_bmassj) earthMass *= 317.8;
      if (earthMass < 2.0) return parseFloat(Math.pow(earthMass, 0.28).toFixed(3));
      if (earthMass < 130.0) return parseFloat(Math.pow(earthMass, 0.59).toFixed(3));
      return 11.2;
    }
  }

  const sz = Number(p.size);
  if (!isNaN(sz) && sz > 0 && sz !== 6) {
    return parseFloat((sz / 6).toFixed(2));
  }
  return 1.15;
}

function parsePlanetEarthMass(p) {
  if (!p) return null;
  const direct = extractNumberFromField(p.pl_bmasse, false);
  if (direct !== null && direct > 0) return direct;

  const jupDirect = extractNumberFromField(p.pl_bmassj, false);
  if (jupDirect !== null && jupDirect > 0) return jupDirect * 317.8;

  const textFields = [p.mass, p.desc, p.funFact];
  for (const txt of textFields) {
    if (!txt) continue;
    const str = String(txt);
    const jupMatch = str.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:M_?J|Mjup|Jupiter)/i);
    if (jupMatch) return parseFloat(jupMatch[1]) * 317.8;
    const earthMatch = str.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:M⊕|M_?⊕|M_?Earth|Earth\s*Mass)/i);
    if (earthMatch) return parseFloat(earthMatch[1]);
    if (txt === p.mass) {
      const val = extractNumberFromField(str, false);
      if (val !== null && val > 0) return val;
    }
  }
  return null;
}

function resolvePlanetAU(sys, p) {
  const directCandidates = [p.realDistAU, p.pl_orbsmax, p.semiMajorAxis];
  for (const cand of directCandidates) {
    const val = parseFloat(cand);
    if (!isNaN(val) && val > 0) return val;
  }

  if (p.desc) {
    const m = String(p.desc).match(/([0-9]+(?:\.[0-9]+)?)\s*AU/i);
    if (m) {
      const parsedDescAU = parseFloat(m[1]);
      if (!isNaN(parsedDescAU) && parsedDescAU > 0) return parsedDescAU;
    }
  }

  const period = parseFloat(p.periodDays || p.pl_orbper);
  if (!isNaN(period) && period > 0) {
    const starMassMatch = String(sys.star?.mass || sys.star?.st_mass || "0.8").match(/([0-9]+(?:\.[0-9]+)?)/);
    const starMass = starMassMatch ? Math.max(0.08, parseFloat(starMassMatch[1])) : 0.8;
    const years = period / 365.25;
    const derivedAU = Math.cbrt(starMass * years * years);
    if (derivedAU > 0) return derivedAU;
  }

  const validOthers = (sys.planets || []).filter(other => parseFloat(other.realDistAU) > 0 && Number(other.dist) > 0);
  if (validOthers.length > 0 && Number(p.dist) > 0) {
    const ref = validOthers[0];
    return parseFloat(ref.realDistAU) * (Number(p.dist) / Number(ref.dist));
  }

  return Math.max(0.02, (Number(p.dist) || 50) / 135);
}

// --- NASA-Informed Planetary Moons & Exomoons Generator (>60% Probability) ---
const SOLAR_SYSTEM_MOONS_NASA = {
  earth: [
    { id: "moon", name: "ดวงจันทร์ (Moon)", hasKnownRadius: true, realRadiusEarth: 0.2727, realKm: 384400, distMult: 2.35, schemRatio: 0.27, speedMult: 13.3, color: "#cbd5e1", inc: 0.09 }
  ],
  mars: [
    { id: "phobos", name: "โฟบอส (Phobos)", hasKnownRadius: true, realRadiusEarth: 0.00176, realKm: 9376, distMult: 1.55, schemRatio: 0.08, speedMult: 28.0, color: "#a8a29e", inc: 0.02 },
    { id: "deimos", name: "ดีมอส (Deimos)", hasKnownRadius: true, realRadiusEarth: 0.00097, realKm: 23463, distMult: 2.15, schemRatio: 0.065, speedMult: 16.5, color: "#d6d3d1", inc: 0.03 }
  ],
  jupiter: [
    { id: "io", name: "ไอโอ (Io)", hasKnownRadius: true, realRadiusEarth: 0.286, realKm: 421700, distMult: 1.52, schemRatio: 0.085, speedMult: 24.0, color: "#fde047", inc: 0.01 },
    { id: "europa", name: "ยูโรปา (Europa)", hasKnownRadius: true, realRadiusEarth: 0.245, realKm: 670900, distMult: 1.88, schemRatio: 0.075, speedMult: 17.5, color: "#e2e8f0", inc: 0.015 },
    { id: "ganymede", name: "แกนีมีด (Ganymede)", hasKnownRadius: true, realRadiusEarth: 0.413, realKm: 1070400, distMult: 2.32, schemRatio: 0.11, speedMult: 11.8, color: "#94a3b8", inc: 0.01 },
    { id: "callisto", name: "คัลลิสโต (Callisto)", hasKnownRadius: true, realRadiusEarth: 0.378, realKm: 1882700, distMult: 2.85, schemRatio: 0.10, speedMult: 7.5, color: "#64748b", inc: 0.012 }
  ],
  saturn: [
    { id: "enceladus", name: "เอนเซลาดัส (Enceladus)", hasKnownRadius: true, realRadiusEarth: 0.0395, realKm: 237948, distMult: 2.38, schemRatio: 0.06, speedMult: 21.0, color: "#f8fafc", inc: 0.01 },
    { id: "rhea", name: "รีอา (Rhea)", hasKnownRadius: true, realRadiusEarth: 0.1198, realKm: 527108, distMult: 2.75, schemRatio: 0.075, speedMult: 14.5, color: "#cbd5e1", inc: 0.015 },
    { id: "titan", name: "ไททัน (Titan)", hasKnownRadius: true, realRadiusEarth: 0.404, realKm: 1221870, distMult: 3.30, schemRatio: 0.115, speedMult: 9.2, color: "#f59e0b", inc: 0.02 }
  ],
  uranus: [
    { id: "miranda", name: "มิแรนดา (Miranda)", hasKnownRadius: true, realRadiusEarth: 0.037, realKm: 129390, distMult: 1.65, schemRatio: 0.065, speedMult: 20.0, color: "#cbd5e1", inc: 1.38 },
    { id: "titania", name: "ไททาเนีย (Titania)", hasKnownRadius: true, realRadiusEarth: 0.1235, realKm: 435910, distMult: 2.25, schemRatio: 0.095, speedMult: 12.0, color: "#94a3b8", inc: 1.40 },
    { id: "oberon", name: "โอเบอรอน (Oberon)", hasKnownRadius: true, realRadiusEarth: 0.1195, realKm: 583520, distMult: 2.75, schemRatio: 0.09, speedMult: 9.0, color: "#a8a29e", inc: 1.39 }
  ],
  neptune: [
    { id: "proteus", name: "โพรทีอัส (Proteus)", hasKnownRadius: true, realRadiusEarth: 0.033, realKm: 117647, distMult: 1.65, schemRatio: 0.065, speedMult: 22.0, color: "#94a3b8", inc: 0.02 },
    { id: "triton", name: "ไทรทัน (Triton)", hasKnownRadius: true, realRadiusEarth: 0.212, realKm: 354759, distMult: 2.35, schemRatio: 0.11, speedMult: -13.5, color: "#bae6fd", inc: 0.35 }
  ]
};

const CONFIRMED_EXOMOON_CANDIDATES = [
  { match: /kepler-?1625\s*b/i, probability: 78, count: 1, labels: ["Kepler-1625 b I (Candidate)"], knownEarthRadii: [4.0] },
  { match: /kepler-?1708\s*b/i, probability: 82, count: 1, labels: ["Kepler-1708 b-i (Candidate)"], knownEarthRadii: [2.6] },
  { match: /pds\s*70\s*c/i, probability: 85, count: 2, labels: ["PDS 70 c-i", "PDS 70 c-ii"], knownEarthRadii: null },
  { match: /hr\s*8799/i, probability: 76, count: 3, labels: null, knownEarthRadii: null },
  { match: /beta\s*pic/i, probability: 74, count: 2, labels: null, knownEarthRadii: null },
  { match: /55\s*cnc\s*d/i, probability: 72, count: 3, labels: null, knownEarthRadii: null },
  { match: /epsilon\s*eri/i, probability: 74, count: 3, labels: null, knownEarthRadii: null }
];

function getMoonDisplayRadius(planetRadius, planetEarthR, moon) {
  if (moon.hasKnownRadius && moon.realRadiusEarth > 0 && planetEarthR > 0) {
    if (isRealisticScale) {
      return planetRadius * (moon.realRadiusEarth / planetEarthR);
    }
    return planetRadius * (moon.schemRatio || Math.min(0.28, Math.max(0.06, moon.realRadiusEarth / planetEarthR)));
  }
  return planetRadius * (moon.unmeasuredRatio || 0.10);
}

function getMoonOrbitRadius(planetRadius, planetEarthR, moon, rawRealPlanetRadius) {
  if (isRealisticScale && moon.realKm > 0 && planetEarthR > 0) {
    const planetRadiusKm = planetEarthR * 6371;
    const realDistMult = moon.realKm / planetRadiusKm;
    const baseRadius = rawRealPlanetRadius !== undefined ? rawRealPlanetRadius : planetRadius;
    return baseRadius * realDistMult;
  }
  return planetRadius * moon.distMult;
}

function populatePlanetaryMoons(sys) {
  if (!sys || !Array.isArray(sys.planets)) return;

  sys.planets.forEach(p => {
    const idLower = String(p.id || "").toLowerCase();
    const fullName = `${p.name || ""} ${p.nameEn || ""}`.trim();
    const earthR = p._parsedEarthR || parsePlanetEarthRadius(p);

    if (sys.id === "sol" && SOLAR_SYSTEM_MOONS_NASA[idLower]) {
      p._moonProbability = 100;
      p._moons = SOLAR_SYSTEM_MOONS_NASA[idLower].map((m, i) => ({
        ...m,
        sizeMult: m.schemRatio,
        angle: hashPlanetSeed(`${p.id}_${m.id}_${i}`) * Math.PI * 2
      }));
      return;
    }

    if (sys.id === "sol") {
      p._moonProbability = 0;
      p._moons = [];
      return;
    }

    const au = p._resolvedAU || resolvePlanetAU(sys, p);
    const earthM = p._parsedEarthM || parsePlanetEarthMass(p) || Math.pow(earthR, 2.1);
    const isCoolStar = isRedOrCoolDwarfStar(sys);

    let prob = 0;
    let targetCount = 0;
    let customLabels = null;
    let knownEarthRadii = null;

    for (const cand of CONFIRMED_EXOMOON_CANDIDATES) {
      if (cand.match.test(fullName)) {
        prob = cand.probability;
        targetCount = cand.count;
        customLabels = cand.labels || null;
        knownEarthRadii = cand.knownEarthRadii || null;
        break;
      }
    }

    if (prob === 0) {
      const minStableAU = isCoolStar ? 0.14 : 0.35;
      if (au >= minStableAU) {
        if (earthR >= 6.0 || earthM >= 55) {
          prob = au >= 0.8 ? 88 : 68;
          targetCount = au >= 1.5 ? 4 : (au >= 0.8 ? 3 : 2);
        } else if (earthR >= 2.2 || earthM >= 8) {
          prob = au >= 0.6 ? 72 : 62;
          targetCount = au >= 1.2 ? 2 : 1;
        } else if (earthR >= 1.15 && au >= 0.55) {
          prob = 64;
          targetCount = 1;
        }
      }
    }

    if (prob < 60 || targetCount <= 0) {
      p._moonProbability = prob;
      p._moons = [];
      return;
    }

    p._moonProbability = prob;
    const moons = [];
    const baseDistStart = p.hasRing ? 2.38 : 1.72;
    const moonPalette = ["#e2e8f0", "#cbd5e1", "#fde68a", "#bae6fd", "#d6d3d1"];

    for (let i = 0; i < targetCount; i++) {
      const s1 = hashPlanetSeed(`${sys.id}_${p.id}_moon_${i}_a`);
      const s2 = hashPlanetSeed(`${sys.id}_${p.id}_moon_${i}_b`);
      const distMult = baseDistStart + i * 0.52 + s1 * 0.12;
      const knownR = (knownEarthRadii && knownEarthRadii[i] > 0) ? knownEarthRadii[i] : null;
      const unmeasuredRatio = 0.085 + s2 * 0.025;
      const schemRatio = knownR ? Math.min(0.32, Math.max(0.08, knownR / earthR)) : unmeasuredRatio;
      const speedMult = (18.5 / Math.pow(distMult / 1.7, 1.35)) * (i === targetCount - 1 && s1 > 0.78 ? -1 : 1);
      const roman = ["I", "II", "III", "IV"][i] || `${i + 1}`;
      const labelName = (customLabels && customLabels[i]) ? customLabels[i] : `${getDisplayPlanetName(p)} ${roman}`;

      moons.push({
        id: `${p.id}_moon_${i}`,
        name: labelName,
        hasKnownRadius: Boolean(knownR),
        realRadiusEarth: knownR || (earthR * unmeasuredRatio),
        unmeasuredRatio,
        schemRatio,
        sizeMult: schemRatio,
        distMult,
        realKm: Math.round(distMult * earthR * 6371 * 5),
        speedMult,
        color: moonPalette[(i + Math.floor(s2 * 5)) % moonPalette.length],
        inc: (s1 - 0.5) * 0.18,
        angle: s1 * Math.PI * 2
      });
    }

    p._moons = moons;
  });
}

// --- Real Astronomical Belts & Oort Cloud Generator ---
const CONFIRMED_DEBRIS_BELT_SYSTEMS = [
  {
    match: /^epsilon\s*eri/i,
    probability: 96,
    belts: [
      { id: "eps_eri_inner", name: "Inner Asteroid Belt", minAU: 2.5, maxAU: 3.5, count: 65, color: "#9ca3af", speed: 0.045 },
      { id: "eps_eri_kuiper", name: "Outer Kuiper-Analog Belt", minAU: 35.0, maxAU: 65.0, count: 95, color: "#7dd3fc", speed: 0.008 }
    ],
    oortCloud: { minAU: 1800, maxAU: 32000, count: 140 }
  },
  {
    match: /^tau\s*ceti/i,
    probability: 95,
    belts: [{ id: "tau_ceti_debris", name: "Massive Debris Disk", minAU: 10.0, maxAU: 45.0, count: 90, color: "#a8a29e", speed: 0.012 }],
    oortCloud: { minAU: 1800, maxAU: 35000, count: 130 }
  },
  {
    match: /^fomalhaut/i,
    probability: 98,
    belts: [{ id: "fomalhaut_ring", name: "Fomalhaut Debris Ring", minAU: 133.0, maxAU: 158.0, count: 110, color: "#cbd5e1", speed: 0.005 }],
    oortCloud: { minAU: 3000, maxAU: 45000, count: 140 }
  },
  {
    match: /^beta\s*pic/i,
    probability: 98,
    belts: [{ id: "betapic_belt", name: "Planetesimal Debris Belt", minAU: 20.0, maxAU: 85.0, count: 110, color: "#cbd5e1", speed: 0.01 }],
    oortCloud: null
  },
  {
    match: /^hr\s*8799/i,
    probability: 96,
    belts: [
      { id: "hr8799_warm", name: "Warm Inner Asteroid Belt", minAU: 6.0, maxAU: 12.0, count: 65, color: "#a8a29e", speed: 0.03 },
      { id: "hr8799_cold", name: "Cold Outer Debris Belt", minAU: 95.0, maxAU: 220.0, count: 95, color: "#93c5fd", speed: 0.005 }
    ],
    oortCloud: null
  },
  {
    match: /^hd\s*69830/i,
    probability: 92,
    belts: [{ id: "hd69830_belt", name: "Warm Silicate Asteroid Belt", minAU: 0.9, maxAU: 1.3, count: 70, color: "#d6d3d1", speed: 0.08 }],
    oortCloud: null
  },
  {
    match: /^hd\s*107146/i,
    probability: 95,
    belts: [{ id: "hd107146_belt", name: "Broad Debris Ring", minAU: 30.0, maxAU: 150.0, count: 100, color: "#94a3b8", speed: 0.006 }],
    oortCloud: null
  },
  {
    match: /^55\s*cnc/i,
    probability: 68,
    belts: [{ id: "55cnc_gap_belt", name: "Outer Kuiper-Analog Belt", minAU: 12.0, maxAU: 32.0, count: 70, color: "#94a3b8", speed: 0.014 }],
    oortCloud: { minAU: 2000, maxAU: 40000, count: 120 }
  },
  {
    match: /^hd\s*40307/i,
    probability: 65,
    belts: [{ id: "hd40307_outer", name: "Outer Planetesimal Belt", minAU: 1.5, maxAU: 3.2, count: 60, color: "#9ca3af", speed: 0.05 }],
    oortCloud: null
  }
];

function buildRealisticBeltsAndOort(sys) {
  if (!sys) return { belts: [], oortCloud: null };
  const sysName = String(sys.name || "").trim();

  if (sys.id === "sol") {
    return {
      probability: 100,
      belts: [
        { id: "sol_main_belt", name: "Main Asteroid Belt", minAU: 2.15, maxAU: 3.25, count: 120, color: "#a8a29e", speed: 0.055, isKuiper: false },
        { id: "sol_kuiper_belt", name: "Kuiper Belt", minAU: 30.5, maxAU: 48.0, count: 150, color: "#93c5fd", speed: 0.008, isKuiper: true }
      ],
      oortCloud: { minAU: 2000, maxAU: 50000, count: 220 }
    };
  }

  for (const entry of CONFIRMED_DEBRIS_BELT_SYSTEMS) {
    if (entry.match.test(sysName)) {
      if (entry.probability < 60) return { belts: [], oortCloud: null };
      return {
        probability: entry.probability,
        belts: entry.belts.map(b => ({ ...b })),
        oortCloud: entry.oortCloud ? { ...entry.oortCloud } : null
      };
    }
  }

  const planets = Array.isArray(sys.planets) ? [...sys.planets] : [];
  if (planets.length >= 2 && !isRedOrCoolDwarfStar(sys)) {
    planets.sort((a, b) => (a._resolvedAU || 0) - (b._resolvedAU || 0));
    for (let i = 0; i < planets.length - 1; i++) {
      const inner = planets[i];
      const outer = planets[i + 1];
      const innerAU = inner._resolvedAU || 0;
      const outerAU = outer._resolvedAU || 0;
      const innerR = inner._parsedEarthR || parsePlanetEarthRadius(inner);
      const outerR = outer._parsedEarthR || parsePlanetEarthRadius(outer);

      if (innerAU >= 0.25 && innerR <= 2.2 && outerR >= 5.0 && outerAU / innerAU >= 2.2) {
        const beltMin = innerAU + (outerAU - innerAU) * 0.34;
        const beltMax = innerAU + (outerAU - innerAU) * 0.62;
        return {
          probability: 68,
          belts: [{
            id: `${sys.id}_snowline_belt`,
            name: "Snow-Line Asteroid Belt",
            minAU: beltMin,
            maxAU: beltMax,
            count: 90,
            color: "#9ca3af",
            speed: 0.035,
            isKuiper: false
          }],
          oortCloud: null
        };
      }
    }
  }

  return { probability: 0, belts: [], oortCloud: null };
}

function auToSchematicDistance(sys, targetAU) {
  const starR = sys.star._safeSchematicRadius || Number(sys.star.radius) || 20;
  const sorted = [...(sys.planets || [])].sort((a, b) => (a._resolvedAU || 0) - (b._resolvedAU || 0));
  if (sorted.length === 0) return starR + 80;

  const firstAU = Math.max(0.0001, sorted[0]._resolvedAU);
  const firstDist = sorted[0]._safeSchematicDist || (starR + 30);

  if (targetAU <= firstAU) {
    const ratio = targetAU / firstAU;
    return starR + 6 + ratio * Math.max(4, firstDist - (starR + 6));
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const p1 = sorted[i];
    const p2 = sorted[i + 1];
    const au1 = p1._resolvedAU;
    const au2 = p2._resolvedAU;
    if (targetAU >= au1 && targetAU <= au2) {
      const d1 = p1._safeSchematicDist;
      const d2 = p2._safeSchematicDist;
      const t = (targetAU - au1) / Math.max(0.00001, au2 - au1);
      return d1 + t * (d2 - d1);
    }
  }

  const last = sorted[sorted.length - 1];
  const lastAU = Math.max(0.001, last._resolvedAU);
  const lastDist = last._safeSchematicDist;
  const prevDist = sorted.length >= 2 ? sorted[sorted.length - 2]._safeSchematicDist : starR;
  const stepScale = Math.max(25, lastDist - prevDist);
  return lastDist + Math.log2(targetAU / lastAU) * stepScale;
}

// --- Asteroid Size/Rotation/Color Randomization ---
function populateSparseBeltParticles(sys) {
  const data = buildRealisticBeltsAndOort(sys);
  sys._belts = [];
  sys._oortCloud = null;

  if (!data || data.probability < 60) return;

  const seedBase = hashPlanetSeed(sys.id || sys.name || "belt");

  data.belts.forEach((b) => {
    const particles = [];
    for (let i = 0; i < b.count; i++) {
      const s1 = hashPlanetSeed(`${sys.id}_${b.id}_${i}_a`);
      const s2 = hashPlanetSeed(`${sys.id}_${b.id}_${i}_r`);
      const s3 = hashPlanetSeed(`${sys.id}_${b.id}_${i}_s`);
      const s4 = hashPlanetSeed(`${sys.id}_${b.id}_${i}_y`);
      const s5 = hashPlanetSeed(`${sys.id}_${b.id}_${i}_rot`);

      const frac = Math.pow(s2, 0.92);
      const au = b.minAU + frac * (b.maxAU - b.minAU);
      // Power-law random size: many small rocks, fewer medium, rare large boulders
      const sizePower = Math.pow(s3, 2.3);
      const randomSize = 0.65 + sizePower * 3.1;
      const variant = Math.floor(s5 * 4);

      particles.push({
        angle: s1 * Math.PI * 2,
        au: au,
        size: randomSize,
        scaleX: 0.75 + hashPlanetSeed(`${sys.id}_${b.id}_${i}_sx`) * 0.65,
        scaleY: 0.65 + hashPlanetSeed(`${sys.id}_${b.id}_${i}_sy`) * 0.65,
        scaleZ: 0.75 + hashPlanetSeed(`${sys.id}_${b.id}_${i}_sz`) * 0.65,
        rotX: s1 * Math.PI * 2,
        rotY: s4 * Math.PI * 2,
        rotZ: s5 * Math.PI * 2,
        spinSpeed: (s3 - 0.5) * 1.4,
        alpha: 0.52 + s3 * 0.42,
        inclinationY: (s4 - 0.5) * (b.isKuiper ? 0.085 : 0.05),
        speedMult: 0.82 + s1 * 0.36,
        variant: variant,
        tint: s2
      });
    }
    sys._belts.push({ ...b, particles });
  });

  if (data.oortCloud) {
    const oc = data.oortCloud;
    const particles = [];
    for (let i = 0; i < oc.count; i++) {
      const u = hashPlanetSeed(`${sys.id}_oort_${i}_u_${seedBase}`);
      const v = hashPlanetSeed(`${sys.id}_oort_${i}_v_${seedBase}`);
      const rSeed = hashPlanetSeed(`${sys.id}_oort_${i}_r_${seedBase}`);
      const sSeed = hashPlanetSeed(`${sys.id}_oort_${i}_s_${seedBase}`);

      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const au = oc.minAU + Math.pow(rSeed, 0.65) * (oc.maxAU - oc.minAU);

      particles.push({
        theta, phi, au,
        nx: Math.sin(phi) * Math.cos(theta),
        ny: Math.cos(phi),
        nz: Math.sin(phi) * Math.sin(theta),
        size: 0.7 + sSeed * 1.2,
        alpha: 0.18 + sSeed * 0.28
      });
    }
    sys._oortCloud = { ...oc, particles };
  }
}

function normalizeSciFiPlanetColor(hex) {
  if (!hex) return "#2563eb";
  const pastelMap = {
    "#34d399": "#0d7a5f",
    "#6ee7b7": "#15803d",
    "#38bdf8": "#0369a1",
    "#7dd3fc": "#1d4ed8",
    "#fde68a": "#b45309",
    "#fcd34d": "#c2410c",
    "#fca5a5": "#991b1b",
    "#f87171": "#b91c1c",
    "#c4b5fd": "#4c1d95",
    "#d8b4fe": "#581c87",
    "#f9a8d4": "#831843"
  };
  const key = hex.trim().toLowerCase();
  if (pastelMap[key]) return pastelMap[key];

  if (typeof THREE !== "undefined" && /^#[0-9a-f]{6}$/i.test(key)) {
    const c = new THREE.Color(key);
    const hsl = {};
    c.getHSL(hsl);
    if (hsl.l > 0.62) {
      c.setHSL(hsl.h, Math.min(0.85, hsl.s * 1.15), 0.42);
      return `#${c.getHexString()}`;
    }
  }
  return hex;
}

function calibrateSystemOrbits(sys) {
  if (!sys || !sys.star || !Array.isArray(sys.planets) || sys.planets.length === 0) return;

  sys.star._parsedSolarR = parseStarSolarRadius(sys);
  sys.star._parsedSolarM = parseStarSolarMass(sys);
  if (sys.star.realRadiusSolar === undefined || isNaN(parseFloat(sys.star.realRadiusSolar)) || (isRedOrCoolDwarfStar(sys) && parseFloat(sys.star.realRadiusSolar) > 2.5)) {
    sys.star.realRadiusSolar = sys.star._parsedSolarR;
  }
  if (!sys.star.displayRadius) {
    sys.star.displayRadius = `${sys.star._parsedSolarR.toFixed(2)} R☉`;
  }

  const isCoolStar = isRedOrCoolDwarfStar(sys);

  sys.planets.forEach(p => {
    p._parsedEarthR = parsePlanetEarthRadius(p);
    p._parsedEarthM = parsePlanetEarthMass(p);
    if (p.color) p.color = normalizeSciFiPlanetColor(p.color);
    if (p.realRadiusEarth === undefined || isNaN(parseFloat(p.realRadiusEarth))) {
      p.realRadiusEarth = p._parsedEarthR;
    }
    if (!p.radius || p.radius === "-") {
      p.radius = `${p._parsedEarthR.toFixed(2)} R⊕`;
    }

    const orbElem = resolvePlanetOrbitalElements(p);
    p._realEccentricity = orbElem.e;
    p._eccentricity = orbElem.e;
    p._omegaRad = orbElem.omegaRad;
    p._incRad = orbElem.incRad;

    if (!p._schematicAdjusted) {
      const rEarth = p._parsedEarthR;
      const baseScale = isCoolStar ? 2.4 : 3.6;
      const multScale = isCoolStar ? 1.1 : 1.8;
      p._computedSchematicSize = Math.max(2.4, Math.min(isCoolStar ? 5.2 : 10.5, baseScale + Math.pow(rEarth, 0.45) * multScale));
      p._schematicAdjusted = true;
    }

    p._resolvedAU = resolvePlanetAU(sys, p);
    if (!p.realDistAU || parseFloat(p.realDistAU) <= 0) {
      p.realDistAU = parseFloat(p._resolvedAU.toFixed(4));
    }
    if (sys.hzMinAU && sys.hzMaxAU && p._resolvedAU > 0) {
      const inZone = p._resolvedAU >= parseFloat(sys.hzMinAU) && p._resolvedAU <= parseFloat(sys.hzMaxAU);
      if (inZone) p.habitable = true;
    }
  });

  populatePlanetaryMoons(sys);

  const rawStarR = Number(sys.star.radius) || 20;
  const schematicStarR = isCoolStar ? 22 : Math.max(16, Math.min(24, rawStarR));
  sys.star._safeSchematicRadius = schematicStarR;

  const sorted = [...sys.planets].sort((a, b) => (a._resolvedAU || 0) - (b._resolvedAU || 0));

  sorted.forEach((p, idx) => {
    const eCurr = p._realEccentricity || 0;
    const periCurr = p._resolvedAU * (1 - eCurr);
    const apoCurr = p._resolvedAU * (1 + eCurr);
    let overlapsInReal = false;

    if (idx > 0) {
      const prev = sorted[idx - 1];
      const apoPrev = prev._resolvedAU * (1 + (prev._realEccentricity || 0));
      if (periCurr <= apoPrev * 1.03) overlapsInReal = true;
    }
    if (idx < sorted.length - 1) {
      const next = sorted[idx + 1];
      const periNext = next._resolvedAU * (1 - (next._realEccentricity || 0));
      if (apoCurr >= periNext * 0.97) overlapsInReal = true;
    }

    p._overlapsInReal = overlapsInReal;
    p._schematicEccentricity = overlapsInReal ? eCurr : Math.min(eCurr, 0.12);
  });

  const minAU = Math.max(0.001, sorted[0]._resolvedAU);
  const maxAU = Math.max(minAU * 1.0001, sorted[sorted.length - 1]._resolvedAU);
  const minSafeSchematicDist = schematicStarR + 28;
  const maxTargetSchematicDist = Math.max(minSafeSchematicDist + 45, Math.min(340, minSafeSchematicDist + sorted.length * 48));

  let prevApoapsisEdge = schematicStarR + 12;

  sorted.forEach((p, idx) => {
    const origSize = p._computedSchematicSize || Number(p.size) || 6;
    const schemEcc = p._schematicEccentricity || 0;

    let candidateSemiMajor;
    if (sorted.length === 1) {
      candidateSemiMajor = Math.max(Number(p.dist) || 95, minSafeSchematicDist + 20);
    } else if (maxAU > minAU * 1.01) {
      const t = (Math.log10(p._resolvedAU) - Math.log10(minAU)) / (Math.log10(maxAU) - Math.log10(minAU));
      candidateSemiMajor = minSafeSchematicDist + t * (maxTargetSchematicDist - minSafeSchematicDist);
    } else {
      candidateSemiMajor = minSafeSchematicDist + idx * 36;
    }

    const maxMoonMult = (Array.isArray(p._moons) && p._moons.length > 0)
      ? Math.max(...p._moons.map(m => m.distMult + m.sizeMult))
      : 1.05;
    const ringMultiplier = Math.max(p.hasRing ? 2.25 : 1.05, maxMoonMult);

    let safeSize = Math.min(origSize, isCoolStar ? 5.2 : 10.5);
    const maxAllowedSize = (candidateSemiMajor * (1 - schemEcc) - schematicStarR - 10) / ringMultiplier;
    if (maxAllowedSize < safeSize) {
      safeSize = Math.max(2.4, maxAllowedSize);
    }

    const absoluteMinPeriapsis = schematicStarR + (safeSize * ringMultiplier) + 12;
    const minSemiMajorFromStar = absoluteMinPeriapsis / Math.max(0.15, 1 - schemEcc);
    if (candidateSemiMajor < minSemiMajorFromStar) {
      candidateSemiMajor = minSemiMajorFromStar;
    }

    if (!p._overlapsInReal) {
      const requiredMinPeriapsis = prevApoapsisEdge + (safeSize * ringMultiplier) + 14;
      const minSemiMajorFromPrev = requiredMinPeriapsis / Math.max(0.2, 1 - schemEcc);
      if (candidateSemiMajor < minSemiMajorFromPrev) {
        candidateSemiMajor = minSemiMajorFromPrev;
      }
    }

    p._safeSchematicDist = candidateSemiMajor;
    p._safeSchematicSize = safeSize;
    prevApoapsisEdge = Math.max(prevApoapsisEdge, candidateSemiMajor * (1 + schemEcc) + (safeSize * ringMultiplier));
  });

  if (sys.hzMinAU !== undefined && sys.hzMaxAU !== undefined && sorted.length > 0) {
    const hzMinAU = parseFloat(sys.hzMinAU);
    const hzMaxAU = parseFloat(sys.hzMaxAU);
    if (!isNaN(hzMinAU) && !isNaN(hzMaxAU) && hzMaxAU > hzMinAU) {
      sys._safeHzMin = Math.max(schematicStarR + 6, auToSchematicDistance(sys, hzMinAU));
      sys._safeHzMax = Math.max(sys._safeHzMin + 14, auToSchematicDistance(sys, hzMaxAU));
    }
  } else if (sys.hzMin !== undefined && sys.hzMax !== undefined) {
    sys._safeHzMin = Math.max(schematicStarR + 8, Number(sys.hzMin));
    sys._safeHzMax = Math.max(sys._safeHzMin + 16, Number(sys.hzMax));
  }

  sys._safeRealAuScale = SAFE_AU_BASE_PX;
  populateSparseBeltParticles(sys);
}

const filteredSystemsData = {};
Object.entries(systemsData).forEach(([id, sys]) => {
  try {
    calibrateSystemOrbits(sys);
    const hasPlanetInHZ = sys.isCustom || (Array.isArray(sys.planets) && sys.planets.some(p => {
      if (p.habitable) return true;
      if (sys.hzMinAU && sys.hzMaxAU && p._resolvedAU) {
        return p._resolvedAU >= sys.hzMinAU && p._resolvedAU <= sys.hzMaxAU;
      }
      return false;
    }));
    if (hasPlanetInHZ) {
      sys._featured = getFeaturedMeta(sys);
      filteredSystemsData[id] = sys;
    }
  } catch (err) {
    console.warn("Skipped invalid system:", id, err);
  }
});
if (!filteredSystemsData["sol"]) {
  calibrateSystemOrbits(fallbackSolSystem);
  filteredSystemsData["sol"] = fallbackSolSystem;
}
systemsData = filteredSystemsData;

// --- State Variables ---
let currentSystemId = "sol";
let systemSearchQuery = "";
let isSystemSidebarOpen = window.innerWidth >= 768;
let isSettingsOpen = false;
let isPlanetStripOpen = true;
let isSpeedBarOpen = true;
let showStarfield = true;
let realisticLighting = false;
let showGravityGrid = false;
let viewMode = "2d";
let isPlaying = true;
let timeSpeed = 1.0;
let isRealisticScale = false;
let showOrbits = true;
let showLabels = true;
let showHabitableZone = false;
let selectedObject = null;
let trackedObject = null;
let lastFrameTime = performance.now();

// 2D State
let canvas2D, ctx2D;
let panX = 0, panY = 0;
let zoom2D = 1;
let isDragging2D = false;
let dragStartX = 0, dragStartY = 0;
let dragMovedDist = 0;
let stars2D = [];
const starTextureCache2D = new Map();
const planetTextureCache2D = new Map();
const asteroidSpriteCache2D = new Map();

// 2D Touch Gestures State
let isTouchPanning2D = false;
let isTouchPinching2D = false;
let touchStartX = 0, touchStartY = 0;
let touchMovedDist = 0;
let lastPinchDist = 0;
let lastPinchCenterX = 0, lastPinchCenterY = 0;

// 3D State
let scene3D, camera3D, renderer3D, controls3D;
let ambientLight3D = null, dirLight3D = null, starLight3D = null, starGlowMesh3D = null, starGlowUniforms3D = null;
let starProminenceGroup3D = null, starProminenceList3D = [];
let starGroup3D = null;
let starMesh3D, starSurfaceUniforms3D = null, planetMeshes3D = [], orbitLines3D = [], hzMesh3D = null;
let gravityGrid3D = null;
let beltMeshes3D = [], oortPoints3D = null;
let asteroidTexture3D = null;
let starLabel3D = null, planetLabels3D = [];
let raycaster3D, mouse3D;
let lastTrackedPos3D = new THREE.Vector3();
const planetTextureCache3D = new Map();
const ringTextureCache3D = new Map();
let earthCloudTexture3D = null;
const _tempDummy3D = new THREE.Object3D();

// --- Crisp Concentric Multi-Band Planetary Ring Texture Generator (3D) ---
function get3DPlanetaryRingTexture(p) {
  const biome = analyzePlanetComposition(p).biome;
  const key = `ring_${biome}_${p.id || p.name || "default"}`;
  if (ringTextureCache3D.has(key)) return ringTextureCache3D.get(key);

  const width = 512;
  const height = 16;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const isUranusLike = biome === "uranus" || biome === "ice_giant";
  const baseCol = isUranusLike
    ? new THREE.Color(0x9be3ec)
    : new THREE.Color(p.color || 0xe6c280).lerp(new THREE.Color(0xf6e6c4), 0.65);

  const seed = hashPlanetSeed(key);

  for (let x = 0; x < width; x++) {
    const u = x / (width - 1);
    let density = 0;
    let tint = 1.0;

    if (isUranusLike) {
      const r1 = Math.exp(-Math.pow((u - 0.18) / 0.016, 2)) * 0.65;
      const r2 = Math.exp(-Math.pow((u - 0.34) / 0.014, 2)) * 0.72;
      const r3 = Math.exp(-Math.pow((u - 0.56) / 0.018, 2)) * 0.78;
      const r4 = Math.exp(-Math.pow((u - 0.86) / 0.028, 2)) * 0.95;
      density = Math.max(r1, r2, r3, r4);
      tint = 0.85 + 0.25 * Math.sin(u * 140);
    } else {
      if (u < 0.05 || u > 0.98) {
        density = 0;
      } else if (u < 0.22) {
        const wave = 0.5 + 0.5 * Math.sin(u * 190 + seed * 10);
        density = 0.22 + wave * 0.24;
        tint = 0.78;
      } else if (u >= 0.22 && u < 0.245) {
        density = 0.03;
      } else if (u >= 0.245 && u < 0.60) {
        const fine = 0.5 + 0.5 * Math.sin(u * 260 + seed * 7);
        const med = 0.5 + 0.5 * Math.cos(u * 85);
        density = 0.68 + fine * 0.24 + med * 0.08;
        tint = 0.92 + fine * 0.16;
      } else if (u >= 0.60 && u < 0.655) {
        density = 0.02;
      } else if (u >= 0.655 && u < 0.89) {
        const fine = 0.5 + 0.5 * Math.sin(u * 220 - seed * 5);
        density = 0.56 + fine * 0.22;
        tint = 0.88 + fine * 0.12;
      } else if (u >= 0.89 && u < 0.915) {
        density = 0.02;
      } else {
        const fRing = Math.exp(-Math.pow((u - 0.945) / 0.015, 2));
        density = fRing * 0.85;
        tint = 1.05;
      }
    }

    const r = Math.min(255, Math.max(0, Math.round(baseCol.r * 255 * tint)));
    const g = Math.min(255, Math.max(0, Math.round(baseCol.g * 255 * tint)));
    const b = Math.min(255, Math.max(0, Math.round(baseCol.b * 255 * tint)));
    const a = Math.min(255, Math.max(0, Math.round(density * 238)));

    for (let y = 0; y < height; y++) {
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  ringTextureCache3D.set(key, tex);
  return tex;
}

// --- Physics & Chemical Composition Planet Classifier ---
function hashPlanetSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || "planet");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

// --- Realistic Procedural Asteroid Textures (2D & 3D) ---
function get3DAsteroidTexture() {
  if (asteroidTexture3D) return asteroidTexture3D;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#8a857e";
  ctx.fillRect(0, 0, size, size);

  // Grainy rock noise
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const px = (i / 4) % size;
    const py = Math.floor((i / 4) / size);
    const n = hashPlanetSeed(`rock_${px}_${py}`);
    const shade = 0.65 + n * 0.55;
    data[i] = Math.min(255, Math.round(data[i] * shade));
    data[i + 1] = Math.min(255, Math.round(data[i + 1] * shade));
    data[i + 2] = Math.min(255, Math.round(data[i + 2] * shade));
  }
  ctx.putImageData(img, 0, 0);

  // Impact craters
  for (let c = 0; c < 18; c++) {
    const cx = hashPlanetSeed(`crx_${c}`) * size;
    const cy = hashPlanetSeed(`cry_${c}`) * size;
    const r = 4 + hashPlanetSeed(`crr_${c}`) * 18;
    const grad = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    grad.addColorStop(0, "rgba(35, 32, 28, 0.72)");
    grad.addColorStop(0.75, "rgba(55, 50, 45, 0.35)");
    grad.addColorStop(0.92, "rgba(215, 208, 198, 0.48)");
    grad.addColorStop(1, "rgba(140, 134, 126, 0)");
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  asteroidTexture3D = new THREE.CanvasTexture(canvas);
  asteroidTexture3D.wrapS = THREE.RepeatWrapping;
  asteroidTexture3D.wrapT = THREE.RepeatWrapping;
  asteroidTexture3D.needsUpdate = true;
  return asteroidTexture3D;
}

function get2DAsteroidSprite(variant, isKuiper) {
  const key = `${variant}_${isKuiper ? "kuiper" : "rock"}`;
  if (asteroidSpriteCache2D.has(key)) return asteroidSpriteCache2D.get(key);

  const size = 48;
  const off = document.createElement("canvas");
  off.width = size;
  off.height = size;
  const octx = off.getContext("2d");
  const cx = size / 2;
  const cy = size / 2;
  const baseR = size * 0.36;

  // Irregular rocky polygon
  const sides = 7 + (variant % 4);
  octx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const jitter = 0.72 + hashPlanetSeed(`ast2d_${key}_${i}`) * 0.45;
    const r = baseR * jitter;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) octx.moveTo(px, py);
    else octx.lineTo(px, py);
  }
  octx.closePath();

  const palette = isKuiper
    ? ["#cbd5e1", "#93c5fd", "#7dd3fc", "#bae6fd"]
    : ["#9ca3af", "#a8a29e", "#78716c", "#b5a694"];
  const baseHex = palette[variant % palette.length];
  const baseCol = new THREE.Color(baseHex);
  const darkCol = baseCol.clone().multiplyScalar(0.32);
  const lightCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.35);

  const grad = octx.createRadialGradient(cx - baseR * 0.3, cy - baseR * 0.3, baseR * 0.1, cx, cy, baseR * 1.15);
  grad.addColorStop(0, `#${lightCol.getHexString()}`);
  grad.addColorStop(0.55, `#${baseCol.getHexString()}`);
  grad.addColorStop(1, `#${darkCol.getHexString()}`);
  octx.fillStyle = grad;
  octx.fill();

  octx.save();
  octx.clip();
  for (let c = 0; c < 4; c++) {
    const crx = cx + (hashPlanetSeed(`c2x_${key}_${c}`) - 0.5) * baseR * 1.2;
    const cry = cy + (hashPlanetSeed(`c2y_${key}_${c}`) - 0.5) * baseR * 1.2;
    const cr = 2 + hashPlanetSeed(`c2r_${key}_${c}`) * 4.5;
    octx.beginPath();
    octx.arc(crx, cry, cr, 0, Math.PI * 2);
    octx.fillStyle = "rgba(0, 0, 0, 0.32)";
    octx.fill();
  }
  octx.restore();

  asteroidSpriteCache2D.set(key, off);
  return off;
}

function getGasGiantSpectralPalette(tempK, seed) {
  const T = tempK || 220;
  if (T < 150) return { primary: new THREE.Color(seed > 0.5 ? 0xd8b480 : 0xc89662), secondary: new THREE.Color(0xf4e6cf), deep: new THREE.Color(0x7c4d2b), accent: new THREE.Color(0xb85a38) };
  if (T < 350) return { primary: new THREE.Color(0xcfdce6), secondary: new THREE.Color(0xf4f8fc), deep: new THREE.Color(0x8ba2b8), accent: new THREE.Color(0xd9cdb8) };
  if (T < 900) return { primary: new THREE.Color(0x2d68b8), secondary: new THREE.Color(0x639ce0), deep: new THREE.Color(0x16366b), accent: new THREE.Color(0x4b82c8) };
  if (T < 1400) return { primary: new THREE.Color(0x4a3f4d), secondary: new THREE.Color(0x786470), deep: new THREE.Color(0x231d26), accent: new THREE.Color(0x9e5b3c) };
  return { primary: new THREE.Color(0x8e8682), secondary: new THREE.Color(0xd6cfc9), deep: new THREE.Color(0x3a2824), accent: new THREE.Color(0xe85d24) };
}

function getIceGiantSpectralPalette(tempK, seed) {
  const T = tempK || 120;
  if (T < 90) return { primary: new THREE.Color(0x7ad1db), secondary: new THREE.Color(0xb8eef2), deep: new THREE.Color(0x489ca8), accent: new THREE.Color(0xdcf8fa) };
  if (T < 260) return { primary: new THREE.Color(seed > 0.45 ? 0x3b7dd8 : 0x3a9db8), secondary: new THREE.Color(0x8ac4f2), deep: new THREE.Color(0x1d438a), accent: new THREE.Color(0xd2ecff) };
  return { primary: new THREE.Color(0x5b7694), secondary: new THREE.Color(0x9eb2c4), deep: new THREE.Color(0x314359), accent: new THREE.Color(0xc4b093) };
}

function analyzePlanetComposition(p) {
  const idLower = String(p.id || "").toLowerCase();
  const nameLower = `${p.name || ""} ${p.nameEn || ""}`.toLowerCase();
  const textAll = `${p.desc || ""} ${p.descEn || ""} ${p.funFact || ""} ${p.funFactEn || ""}`.toLowerCase();

  if (idLower === "earth" || /\bearth\b|โลก/.test(nameLower)) return { biome: "earth", tempK: 288, densityGcm3: 5.51, waterRatio: 0.71 };
  if (idLower === "mercury" || /\bmercury\b|ดาวพุธ/.test(nameLower)) return { biome: "cratered", tempK: 440, densityGcm3: 5.43, waterRatio: 0 };
  if (idLower === "venus" || /\bvenus\b|ดาวศุกร์/.test(nameLower)) return { biome: "venus", tempK: 737, densityGcm3: 5.24, waterRatio: 0 };
  if (idLower === "mars" || /\bmars\b|ดาวอังคาร/.test(nameLower)) return { biome: "mars", tempK: 210, densityGcm3: 3.93, waterRatio: 0.02 };
  if (idLower === "jupiter" || /\bjupiter\b|ดาวพฤหัสบดี/.test(nameLower)) return { biome: "jupiter", tempK: 165, densityGcm3: 1.33, waterRatio: 0 };
  if (idLower === "saturn" || /\bsaturn\b|ดาวเสาร์/.test(nameLower)) return { biome: "saturn", tempK: 134, densityGcm3: 0.69, waterRatio: 0 };
  if (idLower === "uranus" || /\buranus\b|ดาวยูเรนัส/.test(nameLower)) return { biome: "uranus", tempK: 76, densityGcm3: 1.27, waterRatio: 0 };
  if (idLower === "neptune" || /\bneptune\b|ดาวเนปจูน/.test(nameLower)) return { biome: "neptune", tempK: 72, densityGcm3: 1.64, waterRatio: 0 };

  const earthR = p._parsedEarthR || parsePlanetEarthRadius(p);
  const earthM = p._parsedEarthM || parsePlanetEarthMass(p);
  const tempK = extractNumberFromField(p.temp, false) || (p.habitable ? 265 : 320);

  let densityGcm3 = null;
  if (earthM && earthR > 0) densityGcm3 = (earthM / Math.pow(earthR, 3)) * 5.51;

  const isExplicitGas = /gas\s*giant|jovian|jupiter-like|ดาวแก๊สยักษ์|ดาวพฤหัสร้อน/.test(textAll);
  const isExplicitIceGiant = /neptune-like|mini-neptune|sub-neptune|ice\s*giant|ดาวเนปจูน/.test(textAll);
  const isExplicitOcean = /ocean\s*world|water\s*world|hycean|ดาวมหาสมุทร/.test(textAll);

  if (isExplicitGas || earthR >= 6.0 || (earthM && earthM >= 55 && earthR >= 4.2)) return { biome: "gas_giant", tempK, densityGcm3: densityGcm3 || 1.1, waterRatio: 0 };
  if (isExplicitIceGiant || earthR >= 1.75 || (densityGcm3 !== null && densityGcm3 < 2.8 && earthR >= 1.55)) return { biome: "ice_giant", tempK, densityGcm3: densityGcm3 || 1.9, waterRatio: 0.3 };
  if (tempK >= 850) return { biome: "lava", tempK, densityGcm3: densityGcm3 || 5.2, waterRatio: 0 };
  if (tempK <= 190) return { biome: "ice_world", tempK, densityGcm3: densityGcm3 || 3.4, waterRatio: 0.8 };

  if (p.habitable) {
    if (isExplicitOcean || (densityGcm3 !== null && densityGcm3 >= 2.8 && densityGcm3 < 4.3)) return { biome: "ocean_world", tempK, densityGcm3: densityGcm3 || 3.7, waterRatio: 0.92 };
    if (tempK >= 315 || (densityGcm3 !== null && densityGcm3 > 6.2)) return { biome: "arid_terran", tempK, densityGcm3: densityGcm3 || 6.4, waterRatio: 0.14 };
    if (tempK >= 200 && tempK < 245) return { biome: "tundra_world", tempK, densityGcm3: densityGcm3 || 4.8, waterRatio: 0.45 };
    const waterFrac = densityGcm3 ? Math.max(0.22, Math.min(0.75, (6.2 - densityGcm3) / 2.2)) : 0.48;
    return { biome: "temperate_rocky", tempK, densityGcm3: densityGcm3 || 5.3, waterRatio: waterFrac };
  }

  if (tempK > 450) return { biome: "venus", tempK, densityGcm3: densityGcm3 || 5.1, waterRatio: 0 };
  if (tempK >= 250 || earthR < 0.9) return { biome: "cratered", tempK, densityGcm3: densityGcm3 || 5.0, waterRatio: 0 };
  return { biome: "rocky", tempK, densityGcm3: densityGcm3 || 5.0, waterRatio: 0 };
}

function sample3DSphereNoise(x, y, z, seedOffset) {
  const s = seedOffset * 13.7;
  const n1 = Math.sin(x * 2.4 + s + Math.cos(y * 2.1 - z * 1.9 + s) * 1.6) * Math.cos(y * 2.3 - s + Math.sin(z * 2.5 + x * 1.7) * 1.6);
  const n2 = Math.sin(x * 5.3 - z * 4.8 + s * 1.7 + Math.cos(y * 5.6) * 1.3) * Math.cos(y * 5.1 + x * 4.7 - s);
  const n3 = Math.sin(x * 11.4 + y * 10.8 + z * 11.9 + s * 2.3) * 0.5;
  return n1 * 0.55 + n2 * 0.32 + n3 * 0.13;
}

function computePlanetSurfaceRGB(comp, nx, ny, nz, baseCol, seed) {
  const biome = comp.biome;
  const lat = Math.abs(ny);
  const n = sample3DSphereNoise(nx, ny, nz, seed);
  const detail = sample3DSphereNoise(nx * 2.3, ny * 2.3, nz * 2.3, seed + 4.1);
  let r = baseCol.r, g = baseCol.g, b = baseCol.b;

  if (biome === "earth") {
    const continentVal = n + detail * 0.35 - 0.03;
    const polarCap = lat + n * 0.06 > 0.85;
    if (polarCap) { r = 0.94; g = 0.97; b = 1.00; }
    else if (continentVal > 0.0) {
      const elev = Math.min(1, continentVal * 2.2);
      const moisture = Math.cos(ny * 3.8 + detail * 1.5);
      if (elev > 0.72) { r = 0.54 + elev * 0.24; g = 0.50 + elev * 0.22; b = 0.45 + elev * 0.20; }
      else if (moisture < -0.25 && lat < 0.52) { r = 0.78; g = 0.65; b = 0.38; }
      else { r = 0.16 + elev * 0.18; g = 0.46 + elev * 0.18; b = 0.18 + elev * 0.10; }
    } else {
      const depth = Math.max(0, Math.min(1, -continentVal * 2.4));
      r = 0.04 + (1 - depth) * 0.12; g = 0.23 + (1 - depth) * 0.35; b = 0.56 + (1 - depth) * 0.35;
    }
    const cloudN = sample3DSphereNoise(nx * 1.7 + 1.2, ny * 2.8, nz * 1.7 - 0.8, seed + 9.2);
    if (cloudN > 0.28) {
      const cAlpha = Math.min(0.65, (cloudN - 0.28) * 1.45);
      r = r * (1 - cAlpha) + 0.97 * cAlpha; g = g * (1 - cAlpha) + 0.98 * cAlpha; b = b * (1 - cAlpha) + 1.00 * cAlpha;
    }
  } else if (biome === "ocean_world") {
    const islandVal = n + detail * 0.35 - 0.48;
    const polarIce = lat + n * 0.05 > 0.88;
    if (polarIce) { r = 0.88; g = 0.94; b = 0.99; }
    else if (islandVal > 0.0) { r = 0.24; g = 0.36; b = 0.28; }
    else {
      const depth = Math.min(1, -islandVal * 1.4);
      r = 0.03 + (1 - depth) * 0.10; g = 0.18 + (1 - depth) * 0.32; b = 0.48 + (1 - depth) * 0.36;
    }
  } else if (biome === "temperate_rocky") {
    const seaThreshold = (comp.waterRatio - 0.5) * 0.7;
    const landVal = n + detail * 0.35 - seaThreshold;
    const polarIce = lat + n * 0.06 > 0.82;
    if (polarIce) { r = 0.90; g = 0.94; b = 0.98; }
    else if (landVal > 0.0) {
      const elev = Math.min(1, landVal * 2.0);
      const tintShift = (seed - 0.5) * 0.18;
      r = Math.min(1, Math.max(0.15, 0.44 + elev * 0.22 + tintShift));
      g = Math.min(1, Math.max(0.15, 0.42 + elev * 0.16 - tintShift * 0.4));
      b = Math.min(1, Math.max(0.12, 0.28 + elev * 0.12));
    } else {
      const depth = Math.min(1, -landVal * 2.2);
      r = 0.06 + (1 - depth) * 0.10; g = 0.24 + (1 - depth) * 0.26; b = 0.46 + (1 - depth) * 0.30;
    }
  } else if (biome === "arid_terran") {
    const basinVal = n + detail * 0.35 + 0.34;
    if (basinVal < 0.0) { r = 0.09; g = 0.30; b = 0.48; }
    else {
      const strata = Math.sin(ny * 14.0 + detail * 2.5) * 0.08;
      const shade = 0.78 + n * 0.25 + strata;
      r = Math.min(1, 0.76 * shade); g = Math.min(1, 0.52 * shade); b = Math.min(1, 0.31 * shade);
    }
  } else if (biome === "tundra_world") {
    const iceCover = lat * 0.85 + n * 0.35 + detail * 0.2;
    if (iceCover > 0.42) { r = 0.84; g = 0.90; b = 0.96; }
    else if (n < -0.15) { r = 0.08; g = 0.22; b = 0.38; }
    else { r = 0.34 + detail * 0.1; g = 0.38 + detail * 0.1; b = 0.42 + detail * 0.1; }
  } else if (biome === "mars") {
    const darkBasalt = n + detail * 0.4 < -0.12;
    const polarIce = lat + n * 0.05 > 0.88;
    if (polarIce) { r = 0.92; g = 0.93; b = 0.95; }
    else if (darkBasalt) { r = 0.45; g = 0.20; b = 0.13; }
    else {
      const shade = 0.85 + detail * 0.25;
      r = Math.min(1, 0.82 * shade); g = Math.min(1, 0.36 * shade); b = Math.min(1, 0.20 * shade);
    }
  } else if (biome === "venus") {
    const swirl = Math.sin(ny * 9.0 + n * 3.2) * 0.5 + 0.5;
    r = 0.86 + swirl * 0.10; g = 0.68 + swirl * 0.14; b = 0.34 + swirl * 0.12;
  } else if (biome === "cratered" || biome === "rocky") {
    const ridge = Math.abs(detail);
    const crater = Math.sin(nx * 14.0 + seed * 9) * Math.cos(ny * 14.0 - seed * 7) * Math.sin(nz * 14.0);
    const rockBase = new THREE.Color(seed > 0.5 ? 0x7c746c : 0x6b6764);
    const shade = 0.72 + n * 0.28 + (crater > 0.45 ? -0.18 : ridge * 0.15);
    r = Math.min(1, Math.max(0.12, rockBase.r * shade));
    g = Math.min(1, Math.max(0.12, rockBase.g * shade));
    b = Math.min(1, Math.max(0.12, rockBase.b * shade));
  } else if (biome === "jupiter" || biome === "saturn" || biome === "gas_giant") {
    let pal;
    if (biome === "jupiter") pal = { primary: new THREE.Color(0xc89b6e), secondary: new THREE.Color(0xf3e5d0), deep: new THREE.Color(0x8a4b2a), accent: new THREE.Color(0xd65336) };
    else if (biome === "saturn") pal = { primary: new THREE.Color(0xdcc38e), secondary: new THREE.Color(0xf6ebd2), deep: new THREE.Color(0x9e8456), accent: new THREE.Color(0xc7aa73) };
    else pal = getGasGiantSpectralPalette(comp.tempK, seed);

    const turb = n * 0.35 + detail * 0.15;
    const bandFreq = biome === "saturn" ? 16.0 : 13.0;
    const band = Math.sin((ny + turb * 0.18) * bandFreq);
    const fineBand = Math.cos((ny - turb * 0.12) * (bandFreq * 2.3));
    const mixT = Math.max(0, Math.min(1, 0.5 + band * 0.36 + fineBand * 0.14));

    const cLow = pal.deep.clone().lerp(pal.primary, 0.55);
    const cHigh = pal.secondary;
    r = cLow.r + (cHigh.r - cLow.r) * mixT;
    g = cLow.g + (cHigh.g - cLow.g) * mixT;
    b = cLow.b + (cHigh.b - cLow.b) * mixT;
  } else if (biome === "uranus" || biome === "neptune" || biome === "ice_giant") {
    let pal;
    if (biome === "uranus") pal = { primary: new THREE.Color(0x7fd4de), secondary: new THREE.Color(0xb8f0f5), deep: new THREE.Color(0x4ea3b0), accent: new THREE.Color(0xdcf9fc) };
    else if (biome === "neptune") pal = { primary: new THREE.Color(0x3668d4), secondary: new THREE.Color(0x6398f2), deep: new THREE.Color(0x1e3f9e), accent: new THREE.Color(0xcfe4ff) };
    else pal = getIceGiantSpectralPalette(comp.tempK, seed);

    const band = Math.sin((ny + n * 0.14) * 10.0) * 0.5 + 0.5;
    const streak = detail > 0.36 ? (detail - 0.36) * 0.85 : 0;
    r = pal.deep.r + (pal.secondary.r - pal.deep.r) * band + pal.accent.r * streak * 0.35;
    g = pal.deep.g + (pal.secondary.g - pal.deep.g) * band + pal.accent.g * streak * 0.35;
    b = pal.deep.b + (pal.secondary.b - pal.deep.b) * band + pal.accent.b * streak * 0.35;
  } else if (biome === "lava") {
    const crack = 1.0 - Math.abs(detail);
    if (crack > 0.78) {
      const glow = (crack - 0.78) / 0.22;
      r = 0.98; g = 0.35 + glow * 0.55; b = 0.05 + glow * 0.2;
    } else {
      r = 0.16 + n * 0.06; g = 0.11 + n * 0.04; b = 0.12 + n * 0.04;
    }
  } else if (biome === "ice_world") {
    const crack = 1.0 - Math.abs(detail);
    const tint = 0.86 + n * 0.14;
    r = Math.min(1, (0.76 * tint) + (crack > 0.85 ? -0.15 : 0));
    g = Math.min(1, (0.88 * tint) + (crack > 0.85 ? -0.05 : 0));
    b = Math.min(1, 0.98 * tint);
  }

  return [
    Math.min(255, Math.max(0, Math.round(r * 255))),
    Math.min(255, Math.max(0, Math.round(g * 255))),
    Math.min(255, Math.max(0, Math.round(b * 255)))
  ];
}

function get3DPlanetTexture(p) {
  const comp = analyzePlanetComposition(p);
  const colorKey = (p.color || "#3498db").toLowerCase();
  const cacheKey = `3d_${comp.biome}_${Math.round(comp.tempK)}_${p.id || p.name}`;
  if (planetTextureCache3D.has(cacheKey)) return planetTextureCache3D.get(cacheKey);

  const width = 512, height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const baseCol = new THREE.Color(colorKey);
  const seed = hashPlanetSeed(p.id || p.name || colorKey);

  for (let y = 0; y < height; y++) {
    const phi = (y / (height - 1)) * Math.PI;
    const ny = Math.cos(phi);
    const sinPhi = Math.sin(phi);
    for (let x = 0; x < width; x++) {
      const theta = (x / width) * Math.PI * 2;
      const nx = -sinPhi * Math.cos(theta);
      const nz = sinPhi * Math.sin(theta);
      const [r, g, b] = computePlanetSurfaceRGB(comp, nx, ny, nz, baseCol, seed);
      const idx = (y * width + x) * 4;
      data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  planetTextureCache3D.set(cacheKey, tex);
  return tex;
}

function get3DEarthCloudTexture() {
  if (earthCloudTexture3D) return earthCloudTexture3D;
  const width = 512, height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let y = 0; y < height; y++) {
    const phi = (y / (height - 1)) * Math.PI;
    const ny = Math.cos(phi);
    const sinPhi = Math.sin(phi);
    for (let x = 0; x < width; x++) {
      const theta = (x / width) * Math.PI * 2;
      const nx = -sinPhi * Math.cos(theta);
      const nz = sinPhi * Math.sin(theta);
      const swirl = sample3DSphereNoise(nx * 1.9, ny * 3.1, nz * 1.9, 7.7);
      const fine = sample3DSphereNoise(nx * 4.5, ny * 5.2, nz * 4.5, 3.3);
      const val = swirl * 0.72 + fine * 0.28;
      const alpha = val > 0.14 ? Math.min(225, Math.round((val - 0.14) * 420)) : 0;
      const idx = (y * width + x) * 4;
      data[idx] = 255; data[idx + 1] = 255; data[idx + 2] = 255; data[idx + 3] = alpha;
    }
  }

  ctx.putImageData(img, 0, 0);
  earthCloudTexture3D = new THREE.CanvasTexture(canvas);
  earthCloudTexture3D.wrapS = THREE.RepeatWrapping;
  earthCloudTexture3D.needsUpdate = true;
  return earthCloudTexture3D;
}

function get2DPlanetSprite(p) {
  const comp = analyzePlanetComposition(p);
  const colorKey = (p.color || "#3498db").toLowerCase();
  const cacheKey = `2d_full_${comp.biome}_${Math.round(comp.tempK)}_${p.id || p.name}`;
  if (planetTextureCache2D.has(cacheKey)) return planetTextureCache2D.get(cacheKey);

  const size = 256;
  const off = document.createElement("canvas");
  off.width = size; off.height = size;
  const octx = off.getContext("2d");
  const img = octx.createImageData(size, size);
  const data = img.data;

  const baseCol = new THREE.Color(colorKey);
  const seed = hashPlanetSeed(p.id || p.name || colorKey);
  const half = (size - 1) * 0.5;
  const sphereR = half - 1.0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / sphereR;
      const dy = -(y - half) / sphereR;
      const r2 = dx * dx + dy * dy;
      const idx = (y * size + x) * 4;
      const clampedR2 = Math.min(1.0, r2);
      const dz = Math.sqrt(Math.max(0, 1.0 - clampedR2));
      const normFactor = r2 > 1.0 ? 1.0 / Math.sqrt(r2) : 1.0;
      const [r, g, b] = computePlanetSurfaceRGB(comp, dx * normFactor, dy * normFactor, dz, baseCol, seed);
      const limb = 0.68 + 0.35 * Math.pow(dz, 0.45);
      let alpha = 255;
      if (r2 > 0.975) alpha = Math.max(0, Math.min(255, Math.round(((1.015 - r2) / 0.04) * 255)));

      data[idx] = Math.min(255, Math.round(r * limb));
      data[idx + 1] = Math.min(255, Math.round(g * limb));
      data[idx + 2] = Math.min(255, Math.round(b * limb));
      data[idx + 3] = alpha;
    }
  }

  octx.putImageData(img, 0, 0);
  planetTextureCache2D.set(cacheKey, off);
  return off;
}

// --- Vertical Cartographic AU Scale Bar Updater ---
function formatAuTickLabel(val, step) {
  if (val === 0) return "0.00 AU";
  let decimals = 2;
  if (step < 0.001) decimals = 4;
  else if (step < 0.01) decimals = 3;
  else if (step < 1) decimals = 2;
  else if (step < 10) decimals = 1;
  else decimals = 0;
  return `${val.toFixed(decimals)} AU`;
}

function updateScaleBar() {
  const container = document.getElementById("au-scale-bar");
  const ticksEl = document.getElementById("au-scale-ticks");
  const labelsEl = document.getElementById("au-scale-labels");
  if (!container || !ticksEl || !labelsEl) return;

  if (!isRealisticScale) {
    container.classList.add("hidden");
    return;
  }

  const sys = systemsData[currentSystemId];
  if (!sys) {
    container.classList.add("hidden");
    return;
  }

  const baseAuPx = getAuScale(sys);
  let pxPerAU = 0;

  if (viewMode === "2d") {
    pxPerAU = baseAuPx * zoom2D;
  } else if (camera3D && controls3D) {
    const distToPlane = Math.max(0.001, camera3D.position.distanceTo(controls3D.target));
    const vFovRad = (camera3D.fov * Math.PI) / 180;
    const pxPerWorldUnit = (window.innerHeight * 0.5) / (distToPlane * Math.tan(vFovRad * 0.5));
    pxPerAU = baseAuPx * pxPerWorldUnit;
  }

  if (!pxPerAU || !isFinite(pxPerAU) || pxPerAU <= 0) {
    container.classList.add("hidden");
    return;
  }

  container.classList.remove("hidden");

  const maxBarPx = window.innerWidth < 640 ? 120 : 155;
  const targetStepPx = window.innerWidth < 640 ? 32 : 40;
  const rawStepAU = targetStepPx / pxPerAU;
  const exp = Math.floor(Math.log10(rawStepAU));
  const base = Math.pow(10, exp);
  const frac = rawStepAU / base;

  let stepAU;
  if (frac < 1.5) stepAU = 1 * base;
  else if (frac < 3.5) stepAU = 2 * base;
  else if (frac < 7.5) stepAU = 5 * base;
  else stepAU = 10 * base;

  const stepPx = stepAU * pxPerAU;
  const numIntervals = Math.max(2, Math.min(5, Math.floor(maxBarPx / stepPx)));
  const totalHeightPx = Math.round(numIntervals * stepPx);

  ticksEl.style.height = `${totalHeightPx}px`;
  labelsEl.style.height = `${totalHeightPx}px`;

  let ticksHtml = "";
  let labelsHtml = "";

  for (let i = 0; i <= numIntervals; i++) {
    const bottomPx = Math.round(i * stepPx);
    const valAU = i * stepAU;
    const isZero = i === 0;
    const isTop = i === numIntervals;

    ticksHtml += `<div class="absolute right-0 ${isZero || isTop ? 'w-3 border-cyan-300' : 'w-2 border-cyan-400/80'} border-t-2" style="bottom: ${bottomPx}px;"></div>`;
    labelsHtml += `<div class="absolute left-0 leading-none whitespace-nowrap ${isZero ? 'text-cyan-400 font-bold' : 'text-slate-200'}" style="bottom: ${bottomPx}px; transform: translateY(50%);">${formatAuTickLabel(valAU, stepAU)}</div>`;

    if (i < numIntervals && stepPx >= 24) {
      const midBottomPx = Math.round((i + 0.5) * stepPx);
      ticksHtml += `<div class="absolute right-0 w-1.5 border-t border-cyan-400/45" style="bottom: ${midBottomPx}px;"></div>`;
    }
  }

  ticksEl.innerHTML = ticksHtml;
  labelsEl.innerHTML = labelsHtml;
}

// --- Proportional Orbital Velocity Helper ---
function getPlanetAngularSpeed(sys, planet) {
  if (!sys || !planet || !sys.planets || sys.planets.length === 0) return 0;

  if (sys.id === "sol") {
    const earthPeriodDays = 365.25;
    const planetPeriodDays = Number(planet.periodDays) || earthPeriodDays;
    const orbitDurationSec = 15 * (planetPeriodDays / earthPeriodDays);
    return (Math.PI * 2) / orbitDurationSec;
  } else {
    let innermost = sys.planets[0];
    for (let i = 1; i < sys.planets.length; i++) {
      const p = sys.planets[i];
      const pDist = p._resolvedAU || Number(p.realDistAU) || Number(p.dist);
      const minDist = innermost._resolvedAU || Number(innermost.realDistAU) || Number(innermost.dist);
      if (pDist < minDist) innermost = p;
    }
    const innerPeriod = Number(innermost.periodDays) || 1;
    const planetPeriod = Number(planet.periodDays) || innerPeriod;
    const orbitDurationSec = 10 * (planetPeriod / innerPeriod);
    return (Math.PI * 2) / orbitDurationSec;
  }
}

function colorToRgba(colorStr, alpha) {
  if (!colorStr) return `rgba(255, 255, 255, ${alpha})`;
  if (colorStr.startsWith("#")) {
    let hex = colorStr.slice(1);
    if (hex.length === 3) hex = hex.split("").map(c => c + c).join("");
    const num = parseInt(hex, 16);
    if (!isNaN(num)) {
      const r = (num >> 16) & 255;
      const g = (num >> 8) & 255;
      const b = num & 255;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(255, 220, 150, ${alpha})`;
}

// --- 2D Procedural Solar Plasma Sphere Generator (with Sunspots & Flares) ---
function get2DStarPlasmaSprite(colorHex) {
  const key = (colorHex || "#ffaa00").toLowerCase();
  if (starTextureCache2D.has(key)) return starTextureCache2D.get(key);

  const size = 256;
  const off = document.createElement("canvas");
  off.width = size; off.height = size;
  const octx = off.getContext("2d");
  const img = octx.createImageData(size, size);
  const data = img.data;

  const baseCol = new THREE.Color(key);
  const deepCol = baseCol.clone().multiplyScalar(0.28);
  deepCol.r = Math.min(1, deepCol.r * 1.35);
  const brightCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.85);
  const spotSeed = hashPlanetSeed(`sunspots_${key}`);

  const half = size * 0.5;
  const maxR = half - 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / maxR;
      const dy = (y - half) / maxR;
      const r2 = dx * dx + dy * dy;
      const idx = (y * size + x) * 4;
      if (r2 > 1.0) { data[idx + 3] = 0; continue; }

      const dz = Math.sqrt(Math.max(0, 1.0 - r2));
      const sx = dx * 7.5, sy = dy * 7.5, sz = dz * 7.5;
      const n1 = Math.sin(sx * 1.7 + Math.cos(sy * 1.9 + sz * 1.3) * 1.8) * Math.cos(sy * 1.6 + Math.sin(sz * 2.1 + sx * 1.2) * 1.8);
      const n2 = Math.sin(sx * 3.8 + sz * 3.4 + Math.cos(sy * 4.1) * 1.5) * Math.cos(sy * 3.7 - sx * 3.2);
      const n3 = Math.sin(sx * 8.2 + sy * 7.9 + sz * 8.5);
      const ridge = 1.0 - Math.abs(n1 * 0.6 + n2 * 0.4);
      const gran = Math.max(0, Math.min(1, Math.pow(ridge, 1.55) * 0.85 + n3 * 0.14 + 0.15));
      const flare = Math.max(0, (gran - 0.76) / 0.24);
      const limb = Math.pow(dz, 0.44);

      // Sunspot umbra / penumbra near mid-latitudes
      const latMask = Math.exp(-Math.pow((Math.abs(dy) - 0.34) / 0.22, 2));
      const spotNoise = sample3DSphereNoise(dx * 3.1, dy * 3.1, dz * 3.1, spotSeed + 2.5);
      const spotDark = latMask * Math.max(0, (spotNoise - 0.56) * 3.2);

      let r = deepCol.r + (baseCol.r - deepCol.r) * gran;
      let g = deepCol.g + (baseCol.g - deepCol.g) * gran;
      let b = deepCol.b + (baseCol.b - deepCol.b) * gran;
      r = r + (brightCol.r - r) * (flare * flare * 0.94);
      g = g + (brightCol.g - g) * (flare * flare * 0.94);
      b = b + (brightCol.b - b) * (flare * flare * 0.94);

      const spotFactor = Math.max(0.16, 1.0 - spotDark * 0.85);
      r *= spotFactor * (0.42 + 0.68 * limb);
      g *= spotFactor * (0.36 + 0.72 * limb);
      b *= spotFactor * (0.32 + 0.74 * limb);
      const edgeAlpha = r2 > 0.96 ? Math.max(0, (1.0 - r2) / 0.04) : 1.0;

      data[idx] = Math.min(255, Math.max(0, Math.round(r * 255)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(g * 255)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(b * 255)));
      data[idx + 3] = Math.round(edgeAlpha * 255);
    }
  }

  octx.putImageData(img, 0, 0);
  starTextureCache2D.set(key, off);
  return off;
}

// --- 3D 360-Degree Seamless Solar Plasma Material (with Sunspots & Active Flares) ---
function createSolarSurfaceMaterial3D(starColorHex) {
  const baseCol = new THREE.Color(starColorHex || "#ffaa00");
  const deepCol = baseCol.clone().multiplyScalar(0.24);
  deepCol.r = Math.min(1.0, deepCol.r * 1.45);
  const brightCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.88);

  const uniforms = {
    uTime: { value: 0 },
    uBaseColor: { value: baseCol },
    uDeepColor: { value: deepCol },
    uBrightColor: { value: brightCol }
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms,
    transparent: false,
    depthWrite: true,
    depthTest: true,
    vertexShader: `
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vObjPos = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uDeepColor;
      uniform vec3 uBrightColor;
      varying vec3 vObjPos;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
      vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

      float snoise(vec3 v) {
        const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
        const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i  = floor(v + dot(v, C.yyy));
        vec3 x0 = v - i + dot(i, C.xxx);
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy);
        vec3 i2 = max(g.xyz, l.zxy);
        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;
        i = mod(i, 289.0);
        vec4 p = permute(permute(permute(
                  i.z + vec4(0.0, i1.z, i2.z, 1.0))
                + i.y + vec4(0.0, i1.y, i2.y, 1.0))
                + i.x + vec4(0.0, i1.x, i2.x, 1.0));
        float n_ = 0.142857142857;
        vec3 ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_);
        vec4 x = x_ * ns.x + ns.yyyy;
        vec4 y = y_ * ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4(x.xy, y.xy);
        vec4 b1 = vec4(x.zw, y.zw);
        vec4 s0 = floor(b0) * 2.0 + 1.0;
        vec4 s1 = floor(b1) * 2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
        vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
        vec3 p0 = vec3(a0.xy, h.x);
        vec3 p1 = vec3(a0.zw, h.y);
        vec3 p2 = vec3(a1.xy, h.z);
        vec3 p3 = vec3(a1.zw, h.w);
        vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
        p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
        m = m * m;
        return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
      }

      float plasmaFbm(vec3 p) {
        float sum = 0.0;
        float amp = 0.52;
        float freq = 1.0;
        for (int i = 0; i < 4; i++) {
          float n = snoise(p * freq);
          float ridge = 1.0 - abs(n);
          sum += (ridge * ridge) * amp;
          freq *= 2.15;
          amp *= 0.48;
        }
        return sum;
      }

      void main() {
        vec3 p = vObjPos * 5.2;
        float flow = uTime * 0.14;
        float nMain = plasmaFbm(p + vec3(flow, -flow * 0.7, flow * 0.4));
        float nFine = snoise(vObjPos * 20.0 - vec3(flow * 1.6));
        float heat = clamp(nMain * 1.08 + nFine * 0.14, 0.0, 1.4);

        // Sunspots (darker magnetic regions at active latitudes)
        float latBand = exp(-pow((abs(vObjPos.y) - 0.32) / 0.26, 2.0));
        float spotField = snoise(vObjPos * 3.4 + vec3(flow * 0.18, 0.0, -flow * 0.12));
        float sunspot = latBand * smoothstep(0.56, 0.78, spotField);

        // Bright active regions / solar faculae near sunspots
        float faculae = latBand * smoothstep(0.42, 0.58, spotField) * (1.0 - sunspot);
        float activeFlare = smoothstep(0.82, 1.18, heat) + faculae * 0.55;

        vec3 col = mix(uDeepColor, uBaseColor, smoothstep(0.22, 0.84, heat));
        col = mix(col, uBrightColor, clamp(activeFlare * 0.90, 0.0, 1.0));
        col = mix(col, uDeepColor * 0.22, sunspot * 0.88);

        float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
        float limb = pow(ndotv, 0.42);
        col *= (0.44 + 0.68 * limb);

        // Chromospheric limb glow
        float rim = pow(1.0 - ndotv, 3.0);
        col += mix(uBaseColor, uBrightColor, 0.35) * rim * 0.55;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  return { material: mat, uniforms: uniforms };
}

// --- 3D Solar Prominence Loops Generator (for every host star) ---
function createSolarProminences3D(starRadius, starColorHex, seedStr) {
  const group = new THREE.Group();
  const list = [];
  const baseCol = new THREE.Color(starColorHex || "#ffaa00");
  const flareCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.45);
  const loopCount = 6;

  for (let i = 0; i < loopCount; i++) {
    const s1 = hashPlanetSeed(`prom_${seedStr}_${i}_a`);
    const s2 = hashPlanetSeed(`prom_${seedStr}_${i}_b`);
    const s3 = hashPlanetSeed(`prom_${seedStr}_${i}_c`);

    const lat = (s1 - 0.5) * 1.1; // Active mid-low latitudes
    const lon = s2 * Math.PI * 2;
    const span = 0.24 + s3 * 0.26;
    const archHeight = starRadius * (1.18 + s3 * 0.34);

    const p0 = new THREE.Vector3().setFromSphericalCoords(starRadius * 0.98, Math.PI / 2 - lat, lon - span * 0.5);
    const p3 = new THREE.Vector3().setFromSphericalCoords(starRadius * 0.98, Math.PI / 2 - lat + (s3 - 0.5) * 0.14, lon + span * 0.5);
    const midDir = p0.clone().add(p3).normalize();
    const p1 = p0.clone().lerp(midDir.clone().multiplyScalar(archHeight), 0.65);
    const p2 = p3.clone().lerp(midDir.clone().multiplyScalar(archHeight), 0.65);

    const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, starRadius * (0.018 + s1 * 0.018), 6, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? flareCol : baseCol,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const mesh = new THREE.Mesh(tubeGeo, tubeMat);
    mesh.renderOrder = 2;
    group.add(mesh);
    list.push({
      mesh,
      phase: s1 * Math.PI * 2,
      speed: 0.45 + s2 * 0.85,
      baseOpacity: 0.24 + s3 * 0.38
    });
  }

  return { group, list };
}

// --- Spacetime Gravity Grid Button Injector & Controller ---
function injectGravityGridButton() {
  if (document.getElementById("btn-gravity-grid-toggle")) return;

  const anchorBtn = document.getElementById("btn-orbit-toggle") || document.getElementById("btn-hz-toggle");
  if (!anchorBtn || !anchorBtn.parentElement) return;

  const btn = document.createElement("button");
  btn.id = "btn-gravity-grid-toggle";
  btn.type = "button";
  btn.title = currentLang === "en" ? "Toggle Spacetime Gravity Grid" : "เปิด/ปิด ตารางกาล-อวกาศจำลองแรงโน้มถ่วง";
  btn.className = "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700 flex items-center gap-1.5";
  btn.innerHTML = `<i class="fa-solid fa-border-all text-xs"></i><span id="gravity-grid-btn-label" class="hidden sm:inline">${currentLang === "en" ? "Spacetime Grid" : "ตารางแรงโน้มถ่วง"}</span>`;
  btn.addEventListener("click", toggleGravityGrid);

  anchorBtn.insertAdjacentElement("afterend", btn);
}

function toggleGravityGrid() {
  showGravityGrid = !showGravityGrid;
  const btn = document.getElementById("btn-gravity-grid-toggle");
  if (btn) {
    btn.className = showGravityGrid
      ? "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-cyan-600/35 text-cyan-300 hover:bg-cyan-600/45 transition-all border border-cyan-400/70 shadow-[0_0_12px_rgba(34,211,238,0.28)] flex items-center gap-1.5"
      : "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700 flex items-center gap-1.5";
  }
  if (gravityGrid3D) {
    gravityGrid3D.visible = showGravityGrid;
    if (showGravityGrid) update3DGravityGrid();
  }
}

// --- 2D Warped Spacetime Grid Renderer ---
function draw2DGravityGrid(sys, centerX, centerY, starRadiusScreen) {
  if (!showGravityGrid || !sys) return;

  const w = canvas2D.width;
  const h = canvas2D.height;
  const starSolarM = sys.star._parsedSolarM || parseStarSolarMass(sys);

  const sources = [];
  const starStrength = (1800 + Math.min(2800, Math.pow(starSolarM, 0.5) * 2400)) * Math.max(0.35, Math.min(2.2, Math.sqrt(zoom2D)));
  const starCoreR = Math.max(26, starRadiusScreen * 1.45);
  sources.push({ x: centerX, y: centerY, strength: starStrength, coreR: starCoreR });

  if (Array.isArray(sys.planets)) {
    for (let i = 0; i < sys.planets.length; i++) {
      const p = sys.planets[i];
      const distScreen = getPlanetDist(sys, p) * zoom2D;
      const sx = centerX + Math.cos(p.angle) * distScreen;
      const sy = centerY + Math.sin(p.angle) * distScreen;
      if (sx < -250 || sx > w + 250 || sy < -250 || sy > h + 250) continue;

      const earthM = p._parsedEarthM || parsePlanetEarthMass(p) || Math.pow(p._parsedEarthR || 1, 2.2);
      const pSizeScreen = isRealisticScale
        ? Math.max(getPlanetRealRadius(p, sys) * zoom2D, 2.2)
        : Math.max(getPlanetSchematicSize(p) * zoom2D, 2.4);

      const pStrength = (160 + Math.min(1150, Math.pow(earthM, 0.45) * 140)) * Math.max(0.45, Math.min(2.0, Math.sqrt(zoom2D)));
      const pCoreR = Math.max(16, pSizeScreen * 2.2);
      sources.push({ x: sx, y: sy, strength: pStrength, coreR: pCoreR });
    }
  }

  const rawStep = 56 * zoom2D;
  const exp = Math.floor(Math.log2(Math.max(0.0001, rawStep / 48)));
  const gridStep = Math.max(28, Math.min(96, rawStep / Math.pow(2, exp)));

  const warpPoint = (gx, gy) => {
    let dxTotal = 0;
    let dyTotal = 0;
    for (let s = 0; s < sources.length; s++) {
      const src = sources[s];
      const vx = src.x - gx;
      const vy = src.y - gy;
      const d2 = vx * vx + vy * vy;
      const dist = Math.sqrt(d2);
      if (dist < 0.001) continue;
      const smoothDenom = Math.sqrt(d2 + src.coreR * src.coreR);
      const pull = Math.min(dist * 0.65, src.strength / smoothDenom);
      dxTotal += (vx / dist) * pull;
      dyTotal += (vy / dist) * pull;
    }
    return [gx + dxTotal, gy + dyTotal];
  };

  const margin = gridStep * 2.5;
  const startX = centerX + Math.floor((-margin - centerX) / gridStep) * gridStep;
  const endX = w + margin;
  const startY = centerY + Math.floor((-margin - centerY) / gridStep) * gridStep;
  const endY = h + margin;
  const subStep = Math.max(6, gridStep / 8);

  ctx2D.save();
  ctx2D.lineWidth = 1.05;
  ctx2D.lineJoin = "round";
  ctx2D.lineCap = "round";
  ctx2D.strokeStyle = "rgba(56, 189, 248, 0.28)";

  for (let gx = startX; gx <= endX; gx += gridStep) {
    ctx2D.beginPath();
    let first = true;
    for (let gy = startY; gy <= endY; gy += subStep) {
      const [wx, wy] = warpPoint(gx, gy);
      if (first) { ctx2D.moveTo(wx, wy); first = false; }
      else ctx2D.lineTo(wx, wy);
    }
    ctx2D.stroke();
  }

  for (let gy = startY; gy <= endY; gy += gridStep) {
    ctx2D.beginPath();
    let first = true;
    for (let gx = startX; gx <= endX; gx += subStep) {
      const [wx, wy] = warpPoint(gx, gy);
      if (first) { ctx2D.moveTo(wx, wy); first = false; }
      else ctx2D.lineTo(wx, wy);
    }
    ctx2D.stroke();
  }

  ctx2D.restore();
}

// --- 3D Warped Spacetime Gravity Well Mesh Builder & Updater ---
const GRAVITY_GRID_SEGMENTS = 160;

function build3DGravityGrid(sys) {
  if (!scene3D) return;
  if (gravityGrid3D) {
    if (gravityGrid3D.geometry) gravityGrid3D.geometry.dispose();
    if (gravityGrid3D.material) gravityGrid3D.material.dispose();
    scene3D.remove(gravityGrid3D);
    gravityGrid3D = null;
  }

  let maxDist = 280;
  if (sys && Array.isArray(sys.planets) && sys.planets.length > 0) {
    sys.planets.forEach(p => {
      const a = getPlanetSemiMajorAxis(sys, p);
      if (a > maxDist) maxDist = a;
    });
  }
  const extent = Math.min(85000, Math.max(260, maxDist * 1.45));
  const segs = GRAVITY_GRID_SEGMENTS;

  const coords = new Float32Array(segs + 1);
  for (let i = 0; i <= segs; i++) {
    const u = (i / segs) * 2 - 1;
    const sign = u < 0 ? -1 : 1;
    const absU = Math.abs(u);
    const curvedU = sign * (0.32 * absU + 0.68 * Math.pow(absU, 2.6));
    coords[i] = curvedU * extent;
  }

  const lineCount = (segs + 1) * 2;
  const vertsPerLine = segs + 1;
  const totalVerts = lineCount * vertsPerLine;

  const baseXZ = new Float32Array(totalVerts * 2);
  const positions = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const indices = [];

  let vIdx = 0;

  for (let iz = 0; iz <= segs; iz++) {
    const z = coords[iz];
    for (let ix = 0; ix <= segs; ix++) {
      const x = coords[ix];
      baseXZ[vIdx * 2] = x;
      baseXZ[vIdx * 2 + 1] = z;
      positions[vIdx * 3] = x;
      positions[vIdx * 3 + 1] = 0;
      positions[vIdx * 3 + 2] = z;
      colors[vIdx * 3] = 0.14;
      colors[vIdx * 3 + 1] = 0.65;
      colors[vIdx * 3 + 2] = 0.95;
      if (ix < segs) indices.push(vIdx, vIdx + 1);
      vIdx++;
    }
  }

  for (let ix = 0; ix <= segs; ix++) {
    const x = coords[ix];
    for (let iz = 0; iz <= segs; iz++) {
      const z = coords[iz];
      baseXZ[vIdx * 2] = x;
      baseXZ[vIdx * 2 + 1] = z;
      positions[vIdx * 3] = x;
      positions[vIdx * 3 + 1] = 0;
      positions[vIdx * 3 + 2] = z;
      colors[vIdx * 3] = 0.14;
      colors[vIdx * 3 + 1] = 0.65;
      colors[vIdx * 3 + 2] = 0.95;
      if (iz < segs) indices.push(vIdx, vIdx + 1);
      vIdx++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);

  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.48,
    depthWrite: false
  });

  gravityGrid3D = new THREE.LineSegments(geo, mat);
  gravityGrid3D.renderOrder = -2;
  gravityGrid3D.frustumCulled = false;
  gravityGrid3D.visible = showGravityGrid;
  gravityGrid3D.userData = { baseXZ, extent, totalVerts };
  scene3D.add(gravityGrid3D);

  if (showGravityGrid) update3DGravityGrid();
}

function update3DGravityGrid() {
  if (!gravityGrid3D || !showGravityGrid) return;
  const sys = systemsData[currentSystemId];
  if (!sys) return;

  const { baseXZ, extent, totalVerts } = gravityGrid3D.userData;
  const posAttr = gravityGrid3D.geometry.getAttribute("position");
  const colAttr = gravityGrid3D.geometry.getAttribute("color");
  const posArr = posAttr.array;
  const colArr = colAttr.array;

  const starR = starMesh3D ? (starMesh3D.userData.baseRadius || 15) : 15;
  const starSolarM = sys.star._parsedSolarM || parseStarSolarMass(sys);

  const starDepth = isRealisticScale
    ? Math.max(starR * 3.0, extent * 0.085)
    : Math.max(46, Math.min(76, 48 + Math.pow(starSolarM, 0.4) * 14));
  const starSigma = isRealisticScale
    ? Math.max(starR * 4.2, extent * 0.075)
    : Math.max(46, starR * 3.4);
  const starSigma2 = starSigma * starSigma;

  const planetWells = [];
  for (let i = 0; i < planetMeshes3D.length; i++) {
    const pm = planetMeshes3D[i];
    const p = pm.data;
    const earthM = p._parsedEarthM || parsePlanetEarthMass(p) || Math.pow(p._parsedEarthR || 1, 2.2);
    const pRadius = pm.currentWorldRadius || pm.baseSize || 3;

    const pDepth = isRealisticScale
      ? Math.max(pRadius * 2.8, starDepth * 0.14)
      : Math.max(9, Math.min(30, 8 + Math.pow(earthM, 0.36) * 3.4));
    const pSigma = isRealisticScale
      ? Math.max(pRadius * 3.8, extent * 0.022)
      : Math.max(18, pRadius * 3.8);

    planetWells.push({
      x: pm.mesh.position.x,
      z: pm.mesh.position.z,
      depth: pDepth,
      invSigma2: 1.0 / (pSigma * pSigma)
    });
  }

  const invExtent = 1.0 / extent;
  const maxDepthRef = Math.max(1, starDepth);

  for (let i = 0; i < totalVerts; i++) {
    const x = baseXZ[i * 2];
    const z = baseXZ[i * 2 + 1];

    const r2Star = x * x + z * z;
    const normR2 = r2Star / starSigma2;
    let y = -starDepth * (0.62 * Math.exp(-normR2 * 0.55) + 0.38 / Math.pow(1.0 + normR2 * 0.45, 1.35));

    for (let j = 0; j < planetWells.length; j++) {
      const pw = planetWells[j];
      const dx = x - pw.x;
      const dz = z - pw.z;
      const d2 = dx * dx + dz * dz;
      const scaled = d2 * pw.invSigma2;
      if (scaled < 14.0) {
        y -= pw.depth * Math.exp(-scaled * 0.52);
      }
    }

    posArr[i * 3 + 1] = y;

    const edgeDist = Math.max(Math.abs(x), Math.abs(z)) * invExtent;
    const edgeFade = Math.max(0.04, 1.0 - Math.pow(edgeDist, 2.4));
    const wellGlow = Math.min(1.0, Math.abs(y) / maxDepthRef);

    colArr[i * 3] = (0.10 + wellGlow * 0.30) * edgeFade;
    colArr[i * 3 + 1] = (0.60 + wellGlow * 0.36) * edgeFade;
    colArr[i * 3 + 2] = (0.94 + wellGlow * 0.06) * edgeFade;
  }

  posAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
}

// --- UI Toggles (Unified Bottom Dock: Planet Strip + Speed Bar) ---
function toggleUnifiedBottomDock(forceState) {
  const strip = document.getElementById("planet-selector-strip");
  const speedBar = document.getElementById("speed-controls-bar");
  const miniStripBtn = document.getElementById("btn-open-planet-strip");
  const miniSpeedBtn = document.getElementById("btn-open-speed-bar");
  if (!strip || !speedBar) return;

  const nextState = forceState !== undefined ? !!forceState : strip.classList.contains("hidden");
  isPlanetStripOpen = nextState;
  isSpeedBarOpen = nextState;

  strip.classList.toggle("hidden", !nextState);
  speedBar.classList.toggle("hidden", !nextState);

  if (miniStripBtn) miniStripBtn.classList.toggle("hidden", nextState);
  if (miniSpeedBtn) miniSpeedBtn.classList.add("hidden");
}

function togglePlanetStrip(forceState) {
  toggleUnifiedBottomDock(forceState);
}

function toggleSpeedBar(forceState) {
  toggleUnifiedBottomDock(forceState);
}

function setPresetSpeed(mult) {
  const slider = document.getElementById("speed-slider");
  if (slider) slider.value = mult;
  updateSpeed(mult);
}

function syncSpeedPresetButtons() {
  const buttons = document.querySelectorAll(".speed-preset-btn");
  buttons.forEach(btn => {
    const btnSpeed = parseFloat(btn.getAttribute("data-speed"));
    const isActive = Math.abs(timeSpeed - btnSpeed) < 0.01;
    btn.className = isActive
      ? "speed-preset-btn px-2 py-0.5 md:px-2.5 md:py-1 rounded-lg text-[11px] font-semibold bg-blue-600 text-white shadow transition-all"
      : "speed-preset-btn px-2 py-0.5 md:px-2.5 md:py-1 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-white transition-all";
  });
}

function toggleSettingsPanel(forceState) {
  const panel = document.getElementById("settings-panel");
  const btn = document.getElementById("btn-settings-toggle");
  if (!panel) return;
  isSettingsOpen = forceState !== undefined ? !!forceState : panel.classList.contains("hidden");
  panel.classList.toggle("hidden", !isSettingsOpen);
  if (btn) {
    btn.className = isSettingsOpen
      ? "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-blue-600 text-white transition-all border border-blue-400 flex items-center gap-1.5 glow-effect"
      : "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-all border border-slate-700 flex items-center gap-1.5";
  }
}

function setStarfieldMode(enabled) {
  showStarfield = !!enabled;
  const btnStars = document.getElementById("btn-bg-stars");
  const btnBlack = document.getElementById("btn-bg-black");

  if (btnStars && btnBlack) {
    btnStars.className = showStarfield
      ? "py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all flex items-center justify-center gap-1.5"
      : "py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all flex items-center justify-center gap-1.5";
    btnBlack.className = !showStarfield
      ? "py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all flex items-center justify-center gap-1.5"
      : "py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all flex items-center justify-center gap-1.5";
  }

  const bgColor = showStarfield ? "#010206" : "#000000";
  document.documentElement.style.backgroundColor = bgColor;
  document.body.style.backgroundColor = bgColor;

  if (renderer3D) renderer3D.setClearColor(showStarfield ? 0x010206 : 0x000000, 1);
  if (starGroup3D) starGroup3D.visible = showStarfield;
}

function setRealisticLighting(enabled) {
  realisticLighting = !!enabled;
  const btnNormal = document.getElementById("btn-light-normal");
  const btnRealistic = document.getElementById("btn-light-realistic");

  if (btnNormal && btnRealistic) {
    btnNormal.className = !realisticLighting
      ? "py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all"
      : "py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all";
    btnRealistic.className = realisticLighting
      ? "py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all"
      : "py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all";
  }

  apply3DLightingSettings();
}

function apply3DLightingSettings() {
  const sys = systemsData[currentSystemId];
  if (!sys) return;

  if (ambientLight3D) ambientLight3D.intensity = realisticLighting ? 0.15 : 1.35;
  if (dirLight3D) dirLight3D.intensity = realisticLighting ? 0.0 : 0.65;
  if (starLight3D) {
    starLight3D.color.setHex(0xffffff);
    starLight3D.intensity = realisticLighting ? 2.4 : 1.5;
  }
  if (starGlowMesh3D) starGlowMesh3D.visible = true;
  planetMeshes3D.forEach(item => {
    if (item.mesh && item.mesh.material) {
      item.mesh.material.roughness = realisticLighting ? 0.85 : 0.65;
      item.mesh.material.metalness = realisticLighting ? 0.03 : 0.05;
      item.mesh.material.needsUpdate = true;
    }
  });
}

function toggleSystemSidebar(forceState) {
  const sidebar = document.getElementById("system-sidebar");
  const toggleBtn = document.getElementById("btn-toggle-systems");
  if (!sidebar) return;

  isSystemSidebarOpen = forceState !== undefined ? !!forceState : sidebar.classList.contains("hidden");

  if (isSystemSidebarOpen) {
    sidebar.classList.remove("hidden");
    sidebar.classList.add("flex");
    if (toggleBtn) toggleBtn.className = "px-2.5 py-1.5 rounded-lg bg-blue-600/50 hover:bg-blue-600/70 border border-blue-400/60 text-white text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 transition-all";
  } else {
    sidebar.classList.add("hidden");
    sidebar.classList.remove("flex");
    if (toggleBtn) toggleBtn.className = "px-2.5 py-1.5 rounded-lg bg-blue-600/30 hover:bg-blue-600/50 border border-blue-500/40 text-blue-300 text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 transition-all";
  }
}

// --- True Astronomical Scale & Keplerian Elliptical Orbit Helpers ---
function getActiveEccentricity(p) {
  if (!p) return 0;
  return isRealisticScale
    ? (p._realEccentricity !== undefined ? p._realEccentricity : (p._eccentricity || 0))
    : (p._schematicEccentricity !== undefined ? p._schematicEccentricity : (p._eccentricity || 0));
}

function getAuScale(sys) {
  return sys._safeRealAuScale || SAFE_AU_BASE_PX;
}

function getStarBaseRadius(sys) {
  if (!isRealisticScale) {
    return sys.star._safeSchematicRadius || Number(sys.star.radius) || 20;
  }
  const solarR = sys.star._parsedSolarR !== undefined ? sys.star._parsedSolarR : parseStarSolarRadius(sys);
  return solarR * SAFE_SOLAR_RADIUS_PX;
}

function getPlanetSchematicSize(p) {
  return p._safeSchematicSize !== undefined ? p._safeSchematicSize : (Number(p.size) || 6);
}

function getPlanetRealRadius(p, sys) {
  const earthR = p._parsedEarthR !== undefined ? p._parsedEarthR : parsePlanetEarthRadius(p);
  const rawR = earthR * SAFE_EARTH_RADIUS_PX;
  if (sys) {
    const starR = getStarBaseRadius(sys);
    const maxRatio = p.hasRing ? 0.08 : 0.095;
    return Math.min(rawR, starR * maxRatio);
  }
  return rawR;
}

function getPlanetSemiMajorAxis(sys, p) {
  const starR = getStarBaseRadius(sys);
  const ringMult = p.hasRing ? 2.25 : 1.15;
  const ecc = getActiveEccentricity(p);

  if (!isRealisticScale) {
    const baseDist = p._safeSchematicDist !== undefined ? p._safeSchematicDist : Number(p.dist);
    const pSize = getPlanetSchematicSize(p);
    const minPeriapsis = starR + pSize * ringMult + 14;
    return Math.max(baseDist, minPeriapsis / Math.max(0.15, 1 - ecc));
  }

  const au = p._resolvedAU || resolvePlanetAU(sys, p);
  const rawDist = au * getAuScale(sys);
  const pRealR = getPlanetRealRadius(p, sys);
  const minSafeSurfaceDist = starR + (pRealR * ringMult) + Math.max(4, starR * 0.12);
  const minSemiMajor = minSafeSurfaceDist / Math.max(0.15, 1 - ecc);

  return Math.max(rawDist, minSemiMajor);
}

function getEllipticalRadiusAtAngle(semiMajorA, ecc, omegaRad, theta) {
  if (!ecc || ecc <= 0.0001) return semiMajorA;
  const denom = 1 + ecc * Math.cos(theta - omegaRad);
  return (semiMajorA * (1 - ecc * ecc)) / Math.max(0.05, denom);
}

function getPlanetDist(sys, p, angleOverride) {
  const a = getPlanetSemiMajorAxis(sys, p);
  const theta = angleOverride !== undefined ? angleOverride : (p.angle || 0);
  return getEllipticalRadiusAtAngle(a, getActiveEccentricity(p), p._omegaRad || 0, theta);
}

function getPlanetPosition3D(sys, p, angleOverride, targetVec) {
  const theta = angleOverride !== undefined ? angleOverride : (p.angle || 0);
  const r = getPlanetDist(sys, p, theta);
  const inc = p._incRad || 0;
  const x = Math.cos(theta) * r;
  const zFlat = Math.sin(theta) * r;
  const y = Math.sin(theta - (p._omegaRad || 0)) * r * Math.sin(inc);
  const z = zFlat * Math.cos(inc);

  if (targetVec) {
    targetVec.set(x, y, z);
    return targetVec;
  }
  return new THREE.Vector3(x, y, z);
}

function getBeltParticleDist(sys, au) {
  if (isRealisticScale) {
    return au * getAuScale(sys);
  }
  return auToSchematicDistance(sys, au);
}

function autoFitCameraForSystem() {
  const sys = systemsData[currentSystemId];
  if (!sys || !sys.planets || sys.planets.length === 0) return;

  if (!isRealisticScale) {
    panX = 0;
    panY = 0;
    zoom2D = 1;
    if (camera3D && controls3D) {
      camera3D.position.set(0, 450, 650);
      controls3D.target.set(0, 0, 0);
      controls3D.update();
    }
    return;
  }

  const starR = getStarBaseRadius(sys);
  const targetStarScreenR = 36;
  const idealZoom2D = Math.max(0.02, Math.min(120.0, targetStarScreenR / Math.max(0.1, starR)));

  panX = 0;
  panY = 0;
  zoom2D = idealZoom2D;

  if (camera3D && controls3D) {
    const vFovRad = (camera3D.fov * Math.PI) / 180;
    const halfScreenH = Math.max(200, window.innerHeight * 0.5);
    const targetDist3D = (starR * halfScreenH) / (targetStarScreenR * Math.tan(vFovRad / 2));
    const fitDist3D = Math.max(1.0, Math.min(90000, targetDist3D));

    camera3D.position.set(0, fitDist3D * 0.48, fitDist3D * 0.88);
    controls3D.target.set(0, 0, 0);
    controls3D.update();
  }
}

function getHZBounds(sys) {
  if (!isRealisticScale) {
    return {
      min: sys._safeHzMin !== undefined ? sys._safeHzMin : sys.hzMin,
      max: sys._safeHzMax !== undefined ? sys._safeHzMax : sys.hzMax
    };
  }
  const scale = getAuScale(sys);
  if (sys.hzMinAU !== undefined && sys.hzMaxAU !== undefined) {
    return { min: sys.hzMinAU * scale, max: sys.hzMaxAU * scale };
  }
  const ratio = scale / 135;
  return { min: sys.hzMin * ratio, max: sys.hzMax * ratio };
}

// --- Tracking Helpers ---
function isObjectTracked(obj) {
  if (!trackedObject || !obj) return false;
  if (trackedObject === obj) return true;
  if (trackedObject.id && obj.id && trackedObject.id === obj.id) return true;
  return false;
}

function updateOrbitHighlight3D() {
  if (!orbitLines3D || orbitLines3D.length === 0) return;
  orbitLines3D.forEach(line => {
    const pId = line.userData.planetId;
    const isHighlighted = (trackedObject && trackedObject.id === pId) || (selectedObject && selectedObject.id === pId);
    if (isHighlighted) {
      line.material.color.setHex(0x38bdf8);
      line.material.opacity = showOrbits ? 1.0 : 0.85;
    } else {
      line.material.color.setHex(line.userData.habitable ? 0x4ade80 : 0x93c5fd);
      line.material.opacity = showOrbits ? (line.userData.habitable ? 0.55 : 0.32) : 0;
    }
  });
}

function zoomCameraToTrackedObject(obj) {
  if (!obj) return;
  const sys = systemsData[currentSystemId];
  if (!sys) return;

  const isStar = obj === sys.star;
  const starBaseR = getStarBaseRadius(sys);
  const starR2D = isRealisticScale ? starBaseR : Math.min(24, Math.max(16, starBaseR));
  const starR3D = isRealisticScale ? starBaseR : starBaseR * 0.7;

  const objRadius2D = isStar
    ? starR2D
    : (isRealisticScale ? getPlanetRealRadius(obj, sys) : getPlanetSchematicSize(obj));
  const objRadius3D = isStar
    ? starR3D
    : (isRealisticScale ? getPlanetRealRadius(obj, sys) : getPlanetSchematicSize(obj) * 0.48);

  const targetScreenRadius = isStar ? 46 : 28;

  if (objRadius2D > 0) {
    zoom2D = Math.max(0.05, Math.min(2000.0, targetScreenRadius / objRadius2D));
  }

  if (camera3D && controls3D) {
    const targetPos = isStar ? new THREE.Vector3(0, 0, 0) : getPlanetPosition3D(sys, obj, obj.angle);
    const vFovRad = (camera3D.fov * Math.PI) / 180;
    const halfScreenH = Math.max(240, window.innerHeight * 0.5);
    const idealCamDist = (Math.max(0.001, objRadius3D) * halfScreenH) / (targetScreenRadius * Math.tan(vFovRad / 2));
    const clampedCamDist = Math.max(0.02, Math.min(90000, idealCamDist));

    const viewAngle = isStar ? 0 : (obj.angle + Math.PI * 0.5);
    const horizDist = clampedCamDist * 0.94;
    const vertDist = clampedCamDist * 0.34;

    lastTrackedPos3D.copy(targetPos);
    controls3D.target.copy(targetPos);
    camera3D.position.set(
      targetPos.x + Math.cos(viewAngle) * horizDist,
      targetPos.y + vertDist,
      targetPos.z + Math.sin(viewAngle) * horizDist
    );
    controls3D.update();
  }
}

function startTracking(obj) {
  if (!obj) return;
  trackedObject = obj;
  zoomCameraToTrackedObject(obj);
  updateTrackingUI();
}

function stopTracking() {
  trackedObject = null;
  updateTrackingUI();
}

function toggleTrackObject(event, obj) {
  if (event) event.stopPropagation();
  if (isObjectTracked(obj)) stopTracking();
  else startTracking(obj);
}

function toggleTrackSelected() {
  if (!selectedObject) return;
  toggleTrackObject(null, selectedObject);
}

function updateTrackingUI() {
  const sys = systemsData[currentSystemId];
  const banner = document.getElementById("tracking-status-banner");
  const targetNameEl = document.getElementById("tracking-target-name");
  if (banner && targetNameEl) {
    if (trackedObject && sys) {
      banner.classList.remove("hidden");
      const isStar = trackedObject === sys.star;
      targetNameEl.innerText = isStar ? getDisplayStarName(sys) : getDisplayPlanetName(trackedObject);
    } else {
      banner.classList.add("hidden");
    }
  }

  const drawerBtn = document.getElementById("btn-track-drawer");
  const drawerBtnText = document.getElementById("btn-track-drawer-text");
  if (drawerBtn && drawerBtnText) {
    if (selectedObject && isObjectTracked(selectedObject)) {
      drawerBtn.className = "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1 bg-emerald-600 border-emerald-400 text-white track-glow";
      drawerBtnText.innerText = t("trackingBtn");
    } else {
      drawerBtn.className = "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1 bg-slate-800 hover:bg-emerald-600/30 border-slate-700 text-slate-300 hover:text-emerald-300";
      drawerBtnText.innerText = t("trackBtn");
    }
  }

  updateOrbitHighlight3D();
  renderPlanetSelectorStrip();
}

// --- Initialization ---
function bootstrapEngine() {
  try { startPreloaderSequence(); } catch (e) { console.error(e); forceDismissPreloader(); }
  try { injectGravityGridButton(); } catch (e) { console.error(e); }
  try { if (typeof injectOrbitRulerButton === "function") injectOrbitRulerButton(); } catch (e) { console.error(e); }
  try { toggleSystemSidebar(isSystemSidebarOpen); } catch (e) { console.error(e); }
  try { syncSpeedPresetButtons(); } catch (e) { console.error(e); }
  try { init2D(); } catch (e) { console.error("init2D error:", e); }
  try { init3D(); } catch (e) { console.error("init3D error:", e); }
  try { setStarfieldMode(showStarfield); } catch (e) { console.error(e); }
  try { setLanguage(currentLang); } catch (e) { console.error(e); }
  try { selectSystem(systemsData["sol"] ? "sol" : Object.keys(systemsData)[0]); } catch (e) { console.error("selectSystem error:", e); }
  try { setupEventListeners(); } catch (e) { console.error(e); }

  lastFrameTime = performance.now();
  requestAnimationFrame(animate);
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", bootstrapEngine);
} else {
  bootstrapEngine();
}

function deleteCustomSystem(event, systemId) {
  event.stopPropagation();
  const sys = systemsData[systemId];
  if (!sys || !sys.isCustom) return;
  if (!confirm(t("deleteConfirm"))) return;

  delete systemsData[systemId];
  const customOnly = {};
  Object.keys(systemsData).forEach(k => {
    if (systemsData[k].isCustom) customOnly[k] = systemsData[k];
  });
  localStorage.setItem("custom_stellar_systems", JSON.stringify(customOnly));

  if (typeof renderPrefixFilterChips === "function") renderPrefixFilterChips();
  if (currentSystemId === systemId) selectSystem(systemsData["sol"] ? "sol" : Object.keys(systemsData)[0]);
  else if (typeof renderSystemList === "function") renderSystemList();
}

function renderPlanetSelectorStrip() {
  const strip = document.getElementById("planet-selector-list");
  if (!strip) return;
  strip.innerHTML = "";

  const sys = systemsData[currentSystemId];
  if (!sys) return;

  const isStarSelected = selectedObject && selectedObject === sys.star;
  const isStarTracked = isObjectTracked(sys.star);
  const starPill = document.createElement("div");
  starPill.className = `px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 whitespace-nowrap transition-all border cursor-pointer ${
    isStarTracked
      ? "bg-emerald-950/80 border-emerald-400 text-emerald-200 font-semibold track-glow"
      : isStarSelected
        ? "bg-amber-500/30 border-amber-400 text-white font-semibold shadow-md"
        : "bg-slate-900/70 border-slate-700/60 text-amber-300 hover:bg-slate-800 hover:text-white"
  }`;
  starPill.onclick = () => showInfoDrawer(sys.star, "star");

  const starDot = document.createElement("span");
  starDot.className = "w-2.5 h-2.5 rounded-full flex-shrink-0";
  starDot.style.backgroundColor = sys.star.color;
  starDot.style.boxShadow = `0 0 6px ${sys.star.color}`;

  const starNameSpan = document.createElement("span");
  starNameSpan.textContent = getDisplayStarName(sys);

  const starTrackBtn = document.createElement("button");
  starTrackBtn.type = "button";
  starTrackBtn.className = `ml-1 w-5 h-5 rounded flex items-center justify-center transition-all ${
    isStarTracked ? "bg-emerald-500 text-slate-950" : "bg-slate-800/90 text-slate-400 hover:bg-emerald-600/40 hover:text-emerald-300"
  }`;
  starTrackBtn.innerHTML = `<i class="fa-solid fa-crosshairs text-[10px]"></i>`;
  starTrackBtn.onclick = (e) => toggleTrackObject(e, sys.star);

  starPill.appendChild(starDot);
  starPill.appendChild(starNameSpan);
  starPill.appendChild(starTrackBtn);
  strip.appendChild(starPill);

  const divider = document.createElement("div");
  divider.className = "h-4 w-px bg-slate-700/70 mx-0.5 flex-shrink-0";
  strip.appendChild(divider);

  sys.planets.forEach(p => {
    const isSelected = selectedObject && selectedObject.id === p.id;
    const isTracked = isObjectTracked(p);
    const pill = document.createElement("div");
    pill.className = `px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 whitespace-nowrap transition-all border cursor-pointer ${
      isTracked
        ? "bg-emerald-950/80 border-emerald-400 text-emerald-200 font-semibold track-glow"
        : isSelected
          ? "bg-blue-600/40 border-blue-400 text-white font-semibold shadow-md"
          : "bg-slate-900/70 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white"
    }`;
    pill.onclick = () => showInfoDrawer(p, "planet");

    const pDot = document.createElement("span");
    pDot.className = "w-2.5 h-2.5 rounded-full flex-shrink-0";
    pDot.style.backgroundColor = p.color;

    const pNameSpan = document.createElement("span");
    pNameSpan.textContent = getDisplayPlanetName(p);

    pill.appendChild(pDot);
    pill.appendChild(pNameSpan);

    if (p.habitable) {
      const leafIcon = document.createElement("i");
      leafIcon.className = "fa-solid fa-leaf text-[9px] text-emerald-400";
      leafIcon.title = "Habitable Zone";
      pill.appendChild(leafIcon);
    }

    const trackBtn = document.createElement("button");
    trackBtn.type = "button";
    trackBtn.className = `ml-1 w-5 h-5 rounded flex items-center justify-center transition-all ${
      isTracked ? "bg-emerald-500 text-slate-950" : "bg-slate-800/90 text-slate-400 hover:bg-emerald-600/40 hover:text-emerald-300"
    }`;
    trackBtn.innerHTML = `<i class="fa-solid fa-crosshairs text-[10px]"></i>`;
    trackBtn.onclick = (e) => toggleTrackObject(e, p);

    pill.appendChild(trackBtn);
    strip.appendChild(pill);
  });
}

function resetAllViewCameras() {
  isDragging2D = false;
  isTouchPanning2D = false;
  isTouchPinching2D = false;
  autoFitCameraForSystem();
  updateScaleBar();
}

function selectSystem(systemId) {
  if (!systemsData[systemId]) systemId = Object.keys(systemsData)[0];
  currentSystemId = systemId;
  trackedObject = null;
  if (typeof renderSystemList === "function") renderSystemList();
  
  const sys = systemsData[systemId];
  if (!sys) return;
  calibrateSystemOrbits(sys);
  const feat = sys._featured;

  const featBadge = document.getElementById("header-featured-badge");
  if (featBadge) featBadge.classList.toggle("hidden", !feat);

  const subEl = document.getElementById("current-system-subtitle");
  if (subEl) {
    const yearStr = sys.discoveryYear ? ` (${sys.discoveryYear})` : "";
    subEl.innerText = systemId === "sol"
      ? `${t("ourSolarTag")} • 8 ${t("planetUnit")}`
      : feat
        ? `${getDisplaySystemName(sys)} • ${getFeaturedTag(feat)}${yearStr}`
        : `${getDisplaySystemName(sys)} • ${sys.type || ""}${yearStr}`;
  }
  
  sys.planets.forEach(p => { if (p.angle === undefined) p.angle = Math.random() * Math.PI * 2; });

  closeInfoDrawer();
  updateTrackingUI();
  build3DScene();
  resetAllViewCameras();
}

// --- 2D Starfield Background Generator ---
function init2DStars() {
  stars2D = [];
  for (let i = 0; i < 240; i++) {
    const isBright = i % 9 === 0;
    stars2D.push({
      x: Math.random() * 2000,
      y: Math.random() * 2000,
      radius: isBright ? (1.3 + Math.random() * 0.9) : (0.5 + Math.random() * 0.8),
      alpha: isBright ? (0.65 + Math.random() * 0.35) : (0.25 + Math.random() * 0.45),
      parallax: isBright ? 0.16 : 0.07,
      twinkleSpeed: 0.0015 + Math.random() * 0.003,
      twinklePhase: Math.random() * Math.PI * 2
    });
  }
}

function draw2DStarfield() {
  if (!showStarfield) return;
  const w = canvas2D.width;
  const h = canvas2D.height;
  const now = performance.now();

  ctx2D.save();
  for (let i = 0; i < stars2D.length; i++) {
    const s = stars2D[i];
    const sx = (((s.x + panX * s.parallax) % w) + w) % w;
    const sy = (((s.y + panY * s.parallax) % h) + h) % h;
    const twinkle = 0.78 + 0.22 * Math.sin(now * s.twinkleSpeed + s.twinklePhase);
    const alpha = Math.min(1, s.alpha * twinkle);

    ctx2D.beginPath();
    ctx2D.arc(sx, sy, s.radius, 0, Math.PI * 2);
    ctx2D.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    ctx2D.fill();
  }
  ctx2D.restore();
}

// --- 2D Belts with Random Sizes & Textured Asteroids ---
function draw2DBeltsAndOort(sys, centerX, centerY) {
  const w = canvas2D.width;
  const h = canvas2D.height;
  const diag = Math.hypot(w, h) * 0.75;
  const distToCenter = Math.hypot(centerX - w * 0.5, centerY - h * 0.5);

  if (Array.isArray(sys._belts) && sys._belts.length > 0) {
    ctx2D.save();
    for (const belt of sys._belts) {
      const isKuiper = Boolean(belt.isKuiper);
      for (let i = 0; i < belt.particles.length; i++) {
        const pt = belt.particles[i];
        const rScreen = getBeltParticleDist(sys, pt.au) * zoom2D;
        if (rScreen < 6 || distToCenter - rScreen > diag || rScreen - distToCenter > diag) continue;
        const sx = centerX + Math.cos(pt.angle) * rScreen;
        const sy = centerY + Math.sin(pt.angle) * rScreen;
        if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) continue;

        const drawSize = Math.max(1.2, pt.size * Math.min(2.6, Math.max(0.75, Math.sqrt(zoom2D))));
        ctx2D.globalAlpha = pt.alpha;

        if (drawSize >= 2.1) {
          const sprite = get2DAsteroidSprite(pt.variant || 0, isKuiper);
          ctx2D.save();
          ctx2D.translate(sx, sy);
          ctx2D.rotate(pt.rotZ || 0);
          const drawD = drawSize * 2.5;
          ctx2D.drawImage(sprite, -drawD * 0.5, -drawD * 0.5, drawD, drawD);
          ctx2D.restore();
        } else {
          ctx2D.fillStyle = belt.color || "#9ca3af";
          ctx2D.beginPath();
          ctx2D.arc(sx, sy, drawSize, 0, Math.PI * 2);
          ctx2D.fill();
        }
      }
    }
    ctx2D.restore();
  }

  if (sys._oortCloud && Array.isArray(sys._oortCloud.particles)) {
    const oc = sys._oortCloud;
    ctx2D.save();
    ctx2D.fillStyle = "#bae6fd";
    for (let i = 0; i < oc.particles.length; i++) {
      const pt = oc.particles[i];
      const rScreen = getBeltParticleDist(sys, pt.au) * zoom2D;
      if (rScreen < 25 || distToCenter - rScreen > diag || rScreen - distToCenter > diag) continue;
      const projR = rScreen * Math.sin(pt.phi);
      const sx = centerX + Math.cos(pt.theta) * projR;
      const sy = centerY + Math.sin(pt.theta) * projR;
      if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;

      ctx2D.globalAlpha = pt.alpha;
      ctx2D.beginPath();
      ctx2D.arc(sx, sy, pt.size, 0, Math.PI * 2);
      ctx2D.fill();
    }
    ctx2D.restore();
  }
}

// --- 2D Crisp Multi-Band Concentric Ring Renderer ---
function draw2DCrispPlanetaryRings(sx, sy, sizeScreen, p) {
  if (!p.hasRing) return;
  const biome = analyzePlanetComposition(p).biome;
  const isUranusLike = biome === "uranus" || biome === "ice_giant";
  const tilt = isUranusLike ? Math.PI * 0.44 : Math.PI / 4;
  const aspect = isUranusLike ? 0.38 : 0.34;
  const alphaMult = realisticLighting ? 0.62 : 0.92;

  const bands = isUranusLike ? [
    { r: 1.55, w: 0.035, col: `rgba(186, 230, 253, ${0.42 * alphaMult})` },
    { r: 1.72, w: 0.04, col: `rgba(125, 211, 252, ${0.52 * alphaMult})` },
    { r: 1.92, w: 0.045, col: `rgba(165, 243, 252, ${0.62 * alphaMult})` },
    { r: 2.15, w: 0.065, col: `rgba(224, 242, 254, ${0.85 * alphaMult})` }
  ] : [
    { r: 1.38, w: 0.055, col: `rgba(196, 168, 120, ${0.32 * alphaMult})` },
    { r: 1.50, w: 0.075, col: `rgba(232, 200, 142, ${0.72 * alphaMult})` },
    { r: 1.61, w: 0.085, col: `rgba(246, 224, 176, ${0.88 * alphaMult})` },
    { r: 1.72, w: 0.065, col: `rgba(224, 188, 128, ${0.75 * alphaMult})` },
    { r: 1.88, w: 0.075, col: `rgba(236, 208, 156, ${0.74 * alphaMult})` },
    { r: 1.99, w: 0.060, col: `rgba(218, 186, 134, ${0.62 * alphaMult})` },
    { r: 2.12, w: 0.030, col: `rgba(248, 232, 198, ${0.78 * alphaMult})` }
  ];

  ctx2D.save();
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    const rx = sizeScreen * b.r;
    const ry = rx * aspect;
    if (rx < 1.2) continue;
    ctx2D.beginPath();
    ctx2D.ellipse(sx, sy, rx, ry, tilt, 0, Math.PI * 2);
    ctx2D.strokeStyle = b.col;
    ctx2D.lineWidth = Math.max(0.65, sizeScreen * b.w);
    ctx2D.stroke();
  }
  ctx2D.restore();
}

// --- 2D Planetary Moons Renderer ---
function draw2DPlanetMoons(sx, sy, sizeScreen, p, rawRealRadiusScreen) {
  if (!Array.isArray(p._moons) || p._moons.length === 0) return;
  const planetEarthR = p._parsedEarthR || parsePlanetEarthRadius(p);

  for (let i = 0; i < p._moons.length; i++) {
    const m = p._moons[i];
    const orbitR = getMoonOrbitRadius(sizeScreen, planetEarthR, m, rawRealRadiusScreen);
    if (orbitR < 4.5) continue;

    const mx = sx + Math.cos(m.angle) * orbitR;
    const my = sy + Math.sin(m.angle) * orbitR;
    const baseR = (isRealisticScale && rawRealRadiusScreen !== undefined) ? rawRealRadiusScreen : sizeScreen;
    const rawMoonScreen = getMoonDisplayRadius(baseR, planetEarthR, m);
    const mRadius = Math.max(0.9, rawMoonScreen);

    if (showOrbits && orbitR >= 7) {
      ctx2D.save();
      ctx2D.beginPath();
      ctx2D.arc(sx, sy, orbitR, 0, Math.PI * 2);
      ctx2D.strokeStyle = "rgba(203, 213, 225, 0.24)";
      ctx2D.lineWidth = 0.7;
      ctx2D.setLineDash([2, 3]);
      ctx2D.stroke();
      ctx2D.restore();
    }

    ctx2D.save();
    ctx2D.beginPath();
    ctx2D.arc(mx, my, mRadius, 0, Math.PI * 2);
    ctx2D.fillStyle = m.color || "#cbd5e1";
    ctx2D.fill();
    ctx2D.restore();

    if (showLabels && orbitR >= 22) {
      ctx2D.save();
      ctx2D.fillStyle = "rgba(203, 213, 225, 0.78)";
      ctx2D.font = "9px Kanit";
      ctx2D.textAlign = "center";
      ctx2D.fillText(m.name, mx, my + mRadius + 10);
      ctx2D.restore();
    }
  }
}

// --- 2D Engine ---
function init2D() {
  canvas2D = document.getElementById("solar2dCanvas");
  if (!canvas2D) return;
  ctx2D = canvas2D.getContext("2d");
  init2DStars();
  resize2DCanvas();
  window.addEventListener("resize", resize2DCanvas);
  window.addEventListener("orientationchange", () => setTimeout(resize2DCanvas, 120));

  canvas2D.addEventListener("mousedown", e => {
    isDragging2D = true;
    dragMovedDist = 0;
    dragStartX = e.clientX - panX;
    dragStartY = e.clientY - panY;
  });
  window.addEventListener("mousemove", e => {
    if (isDragging2D) {
      const newPanX = e.clientX - dragStartX;
      const newPanY = e.clientY - dragStartY;
      dragMovedDist += Math.hypot(newPanX - panX, newPanY - panY);
      panX = newPanX;
      panY = newPanY;
      if (trackedObject && dragMovedDist > 8) stopTracking();
    }
  });
  window.addEventListener("mouseup", () => isDragging2D = false);
  canvas2D.addEventListener("wheel", e => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
    zoom2D = Math.max(0.0001, Math.min(2000.0, zoom2D * zoomFactor));
  }, { passive: false });

  canvas2D.addEventListener("click", handle2DClick);

  canvas2D.addEventListener("touchstart", e => {
    e.preventDefault();
    if (e.touches.length === 1) {
      isTouchPanning2D = true;
      isTouchPinching2D = false;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchMovedDist = 0;
    } else if (e.touches.length === 2) {
      isTouchPanning2D = false;
      isTouchPinching2D = true;
      touchMovedDist = 999;
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      lastPinchDist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      lastPinchCenterX = (t1.clientX + t2.clientX) / 2;
      lastPinchCenterY = (t1.clientY + t2.clientY) / 2;
    }
  }, { passive: false });

  canvas2D.addEventListener("touchmove", e => {
    e.preventDefault();
    if (e.touches.length === 1 && isTouchPanning2D) {
      const curX = e.touches[0].clientX;
      const curY = e.touches[0].clientY;
      const dx = curX - touchStartX;
      const dy = curY - touchStartY;
      touchMovedDist += Math.hypot(dx, dy);
      panX += dx;
      panY += dy;
      touchStartX = curX;
      touchStartY = curY;
      if (trackedObject && touchMovedDist > 8) stopTracking();
    } else if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const centerX = (t1.clientX + t2.clientX) / 2;
      const centerY = (t1.clientY + t2.clientY) / 2;

      if (!isTouchPinching2D) {
        isTouchPinching2D = true;
        isTouchPanning2D = false;
        lastPinchDist = dist;
        lastPinchCenterX = centerX;
        lastPinchCenterY = centerY;
        return;
      }

      if (lastPinchDist > 0) {
        const scaleFactor = dist / lastPinchDist;
        const newZoom = Math.max(0.0001, Math.min(2000.0, zoom2D * scaleFactor));
        const worldX = (lastPinchCenterX - (canvas2D.width / 2 + panX)) / zoom2D;
        const worldY = (lastPinchCenterY - (canvas2D.height / 2 + panY)) / zoom2D;
        panX = centerX - canvas2D.width / 2 - worldX * newZoom;
        panY = centerY - canvas2D.height / 2 - worldY * newZoom;
        zoom2D = newZoom;
      }

      lastPinchDist = dist;
      lastPinchCenterX = centerX;
      lastPinchCenterY = centerY;
    }
  }, { passive: false });

  const endTouch2D = e => {
    if (e.touches.length === 0) {
      if (isTouchPanning2D && !isTouchPinching2D && touchMovedDist <= 8) {
        select2DAtScreenPos(touchStartX, touchStartY);
      }
      isTouchPanning2D = false;
      isTouchPinching2D = false;
      lastPinchDist = 0;
    } else if (e.touches.length === 1) {
      isTouchPinching2D = false;
      isTouchPanning2D = true;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }
  };

  canvas2D.addEventListener("touchend", endTouch2D);
  canvas2D.addEventListener("touchcancel", endTouch2D);
}

function resize2DCanvas() {
  if (!canvas2D) return;
  const w = window.innerWidth || document.documentElement.clientWidth || 1024;
  const h = window.innerHeight || document.documentElement.clientHeight || 768;
  canvas2D.width = Math.max(1, Math.floor(w));
  canvas2D.height = Math.max(1, Math.floor(h));
}

function drawCrispScreenOrbit2D(centerX, centerY, screenRadius, strokeStyle, lineWidthPx) {
  const w = canvas2D.width;
  const h = canvas2D.height;
  const diag = Math.hypot(w, h) * 0.65;
  const distToCenter = Math.hypot(centerX - w * 0.5, centerY - h * 0.5);

  if (screenRadius < 0.5 || distToCenter - screenRadius > diag || screenRadius - distToCenter > diag) return;

  ctx2D.save();
  ctx2D.strokeStyle = strokeStyle;
  ctx2D.lineWidth = lineWidthPx;
  ctx2D.setLineDash([6, 5]);
  ctx2D.beginPath();

  if (screenRadius > 2200) {
    const baseAngle = Math.atan2(h * 0.5 - centerY, w * 0.5 - centerX);
    const halfSpan = Math.min(Math.PI, (diag / screenRadius) + 0.08);
    const startA = baseAngle - halfSpan;
    const endA = baseAngle + halfSpan;
    const steps = 180;
    for (let i = 0; i <= steps; i++) {
      const a = startA + (endA - startA) * (i / steps);
      const px = centerX + Math.cos(a) * screenRadius;
      const py = centerY + Math.sin(a) * screenRadius;
      if (i === 0) ctx2D.moveTo(px, py);
      else ctx2D.lineTo(px, py);
    }
  } else {
    ctx2D.arc(centerX, centerY, screenRadius, 0, Math.PI * 2);
  }

  ctx2D.stroke();
  ctx2D.restore();
}

function drawEllipticalOrbit2D(centerX, centerY, semiMajorScreen, ecc, omegaRad, strokeStyle, lineWidthPx) {
  if (!ecc || ecc <= 0.0005) {
    drawCrispScreenOrbit2D(centerX, centerY, semiMajorScreen, strokeStyle, lineWidthPx);
    return;
  }

  const w = canvas2D.width;
  const h = canvas2D.height;
  const maxR = semiMajorScreen * (1 + ecc);
  const minR = semiMajorScreen * (1 - ecc);
  const diag = Math.hypot(w, h) * 0.72;
  const distToCenter = Math.hypot(centerX - w * 0.5, centerY - h * 0.5);

  if (maxR < 0.5 || distToCenter - maxR > diag || minR - distToCenter > diag) return;

  ctx2D.save();
  ctx2D.strokeStyle = strokeStyle;
  ctx2D.lineWidth = lineWidthPx;
  ctx2D.setLineDash([6, 5]);
  ctx2D.beginPath();

  const steps = maxR > 1800 ? 480 : 240;
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const r = getEllipticalRadiusAtAngle(semiMajorScreen, ecc, omegaRad, theta);
    const px = centerX + Math.cos(theta) * r;
    const py = centerY + Math.sin(theta) * r;
    if (i === 0) ctx2D.moveTo(px, py);
    else ctx2D.lineTo(px, py);
  }

  ctx2D.closePath();
  ctx2D.stroke();
  ctx2D.restore();
}

function render2D() {
  if (viewMode !== "2d" || !canvas2D || !ctx2D) return;

  if (canvas2D.width <= 1 || canvas2D.height <= 1) {
    resize2DCanvas();
  }

  const sys = systemsData[currentSystemId];
  if (!sys) return;

  if (trackedObject) {
    if (trackedObject === sys.star) {
      panX = 0; panY = 0;
    } else {
      const dist = getPlanetDist(sys, trackedObject);
      panX = -Math.cos(trackedObject.angle) * dist * zoom2D;
      panY = -Math.sin(trackedObject.angle) * dist * zoom2D;
    }
  }

  ctx2D.fillStyle = showStarfield ? "#010206" : "#000000";
  ctx2D.fillRect(0, 0, canvas2D.width, canvas2D.height);

  draw2DStarfield();

  const centerX = canvas2D.width / 2 + panX;
  const centerY = canvas2D.height / 2 + panY;

  const baseStarRadius = getStarBaseRadius(sys);
  const starRadiusWorld = isRealisticScale ? baseStarRadius : Math.min(24, Math.max(16, baseStarRadius));
  const starRadiusScreen = starRadiusWorld * zoom2D;

  // Warped Spacetime Gravity Grid (2D)
  draw2DGravityGrid(sys, centerX, centerY, starRadiusScreen);

  // Habitable Zone
  const hz = getHZBounds(sys);
  if (showHabitableZone && hz.min && hz.max) {
    const hzMinScreen = hz.min * zoom2D;
    const hzMaxScreen = hz.max * zoom2D;
    const distToCenter = Math.hypot(centerX - canvas2D.width * 0.5, centerY - canvas2D.height * 0.5);
    const diag = Math.hypot(canvas2D.width, canvas2D.height) * 0.7;

    if (distToCenter - hzMaxScreen < diag && hzMinScreen - distToCenter < diag) {
      ctx2D.save();
      ctx2D.beginPath();
      ctx2D.arc(centerX, centerY, Math.min(hzMaxScreen, 45000), 0, Math.PI * 2);
      ctx2D.arc(centerX, centerY, Math.min(hzMinScreen, 45000), 0, Math.PI * 2, true);
      ctx2D.fillStyle = "rgba(46, 204, 113, 0.15)";
      ctx2D.fill();
      ctx2D.restore();

      drawCrispScreenOrbit2D(centerX, centerY, hzMinScreen, "rgba(46, 204, 113, 0.45)", 1.2);
      drawCrispScreenOrbit2D(centerX, centerY, hzMaxScreen, "rgba(46, 204, 113, 0.45)", 1.2);
    }
  }

  draw2DBeltsAndOort(sys, centerX, centerY);

  // Orbit Lines
  if (showOrbits) {
    const zoomBoost = zoom2D < 1 ? Math.min(0.45, (1 - zoom2D) * 0.48) : 0;
    sys.planets.forEach(p => {
      const aScreen = getPlanetSemiMajorAxis(sys, p) * zoom2D;
      const isHighlighted = isObjectTracked(p) || (selectedObject && selectedObject.id === p.id);
      const baseAlpha = isHighlighted ? 0.95 : (p.habitable ? 0.45 : 0.25);
      const finalAlpha = Math.min(1.0, baseAlpha + zoomBoost);
      const strokeCol = isHighlighted
        ? `rgba(56, 189, 248, ${finalAlpha})`
        : p.habitable
          ? `rgba(74, 222, 128, ${finalAlpha})`
          : `rgba(148, 197, 255, ${finalAlpha})`;
      const lineW = isHighlighted ? 2.6 : (p.habitable ? 1.8 : 1.3);
      drawEllipticalOrbit2D(centerX, centerY, aScreen, getActiveEccentricity(p), p._omegaRad || 0, strokeCol, lineW);
    });
  }

  // Orbital AU Distance Ruler (from ruler_system.js)
  if (typeof draw2DOrbitRuler === "function") {
    draw2DOrbitRuler(sys, centerX, centerY, starRadiusScreen);
  }

  // Host Star (with Dynamic Solar Corona & Prominence Arcs)
  if (starRadiusScreen > 0.3 && Math.hypot(centerX - canvas2D.width * 0.5, centerY - canvas2D.height * 0.5) - starRadiusScreen < Math.hypot(canvas2D.width, canvas2D.height)) {
    const nowSec = performance.now() * 0.001;
    ctx2D.save();

    // Soft animated corona halo
    const coronaR = starRadiusScreen * (realisticLighting ? 3.8 : 2.6);
    const coronaGrad = ctx2D.createRadialGradient(centerX, centerY, starRadiusScreen * 0.85, centerX, centerY, coronaR);
    coronaGrad.addColorStop(0, colorToRgba(sys.star.color, 0.48));
    coronaGrad.addColorStop(0.42, colorToRgba(sys.star.color, 0.16));
    coronaGrad.addColorStop(1, colorToRgba(sys.star.color, 0));
    ctx2D.beginPath();
    ctx2D.arc(centerX, centerY, coronaR, 0, Math.PI * 2);
    ctx2D.fillStyle = coronaGrad;
    ctx2D.fill();

    // Animated solar prominence arcs around star limb
    if (starRadiusScreen >= 10) {
      ctx2D.save();
      ctx2D.translate(centerX, centerY);
      ctx2D.strokeStyle = colorToRgba(sys.star.color, 0.65);
      ctx2D.lineCap = "round";
      for (let i = 0; i < 4; i++) {
        const baseA = (i * Math.PI * 0.5) + nowSec * 0.08 + hashPlanetSeed(`${sys.id}_p_${i}`) * 1.2;
        const pulse = 0.55 + 0.45 * Math.sin(nowSec * (0.9 + i * 0.25) + i * 2.1);
        const rLoop = starRadiusScreen * (1.02 + 0.18 * pulse);
        ctx2D.lineWidth = Math.max(1.0, starRadiusScreen * 0.07 * pulse);
        ctx2D.globalAlpha = 0.35 + 0.45 * pulse;
        ctx2D.beginPath();
        ctx2D.arc(Math.cos(baseA) * starRadiusScreen * 0.92, Math.sin(baseA) * starRadiusScreen * 0.92, rLoop * 0.28, baseA - 1.3, baseA + 1.3);
        ctx2D.stroke();
      }
      ctx2D.restore();
    }

    ctx2D.shadowColor = sys.star.color;
    ctx2D.shadowBlur = realisticLighting ? 38 : (isRealisticScale ? 22 : 30);

    const plasmaSprite = get2DStarPlasmaSprite(sys.star.color);
    ctx2D.drawImage(plasmaSprite, centerX - starRadiusScreen, centerY - starRadiusScreen, starRadiusScreen * 2, starRadiusScreen * 2);
    ctx2D.restore();
  }

  if (showLabels) {
    const isStarHighlighted = isObjectTracked(sys.star) || (selectedObject && selectedObject === sys.star);
    ctx2D.save();
    ctx2D.fillStyle = isStarHighlighted ? "#38bdf8" : (sys._featured ? "#fcd34d" : "#ffffff");
    ctx2D.font = `${(isStarHighlighted || sys._featured) ? 'bold ' : ''}12px Kanit`;
    ctx2D.textAlign = "center";
    const starDisplay = getDisplayStarName(sys);
    ctx2D.fillText(sys._featured ? `★ ${starDisplay}` : starDisplay, centerX, centerY + starRadiusScreen + 16);
    ctx2D.restore();
  }

  // Planets
  sys.planets.forEach(p => {
    const distScreen = getPlanetDist(sys, p) * zoom2D;
    const sx = centerX + Math.cos(p.angle) * distScreen;
    const sy = centerY + Math.sin(p.angle) * distScreen;

    const realRadiusScreen = getPlanetRealRadius(p, sys) * zoom2D;
    const sizeScreen = isRealisticScale
      ? Math.max(realRadiusScreen, 2.2)
      : Math.max(getPlanetSchematicSize(p) * zoom2D, 2.4);

    if (sx + sizeScreen * 4 < -60 || sx - sizeScreen * 4 > canvas2D.width + 60 || sy + sizeScreen * 4 < -60 || sy - sizeScreen * 4 > canvas2D.height + 60) return;

    const isHighlighted = isObjectTracked(p) || (selectedObject && selectedObject.id === p.id);
    const comp = analyzePlanetComposition(p);
    const glowColor = (comp.biome === "earth" || comp.biome === "ocean_world")
      ? "#60a5fa"
      : (comp.biome === "gas_giant" && comp.tempK >= 1400)
        ? "#f97316"
        : p.color;

    ctx2D.save();
    if (!realisticLighting) {
      ctx2D.beginPath();
      ctx2D.arc(sx, sy, sizeScreen, 0, Math.PI * 2);
      ctx2D.fillStyle = glowColor;
      ctx2D.shadowColor = glowColor;
      ctx2D.shadowBlur = p.habitable ? 9 : 5;
      ctx2D.fill();
      ctx2D.shadowBlur = 0;
    }

    ctx2D.beginPath();
    ctx2D.arc(sx, sy, sizeScreen, 0, Math.PI * 2);
    ctx2D.clip();

    const planetSprite = get2DPlanetSprite(p);
    const pad = sizeScreen * 0.025;
    ctx2D.drawImage(planetSprite, sx - sizeScreen - pad, sy - sizeScreen - pad, (sizeScreen + pad) * 2, (sizeScreen + pad) * 2);

    if (realisticLighting) {
      const cosA = Math.cos(p.angle);
      const sinA = Math.sin(p.angle);
      const litX = sx - cosA * sizeScreen * 0.45;
      const litY = sy - sinA * sizeScreen * 0.45;
      const sunGrad = ctx2D.createRadialGradient(litX, litY, sizeScreen * 0.05, sx, sy, sizeScreen * 1.15);
      sunGrad.addColorStop(0, "rgba(255, 255, 255, 0.28)");
      sunGrad.addColorStop(0.55, "rgba(255, 255, 255, 0.06)");
      sunGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx2D.fillStyle = sunGrad;
      ctx2D.fillRect(sx - sizeScreen, sy - sizeScreen, sizeScreen * 2, sizeScreen * 2);

      const shadowCenterX = sx - cosA * sizeScreen * 0.35;
      const shadowCenterY = sy - sinA * sizeScreen * 0.35;
      const shadowGrad = ctx2D.createRadialGradient(shadowCenterX, shadowCenterY, sizeScreen * 0.22, sx, sy, sizeScreen * 1.04);
      shadowGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
      shadowGrad.addColorStop(0.52, "rgba(2, 4, 12, 0.32)");
      shadowGrad.addColorStop(0.80, "rgba(1, 2, 8, 0.88)");
      shadowGrad.addColorStop(1, "rgba(0, 0, 4, 0.97)");
      ctx2D.fillStyle = shadowGrad;
      ctx2D.fillRect(sx - sizeScreen, sy - sizeScreen, sizeScreen * 2, sizeScreen * 2);
    }
    ctx2D.restore();

    draw2DCrispPlanetaryRings(sx, sy, sizeScreen, p);
    draw2DPlanetMoons(sx, sy, sizeScreen, p, realRadiusScreen);

    if (showLabels) {
      ctx2D.save();
      ctx2D.fillStyle = isHighlighted ? "#38bdf8" : (p.habitable ? "#86efac" : "#cbd5e1");
      ctx2D.font = `${isHighlighted ? 'bold ' : ''}11px Kanit`;
      ctx2D.textAlign = "center";
      ctx2D.fillText(getDisplayPlanetName(p), sx, sy + sizeScreen + 15);
      ctx2D.restore();
    }
  });

  updateScaleBar();
}

function select2DAtScreenPos(clientX, clientY) {
  const rect = canvas2D.getBoundingClientRect();
  const mouseX = clientX - rect.left;
  const mouseY = clientY - rect.top;

  const centerX = canvas2D.width / 2 + panX;
  const centerY = canvas2D.height / 2 + panY;

  const sys = systemsData[currentSystemId];
  const baseStarR = getStarBaseRadius(sys);
  const starRScreen = Math.max((isRealisticScale ? baseStarR : Math.min(24, Math.max(16, baseStarR))) * zoom2D, 12);
  if (Math.hypot(mouseX - centerX, mouseY - centerY) <= starRScreen) {
    showInfoDrawer(sys.star, "star");
    return;
  }

  for (let p of sys.planets) {
    const distWorld = getPlanetDist(sys, p);
    const sx = centerX + Math.cos(p.angle) * distWorld * zoom2D;
    const sy = centerY + Math.sin(p.angle) * distWorld * zoom2D;
    const sizeScreen = isRealisticScale
      ? Math.max(getPlanetRealRadius(p, sys) * zoom2D, 2.2)
      : Math.max(getPlanetSchematicSize(p) * zoom2D, 2.4);

    if (Math.hypot(mouseX - sx, mouseY - sy) <= sizeScreen + 14) {
      showInfoDrawer(p, "planet");
      return;
    }
  }
}

function handle2DClick(e) {
  if (dragMovedDist > 6) return;
  select2DAtScreenPos(e.clientX, e.clientY);
}

// --- 3D Engine (Animated Corona Rays + Shader Glow) ---
function createSmoothStarGlowMesh(starRadius, starColorHex) {
  const glowRadius = starRadius * 3.9;
  const geo = new THREE.PlaneGeometry(glowRadius * 2, glowRadius * 2);
  const col = new THREE.Color(starColorHex);
  const uniforms = {
    uColor: { value: col },
    uTime: { value: 0 }
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms,
    vertexShader: `
      precision highp float;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mvCenter.xy += position.xy;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform vec3 uColor;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 centered = (vUv - vec2(0.5)) * 2.0;
        float dist = length(centered);
        if (dist >= 1.0) discard;
        float angle = atan(centered.y, centered.x);
        float rays = 0.85 + 0.15 * sin(angle * 10.0 + uTime * 0.4) * cos(angle * 7.0 - uTime * 0.25);
        float t = clamp((dist - 0.24) / 0.76, 0.0, 1.0);
        float falloff = pow(1.0 - t, 2.5);
        float alpha = falloff * 0.52 * rays;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor * (1.0 + 0.35 * (1.0 - t)), alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -1;
  return { mesh, uniforms };
}

function init3DStars() {
  starGroup3D = new THREE.Group();
  const createStarLayer = (count, pointSize, opacity) => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const radius = 120000 + Math.random() * 25000;
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = radius * Math.cos(phi);
    }
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffffff, size: pointSize, sizeAttenuation: false, transparent: true, opacity: opacity, depthWrite: false });
    return new THREE.Points(geo, mat);
  };

  starGroup3D.add(createStarLayer(950, 1.4, 0.65));
  starGroup3D.add(createStarLayer(260, 2.2, 0.90));
  starGroup3D.visible = showStarfield;
  scene3D.add(starGroup3D);
}

function init3D() {
  const container = document.getElementById("canvas-container-3d");
  if (!container || typeof THREE === "undefined") return;

  scene3D = new THREE.Scene();

  camera3D = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.0001, 320000);
  camera3D.position.set(0, 450, 650);

  renderer3D = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    logarithmicDepthBuffer: true,
    powerPreference: "high-performance"
  });
  renderer3D.setClearColor(showStarfield ? 0x010206 : 0x000000, 1);
  renderer3D.setSize(window.innerWidth, window.innerHeight);
  renderer3D.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer3D.domElement.style.touchAction = "none";
  container.appendChild(renderer3D.domElement);

  controls3D = new THREE.OrbitControls(camera3D, renderer3D.domElement);
  controls3D.enableDamping = true;
  controls3D.dampingFactor = 0.05;
  controls3D.minDistance = 0.0005;
  controls3D.maxDistance = 180000;
  controls3D.enableRotate = true;
  controls3D.enableZoom = true;
  controls3D.enablePan = true;
  controls3D.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls3D.saveState();

  init3DStars();

  ambientLight3D = new THREE.AmbientLight(0xffffff, 1.35);
  scene3D.add(ambientLight3D);

  dirLight3D = new THREE.DirectionalLight(0xffffff, 0.65);
  dirLight3D.position.set(0, 500, 0);
  scene3D.add(dirLight3D);

  raycaster3D = new THREE.Raycaster();
  mouse3D = new THREE.Vector2();

  renderer3D.domElement.addEventListener("click", handle3DClick);

  let touch3DStartX = 0, touch3DStartY = 0, touch3DMoved = false;
  renderer3D.domElement.addEventListener("touchstart", e => {
    if (e.touches.length === 1) {
      touch3DStartX = e.touches[0].clientX;
      touch3DStartY = e.touches[0].clientY;
      touch3DMoved = false;
    } else touch3DMoved = true;
  }, { passive: true });

  renderer3D.domElement.addEventListener("touchmove", e => {
    if (e.touches.length === 1) {
      if (Math.hypot(e.touches[0].clientX - touch3DStartX, e.touches[0].clientY - touch3DStartY) > 10) touch3DMoved = true;
    } else touch3DMoved = true;
  }, { passive: true });

  renderer3D.domElement.addEventListener("touchend", e => {
    if (!touch3DMoved && e.changedTouches.length === 1) {
      select3DAtScreenPos(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
    }
  });

  window.addEventListener("resize", on3DResize);
  window.addEventListener("orientationchange", () => setTimeout(on3DResize, 120));
}

function on3DResize() {
  if (!camera3D || !renderer3D) return;
  camera3D.aspect = window.innerWidth / window.innerHeight;
  camera3D.updateProjectionMatrix();
  renderer3D.setSize(window.innerWidth, window.innerHeight);
}

const ORBIT_SEGMENTS_3D = 2048;
function syncCameraRelativeOrbitLines3D() {
  if (!camera3D || orbitLines3D.length === 0) return;
  const cx = camera3D.position.x, cy = camera3D.position.y, cz = camera3D.position.z;

  for (let idx = 0; idx < orbitLines3D.length; idx++) {
    const line = orbitLines3D[idx];
    const semiMajor = line.userData.semiMajor;
    const ecc = line.userData.eccentricity || 0;
    const omega = line.userData.omegaRad || 0;
    const inc = line.userData.incRad || 0;
    const cosInc = Math.cos(inc), sinInc = Math.sin(inc);

    const posAttr = line.geometry.getAttribute("position");
    const arr = posAttr.array;
    line.position.set(cx, cy, cz);

    for (let i = 0; i <= ORBIT_SEGMENTS_3D; i++) {
      const theta = (i / ORBIT_SEGMENTS_3D) * Math.PI * 2;
      const r = getEllipticalRadiusAtAngle(semiMajor, ecc, omega, theta);
      const j = i * 3;
      arr[j] = Math.cos(theta) * r - cx;
      arr[j + 1] = Math.sin(theta - omega) * r * sinInc - cy;
      arr[j + 2] = Math.sin(theta) * r * cosInc - cz;
    }
    posAttr.needsUpdate = true;
    line.geometry.computeBoundingSphere();
  }
}

// --- 3D Asteroid Belts with InstancedMesh (Randomized 3D Rocks + Texture) ---
function build3DBeltsAndOort(sys) {
  beltMeshes3D.forEach(bm => {
    if (bm.mesh.geometry) bm.mesh.geometry.dispose();
    if (bm.mesh.material) bm.mesh.material.dispose();
    scene3D.remove(bm.mesh);
  });
  beltMeshes3D = [];

  if (oortPoints3D) {
    if (oortPoints3D.geometry) oortPoints3D.geometry.dispose();
    if (oortPoints3D.material) oortPoints3D.material.dispose();
    scene3D.remove(oortPoints3D);
    oortPoints3D = null;
  }

  const rockTex = get3DAsteroidTexture();

  if (Array.isArray(sys._belts)) {
    sys._belts.forEach(belt => {
      const pts = belt.particles;
      const count = pts.length;
      if (count === 0) return;

      const geo = new THREE.DodecahedronGeometry(1.0, 0);
      const posAttr = geo.attributes.position;
      for (let vi = 0; vi < posAttr.count; vi++) {
        const vx = posAttr.getX(vi);
        const vy = posAttr.getY(vi);
        const vz = posAttr.getZ(vi);
        const bump = 0.8 + hashPlanetSeed(`rockv_${belt.id}_${vx.toFixed(2)}_${vy.toFixed(2)}_${vz.toFixed(2)}`) * 0.42;
        posAttr.setXYZ(vi, vx * bump, vy * bump, vz * bump);
      }
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        map: rockTex,
        bumpMap: rockTex,
        bumpScale: 0.14,
        roughness: 0.92,
        metalness: 0.08
      });

      const instMesh = new THREE.InstancedMesh(geo, mat, count);
      instMesh.frustumCulled = false;

      const baseCol = new THREE.Color(belt.color || "#9ca3af");
      const tempCol = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const pt = pts[i];
        const r = getBeltParticleDist(sys, pt.au);
        const sizeScale = isRealisticScale ? Math.max(0.35, pt.size * 1.15) : (pt.size * 0.72);
        _tempDummy3D.position.set(Math.cos(pt.angle) * r, pt.inclinationY * r, Math.sin(pt.angle) * r);
        _tempDummy3D.rotation.set(pt.rotX || 0, pt.rotY || 0, pt.rotZ || 0);
        _tempDummy3D.scale.set(sizeScale * (pt.scaleX || 1), sizeScale * (pt.scaleY || 1), sizeScale * (pt.scaleZ || 1));
        _tempDummy3D.updateMatrix();
        instMesh.setMatrixAt(i, _tempDummy3D.matrix);

        tempCol.copy(baseCol).multiplyScalar(0.68 + (pt.tint || 0.5) * 0.55);
        instMesh.setColorAt(i, tempCol);
      }
      instMesh.instanceMatrix.needsUpdate = true;
      if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;

      scene3D.add(instMesh);
      beltMeshes3D.push({ belt, mesh: instMesh });
    });
  }

  if (sys._oortCloud && Array.isArray(sys._oortCloud.particles)) {
    const oc = sys._oortCloud;
    const count = oc.particles.length;
    if (count > 0) {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const pt = oc.particles[i];
        const r = getBeltParticleDist(sys, pt.au);
        positions[i * 3] = pt.nx * r;
        positions[i * 3 + 1] = pt.ny * r;
        positions[i * 3 + 2] = pt.nz * r;
      }
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.35, depthWrite: false });
      oortPoints3D = new THREE.Points(geo, mat);
      oortPoints3D.frustumCulled = false;
      scene3D.add(oortPoints3D);
    }
  }
}

function build3DScene() {
  if (!scene3D) return;
  if (starMesh3D) {
    if (starMesh3D.geometry) starMesh3D.geometry.dispose();
    if (starMesh3D.material) starMesh3D.material.dispose();
    scene3D.remove(starMesh3D);
  }
  if (hzMesh3D) {
    if (hzMesh3D.geometry) hzMesh3D.geometry.dispose();
    if (hzMesh3D.material) hzMesh3D.material.dispose();
    scene3D.remove(hzMesh3D);
  }
  if (starGlowMesh3D) {
    if (starGlowMesh3D.geometry) starGlowMesh3D.geometry.dispose();
    if (starGlowMesh3D.material) starGlowMesh3D.material.dispose();
  }
  if (starProminenceList3D && starProminenceList3D.length > 0) {
    starProminenceList3D.forEach(pr => {
      if (pr.mesh.geometry) pr.mesh.geometry.dispose();
      if (pr.mesh.material) pr.mesh.material.dispose();
    });
  }
  planetMeshes3D.forEach(p => {
    if (p.cloudMesh) {
      if (p.cloudMesh.geometry) p.cloudMesh.geometry.dispose();
      if (p.cloudMesh.material) p.cloudMesh.material.dispose();
    }
    if (p.ringMesh) {
      if (p.ringMesh.geometry) p.ringMesh.geometry.dispose();
      if (p.ringMesh.material) p.ringMesh.material.dispose();
    }
    if (Array.isArray(p.moonItems)) {
      p.moonItems.forEach(mi => {
        if (mi.mesh.geometry) mi.mesh.geometry.dispose();
        if (mi.mesh.material) mi.mesh.material.dispose();
        if (mi.orbitLine && mi.orbitLine.geometry) mi.orbitLine.geometry.dispose();
        if (mi.orbitLine && mi.orbitLine.material) mi.orbitLine.material.dispose();
      });
    }
    if (p.mesh.geometry) p.mesh.geometry.dispose();
    if (p.mesh.material) p.mesh.material.dispose();
    scene3D.remove(p.mesh);
  });
  orbitLines3D.forEach(l => {
    if (l.geometry) l.geometry.dispose();
    if (l.material) l.material.dispose();
    scene3D.remove(l);
  });
  planetMeshes3D = [];
  orbitLines3D = [];
  hzMesh3D = null;
  starLight3D = null;
  starGlowMesh3D = null;
  starGlowUniforms3D = null;
  starProminenceGroup3D = null;
  starProminenceList3D = [];
  starSurfaceUniforms3D = null;
  starLabel3D = null;
  planetLabels3D = [];

  const labelsContainer = document.getElementById("labels-container-3d");
  if (labelsContainer) labelsContainer.innerHTML = "";

  const sys = systemsData[currentSystemId];
  const isCoolStar = isRedOrCoolDwarfStar(sys);

  const starR = isRealisticScale ? getStarBaseRadius(sys) : getStarBaseRadius(sys) * 0.7;
  const starGeo = new THREE.SphereGeometry(starR, 64, 64);
  const plasmaMatObj = createSolarSurfaceMaterial3D(sys.star.color);
  starSurfaceUniforms3D = plasmaMatObj.uniforms;
  starMesh3D = new THREE.Mesh(starGeo, plasmaMatObj.material);
  starMesh3D.renderOrder = 1;
  starMesh3D.userData = { data: sys.star, type: "star", baseRadius: starR };
  scene3D.add(starMesh3D);

  // Solar corona rays glow
  const glowObj = createSmoothStarGlowMesh(starR, sys.star.color);
  starGlowMesh3D = glowObj.mesh;
  starGlowUniforms3D = glowObj.uniforms;
  starGlowMesh3D.visible = true;
  starMesh3D.add(starGlowMesh3D);

  // Solar prominence loops around every host star
  const promObj = createSolarProminences3D(starR, sys.star.color, sys.id || sys.name);
  starProminenceGroup3D = promObj.group;
  starProminenceList3D = promObj.list;
  starMesh3D.add(starProminenceGroup3D);

  if (labelsContainer) {
    const sLabel = document.createElement("div");
    sLabel.className = "label-3d-tag text-[12px] text-white";
    const sName = getDisplayStarName(sys);
    sLabel.textContent = sys._featured ? `★ ${sName}` : sName;
    labelsContainer.appendChild(sLabel);
    starLabel3D = sLabel;
  }

  starLight3D = new THREE.PointLight(0xffffff, realisticLighting ? 2.4 : 1.5, 0, 0);
  starMesh3D.add(starLight3D);

  const hz = getHZBounds(sys);
  if (hz.min && hz.max) {
    const hzGeo = new THREE.RingGeometry(hz.min, hz.max, 128);
    const hzMat = new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide, transparent: true, opacity: showHabitableZone ? 0.25 : 0, depthWrite: false });
    hzMesh3D = new THREE.Mesh(hzGeo, hzMat);
    hzMesh3D.rotation.x = Math.PI / 2;
    scene3D.add(hzMesh3D);
  }

  build3DBeltsAndOort(sys);
  if (typeof build3DOrbitRuler === "function") build3DOrbitRuler(sys);

  sys.planets.forEach(p => {
    const semiMajor = getPlanetSemiMajorAxis(sys, p);
    const ecc = getActiveEccentricity(p);
    const omega = p._omegaRad || 0;
    const inc = p._incRad || 0;
    const periapsisDist = semiMajor * (1 - ecc);

    let size = isRealisticScale ? getPlanetRealRadius(p, sys) : getPlanetSchematicSize(p) * 0.48;

    if (!isRealisticScale) {
      const ringMult = p.hasRing ? 2.25 : 1.15;
      const ratioCap = isCoolStar ? 0.16 : 0.36;
      const maxByStarRatio = (starR * ratioCap) / (p.hasRing ? 1.35 : 1.0);
      const maxByOrbit = (periapsisDist - starR - 2.0) / ringMult;
      const cap = Math.min(maxByStarRatio, Math.max(0.5, maxByOrbit));
      if (size > cap) size = Math.max(0.4, cap);
    }

    const orbitGeo = new THREE.BufferGeometry();
    const positions = new Float32Array((ORBIT_SEGMENTS_3D + 1) * 3);
    for (let i = 0; i <= ORBIT_SEGMENTS_3D; i++) {
      const theta = (i / ORBIT_SEGMENTS_3D) * Math.PI * 2;
      const r = getEllipticalRadiusAtAngle(semiMajor, ecc, omega, theta);
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.sin(theta - omega) * r * Math.sin(inc);
      positions[i * 3 + 2] = Math.sin(theta) * r * Math.cos(inc);
    }
    orbitGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const orbitMat = new THREE.LineBasicMaterial({ color: p.habitable ? 0x4ade80 : 0x93c5fd, transparent: true, opacity: showOrbits ? 0.45 : 0 });
    const orbitLine = new THREE.Line(orbitGeo, orbitMat);
    orbitLine.frustumCulled = false;
    orbitLine.userData = { habitable: p.habitable, planetId: p.id, semiMajor, eccentricity: ecc, omegaRad: omega, incRad: inc };
    scene3D.add(orbitLine);
    orbitLines3D.push(orbitLine);

    const comp = analyzePlanetComposition(p);
    const surfaceTex = get3DPlanetTexture(p);
    const isFluidEnvelope = comp.biome === "gas_giant" || comp.biome === "jupiter" || comp.biome === "saturn" || comp.biome === "ice_giant" || comp.biome === "uranus" || comp.biome === "neptune";

    const planetGeo = new THREE.SphereGeometry(size, 40, 40);
    const planetMat = new THREE.MeshStandardMaterial({
      map: surfaceTex,
      bumpMap: surfaceTex,
      bumpScale: isFluidEnvelope ? 0.002 : 0.025,
      color: 0xffffff,
      roughness: realisticLighting ? 0.85 : 0.65,
      metalness: realisticLighting ? 0.03 : 0.05
    });
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    planetMesh.userData = { data: p, type: "planet" };

    if (comp.biome === "earth") planetMesh.rotation.z = THREE.MathUtils.degToRad(23.4);
    else if (comp.biome === "mars" || comp.biome === "saturn") planetMesh.rotation.z = THREE.MathUtils.degToRad(25.5);
    else if (comp.biome === "uranus") planetMesh.rotation.z = THREE.MathUtils.degToRad(97.8);

    let cloudMesh = null;
    if (comp.biome === "earth") {
      const cloudGeo = new THREE.SphereGeometry(size * 1.016, 36, 36);
      const cloudMat = new THREE.MeshStandardMaterial({ map: get3DEarthCloudTexture(), transparent: true, opacity: 0.85, roughness: 0.9, metalness: 0.0, depthWrite: false });
      cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
      planetMesh.add(cloudMesh);
    }

    let ringMesh = null;
    if (p.hasRing) {
      const ringGeo = new THREE.RingGeometry(size * 1.28, size * 2.18, 96);
      const posAttr = ringGeo.attributes.position;
      const uvAttr = ringGeo.attributes.uv;
      const innerR = size * 1.28;
      const outerR = size * 2.18;
      for (let vi = 0; vi < posAttr.count; vi++) {
        const vx = posAttr.getX(vi);
        const vy = posAttr.getY(vi);
        const r = Math.hypot(vx, vy);
        const u = Math.max(0, Math.min(1, (r - innerR) / (outerR - innerR)));
        uvAttr.setXY(vi, u, 0.5);
      }
      uvAttr.needsUpdate = true;

      const ringTex = get3DPlanetaryRingTexture(p);
      const ringMat = new THREE.MeshStandardMaterial({
        map: ringTex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.96,
        roughness: 0.72,
        metalness: 0.02,
        depthWrite: false
      });
      ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2.4;
      planetMesh.add(ringMesh);
    }

    const moonItems = [];
    const planetEarthR = p._parsedEarthR || parsePlanetEarthRadius(p);
    if (Array.isArray(p._moons) && p._moons.length > 0) {
      p._moons.forEach(m => {
        const mRadius = getMoonDisplayRadius(size, planetEarthR, m);
        const mOrbitR = getMoonOrbitRadius(size, planetEarthR, m);
        const mGeo = new THREE.SphereGeometry(mRadius, 14, 14);
        const mMat = new THREE.MeshStandardMaterial({ color: m.color || "#cbd5e1", roughness: 0.88, metalness: 0.04 });
        const mMesh = new THREE.Mesh(mGeo, mMat);

        const mOrbitGeo = new THREE.BufferGeometry();
        const mSegs = 64;
        const mPos = new Float32Array((mSegs + 1) * 3);
        for (let si = 0; si <= mSegs; si++) {
          const a = (si / mSegs) * Math.PI * 2;
          mPos[si * 3] = Math.cos(a) * mOrbitR;
          mPos[si * 3 + 1] = Math.sin(a) * mOrbitR * Math.sin(m.inc || 0);
          mPos[si * 3 + 2] = Math.sin(a) * mOrbitR * Math.cos(m.inc || 0);
        }
        mOrbitGeo.setAttribute("position", new THREE.BufferAttribute(mPos, 3));
        const mOrbitMat = new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: showOrbits ? 0.24 : 0 });
        const mOrbitLine = new THREE.Line(mOrbitGeo, mOrbitMat);
        planetMesh.add(mOrbitLine);

        planetMesh.add(mMesh);
        moonItems.push({ data: m, mesh: mMesh, orbitLine: mOrbitLine, baseOrbitR: mOrbitR, baseRadius: mRadius });
      });
    }

    scene3D.add(planetMesh);
    planetMeshes3D.push({ mesh: planetMesh, cloudMesh, ringMesh, moonItems, data: p, baseSize: size, currentWorldRadius: size });

    if (labelsContainer) {
      const pLabel = document.createElement("div");
      pLabel.className = `label-3d-tag text-[11px] ${p.habitable ? "text-emerald-300" : "text-slate-200"}`;
      pLabel.textContent = getDisplayPlanetName(p);
      labelsContainer.appendChild(pLabel);
      planetLabels3D.push({ el: pLabel, mesh: planetMesh, data: p, size: size });
    }
  });

  build3DGravityGrid(sys);
  apply3DLightingSettings();
  updateOrbitHighlight3D();
  syncCameraRelativeOrbitLines3D();
}

function select3DAtScreenPos(clientX, clientY) {
  if (!renderer3D || !camera3D) return;
  const rect = renderer3D.domElement.getBoundingClientRect();
  mouse3D.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  mouse3D.y = -((clientY - rect.top) / rect.height) * 2 + 1;

  raycaster3D.setFromCamera(mouse3D, camera3D);
  const objectsToCheck = [starMesh3D, ...planetMeshes3D.map(p => p.mesh)].filter(Boolean);
  const intersects = raycaster3D.intersectObjects(objectsToCheck, false);

  if (intersects.length > 0) {
    const hit = intersects[0].object;
    showInfoDrawer(hit.userData.data, hit.userData.type);
  }
}

function handle3DClick(event) {
  select3DAtScreenPos(event.clientX, event.clientY);
}

// --- Animation Loop ---
function animate(now) {
  requestAnimationFrame(animate);

  if (!now) now = performance.now();
  const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
  lastFrameTime = now;

  const sys = systemsData[currentSystemId];
  if (!sys) return;

  const nowSec = now * 0.001;
  if (starSurfaceUniforms3D) {
    starSurfaceUniforms3D.uTime.value = nowSec;
  }
  if (starGlowUniforms3D) {
    starGlowUniforms3D.uTime.value = nowSec;
  }
  if (starProminenceList3D && starProminenceList3D.length > 0) {
    for (let i = 0; i < starProminenceList3D.length; i++) {
      const pr = starProminenceList3D[i];
      const pulse = 0.55 + 0.45 * Math.sin(nowSec * pr.speed + pr.phase);
      pr.mesh.material.opacity = pr.baseOpacity * pulse;
    }
  }

  if (isPlaying) {
    sys.planets.forEach(p => {
      const angularSpeed = getPlanetAngularSpeed(sys, p);
      const r = getPlanetDist(sys, p);
      const a = getPlanetSemiMajorAxis(sys, p);
      const ecc = getActiveEccentricity(p);
      const keplerBoost = ecc > 0.001 ? Math.pow(a / Math.max(0.001, r), 1.5) : 1.0;
      p.angle += angularSpeed * keplerBoost * timeSpeed * dt;

      if (Array.isArray(p._moons)) {
        for (let mi = 0; mi < p._moons.length; mi++) {
          const m = p._moons[mi];
          m.angle += angularSpeed * m.speedMult * timeSpeed * dt;
        }
      }
    });

    if (Array.isArray(sys._belts)) {
      for (let bi = 0; bi < sys._belts.length; bi++) {
        const belt = sys._belts[bi];
        for (let pi = 0; pi < belt.particles.length; pi++) {
          const pt = belt.particles[pi];
          pt.angle += belt.speed * pt.speedMult * timeSpeed * dt;
          pt.rotX += (pt.spinSpeed || 0) * timeSpeed * dt;
          pt.rotY += (pt.spinSpeed || 0) * 0.8 * timeSpeed * dt;
          pt.rotZ += (pt.spinSpeed || 0) * 0.6 * timeSpeed * dt;
        }
      }
    }
  }

  if (viewMode === "2d") {
    render2D();
  } else if (scene3D && camera3D && renderer3D) {
    const camPos = camera3D.position;
    const vFovRad = (camera3D.fov * Math.PI) / 180;
    const tanHalfFov = Math.tan(vFovRad * 0.5);
    const halfScreenH = Math.max(200, window.innerHeight * 0.5);

    if (starMesh3D) {
      if (isPlaying) starMesh3D.rotation.y += 0.06 * timeSpeed * dt;
      const starBaseR = starMesh3D.userData.baseRadius || 15;
      const distStar = Math.max(0.001, camPos.distanceTo(starMesh3D.position));
      const minStarWorldR = (2.2 * distStar * tanHalfFov) / halfScreenH;
      const starScale = Math.max(1.0, minStarWorldR / Math.max(0.0001, starBaseR));
      starMesh3D.scale.setScalar(starScale);
    }

    planetMeshes3D.forEach(item => {
      const p = item.data;
      getPlanetPosition3D(sys, p, p.angle, item.mesh.position);
      if (isPlaying) {
        item.mesh.rotation.y += 0.5 * timeSpeed * dt;
        if (item.cloudMesh) item.cloudMesh.rotation.y += 0.18 * timeSpeed * dt;
      }

      const distToCam = Math.max(0.001, camPos.distanceTo(item.mesh.position));
      const minScreenPx = isRealisticScale ? 2.4 : 2.8;
      const minWorldRadius = (minScreenPx * distToCam * tanHalfFov) / halfScreenH;
      const scaleFactor = Math.max(1.0, minWorldRadius / Math.max(0.0001, item.baseSize));
      item.mesh.scale.setScalar(scaleFactor);
      item.currentWorldRadius = item.baseSize * scaleFactor;

      if (Array.isArray(item.moonItems) && item.moonItems.length > 0) {
        const invScale = 1.0 / scaleFactor;
        for (let mi = 0; mi < item.moonItems.length; mi++) {
          const mItem = item.moonItems[mi];
          const m = mItem.data;
          const mDist = mItem.baseOrbitR;
          const inc = m.inc || 0;
          mItem.mesh.position.set(
            Math.cos(m.angle) * mDist,
            Math.sin(m.angle) * mDist * Math.sin(inc),
            Math.sin(m.angle) * mDist * Math.cos(inc)
          );
          if (mItem.orbitLine) {
            mItem.orbitLine.material.opacity = showOrbits ? 0.24 : 0;
          }
          const minMoonWorldR = (1.1 * distToCam * tanHalfFov) / halfScreenH;
          const mLocalScale = Math.max(1.0, (minMoonWorldR * invScale) / Math.max(0.0001, mItem.baseRadius));
          mItem.mesh.scale.setScalar(mLocalScale);
        }
      }
    });

    if (isPlaying && beltMeshes3D.length > 0) {
      beltMeshes3D.forEach(bm => {
        const pts = bm.belt.particles;
        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          const r = getBeltParticleDist(sys, pt.au);
          const sizeScale = isRealisticScale ? Math.max(0.35, pt.size * 1.15) : (pt.size * 0.72);
          _tempDummy3D.position.set(Math.cos(pt.angle) * r, pt.inclinationY * r, Math.sin(pt.angle) * r);
          _tempDummy3D.rotation.set(pt.rotX || 0, pt.rotY || 0, pt.rotZ || 0);
          _tempDummy3D.scale.set(sizeScale * (pt.scaleX || 1), sizeScale * (pt.scaleY || 1), sizeScale * (pt.scaleZ || 1));
          _tempDummy3D.updateMatrix();
          bm.mesh.setMatrixAt(i, _tempDummy3D.matrix);
        }
        bm.mesh.instanceMatrix.needsUpdate = true;
      });
    }

    if (showGravityGrid && gravityGrid3D) {
      update3DGravityGrid();
    }

    if (trackedObject) {
      let currentTargetPos = new THREE.Vector3(0, 0, 0);
      if (trackedObject !== sys.star) {
        getPlanetPosition3D(sys, trackedObject, trackedObject.angle, currentTargetPos);
      }
      const delta = currentTargetPos.clone().sub(lastTrackedPos3D);
      camera3D.position.add(delta);
      controls3D.target.add(delta);
      lastTrackedPos3D.copy(currentTargetPos);
    }

    if (controls3D) controls3D.update();
    syncCameraRelativeOrbitLines3D();
    renderer3D.render(scene3D, camera3D);
    update3DLabels();
    if (typeof update3DOrbitRulerLabels === "function") update3DOrbitRulerLabels(sys);
    updateScaleBar();
  }
}

function update3DLabels() {
  if (!camera3D || !renderer3D) return;
  const sys = systemsData[currentSystemId];
  const width = window.innerWidth;
  const height = window.innerHeight;
  const projVec = new THREE.Vector3();

  if (starLabel3D && starMesh3D) {
    if (!showLabels) {
      starLabel3D.style.display = "none";
    } else {
      const starR = starMesh3D.userData.baseRadius * starMesh3D.scale.x;
      projVec.set(0, -starR - 2, 0).project(camera3D);
      if (projVec.z >= 1 || projVec.z <= -1) starLabel3D.style.display = "none";
      else {
        const sx = (projVec.x * 0.5 + 0.5) * width;
        const sy = (-projVec.y * 0.5 + 0.5) * height;
        const isStarHL = isObjectTracked(sys.star) || (selectedObject && selectedObject === sys.star);
        starLabel3D.style.display = "block";
        starLabel3D.style.left = `${sx}px`;
        starLabel3D.style.top = `${sy + 8}px`;
        starLabel3D.style.color = isStarHL ? "#38bdf8" : (sys._featured ? "#fcd34d" : "#ffffff");
        starLabel3D.style.fontWeight = (isStarHL || sys._featured) ? "700" : "500";
      }
    }
  }

  planetLabels3D.forEach(item => {
    if (!showLabels) {
      item.el.style.display = "none";
      return;
    }
    const worldPos = item.mesh.position;
    const dist = Math.max(0.001, camera3D.position.distanceTo(worldPos));
    const currentRadius = item.size * item.mesh.scale.x;
    const offsetY = Math.min(currentRadius * 1.45, dist * 0.06);

    projVec.set(worldPos.x, worldPos.y - currentRadius - offsetY * 0.25, worldPos.z).project(camera3D);
    if (projVec.z >= 1 || projVec.z <= -1) {
      item.el.style.display = "none";
    } else {
      const sx = (projVec.x * 0.5 + 0.5) * width;
      const sy = (-projVec.y * 0.5 + 0.5) * height;
      if (sx < -60 || sx > width + 60 || sy < -30 || sy > height + 30) {
        item.el.style.display = "none";
      } else {
        const isHL = isObjectTracked(item.data) || (selectedObject && selectedObject.id === item.data.id);
        item.el.style.display = "block";
        item.el.style.left = `${sx}px`;
        item.el.style.top = `${sy + 6}px`;
        item.el.style.color = isHL ? "#38bdf8" : (item.data.habitable ? "#86efac" : "#e2e8f0");
        item.el.style.fontWeight = isHL ? "700" : "400";
      }
    }
  });
}

// --- UI Event Listeners & Controls ---
function setViewMode(mode) {
  viewMode = mode;
  const c2d = document.getElementById("canvas-container-2d");
  const c3d = document.getElementById("canvas-container-3d");
  const btn2d = document.getElementById("btn-mode-2d");
  const btn3d = document.getElementById("btn-mode-3d");

  if (mode === "2d") {
    c2d.classList.remove("hidden");
    c3d.classList.add("hidden");
    btn2d.className = "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-md bg-blue-600 text-white transition-all shadow-md";
    btn3d.className = "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-md text-slate-400 hover:text-white transition-all";
    resize2DCanvas();
  } else {
    c2d.classList.add("hidden");
    c3d.classList.remove("hidden");
    btn3d.className = "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-md bg-blue-600 text-white transition-all shadow-md";
    btn2d.className = "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-md text-slate-400 hover:text-white transition-all";
    on3DResize();
  }
  if (trackedObject) zoomCameraToTrackedObject(trackedObject);
  else resetAllViewCameras();
  updateScaleBar();
}

function togglePlayPause() {
  isPlaying = !isPlaying;
  const icon = document.getElementById("icon-play-pause");
  icon.className = isPlaying ? "fa-solid fa-pause text-xs" : "fa-solid fa-play text-xs ml-0.5";
}

function updateSpeed(val) {
  timeSpeed = parseFloat(val);
  const formatted = timeSpeed.toFixed(1) + "x";
  const lbl = document.getElementById("speed-label");
  if (lbl) lbl.innerText = formatted;
  const miniLbl = document.getElementById("mini-speed-label");
  if (miniLbl) miniLbl.innerText = formatted;
  syncSpeedPresetButtons();
}

function toggleScale() {
  isRealisticScale = !isRealisticScale;
  const btn = document.getElementById("btn-scale-toggle");
  const txt = document.getElementById("scale-mode-text");
  if (isRealisticScale) {
    txt.innerText = "Real Scale";
    btn.className = "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-lg bg-amber-600/30 hover:bg-amber-600/40 text-amber-300 transition-all border border-amber-500/50";
  } else {
    txt.innerText = "Schematic";
    btn.className = "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700";
  }
  build3DScene();
  if (trackedObject) zoomCameraToTrackedObject(trackedObject);
  else resetAllViewCameras();
  updateScaleBar();
}

function toggleOrbits() {
  showOrbits = !showOrbits;
  const btn = document.getElementById("btn-orbit-toggle");
  btn.className = showOrbits ? "p-1.5 md:p-2 text-xs rounded-lg bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 transition-all border border-blue-500/30" : "p-1.5 md:p-2 text-xs rounded-lg bg-slate-800 text-slate-500 hover:bg-slate-700 transition-all border border-slate-700";
  updateOrbitHighlight3D();
}

function toggleLabels() {
  showLabels = !showLabels;
  const btn = document.getElementById("btn-label-toggle");
  btn.className = showLabels ? "p-1.5 md:p-2 text-xs rounded-lg bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 transition-all border border-blue-500/30" : "p-1.5 md:p-2 text-xs rounded-lg bg-slate-800 text-slate-500 hover:bg-slate-700 transition-all border border-slate-700";
}

function toggleHabitableZone() {
  showHabitableZone = !showHabitableZone;
  const btn = document.getElementById("btn-hz-toggle");
  const statusTxt = document.getElementById("hz-status-text");
  if (showHabitableZone) {
    statusTxt.innerText = "ON";
    btn.className = "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-lg bg-emerald-600/30 hover:bg-emerald-600/40 text-emerald-300 transition-all border border-emerald-500/60 flex items-center gap-1.5 glow-effect";
    if (hzMesh3D) hzMesh3D.material.opacity = 0.25;
  } else {
    statusTxt.innerText = "OFF";
    btn.className = "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-lg bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-400 transition-all border border-emerald-600/50 flex items-center gap-1.5";
    if (hzMesh3D) hzMesh3D.material.opacity = 0;
  }
}

function resetCamera() {
  trackedObject = null;
  updateTrackingUI();
  resetAllViewCameras();
}

// --- Info Drawer Controls ---
function showInfoDrawer(item, type) {
  selectedObject = item;
  const sys = systemsData[currentSystemId];
  const feat = sys ? sys._featured : null;

  const drawer = document.getElementById("planet-drawer");
  if (drawer) {
    drawer.classList.remove("translate-x-full", "opacity-0", "pointer-events-none");
  }

  document.getElementById("info-type").innerText = type === "star" ? t("starType") : t("planetType");
  document.getElementById("info-name").innerText = type === "star" ? getDisplayStarName(sys) : getDisplayPlanetName(item);
  document.getElementById("info-color-badge").style.backgroundColor = item.color;

  const featuredBox = document.getElementById("info-featured-box");
  if (feat && featuredBox) {
    featuredBox.classList.remove("hidden");
    document.getElementById("info-featured-tag").innerText = getFeaturedTag(feat);
    document.getElementById("info-featured-note").innerText = getFeaturedNote(feat);
  } else if (featuredBox) {
    featuredBox.classList.add("hidden");
  }

  document.getElementById("info-desc").innerText = getDisplayDesc(item, sys);
  document.getElementById("info-mass").innerText = item.mass || "-";
  document.getElementById("info-radius").innerText = type === "star" ? (item.displayRadius || `${item.realRadiusSolar || "-"} R☉`) : (item.radius || "-");
  document.getElementById("info-period").innerText = item.periodDays ? `${Number(item.periodDays).toFixed(1)} ${t("daysUnit")}` : (item.period || "-");
  document.getElementById("info-temp").innerText = item.temp || "-";

  const distEl = document.getElementById("info-distance");
  if (distEl) distEl.innerText = getDisplayDistance(item, type, sys);

  const rotEl = document.getElementById("info-rotation");
  if (rotEl) rotEl.innerText = getDisplayRotation(item, type, sys);

  document.getElementById("info-funfact").innerText = getDisplayFunFact(item, sys);

  const hzBadge = document.getElementById("info-hz-badge");
  if (type === "planet" && item.habitable) {
    hzBadge.className = "p-2.5 rounded-lg border border-emerald-500/40 bg-emerald-950/30 text-emerald-400 flex items-center gap-2 font-medium";
    hzBadge.innerHTML = `<i class="fa-solid fa-leaf text-emerald-400"></i> ${t("hzInsideText")}`;
    hzBadge.classList.remove("hidden");
  } else if (type === "planet") {
    hzBadge.className = "p-2.5 rounded-lg border border-slate-700/50 bg-slate-900/50 text-slate-400 flex items-center gap-2 font-medium";
    hzBadge.innerHTML = `<i class="fa-solid fa-ban text-slate-500"></i> ${t("hzOutsideText")}`;
    hzBadge.classList.remove("hidden");
  } else {
    hzBadge.classList.add("hidden");
  }

  updateTrackingUI();
}

function closeInfoDrawer() {
  selectedObject = null;
  const drawer = document.getElementById("planet-drawer");
  if (drawer) {
    drawer.classList.add("translate-x-full", "opacity-0", "pointer-events-none");
  }
  updateTrackingUI();
}

// --- Add Custom System Modal ---
function openAddSystemModal() {
  const modal = document.getElementById("add-system-modal");
  if (modal) modal.classList.remove("hidden");
  const container = document.getElementById("planet-rows-container");
  if (container && container.children.length === 0) {
    addPlanetInputRow();
    addPlanetInputRow();
  }
}

function closeAddSystemModal() {
  const modal = document.getElementById("add-system-modal");
  if (modal) modal.classList.add("hidden");
}

function addPlanetInputRow() {
  const container = document.getElementById("planet-rows-container");
  if (!container) return;
  const idx = container.children.length + 1;
  const row = document.createElement("div");
  row.className = "p-3 bg-slate-950/70 rounded-xl border border-slate-800 space-y-2 relative";
  row.innerHTML = `
    <div class="flex justify-between items-center">
      <span class="font-semibold text-slate-300">${t("planetRowLabel")} #${idx}</span>
      <button type="button" class="btn-remove-planet-row text-rose-400 hover:text-rose-300 text-xs">${t("deleteBtn")}</button>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
      <input type="text" class="inp-p-name bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white" placeholder="Name" value="Planet-${idx}" required>
      <input type="number" class="inp-p-dist bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white" placeholder="Dist (AU)" value="${(idx * 0.45).toFixed(2)}" step="0.01" min="0.05" required>
      <input type="number" class="inp-p-radius bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white" placeholder="Radius (R⊕)" value="1.0" step="0.1" min="0.2" required>
      <input type="color" class="inp-p-color h-7 w-full bg-transparent cursor-pointer rounded" value="${idx === 2 ? '#34d399' : '#38bdf8'}">
    </div>
  `;
  const removeBtn = row.querySelector(".btn-remove-planet-row");
  if (removeBtn) removeBtn.addEventListener("click", () => row.remove());
  container.appendChild(row);
}

function saveCustomSystem(e) {
  e.preventDefault();
  const sysName = document.getElementById("inp-sys-name").value.trim();
  const sysYear = document.getElementById("inp-sys-year").value.trim() || "2025";
  const starName = document.getElementById("inp-star-name").value.trim();
  const starColor = document.getElementById("inp-star-color").value;
  const sysId = "custom_" + Date.now();

  const rows = document.querySelectorAll("#planet-rows-container > div");
  const planets = [];
  rows.forEach((row, i) => {
    const pName = row.querySelector(".inp-p-name").value.trim();
    const au = parseFloat(row.querySelector(".inp-p-dist").value) || (i + 1) * 0.45;
    const earthR = parseFloat(row.querySelector(".inp-p-radius").value) || 1.0;
    const color = row.querySelector(".inp-p-color").value || "#38bdf8";
    const periodDays = Math.round(Math.pow(au, 1.5) * 365.25);

    planets.push({
      id: `${sysId}_p${i}`,
      name: pName,
      nameEn: pName,
      dist: 60 + i * 45,
      realDistAU: au,
      realRadiusEarth: earthR,
      size: Math.max(4, Math.min(12, 4 + earthR * 2)),
      periodDays: periodDays,
      period: `${periodDays} วัน`,
      speed: 0.015 / Math.pow(au, 1.5),
      color: color,
      mass: `${Math.pow(earthR, 2.2).toFixed(2)} M⊕`,
      radius: `${earthR.toFixed(2)} R⊕`,
      temp: `${Math.round(288 / Math.sqrt(au))} K`,
      desc: `ดาวเคราะห์ในระบบดาวที่สร้างขึ้นเอง (${pName}) โคจรที่ระยะ ${au} AU`,
      descEn: `Custom exoplanet (${pName}) orbiting at ${au} AU.`,
      habitable: au >= 0.7 && au <= 1.5,
      funFact: "ระบบดาวที่ผู้ใช้งานออกแบบและสร้างขึ้นมาเอง",
      funFactEn: "User-designed custom exoplanet system."
    });
  });

  const newSystem = {
    id: sysId,
    name: sysName,
    discoveryYear: sysYear,
    type: "Custom System",
    isCustom: true,
    hzMinAU: 0.7,
    hzMaxAU: 1.5,
    star: {
      name: starName,
      radius: 20,
      realRadiusSolar: 1.0,
      color: starColor,
      mass: "1.0 M☉",
      displayRadius: "1.00 R☉",
      temp: "5,500 K",
      desc: `ดาวฤกษ์ศูนย์กลางของระบบ ${sysName}`,
      descEn: `Host star of the custom system ${sysName}.`
    },
    planets: planets
  };

  calibrateSystemOrbits(newSystem);
  systemsData[sysId] = newSystem;

  const customOnly = {};
  Object.keys(systemsData).forEach(k => {
    if (systemsData[k].isCustom) customOnly[k] = systemsData[k];
  });
  localStorage.setItem("custom_stellar_systems", JSON.stringify(customOnly));

  closeAddSystemModal();
  if (typeof renderPrefixFilterChips === "function") renderPrefixFilterChips();
  selectSystem(sysId);
}

// --- Bind All UI Event Listeners ---
function setupEventListeners() {
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };

  on("btn-toggle-systems", "click", () => toggleSystemSidebar());
  on("btn-close-sidebar", "click", () => toggleSystemSidebar(false));
  on("btn-mode-2d", "click", () => setViewMode("2d"));
  on("btn-mode-3d", "click", () => setViewMode("3d"));
  on("btn-hz-toggle", "click", toggleHabitableZone);
  on("btn-scale-toggle", "click", toggleScale);
  on("btn-orbit-toggle", "click", toggleOrbits);
  on("btn-label-toggle", "click", toggleLabels);
  on("btn-reset-camera", "click", resetCamera);
  on("btn-settings-toggle", "click", () => toggleSettingsPanel());
  on("btn-close-settings", "click", () => toggleSettingsPanel(false));

  on("btn-lang-th", "click", () => setLanguage("th"));
  on("btn-lang-en", "click", () => setLanguage("en"));
  on("btn-bg-stars", "click", () => setStarfieldMode(true));
  on("btn-bg-black", "click", () => setStarfieldMode(false));
  on("btn-light-normal", "click", () => setRealisticLighting(false));
  on("btn-light-realistic", "click", () => setRealisticLighting(true));

  const searchInput = document.getElementById("system-search-input");
  const clearSearchBtn = document.getElementById("btn-clear-search");
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      systemSearchQuery = searchInput.value;
      if (clearSearchBtn) clearSearchBtn.classList.toggle("hidden", !systemSearchQuery);
      if (typeof renderSystemList === "function") renderSystemList();
    });
  }
  if (clearSearchBtn) {
    clearSearchBtn.addEventListener("click", () => {
      if (searchInput) searchInput.value = "";
      systemSearchQuery = "";
      clearSearchBtn.classList.add("hidden");
      if (typeof renderSystemList === "function") renderSystemList();
    });
  }

  on("btn-add-system", "click", openAddSystemModal);
  on("btn-close-modal", "click", closeAddSystemModal);
  on("modal-btn-cancel", "click", closeAddSystemModal);
  on("modal-btn-add-planet", "click", addPlanetInputRow);
  const customForm = document.getElementById("custom-system-form");
  if (customForm) customForm.addEventListener("submit", saveCustomSystem);

  on("btn-track-drawer", "click", toggleTrackSelected);
  on("btn-close-drawer", "click", closeInfoDrawer);
  on("btn-stop-tracking", "click", stopTracking);

  on("btn-close-planet-strip", "click", () => toggleUnifiedBottomDock(false));
  on("btn-close-speed-bar", "click", () => toggleUnifiedBottomDock(false));
  on("btn-open-planet-strip", "click", () => toggleUnifiedBottomDock(true));
  on("btn-open-speed-bar", "click", () => toggleUnifiedBottomDock(true));

  on("btn-play-pause", "click", togglePlayPause);
  const speedSlider = document.getElementById("speed-slider");
  if (speedSlider) {
    speedSlider.addEventListener("input", (e) => updateSpeed(e.target.value));
  }
  document.querySelectorAll(".speed-preset-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const sp = parseFloat(btn.getAttribute("data-speed"));
      if (!isNaN(sp)) setPresetSpeed(sp);
    });
  });
}

// --- Explicit Window Exports ---
window.toggleSystemSidebar = toggleSystemSidebar;
window.toggleSettingsPanel = toggleSettingsPanel;
window.togglePlanetStrip = togglePlanetStrip;
window.toggleSpeedBar = toggleSpeedBar;
window.toggleUnifiedBottomDock = toggleUnifiedBottomDock;
window.setPresetSpeed = setPresetSpeed;
window.setLanguage = setLanguage;
window.setStarfieldMode = setStarfieldMode;
window.setRealisticLighting = setRealisticLighting;
window.toggleGravityGrid = toggleGravityGrid;
window.setViewMode = setViewMode;
window.togglePlayPause = togglePlayPause;
window.updateSpeed = updateSpeed;
window.toggleScale = toggleScale;
window.toggleOrbits = toggleOrbits;
window.toggleLabels = toggleLabels;
window.toggleHabitableZone = toggleHabitableZone;
window.resetCamera = resetCamera;
window.closeInfoDrawer = closeInfoDrawer;
window.toggleTrackSelected = toggleTrackSelected;
window.stopTracking = stopTracking;
window.openAddSystemModal = openAddSystemModal;
window.closeAddSystemModal = closeAddSystemModal;
window.addPlanetInputRow = addPlanetInputRow;
window.saveCustomSystem = saveCustomSystem;
window.selectSystem = selectSystem;
window.deleteCustomSystem = deleteCustomSystem;
