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

function syncToolbarStates() {
  const hzText = document.getElementById("hz-status-text");
  const hzBtn = document.getElementById("btn-hz-toggle");
  if (hzText) hzText.textContent = showHabitableZone ? "ON" : "OFF";
  if (hzBtn) {
    hzBtn.className = showHabitableZone
      ? "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-lg bg-emerald-600/35 hover:bg-emerald-600/45 text-emerald-200 transition-all border border-emerald-400/70 flex items-center gap-1.5 shadow-[0_0_12px_rgba(16,185,129,0.28)]"
      : "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-lg bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-400 transition-all border border-emerald-600/50 flex items-center gap-1.5";
  }

  const scaleText = document.getElementById("scale-mode-text");
  const scaleBtn = document.getElementById("btn-scale-toggle");
  if (scaleText) scaleText.textContent = isRealisticScale ? t("scaleRealistic") : t("scaleSchematic");
  if (scaleBtn) {
    scaleBtn.className = isRealisticScale
      ? "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-lg bg-amber-600/30 hover:bg-amber-600/40 text-amber-300 transition-all border border-amber-500/50 flex items-center gap-1.5"
      : "px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700 flex items-center gap-1.5";
  }

  const orbitBtn = document.getElementById("btn-orbit-toggle");
  if (orbitBtn) {
    orbitBtn.className = showOrbits
      ? "p-1.5 md:p-2 text-xs rounded-lg bg-blue-600/25 text-blue-300 hover:bg-blue-600/35 transition-all border border-blue-400/60"
      : "p-1.5 md:p-2 text-xs rounded-lg bg-slate-800 text-slate-400 hover:bg-slate-700 transition-all border border-slate-700";
  }

  const rulerBtn = document.getElementById("btn-orbit-ruler-toggle");
  if (rulerBtn) {
    rulerBtn.className = showOrbitRuler
      ? "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-amber-600/35 text-amber-200 hover:bg-amber-600/45 transition-all border border-amber-400/70 shadow-[0_0_12px_rgba(251,191,36,0.28)] flex items-center gap-1.5 relative z-[62] pointer-events-auto cursor-pointer"
      : "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700 flex items-center gap-1.5 relative z-[62] pointer-events-auto cursor-pointer";
  }

  const labelBtn = document.getElementById("btn-label-toggle");
  if (labelBtn) {
    labelBtn.className = showLabels
      ? "p-1.5 md:p-2 text-xs rounded-lg bg-blue-600/25 text-blue-300 hover:bg-blue-600/35 transition-all border border-blue-400/60"
      : "p-1.5 md:p-2 text-xs rounded-lg bg-slate-800 text-slate-400 hover:bg-slate-700 transition-all border border-slate-700";
  }

  const iconPlay = document.getElementById("icon-play-pause");
  if (iconPlay) iconPlay.className = isPlaying ? "fa-solid fa-pause text-xs" : "fa-solid fa-play text-xs";

  const speedLabel = document.getElementById("speed-label");
  if (speedLabel) speedLabel.textContent = `${timeSpeed.toFixed(1)}x`;

  const miniSpeedLabel = document.getElementById("mini-speed-label");
  if (miniSpeedLabel) miniSpeedLabel.textContent = `${timeSpeed.toFixed(1)}x`;

  const slider = document.getElementById("speed-slider");
  if (slider && Number(slider.value) !== timeSpeed) slider.value = timeSpeed;

  syncSpeedPresetButtons();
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
  if (gridBtnLabel) gridBtnLabel.textContent = currentLang === "en" ? "Spacetime Grid" : "ตารางแรงโน้มถ่วง";

  const rulerBtnLabel = document.getElementById("orbit-ruler-btn-label");
  if (rulerBtnLabel) rulerBtnLabel.textContent = currentLang === "en" ? "Orbit Ruler" : "ไม้บรรทัดวงโคจร";

  const searchInput = document.getElementById("system-search-input");
  if (searchInput) searchInput.placeholder = currentLang === "en" ? "Search system..." : "ค้นหาชื่อระบบ...";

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
  syncToolbarStates();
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

// --- NASA-Informed Planetary Moons & Exomoons Generator ---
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
  { match: /hr\s*8799/i, probability: 76, count: 3, knownEarthRadii: null },
  { match: /beta\s*pic/i, probability: 74, count: 2, knownEarthRadii: null },
  { match: /55\s*cnc\s*d/i, probability: 72, count: 3, knownEarthRadii: null },
  { match: /epsilon\s*eri/i, probability: 74, count: 3, knownEarthRadii: null }
];

function getMoonDisplayRadius(planetRadius, planetEarthR, moon) {
  if (moon.hasKnownRadius && moon.realRadiusEarth > 0 && planetEarthR > 0) {
    if (isRealisticScale) return planetRadius * (moon.realRadiusEarth / planetEarthR);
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
    if (sys.id === "sol") { p._moonProbability = 0; p._moons = []; return; }

    const au = p._resolvedAU || resolvePlanetAU(sys, p);
    const earthM = p._parsedEarthM || parsePlanetEarthMass(p) || Math.pow(earthR, 2.1);
    const isCoolStar = isRedOrCoolDwarfStar(sys);

    let prob = 0, targetCount = 0, customLabels = null, knownEarthRadii = null;
    for (const cand of CONFIRMED_EXOMOON_CANDIDATES) {
      if (cand.match.test(fullName)) {
        prob = cand.probability; targetCount = cand.count;
        customLabels = cand.labels || null; knownEarthRadii = cand.knownEarthRadii || null;
        break;
      }
    }
    if (prob === 0) {
      const minStableAU = isCoolStar ? 0.14 : 0.35;
      if (au >= minStableAU) {
        if (earthR >= 6.0 || earthM >= 55) { prob = au >= 0.8 ? 88 : 68; targetCount = au >= 1.5 ? 4 : (au >= 0.8 ? 3 : 2); }
        else if (earthR >= 2.2 || earthM >= 8) { prob = au >= 0.6 ? 72 : 62; targetCount = au >= 1.2 ? 2 : 1; }
        else if (earthR >= 1.15 && au >= 0.55) { prob = 64; targetCount = 1; }
      }
    }
    if (prob < 60 || targetCount <= 0) { p._moonProbability = prob; p._moons = []; return; }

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
        id: `${p.id}_moon_${i}`, name: labelName, hasKnownRadius: Boolean(knownR),
        realRadiusEarth: knownR || (earthR * unmeasuredRatio), unmeasuredRatio, schemRatio,
        sizeMult: schemRatio, distMult, realKm: Math.round(distMult * earthR * 6371 * 5),
        speedMult, color: moonPalette[(i + Math.floor(s2 * 5)) % moonPalette.length],
        inc: (s1 - 0.5) * 0.18, angle: s1 * Math.PI * 2
      });
    }
    p._moons = moons;
  });
}

// --- Real Astronomical Belts & Oort Cloud Generator ---
const CONFIRMED_DEBRIS_BELT_SYSTEMS = [
  { match: /^epsilon\s*eri/i, probability: 96, belts: [{ id: "eps_eri_inner", name: "Inner Asteroid Belt", minAU: 2.5, maxAU: 3.5, count: 220, color: "#9ca3af", speed: 0.045 }, { id: "eps_eri_kuiper", name: "Outer Kuiper-Analog Belt", minAU: 35.0, maxAU: 65.0, count: 300, color: "#7dd3fc", speed: 0.008, isKuiper: true }], oortCloud: { minAU: 1800, maxAU: 32000, count: 140 } },
  { match: /^tau\s*ceti/i, probability: 95, belts: [{ id: "tau_ceti_debris", name: "Massive Debris Disk", minAU: 10.0, maxAU: 45.0, count: 280, color: "#a8a29e", speed: 0.012 }], oortCloud: { minAU: 1800, maxAU: 35000, count: 130 } },
  { match: /^fomalhaut/i, probability: 98, belts: [{ id: "fomalhaut_ring", name: "Fomalhaut Debris Ring", minAU: 133.0, maxAU: 158.0, count: 320, color: "#cbd5e1", speed: 0.005 }], oortCloud: { minAU: 3000, maxAU: 45000, count: 140 } },
  { match: /^beta\s*pic/i, probability: 98, belts: [{ id: "betapic_belt", name: "Planetesimal Debris Belt", minAU: 20.0, maxAU: 85.0, count: 320, color: "#cbd5e1", speed: 0.01 }], oortCloud: null },
  { match: /^hr\s*8799/i, probability: 96, belts: [{ id: "hr8799_warm", name: "Warm Inner Asteroid Belt", minAU: 6.0, maxAU: 12.0, count: 220, color: "#a8a29e", speed: 0.03 }, { id: "hr8799_cold", name: "Cold Outer Debris Belt", minAU: 95.0, maxAU: 220.0, count: 300, color: "#93c5fd", speed: 0.005, isKuiper: true }], oortCloud: null },
  { match: /^hd\s*69830/i, probability: 92, belts: [{ id: "hd69830_belt", name: "Warm Silicate Asteroid Belt", minAU: 0.9, maxAU: 1.3, count: 220, color: "#d6d3d1", speed: 0.08 }], oortCloud: null },
  { match: /^hd\s*107146/i, probability: 95, belts: [{ id: "hd107146_belt", name: "Broad Debris Ring", minAU: 30.0, maxAU: 150.0, count: 300, color: "#94a3b8", speed: 0.006 }], oortCloud: null },
  { match: /^55\s*cnc/i, probability: 68, belts: [{ id: "55cnc_gap_belt", name: "Outer Kuiper-Analog Belt", minAU: 12.0, maxAU: 32.0, count: 240, color: "#94a3b8", speed: 0.014, isKuiper: true }], oortCloud: { minAU: 2000, maxAU: 40000, count: 120 } },
  { match: /^hd\s*40307/i, probability: 65, belts: [{ id: "hd40307_outer", name: "Outer Planetesimal Belt", minAU: 1.5, maxAU: 3.2, count: 200, color: "#9ca3af", speed: 0.05 }], oortCloud: null }
];

function buildRealisticBeltsAndOort(sys) {
  if (!sys) return { belts: [], oortCloud: null };
  const sysName = String(sys.name || "").trim();

  if (sys.id === "sol") {
    return {
      probability: 100,
      belts: [
        { id: "sol_main_belt", name: "Main Asteroid Belt", minAU: 2.10, maxAU: 3.35, count: 280, color: "#a8a29e", speed: 0.055, isKuiper: false },
        { id: "sol_kuiper_belt", name: "Kuiper Belt", minAU: 30.2, maxAU: 49.5, count: 340, color: "#93c5fd", speed: 0.008, isKuiper: true }
      ],
      oortCloud: { minAU: 2000, maxAU: 50000, count: 220 }
    };
  }

  for (const entry of CONFIRMED_DEBRIS_BELT_SYSTEMS) {
    if (entry.match.test(sysName)) {
      if (entry.probability < 60) return { belts: [], oortCloud: null };
      return { probability: entry.probability, belts: entry.belts.map(b => ({ ...b })), oortCloud: entry.oortCloud ? { ...entry.oortCloud } : null };
    }
  }

  const planets = Array.isArray(sys.planets) ? [...sys.planets] : [];
  if (planets.length >= 2 && !isRedOrCoolDwarfStar(sys)) {
    planets.sort((a, b) => (a._resolvedAU || 0) - (b._resolvedAU || 0));
    for (let i = 0; i < planets.length - 1; i++) {
      const inner = planets[i], outer = planets[i + 1];
      const innerAU = inner._resolvedAU || 0, outerAU = outer._resolvedAU || 0;
      const innerR = inner._parsedEarthR || parsePlanetEarthRadius(inner);
      const outerR = outer._parsedEarthR || parsePlanetEarthRadius(outer);
      if (innerAU >= 0.25 && innerR <= 2.2 && outerR >= 5.0 && outerAU / innerAU >= 2.2) {
        return {
          probability: 68,
          belts: [{ id: `${sys.id}_snowline_belt`, name: "Snow-Line Asteroid Belt", minAU: innerAU + (outerAU - innerAU) * 0.30, maxAU: innerAU + (outerAU - innerAU) * 0.66, count: 220, color: "#9ca3af", speed: 0.035, isKuiper: false }],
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
  if (targetAU <= firstAU) return starR + 6 + (targetAU / firstAU) * Math.max(4, firstDist - (starR + 6));

  for (let i = 0; i < sorted.length - 1; i++) {
    const p1 = sorted[i], p2 = sorted[i + 1];
    if (targetAU >= p1._resolvedAU && targetAU <= p2._resolvedAU) {
      const t = (targetAU - p1._resolvedAU) / Math.max(0.00001, p2._resolvedAU - p1._resolvedAU);
      return p1._safeSchematicDist + t * (p2._safeSchematicDist - p1._safeSchematicDist);
    }
  }

  const last = sorted[sorted.length - 1];
  const prevDist = sorted.length >= 2 ? sorted[sorted.length - 2]._safeSchematicDist : starR;
  return last._safeSchematicDist + Math.log2(targetAU / Math.max(0.001, last._resolvedAU)) * Math.max(25, last._safeSchematicDist - prevDist);
}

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
      const s5 = hashPlanetSeed(`${sys.id}_${b.id}_${i}_v`);
      const s6 = hashPlanetSeed(`${sys.id}_${b.id}_${i}_c`);
      const angle = ((i + s1) / b.count) * Math.PI * 2;
      const rGauss = (s2 + s5) * 0.5;
      const au = b.minAU + rGauss * (b.maxAU - b.minAU);
      const sizeDist = Math.pow(s3, 2.8);
      const size = 0.45 + sizeDist * (b.isKuiper ? 2.6 : 2.3);
      const numVerts = 5 + Math.floor(s6 * 3);
      const verts = [];
      for (let v = 0; v < numVerts; v++) {
        const va = (v / numVerts) * Math.PI * 2;
        const vr = 0.62 + 0.52 * hashPlanetSeed(`${sys.id}_${b.id}_${i}_v_${v}`);
        verts.push({ cos: Math.cos(va) * vr, sin: Math.sin(va) * vr });
      }
      const tintHex = b.isKuiper
        ? (s6 < 0.35 ? "#a5c8e0" : (s6 < 0.7 ? "#8ea8bd" : "#cbd5e1"))
        : (s6 < 0.30 ? "#78716c" : (s6 < 0.62 ? "#9a8f82" : (s6 < 0.85 ? "#6b6560" : "#b4a595")));
      particles.push({
        angle, au, size, alpha: 0.48 + Math.min(0.45, sizeDist * 0.48),
        inclinationY: (s4 - 0.5) * (b.isKuiper ? 0.14 : 0.085), speedMult: 0.80 + (1 - rGauss) * 0.35,
        rotAngle: s5 * Math.PI * 2, rotSpeed: (s6 - 0.5) * 1.4,
        scaleX: 0.75 + s1 * 0.55, scaleY: 0.65 + s4 * 0.50, scaleZ: 0.70 + s5 * 0.55,
        color: tintHex, verts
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
      const theta = ((i + u) / oc.count) * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      particles.push({
        theta, phi, au: oc.minAU + Math.pow(rSeed, 0.65) * (oc.maxAU - oc.minAU),
        nx: Math.sin(phi) * Math.cos(theta), ny: Math.cos(phi), nz: Math.sin(phi) * Math.sin(theta),
        size: 0.6 + Math.pow(sSeed, 2.2) * 1.2, alpha: 0.18 + sSeed * 0.25
      });
    }
    sys._oortCloud = { ...oc, particles };
  }
}

function normalizeSciFiPlanetColor(hex) {
  if (!hex) return "#2563eb";
  const pastelMap = {
    "#34d399": "#0d7a5f", "#6ee7b7": "#15803d", "#38bdf8": "#0369a1", "#7dd3fc": "#1d4ed8",
    "#fde68a": "#b45309", "#fcd34d": "#c2410c", "#fca5a5": "#991b1b", "#f87171": "#b91c1c",
    "#c4b5fd": "#4c1d95", "#d8b4fe": "#581c87", "#f9a8d4": "#831843"
  };
  const key = hex.trim().toLowerCase();
  if (pastelMap[key]) return pastelMap[key];
  if (typeof THREE !== "undefined" && /^#[0-9a-f]{6}$/i.test(key)) {
    const c = new THREE.Color(key), hsl = {};
    c.getHSL(hsl);
    if (hsl.l > 0.62) { c.setHSL(hsl.h, Math.min(0.85, hsl.s * 1.15), 0.42); return `#${c.getHexString()}`; }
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
  if (!sys.star.displayRadius) sys.star.displayRadius = `${sys.star._parsedSolarR.toFixed(2)} R☉`;

  const isCoolStar = isRedOrCoolDwarfStar(sys);

  sys.planets.forEach(p => {
    p._parsedEarthR = parsePlanetEarthRadius(p);
    p._parsedEarthM = parsePlanetEarthMass(p);
    if (p.color) p.color = normalizeSciFiPlanetColor(p.color);
    if (p.realRadiusEarth === undefined || isNaN(parseFloat(p.realRadiusEarth))) p.realRadiusEarth = p._parsedEarthR;
    if (!p.radius || p.radius === "-") p.radius = `${p._parsedEarthR.toFixed(2)} R⊕`;

    const orbElem = resolvePlanetOrbitalElements(p);
    p._realEccentricity = orbElem.e; p._eccentricity = orbElem.e;
    p._omegaRad = orbElem.omegaRad; p._incRad = orbElem.incRad;

    if (!p._schematicAdjusted) {
      const rEarth = p._parsedEarthR;
      const baseScale = isCoolStar ? 2.4 : 3.6;
      const multScale = isCoolStar ? 1.1 : 1.8;
      p._computedSchematicSize = Math.max(2.4, Math.min(isCoolStar ? 5.2 : 10.5, baseScale + Math.pow(rEarth, 0.45) * multScale));
      p._schematicAdjusted = true;
    }

    p._resolvedAU = resolvePlanetAU(sys, p);
    if (!p.realDistAU || parseFloat(p.realDistAU) <= 0) p.realDistAU = parseFloat(p._resolvedAU.toFixed(4));
    if (sys.hzMinAU && sys.hzMaxAU && p._resolvedAU > 0) {
      if (p._resolvedAU >= parseFloat(sys.hzMinAU) && p._resolvedAU <= parseFloat(sys.hzMaxAU)) p.habitable = true;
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
    if (idx > 0 && periCurr <= sorted[idx - 1]._resolvedAU * (1 + (sorted[idx - 1]._realEccentricity || 0)) * 1.03) overlapsInReal = true;
    if (idx < sorted.length - 1 && apoCurr >= sorted[idx + 1]._resolvedAU * (1 - (sorted[idx + 1]._realEccentricity || 0)) * 0.97) overlapsInReal = true;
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
    if (sorted.length === 1) candidateSemiMajor = Math.max(Number(p.dist) || 95, minSafeSchematicDist + 20);
    else if (maxAU > minAU * 1.01) {
      const t = (Math.log10(p._resolvedAU) - Math.log10(minAU)) / (Math.log10(maxAU) - Math.log10(minAU));
      candidateSemiMajor = minSafeSchematicDist + t * (maxTargetSchematicDist - minSafeSchematicDist);
    } else candidateSemiMajor = minSafeSchematicDist + idx * 36;

    const maxMoonMult = (Array.isArray(p._moons) && p._moons.length > 0) ? Math.max(...p._moons.map(m => m.distMult + m.sizeMult)) : 1.05;
    const ringMultiplier = Math.max(p.hasRing ? 2.25 : 1.05, maxMoonMult);

    let safeSize = Math.min(origSize, isCoolStar ? 5.2 : 10.5);
    const maxAllowedSize = (candidateSemiMajor * (1 - schemEcc) - schematicStarR - 10) / ringMultiplier;
    if (maxAllowedSize < safeSize) safeSize = Math.max(2.4, maxAllowedSize);

    const minSemiMajorFromStar = (schematicStarR + safeSize * ringMultiplier + 12) / Math.max(0.15, 1 - schemEcc);
    if (candidateSemiMajor < minSemiMajorFromStar) candidateSemiMajor = minSemiMajorFromStar;

    if (!p._overlapsInReal) {
      const minSemiMajorFromPrev = (prevApoapsisEdge + safeSize * ringMultiplier + 14) / Math.max(0.2, 1 - schemEcc);
      if (candidateSemiMajor < minSemiMajorFromPrev) candidateSemiMajor = minSemiMajorFromPrev;
    }

    p._safeSchematicDist = candidateSemiMajor;
    p._safeSchematicSize = safeSize;
    prevApoapsisEdge = Math.max(prevApoapsisEdge, candidateSemiMajor * (1 + schemEcc) + safeSize * ringMultiplier);
  });

  if (sys.hzMinAU !== undefined && sys.hzMaxAU !== undefined && sorted.length > 0) {
    const hzMinAU = parseFloat(sys.hzMinAU), hzMaxAU = parseFloat(sys.hzMaxAU);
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
    if (!sys || !sys.star || !Array.isArray(sys.planets)) return;
    calibrateSystemOrbits(sys);
    sys._featured = getFeaturedMeta(sys);
    filteredSystemsData[id] = sys;
  } catch (err) { console.warn("Skipped invalid system:", id, err); }
});
if (!filteredSystemsData["sol"]) { calibrateSystemOrbits(fallbackSolSystem); filteredSystemsData["sol"] = fallbackSolSystem; }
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
let showOrbitRuler = false;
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
let panX = 0, panY = 0, zoom2D = 1;
let isDragging2D = false, dragStartX = 0, dragStartY = 0, dragMovedDist = 0;
let stars2D = [];
let galaxies2D = [];
const starTextureCache2D = new Map();
const planetTextureCache2D = new Map();

// 2D Touch Gestures State
let isTouchPanning2D = false, isTouchPinching2D = false;
let touchStartX = 0, touchStartY = 0, touchMovedDist = 0;
let lastPinchDist = 0, lastPinchCenterX = 0, lastPinchCenterY = 0;

// 3D State
let scene3D, camera3D, renderer3D, controls3D;
let ambientLight3D = null, dirLight3D = null, starLight3D = null, starGlowMesh3D = null;
let starCoronaMesh3D = null, starLoopsGroup3D = null, starCmeGroup3D = null;
let starGroup3D = null, galaxyGroup3D = null, rulerGroup3D = null;
let starMesh3D, starSurfaceUniforms3D = null, planetMeshes3D = [], orbitLines3D = [], hzMesh3D = null;
let gravityGrid3D = null, beltPoints3D = [], oortPoints3D = null;
let asteroidRockTex3D = null, asteroidIceTex3D = null;
let starLabel3D = null, planetLabels3D = [], rulerLabels3D = [];
let raycaster3D, mouse3D;
let lastTrackedPos3D = new THREE.Vector3();
const planetTextureCache3D = new Map();
const ringTextureCache3D = new Map();
let earthCloudTexture3D = null;

// --- Solar Activity Bundles & Transient Events State ---
let solarBundleSlots = [];
let solarFlareUniforms = [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0));
let solarSpotUniforms = [0, 1, 2, 3, 4].map(() => new THREE.Vector4(0, 0, 1, 0));
let solarEvents = [];
let solarNextEventTimer = 2.2;
let solarMagneticPoles = [];

function initSolarMagneticPoles() {
  solarMagneticPoles = [];
  [[0.22, 0.14, 0.96], [-0.6, -0.3, 0.74], [-0.15, -0.4, -0.9]].forEach((c, i) => {
    const m = new THREE.Vector3(...c).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(m).normalize();
    [1, -1].forEach(s => {
      const q = m.clone().addScaledVector(side, s * (0.17 + i * 0.02)).normalize().multiplyScalar(0.87);
      solarMagneticPoles.push(new THREE.Vector4(q.x, q.y, q.z, s));
    });
  });
}
initSolarMagneticPoles();

function randomUnitVec3() { return new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); }
function randomVisibleDir(zMin, zMax) {
  const a = Math.random() * Math.PI * 2, z = zMin + Math.random() * (zMax - zMin), s = Math.sqrt(Math.max(0, 1 - z * z));
  const dir = new THREE.Vector3(Math.cos(a) * s, Math.sin(a) * s, z);
  if (starMesh3D) dir.applyQuaternion(starMesh3D.quaternion.clone().invert());
  return dir.normalize();
}

function createSolarBundleGeometry(starRadius, anchor, span, heightRatio, strandCount) {
  const b = anchor.clone().addScaledVector(randomUnitVec3(), span).normalize(), side = randomUnitVec3();
  const pos = [], attrA = [], segments = 28;
  for (let s = 0; s < strandCount; s++) {
    const a1 = anchor.clone().addScaledVector(randomUnitVec3(), Math.random() * 0.07).normalize();
    const b1 = b.clone().addScaledVector(randomUnitVec3(), Math.random() * 0.07).normalize();
    const jitter = side.clone().multiplyScalar((Math.random() - 0.5) * 0.14);
    const hRatio = heightRatio * (0.55 + Math.random() * 0.6), phase = Math.random() * Math.PI * 2;
    let prev = null;
    for (let i = 0; i <= segments; i++) {
      const k = i / segments, arch = Math.sin(k * Math.PI);
      const q = a1.clone().lerp(b1, k).addScaledVector(jitter, arch).normalize().multiplyScalar(starRadius * (1.005 + hRatio * arch));
      if (prev) { pos.push(prev.x, prev.y, prev.z, q.x, q.y, q.z); attrA.push((i - 1) / segments, phase, k, phase); }
      prev = q;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("a", new THREE.Float32BufferAttribute(attrA, 2));
  return geo;
}

function createSolarBundleMaterial(starColorHex) {
  const col = new THREE.Color(starColorHex || "#ffbe55");
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, o: { value: 0 }, uCol: { value: col } },
    vertexShader: `attribute vec2 a; varying vec2 v; void main() { v = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `precision highp float; uniform float t, o; uniform vec3 uCol; varying vec2 v; void main() { float k = 0.5 + 0.5 * sin(v.x * 11.0 - t * 3.5 + v.y); vec3 c = mix(uCol, vec3(1.0, 0.94, 0.74), k * k * 0.65); float alpha = o * (0.16 + 0.42 * k * k) * (0.65 + 0.35 * sin(v.x * 3.14159)); gl_FragColor = vec4(c, alpha); }`
  });
}

function renewSolarBundleSlot(slot, starRadius, starColorHex, ageRatio) {
  if (slot.mesh && starLoopsGroup3D) { starLoopsGroup3D.remove(slot.mesh); slot.mesh.geometry.dispose(); slot.mesh.material.dispose(); }
  slot.life = 7 + Math.random() * 9; slot.age = ageRatio * slot.life;
  const geo = createSolarBundleGeometry(starRadius, randomUnitVec3(), 0.2 + Math.random() * 0.45, 0.03 + Math.random() * Math.random() * 0.2, 18 + (Math.random() * 26 | 0));
  slot.mesh = new THREE.LineSegments(geo, createSolarBundleMaterial(starColorHex));
  slot.mesh.renderOrder = 3;
  if (starLoopsGroup3D) starLoopsGroup3D.add(slot.mesh);
}

function initSolarBundlePool(starRadius, starColorHex) {
  solarBundleSlots = []; solarEvents = [];
  solarFlareUniforms.forEach(v => v.set(0, 0, 1, 0));
  solarSpotUniforms.forEach(v => v.set(0, 0, 1, 0));
  for (let i = 0; i < 24; i++) { const slot = {}; renewSolarBundleSlot(slot, starRadius, starColorHex, 0.1 + Math.random() * 0.7); solarBundleSlots.push(slot); }
  spawnSolarEvent("prom", starRadius, starColorHex);
}

function spawnSolarEvent(type, starRadius, starColorHex) {
  if (!starLoopsGroup3D || !starCmeGroup3D) return;
  if (solarEvents.filter(e => e.type === type).length >= (type === "spot" ? 5 : 4)) return;
  const e = { type, age: 0 };
  if (type === "flare" || type === "spot") {
    const arr = type === "flare" ? solarFlareUniforms : solarSpotUniforms;
    const v = arr.find(item => item.w === 0);
    if (!v) return;
    const d = randomVisibleDir(0.45, 0.95);
    v.set(d.x, d.y, d.z, 0.0001);
    e.v = v; e.life = type === "flare" ? 6 : 30; e.size = 0.07 + Math.random() * 0.08;
  } else if (type === "prom") {
    e.life = 12;
    const geo = createSolarBundleGeometry(starRadius, randomVisibleDir(-0.1, 0.3), 0.5 + Math.random() * 0.3, 0.18 + Math.random() * 0.22, 70);
    e.mat = createSolarBundleMaterial(starColorHex);
    e.obj = new THREE.LineSegments(geo, e.mat); e.obj.renderOrder = 3;
    starLoopsGroup3D.add(e.obj);
  } else if (type === "cme") {
    const d = randomVisibleDir(-0.15, 0.2), count = 1400, pos = new Float32Array(count * 3);
    e.vel = []; e.life = 9;
    for (let i = 0; i < count; i++) {
      const v = d.clone().addScaledVector(randomUnitVec3(), 0.45 * Math.random()).normalize();
      pos.set([v.x * starRadius, v.y * starRadius, v.z * starRadius], i * 3);
      e.vel.push(v.multiplyScalar(starRadius * (0.08 + Math.pow(Math.random(), 3) * 0.22)));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const col = new THREE.Color(starColorHex || "#ffbe55").lerp(new THREE.Color(0xfff1cc), 0.35);
    e.mat = new THREE.PointsMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: col, size: Math.max(0.028, starRadius * 0.028), opacity: 0 });
    e.obj = new THREE.Points(geo, e.mat);
    starCmeGroup3D.add(e.obj);
    const f = solarFlareUniforms.find(item => item.w === 0);
    if (f) { f.set(d.x, d.y, d.z, 0.0001); solarEvents.push({ type: "flare", v: f, age: 0, life: 5 }); }
  }
  solarEvents.push(e);
}

function stepSolarActivity(dt, starRadius, starColorHex) {
  for (let i = 0; i < solarBundleSlots.length; i++) {
    const slot = solarBundleSlots[i]; slot.age += dt; const k = slot.age / slot.life;
    if (k >= 1) renewSolarBundleSlot(slot, starRadius, starColorHex, 0);
    else if (slot.mesh?.material?.uniforms) slot.mesh.material.uniforms.o.value = Math.max(0, Math.min(1, k * 4, (1 - k) * 3));
  }
  solarEvents = solarEvents.filter(e => {
    e.age += dt; const k = e.age / e.life, fade = Math.max(0, Math.min(1, k * 5, (1 - k) * 2.5));
    if (e.type === "flare") e.v.w = k < 1 ? Math.max(0.0001, Math.min(1, k * 8) * (1 - k) * (1 - k) * 1.4) : 0;
    else if (e.type === "spot") e.v.w = k < 1 ? Math.max(0.0001, e.size * fade) : 0;
    else if (e.type === "prom" && e.mat) e.mat.uniforms.o.value = fade;
    else if (e.type === "cme" && e.obj) {
      const p = e.obj.geometry.attributes.position;
      for (let i = 0; i < e.vel.length; i++) { const v = e.vel[i]; p.setXYZ(i, p.getX(i) + v.x * dt, p.getY(i) + v.y * dt, p.getZ(i) + v.z * dt); }
      p.needsUpdate = true; e.mat.opacity = fade;
    }
    if (k < 1) return true;
    if (e.obj && starLoopsGroup3D) { starLoopsGroup3D.remove(e.obj); if (starCmeGroup3D) starCmeGroup3D.remove(e.obj); e.obj.geometry.dispose(); e.mat.dispose(); }
    return false;
  });
  solarNextEventTimer -= dt;
  if (solarNextEventTimer < 0) {
    solarNextEventTimer = 2 + Math.random() * 4;
    const pool = ["flare", "flare", "prom", "prom", "cme", "spot"];
    spawnSolarEvent(pool[Math.random() * pool.length | 0], starRadius, starColorHex);
  }
}

// --- Crisp Concentric Multi-Band Planetary Ring Texture Generator (3D) ---
function get3DPlanetaryRingTexture(p) {
  const biome = analyzePlanetComposition(p).biome;
  const key = `ring_${biome}_${p.id || p.name || "default"}`;
  if (ringTextureCache3D.has(key)) return ringTextureCache3D.get(key);

  const width = 512, height = 16;
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(width, height);
  const data = img.data;
  const isUranusLike = biome === "uranus" || biome === "ice_giant";
  const baseCol = isUranusLike ? new THREE.Color(0x9be3ec) : new THREE.Color(p.color || 0xe6c280).lerp(new THREE.Color(0xf6e6c4), 0.65);
  const seed = hashPlanetSeed(key);

  for (let x = 0; x < width; x++) {
    const u = x / (width - 1);
    let density = 0, tint = 1.0;
    if (isUranusLike) {
      density = Math.max(
        Math.exp(-Math.pow((u - 0.18) / 0.016, 2)) * 0.65,
        Math.exp(-Math.pow((u - 0.34) / 0.014, 2)) * 0.72,
        Math.exp(-Math.pow((u - 0.56) / 0.018, 2)) * 0.78,
        Math.exp(-Math.pow((u - 0.86) / 0.028, 2)) * 0.95
      );
      tint = 0.85 + 0.25 * Math.sin(u * 140);
    } else if (u >= 0.05 && u <= 0.98) {
      if (u < 0.22) { density = 0.22 + (0.5 + 0.5 * Math.sin(u * 190 + seed * 10)) * 0.24; tint = 0.78; }
      else if (u < 0.245) density = 0.03;
      else if (u < 0.60) { const fine = 0.5 + 0.5 * Math.sin(u * 260 + seed * 7); density = 0.68 + fine * 0.24 + (0.5 + 0.5 * Math.cos(u * 85)) * 0.08; tint = 0.92 + fine * 0.16; }
      else if (u < 0.655) density = 0.02;
      else if (u < 0.89) { const fine = 0.5 + 0.5 * Math.sin(u * 220 - seed * 5); density = 0.56 + fine * 0.22; tint = 0.88 + fine * 0.12; }
      else if (u < 0.915) density = 0.02;
      else { density = Math.exp(-Math.pow((u - 0.945) / 0.015, 2)) * 0.85; tint = 1.05; }
    }
    const r = Math.min(255, Math.max(0, Math.round(baseCol.r * 255 * tint)));
    const g = Math.min(255, Math.max(0, Math.round(baseCol.g * 255 * tint)));
    const b = Math.min(255, Math.max(0, Math.round(baseCol.b * 255 * tint)));
    const a = Math.min(255, Math.max(0, Math.round(density * 238)));
    for (let y = 0; y < height; y++) { const idx = (y * width + x) * 4; data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = a; }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping; tex.needsUpdate = true;
  ringTextureCache3D.set(key, tex);
  return tex;
}

// --- Procedural Asteroid Surface Texture ---
function get3DAsteroidTexture(isIce) {
  if (isIce && asteroidIceTex3D) return asteroidIceTex3D;
  if (!isIce && asteroidRockTex3D) return asteroidRockTex3D;
  const size = 128, canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = isIce ? "#a8c0d4" : "#807972";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 650; i++) {
    const x = hashPlanetSeed(`ast_x_${isIce}_${i}`) * size, y = hashPlanetSeed(`ast_y_${isIce}_${i}`) * size;
    const r = 0.8 + hashPlanetSeed(`ast_r_${isIce}_${i}`) * 2.8, shade = hashPlanetSeed(`ast_s_${isIce}_${i}`);
    ctx.fillStyle = isIce ? (shade > 0.5 ? "rgba(225,242,255,0.25)" : "rgba(65,88,110,0.28)") : (shade > 0.5 ? "rgba(185,172,155,0.22)" : "rgba(42,38,35,0.30)");
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.needsUpdate = true;
  if (isIce) asteroidIceTex3D = tex; else asteroidRockTex3D = tex;
  return tex;
}

// --- Physics & Chemical Composition Planet Classifier ---
function hashPlanetSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || "planet");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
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
  const densityGcm3 = (earthM && earthR > 0) ? (earthM / Math.pow(earthR, 3)) * 5.51 : null;

  if (/gas\s*giant|jovian|jupiter-like|ดาวแก๊สยักษ์|ดาวพฤหัสร้อน/.test(textAll) || earthR >= 6.0 || (earthM && earthM >= 55 && earthR >= 4.2)) return { biome: "gas_giant", tempK, densityGcm3: densityGcm3 || 1.1, waterRatio: 0 };
  if (/neptune-like|mini-neptune|sub-neptune|ice\s*giant|ดาวเนปจูน/.test(textAll) || earthR >= 1.75 || (densityGcm3 !== null && densityGcm3 < 2.8 && earthR >= 1.55)) return { biome: "ice_giant", tempK, densityGcm3: densityGcm3 || 1.9, waterRatio: 0.3 };
  if (tempK >= 850) return { biome: "lava", tempK, densityGcm3: densityGcm3 || 5.2, waterRatio: 0 };
  if (tempK <= 190) return { biome: "ice_world", tempK, densityGcm3: densityGcm3 || 3.4, waterRatio: 0.8 };
  if (p.habitable) {
    if (/ocean\s*world|water\s*world|hycean|ดาวมหาสมุทร/.test(textAll) || (densityGcm3 !== null && densityGcm3 >= 2.8 && densityGcm3 < 4.3)) return { biome: "ocean_world", tempK, densityGcm3: densityGcm3 || 3.7, waterRatio: 0.92 };
    if (tempK >= 315 || (densityGcm3 !== null && densityGcm3 > 6.2)) return { biome: "arid_terran", tempK, densityGcm3: densityGcm3 || 6.4, waterRatio: 0.14 };
    if (tempK >= 200 && tempK < 245) return { biome: "tundra_world", tempK, densityGcm3: densityGcm3 || 4.8, waterRatio: 0.45 };
    return { biome: "temperate_rocky", tempK, densityGcm3: densityGcm3 || 5.3, waterRatio: densityGcm3 ? Math.max(0.22, Math.min(0.75, (6.2 - densityGcm3) / 2.2)) : 0.48 };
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
  const biome = comp.biome, lat = Math.abs(ny);
  const n = sample3DSphereNoise(nx, ny, nz, seed);
  const detail = sample3DSphereNoise(nx * 2.3, ny * 2.3, nz * 2.3, seed + 4.1);
  let r = baseCol.r, g = baseCol.g, b = baseCol.b;

  if (biome === "earth") {
    const continentVal = n + detail * 0.35 - 0.03;
    if (lat + n * 0.06 > 0.85) { r = 0.94; g = 0.97; b = 1.00; }
    else if (continentVal > 0.0) {
      const elev = Math.min(1, continentVal * 2.2), moisture = Math.cos(ny * 3.8 + detail * 1.5);
      if (elev > 0.72) { r = 0.54 + elev * 0.24; g = 0.50 + elev * 0.22; b = 0.45 + elev * 0.20; }
      else if (moisture < -0.25 && lat < 0.52) { r = 0.78; g = 0.65; b = 0.38; }
      else { r = 0.16 + elev * 0.18; g = 0.46 + elev * 0.18; b = 0.18 + elev * 0.10; }
    } else {
      const depth = Math.max(0, Math.min(1, -continentVal * 2.4));
      r = 0.04 + (1 - depth) * 0.12; g = 0.23 + (1 - depth) * 0.35; b = 0.56 + (1 - depth) * 0.35;
    }
    const cloudN = sample3DSphereNoise(nx * 1.7 + 1.2, ny * 2.8, nz * 1.7 - 0.8, seed + 9.2);
    if (cloudN > 0.28) { const cAlpha = Math.min(0.65, (cloudN - 0.28) * 1.45); r = r * (1 - cAlpha) + 0.97 * cAlpha; g = g * (1 - cAlpha) + 0.98 * cAlpha; b = b * (1 - cAlpha) + 1.00 * cAlpha; }
  } else if (biome === "ocean_world") {
    const islandVal = n + detail * 0.35 - 0.48;
    if (lat + n * 0.05 > 0.88) { r = 0.88; g = 0.94; b = 0.99; }
    else if (islandVal > 0.0) { r = 0.24; g = 0.36; b = 0.28; }
    else { const depth = Math.min(1, -islandVal * 1.4); r = 0.03 + (1 - depth) * 0.10; g = 0.18 + (1 - depth) * 0.32; b = 0.48 + (1 - depth) * 0.36; }
  } else if (biome === "temperate_rocky") {
    const landVal = n + detail * 0.35 - (comp.waterRatio - 0.5) * 0.7;
    if (lat + n * 0.06 > 0.82) { r = 0.90; g = 0.94; b = 0.98; }
    else if (landVal > 0.0) { const elev = Math.min(1, landVal * 2.0), tintShift = (seed - 0.5) * 0.18; r = Math.min(1, Math.max(0.15, 0.44 + elev * 0.22 + tintShift)); g = Math.min(1, Math.max(0.15, 0.42 + elev * 0.16 - tintShift * 0.4)); b = Math.min(1, Math.max(0.12, 0.28 + elev * 0.12)); }
    else { const depth = Math.min(1, -landVal * 2.2); r = 0.06 + (1 - depth) * 0.10; g = 0.24 + (1 - depth) * 0.26; b = 0.46 + (1 - depth) * 0.30; }
  } else if (biome === "arid_terran") {
    const basinVal = n + detail * 0.35 + 0.34;
    if (basinVal < 0.0) { r = 0.09; g = 0.30; b = 0.48; }
    else { const shade = 0.78 + n * 0.25 + Math.sin(ny * 14.0 + detail * 2.5) * 0.08; r = Math.min(1, 0.76 * shade); g = Math.min(1, 0.52 * shade); b = Math.min(1, 0.31 * shade); }
  } else if (biome === "tundra_world") {
    const iceCover = lat * 0.85 + n * 0.35 + detail * 0.2;
    if (iceCover > 0.42) { r = 0.84; g = 0.90; b = 0.96; } else if (n < -0.15) { r = 0.08; g = 0.22; b = 0.38; } else { r = 0.34 + detail * 0.1; g = 0.38 + detail * 0.1; b = 0.42 + detail * 0.1; }
  } else if (biome === "mars") {
    if (lat + n * 0.05 > 0.88) { r = 0.92; g = 0.93; b = 0.95; }
    else if (n + detail * 0.4 < -0.12) { r = 0.45; g = 0.20; b = 0.13; }
    else { const shade = 0.85 + detail * 0.25; r = Math.min(1, 0.82 * shade); g = Math.min(1, 0.36 * shade); b = Math.min(1, 0.20 * shade); }
  } else if (biome === "venus") {
    const swirl = Math.sin(ny * 9.0 + n * 3.2) * 0.5 + 0.5;
    r = 0.86 + swirl * 0.10; g = 0.68 + swirl * 0.14; b = 0.34 + swirl * 0.12;
  } else if (biome === "cratered" || biome === "rocky") {
    const crater = Math.sin(nx * 14.0 + seed * 9) * Math.cos(ny * 14.0 - seed * 7) * Math.sin(nz * 14.0);
    const rockBase = new THREE.Color(seed > 0.5 ? 0x7c746c : 0x6b6764);
    const shade = 0.72 + n * 0.28 + (crater > 0.45 ? -0.18 : Math.abs(detail) * 0.15);
    r = Math.min(1, Math.max(0.12, rockBase.r * shade)); g = Math.min(1, Math.max(0.12, rockBase.g * shade)); b = Math.min(1, Math.max(0.12, rockBase.b * shade));
  } else if (biome === "jupiter" || biome === "saturn" || biome === "gas_giant") {
    const pal = biome === "jupiter" ? { primary: new THREE.Color(0xc89b6e), secondary: new THREE.Color(0xf3e5d0), deep: new THREE.Color(0x8a4b2a) }
      : biome === "saturn" ? { primary: new THREE.Color(0xdcc38e), secondary: new THREE.Color(0xf6ebd2), deep: new THREE.Color(0x9e8456) }
      : getGasGiantSpectralPalette(comp.tempK, seed);
    const bandFreq = biome === "saturn" ? 16.0 : 13.0;
    const mixT = Math.max(0, Math.min(1, 0.5 + Math.sin((ny + (n * 0.35 + detail * 0.15) * 0.18) * bandFreq) * 0.36 + Math.cos((ny - (n * 0.35 + detail * 0.15) * 0.12) * (bandFreq * 2.3)) * 0.14));
    const cLow = pal.deep.clone().lerp(pal.primary, 0.55);
    r = cLow.r + (pal.secondary.r - cLow.r) * mixT; g = cLow.g + (pal.secondary.g - cLow.g) * mixT; b = cLow.b + (pal.secondary.b - cLow.b) * mixT;
  } else if (biome === "uranus" || biome === "neptune" || biome === "ice_giant") {
    const pal = biome === "uranus" ? { primary: new THREE.Color(0x7fd4de), secondary: new THREE.Color(0xb8f0f5), deep: new THREE.Color(0x4ea3b0), accent: new THREE.Color(0xdcf9fc) }
      : biome === "neptune" ? { primary: new THREE.Color(0x3668d4), secondary: new THREE.Color(0x6398f2), deep: new THREE.Color(0x1e3f9e), accent: new THREE.Color(0xcfe4ff) }
      : getIceGiantSpectralPalette(comp.tempK, seed);
    const band = Math.sin((ny + n * 0.14) * 10.0) * 0.5 + 0.5, streak = detail > 0.36 ? (detail - 0.36) * 0.85 : 0;
    r = pal.deep.r + (pal.secondary.r - pal.deep.r) * band + pal.accent.r * streak * 0.35;
    g = pal.deep.g + (pal.secondary.g - pal.deep.g) * band + pal.accent.g * streak * 0.35;
    b = pal.deep.b + (pal.secondary.b - pal.deep.b) * band + pal.accent.b * streak * 0.35;
  } else if (biome === "lava") {
    const crack = 1.0 - Math.abs(detail);
    if (crack > 0.78) { const glow = (crack - 0.78) / 0.22; r = 0.98; g = 0.35 + glow * 0.55; b = 0.05 + glow * 0.2; }
    else { r = 0.16 + n * 0.06; g = 0.11 + n * 0.04; b = 0.12 + n * 0.04; }
  } else if (biome === "ice_world") {
    const crack = 1.0 - Math.abs(detail), tint = 0.86 + n * 0.14;
    r = Math.min(1, 0.76 * tint + (crack > 0.85 ? -0.15 : 0)); g = Math.min(1, 0.88 * tint + (crack > 0.85 ? -0.05 : 0)); b = Math.min(1, 0.98 * tint);
  }
  return [Math.min(255, Math.max(0, Math.round(r * 255))), Math.min(255, Math.max(0, Math.round(g * 255))), Math.min(255, Math.max(0, Math.round(b * 255)))];
}

function get3DPlanetTexture(p) {
  const comp = analyzePlanetComposition(p), colorKey = (p.color || "#3498db").toLowerCase();
  const cacheKey = `3d_${comp.biome}_${Math.round(comp.tempK)}_${p.id || p.name}`;
  if (planetTextureCache3D.has(cacheKey)) return planetTextureCache3D.get(cacheKey);
  const width = 512, height = 256, canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d"), img = ctx.createImageData(width, height), data = img.data;
  const baseCol = new THREE.Color(colorKey), seed = hashPlanetSeed(p.id || p.name || colorKey);
  for (let y = 0; y < height; y++) {
    const phi = (y / (height - 1)) * Math.PI, ny = Math.cos(phi), sinPhi = Math.sin(phi);
    for (let x = 0; x < width; x++) {
      const theta = (x / width) * Math.PI * 2;
      const [r, g, b] = computePlanetSurfaceRGB(comp, -sinPhi * Math.cos(theta), ny, sinPhi * Math.sin(theta), baseCol, seed);
      const idx = (y * width + x) * 4; data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
  planetTextureCache3D.set(cacheKey, tex);
  return tex;
}

function get3DEarthCloudTexture() {
  if (earthCloudTexture3D) return earthCloudTexture3D;
  const width = 512, height = 256, canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d"), img = ctx.createImageData(width, height), data = img.data;
  for (let y = 0; y < height; y++) {
    const phi = (y / (height - 1)) * Math.PI, ny = Math.cos(phi), sinPhi = Math.sin(phi);
    for (let x = 0; x < width; x++) {
      const theta = (x / width) * Math.PI * 2;
      const val = sample3DSphereNoise(-sinPhi * Math.cos(theta) * 1.9, ny * 3.1, sinPhi * Math.sin(theta) * 1.9, 7.7) * 0.72
        + sample3DSphereNoise(-sinPhi * Math.cos(theta) * 4.5, ny * 5.2, sinPhi * Math.sin(theta) * 4.5, 3.3) * 0.28;
      const idx = (y * width + x) * 4;
      data[idx] = 255; data[idx + 1] = 255; data[idx + 2] = 255;
      data[idx + 3] = val > 0.14 ? Math.min(225, Math.round((val - 0.14) * 420)) : 0;
    }
  }
  ctx.putImageData(img, 0, 0);
  earthCloudTexture3D = new THREE.CanvasTexture(canvas);
  earthCloudTexture3D.wrapS = THREE.RepeatWrapping; earthCloudTexture3D.needsUpdate = true;
  return earthCloudTexture3D;
}

function get2DPlanetSprite(p) {
  const comp = analyzePlanetComposition(p), colorKey = (p.color || "#3498db").toLowerCase();
  const cacheKey = `2d_full_${comp.biome}_${Math.round(comp.tempK)}_${p.id || p.name}`;
  if (planetTextureCache2D.has(cacheKey)) return planetTextureCache2D.get(cacheKey);
  const size = 256, off = document.createElement("canvas");
  off.width = size; off.height = size;
  const octx = off.getContext("2d"), img = octx.createImageData(size, size), data = img.data;
  const baseCol = new THREE.Color(colorKey), seed = hashPlanetSeed(p.id || p.name || colorKey);
  const half = (size - 1) * 0.5, sphereR = half - 1.0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / sphereR, dy = -(y - half) / sphereR, r2 = dx * dx + dy * dy;
      const dz = Math.sqrt(Math.max(0, 1.0 - Math.min(1.0, r2))), normFactor = r2 > 1.0 ? 1.0 / Math.sqrt(r2) : 1.0;
      const [r, g, b] = computePlanetSurfaceRGB(comp, dx * normFactor, dy * normFactor, dz, baseCol, seed);
      const limb = 0.68 + 0.35 * Math.pow(dz, 0.45);
      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, Math.round(r * limb)); data[idx + 1] = Math.min(255, Math.round(g * limb)); data[idx + 2] = Math.min(255, Math.round(b * limb));
      data[idx + 3] = r2 > 0.975 ? Math.max(0, Math.min(255, Math.round(((1.015 - r2) / 0.04) * 255))) : 255;
    }
  }
  octx.putImageData(img, 0, 0);
  planetTextureCache2D.set(cacheKey, off);
  return off;
}

// --- Vertical Cartographic AU Scale Bar Updater ---
function formatAuTickLabel(val, step) {
  if (val === 0) return "0.00 AU";
  const decimals = step < 0.001 ? 4 : step < 0.01 ? 3 : step < 1 ? 2 : step < 10 ? 1 : 0;
  return `${val.toFixed(decimals)} AU`;
}

function updateScaleBar() {
  const container = document.getElementById("au-scale-bar"), ticksEl = document.getElementById("au-scale-ticks"), labelsEl = document.getElementById("au-scale-labels");
  if (!container || !ticksEl || !labelsEl) return;
  const sys = systemsData[currentSystemId];
  if (!isRealisticScale || !sys) { container.classList.add("hidden"); return; }

  const baseAuPx = getAuScale(sys);
  let pxPerAU = viewMode === "2d" ? baseAuPx * zoom2D : 0;
  if (viewMode !== "2d" && camera3D && controls3D) {
    const distToPlane = Math.max(0.001, camera3D.position.distanceTo(controls3D.target));
    pxPerAU = baseAuPx * ((window.innerHeight * 0.5) / (distToPlane * Math.tan((camera3D.fov * Math.PI) / 360)));
  }
  if (!pxPerAU || !isFinite(pxPerAU) || pxPerAU <= 0) { container.classList.add("hidden"); return; }
  container.classList.remove("hidden");

  const rawStepAU = (window.innerWidth < 640 ? 32 : 40) / pxPerAU;
  const exp = Math.floor(Math.log10(rawStepAU)), base = Math.pow(10, exp), frac = rawStepAU / base;
  const stepAU = (frac < 1.5 ? 1 : frac < 3.5 ? 2 : frac < 7.5 ? 5 : 10) * base;
  const stepPx = stepAU * pxPerAU;
  const numIntervals = Math.max(2, Math.min(5, Math.floor((window.innerWidth < 640 ? 120 : 155) / stepPx)));
  const totalHeightPx = Math.round(numIntervals * stepPx);
  ticksEl.style.height = `${totalHeightPx}px`; labelsEl.style.height = `${totalHeightPx}px`;

  let ticksHtml = "", labelsHtml = "";
  for (let i = 0; i <= numIntervals; i++) {
    const bottomPx = Math.round(i * stepPx), valAU = i * stepAU;
    ticksHtml += `<div class="absolute right-0 ${i === 0 || i === numIntervals ? 'w-3 border-cyan-300' : 'w-2 border-cyan-400/80'} border-t-2" style="bottom: ${bottomPx}px;"></div>`;
    labelsHtml += `<div class="absolute left-0 leading-none whitespace-nowrap ${i === 0 ? 'text-cyan-400 font-bold' : 'text-slate-200'}" style="bottom: ${bottomPx}px; transform: translateY(50%);">${formatAuTickLabel(valAU, stepAU)}</div>`;
    if (i < numIntervals && stepPx >= 24) ticksHtml += `<div class="absolute right-0 w-1.5 border-t border-cyan-400/45" style="bottom: ${Math.round((i + 0.5) * stepPx)}px;"></div>`;
  }
  ticksEl.innerHTML = ticksHtml; labelsEl.innerHTML = labelsHtml;
}

// --- Proportional Orbital Velocity Helper ---
function getPlanetAngularSpeed(sys, planet) {
  if (!sys || !planet || !sys.planets?.length) return 0;
  if (sys.id === "sol") return (Math.PI * 2) / (15 * ((Number(planet.periodDays) || 365.25) / 365.25));
  let innermost = sys.planets[0];
  for (let i = 1; i < sys.planets.length; i++) {
    const p = sys.planets[i];
    if ((p._resolvedAU || Number(p.realDistAU) || Number(p.dist)) < (innermost._resolvedAU || Number(innermost.realDistAU) || Number(innermost.dist))) innermost = p;
  }
  return (Math.PI * 2) / (10 * ((Number(planet.periodDays) || Number(innermost.periodDays) || 1) / (Number(innermost.periodDays) || 1)));
}

function colorToRgba(colorStr, alpha) {
  if (!colorStr) return `rgba(255, 255, 255, ${alpha})`;
  if (colorStr.startsWith("#")) {
    let hex = colorStr.slice(1);
    if (hex.length === 3) hex = hex.split("").map(c => c + c).join("");
    const num = parseInt(hex, 16);
    if (!isNaN(num)) return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
  }
  return `rgba(255, 236, 196, ${alpha})`;
}

// --- 2D Procedural Solar Plasma Sphere Generator ---
function get2DStarPlasmaSprite(colorHex) {
  const key = (colorHex || "#ffd27d").toLowerCase();
  if (starTextureCache2D.has(key)) return starTextureCache2D.get(key);
  const size = 256, off = document.createElement("canvas");
  off.width = size; off.height = size;
  const octx = off.getContext("2d"), img = octx.createImageData(size, size), data = img.data;
  const baseCol = new THREE.Color(key);
  const deepCol = baseCol.clone().multiplyScalar(0.58);
  const brightCol = baseCol.clone().lerp(new THREE.Color(0xfffdf5), 0.72);
  const half = size * 0.5, maxR = half - 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / maxR, dy = (y - half) / maxR, r2 = dx * dx + dy * dy, idx = (y * size + x) * 4;
      if (r2 > 1.0) { data[idx + 3] = 0; continue; }
      const dz = Math.sqrt(Math.max(0, 1.0 - r2)), sx = dx * 7.5, sy = dy * 7.5, sz = dz * 7.5;
      const n1 = Math.sin(sx * 1.7 + Math.cos(sy * 1.9 + sz * 1.3) * 1.8) * Math.cos(sy * 1.6 + Math.sin(sz * 2.1 + sx * 1.2) * 1.8);
      const n2 = Math.sin(sx * 3.8 + sz * 3.4 + Math.cos(sy * 4.1) * 1.5) * Math.cos(sy * 3.7 - sx * 3.2);
      const ridge = 1.0 - Math.abs(n1 * 0.6 + n2 * 0.4);
      const gran = Math.max(0, Math.min(1, Math.pow(ridge, 1.55) * 0.85 + Math.sin(sx * 8.2 + sy * 7.9 + sz * 8.5) * 0.14 + 0.15));
      const flare = Math.max(0, (gran - 0.72) / 0.28), limb = Math.pow(dz, 0.36);
      let r = deepCol.r + (baseCol.r - deepCol.r) * gran + (brightCol.r - baseCol.r) * (flare * flare * 0.9);
      let g = deepCol.g + (baseCol.g - deepCol.g) * gran + (brightCol.g - baseCol.g) * (flare * flare * 0.9);
      let b = deepCol.b + (baseCol.b - deepCol.b) * gran + (brightCol.b - baseCol.b) * (flare * flare * 0.9);
      const shade = 0.64 + 0.38 * limb;
      r *= shade; g *= shade; b *= shade;
      data[idx] = Math.min(255, Math.max(0, Math.round(r * 255)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(g * 255)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(b * 255)));
      data[idx + 3] = Math.round((r2 > 0.96 ? Math.max(0, (1.0 - r2) / 0.04) : 1.0) * 255);
    }
  }
  octx.putImageData(img, 0, 0);
  starTextureCache2D.set(key, off);
  return off;
}

// --- Solid Opaque 3D Solar Plasma Shader ---
function createSolarSurfaceMaterial3D(starColorHex, isSolSystem) {
  const baseCol = new THREE.Color(starColorHex || "#ffd27d");
  const isSunLike = Boolean(isSolSystem);
  const deepCol = baseCol.clone().multiplyScalar(0.62);
  const midCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.18);
  const hotCol = baseCol.clone().lerp(new THREE.Color(0xfffdf5), 0.76);
  const uniforms = {
    t: { value: 0 },
    fl: { value: solarFlareUniforms },
    sp: { value: solarSpotUniforms },
    mg: { value: solarMagneticPoles },
    uDeep: { value: deepCol },
    uMid: { value: midCol },
    uHot: { value: hotCol },
    uSunMode: { value: isSunLike ? 1.0 : 0.0 }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: false, depthWrite: true, depthTest: true, side: THREE.FrontSide,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 p, nv, vp;
      void main() {
        p = normalize(position);
        nv = normalize(normalMatrix * normal);
        vec4 m = modelViewMatrix * vec4(position, 1.0);
        vp = m.xyz;
        gl_Position = projectionMatrix * m;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      precision highp float;
      uniform float t, uSunMode;
      uniform vec4 fl[4], sp[5], mg[6];
      uniform vec3 uDeep, uMid, uHot;
      varying vec3 p, nv, vp;

      float h(vec3 q) { q = fract(q * 0.3183099 + 0.1); q *= 17.0; return fract(q.x * q.y * q.z * (q.x + q.y + q.z)); }
      float n(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 q) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * n(q); q *= 2.03; a *= 0.5; } return s; }
      vec3 B(vec3 x) { vec3 s = vec3(0.0); for (int i = 0; i < 6; i++) { vec3 d = x - mg[i].xyz; float r = max(0.08, length(d)); s += mg[i].w * d / (r * r * r); } return s; }
      float hot(vec3 c, float r, float k) { return 1.0 - smoothstep(0.0, r, distance(p, normalize(c)) + k); }

      void main() {
        vec3 w = vec3(fbm(p * 4.0 + t * 0.06), fbm(p * 4.0 + 7.0 - t * 0.05), fbm(p * 4.0 + 13.0 + t * 0.04)) - 0.47;
        float big = fbm(p * 2.3 + w * 1.5 + t * 0.01), mid = fbm(p * 9.0 + w * 4.0 - t * 0.05), fine = fbm(p * 30.0 + w * 6.0 + t * 0.15);
        float act = smoothstep(4.0, 18.0, length(B(p))), lic = 0.0, ws = 0.0;
        for (int dir = 0; dir < 2; dir++) { vec3 x = p; float sg = dir == 0 ? 1.0 : -1.0; for (int i = 0; i < 6; i++) { vec3 b = B(x); b -= x * dot(b, x); x = normalize(x + sg * 0.012 * normalize(b + 1e-5)); float wt = 1.0 + 0.9 * cos(sg * float(i + 1) * 0.8 - t * 3.0); lic += n(x * 60.0 + w * 3.0) * wt; ws += wt; } }
        lic /= ws;
        float fl1 = n(p * 34.0 + w * 11.0 + t * 0.12) * 0.62 + n(p * 80.0 + w * 18.0 - t * 0.25) * 0.38;
        float clus = smoothstep(0.34, 0.62, mid * 0.6 + big * 0.4 + (lic - 0.5) * act * 0.35);

        vec3 sunDeep = vec3(0.95, 0.54, 0.14);
        vec3 sunMid  = vec3(1.0, 0.83, 0.40);
        vec3 sunHot  = vec3(1.0, 0.99, 0.90);
        vec3 cDeep = mix(uDeep, sunDeep, uSunMode);
        vec3 cMid  = mix(uMid,  sunMid,  uSunMode);
        vec3 cHot  = mix(uHot,  sunHot,  uSunMode);

        vec3 c = mix(cDeep, cMid, smoothstep(0.24, 0.64, big * 0.55 + mid * 0.45)) * (1.0 + (fine - 0.47) * 0.68);
        float fx = fl1 + (clus - 0.5) * 0.22;
        c = mix(c, cHot, smoothstep(0.46, 0.72, fx) * (0.42 + 0.50 * clus));

        float k = (fine - 0.47) * 0.5 + (fl1 - 0.5) * 0.35;
        float glow = hot(vec3(0.22, 0.14, 0.96), 0.24, k) + 0.8 * hot(vec3(-0.12, -0.06, 1.0), 0.14, k) + 0.7 * hot(vec3(-0.62, 0.38, 0.68), 0.18, k) + 0.6 * hot(vec3(0.45, -0.55, 0.70), 0.16, k) + 0.7 * hot(vec3(-0.30, -0.30, -0.90), 0.25, k);
        c += cHot * glow * glow * (0.22 + fl1 * 0.85);

        for (int i = 0; i < 5; i++) {
          if (sp[i].w > 0.0) {
            float d = distance(p, sp[i].xyz) + (n(p * 30.0) - 0.5) * 0.03;
            c = mix(c, cDeep * 0.72, 1.0 - smoothstep(sp[i].w * 0.7, sp[i].w, d));
            c = mix(c, cDeep * 0.45, 1.0 - smoothstep(sp[i].w * 0.3, sp[i].w * 0.45, d));
          }
        }
        for (int i = 0; i < 4; i++) { if (fl[i].w > 0.0) { float d = distance(p, fl[i].xyz) + (fbm(p * 18.0 + t) - 0.5) * 0.22; c += cHot * fl[i].w * (1.0 - smoothstep(0.0, 0.17, d)); } }

        float ndv = max(dot(nv, normalize(-vp)), 0.0);
        float rim = pow(1.0 - ndv, 2.4);
        c += cMid * rim * (0.28 + 0.44 * mid);
        c = max(c, cDeep * 0.88);
        c = c / (1.0 + c * 0.18);

        gl_FragColor = vec4(c, 1.0);
        #include <logdepthbuf_fragment>
      }
    `
  });
  return { material: mat, uniforms };
}

function createSolarCoronaMesh3D(starRadius, starColorHex, isSolSystem) {
  const baseCol = new THREE.Color(starColorHex || "#ffd27d");
  const isSunLike = Boolean(isSolSystem);
  const outerCol = isSunLike ? new THREE.Color(1.0, 0.64, 0.20) : baseCol.clone().multiplyScalar(0.95);
  const innerCol = isSunLike ? new THREE.Color(1.0, 0.90, 0.62) : baseCol.clone().lerp(new THREE.Color(0xffffff), 0.55);
  const span = starRadius * 4.4;
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, edge: { value: 1.01 }, uOuter: { value: outerCol }, uInner: { value: innerCol }, uCamFade: { value: 1.0 } },
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    vertexShader: `precision highp float; varying vec2 u; void main() { u = (uv - 0.5) * 4.4; vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mvCenter.xy += position.xy; gl_Position = projectionMatrix * mvCenter; }`,
    fragmentShader: `
      precision highp float; uniform float t, edge, uCamFade; uniform vec3 uOuter, uInner; varying vec2 u;
      float h(vec3 q) { q = fract(q * 0.3183099 + 0.1); q *= 17.0; return fract(q.x * q.y * q.z * (q.x + q.y + q.z)); }
      float n(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 q) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * n(q); q *= 2.03; a *= 0.5; } return s; }
      void main() {
        float r = length(u), d = r - edge, o = max(d, 0.0); vec2 q = u / max(r, 0.001);
        float reach = 0.02 + smoothstep(0.35, 0.70, fbm(vec3(q * 7.0, d * 5.0 - t * 0.2))) * 0.13;
        float fuzz = d > 0.0 ? exp(-d / reach) : 0.0;
        float discMask = smoothstep(0.95, 1.05, r);
        float a = uCamFade * discMask * (fuzz * (0.14 + smoothstep(0.30, 0.68, fbm(vec3(q * 22.0, d * 14.0 - t * 0.5)))) + exp(-o * 3.8) * 0.18) * (1.0 - smoothstep(1.45, 2.2, r));
        vec3 col = mix(uOuter, uInner, exp(-o * 16.0));
        gl_FragColor = vec4(col, a);
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(span, span), mat);
  mesh.renderOrder = 2;
  return mesh;
}

// --- Spacetime Gravity Grid & Orbit Ruler Button Injectors ---
function injectGravityGridButton() {
  if (document.getElementById("btn-gravity-grid-toggle")) return;
  const anchorBtn = document.getElementById("btn-orbit-toggle") || document.getElementById("btn-hz-toggle");
  if (!anchorBtn || !anchorBtn.parentElement) return;
  const btn = document.createElement("button");
  btn.id = "btn-gravity-grid-toggle";
  btn.type = "button";
  btn.title = currentLang === "en" ? "Toggle Spacetime Gravity Grid" : "เปิด/ปิด ตารางกาล-อวกาศจำลองแรงโน้มถ่วง";
  btn.className = "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700 flex items-center gap-1.5 relative z-[62] pointer-events-auto cursor-pointer";
  btn.innerHTML = `<i class="fa-solid fa-border-all text-xs"></i><span id="gravity-grid-btn-label" class="hidden sm:inline">${currentLang === "en" ? "Spacetime Grid" : "ตารางแรงโน้มถ่วง"}</span>`;
  btn.addEventListener("click", toggleGravityGrid);
  anchorBtn.insertAdjacentElement("afterend", btn);
}

function injectOrbitRulerButton() {
  if (document.getElementById("btn-orbit-ruler-toggle")) return;
  const anchorBtn = document.getElementById("btn-gravity-grid-toggle") || document.getElementById("btn-orbit-toggle");
  if (!anchorBtn || !anchorBtn.parentElement) return;
  const btn = document.createElement("button");
  btn.id = "btn-orbit-ruler-toggle";
  btn.type = "button";
  btn.title = currentLang === "en" ? "Toggle Orbit Distance Ruler" : "เปิด/ปิด ไม้บรรทัดวัดระยะห่างระหว่างดาว";
  btn.className = "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700 flex items-center gap-1.5 relative z-[62] pointer-events-auto cursor-pointer";
  btn.innerHTML = `<i class="fa-solid fa-ruler text-xs text-amber-300"></i><span id="orbit-ruler-btn-label" class="hidden sm:inline">${currentLang === "en" ? "Orbit Ruler" : "ไม้บรรทัดวงโคจร"}</span>`;
  btn.addEventListener("click", toggleOrbitRuler);
  anchorBtn.insertAdjacentElement("afterend", btn);
}

function toggleOrbitRuler() {
  showOrbitRuler = !showOrbitRuler;
  if (window.RulerSystem && typeof window.RulerSystem.setEnabled === "function") {
    try { window.RulerSystem.setEnabled(showOrbitRuler); } catch (e) {}
  }
  syncToolbarStates();
  if (rulerGroup3D) rulerGroup3D.visible = showOrbitRuler;
  if (!showOrbitRuler) clearRulerLabels3D();
  else if (viewMode !== "2d") update3DOrbitRuler();
}

function clearRulerLabels3D() {
  rulerLabels3D.forEach(lbl => lbl.el?.remove());
  rulerLabels3D = [];
}

function draw2DOrbitRuler(ctx, sys, centerX, centerY, zoom, labelsEnabled) {
  if (!showOrbitRuler || !sys || !Array.isArray(sys.planets)) return;
  if (window.RulerSystem && typeof window.RulerSystem.draw2D === "function") {
    try {
      const handled = window.RulerSystem.draw2D(ctx, sys, centerX, centerY, zoom, labelsEnabled);
      if (handled === true) return;
    } catch (e) {}
  }

  ctx.save();
  ctx.lineWidth = 1.25;
  ctx.setLineDash([5, 4]);
  ctx.font = "10px Sarabun, sans-serif";
  ctx.textAlign = "center";

  const drawPairLine = (x1, y1, x2, y2, auDist, colorStr) => {
    const d = Math.hypot(x2 - x1, y2 - y1);
    if (d < 12) return;
    ctx.strokeStyle = colorStr;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (labelsEnabled && auDist > 0) {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 - 5;
      const txt = auDist < 0.1 ? `${auDist.toFixed(4)} AU` : `${auDist.toFixed(2)} AU`;
      const tw = ctx.measureText(txt).width + 8;
      ctx.fillStyle = "rgba(2, 6, 23, 0.78)";
      ctx.fillRect(mx - tw * 0.5, my - 9, tw, 12);
      ctx.fillStyle = "#fde68a";
      ctx.fillText(txt, mx, my);
    }
  };

  const positions = sys.planets.map(p => {
    const dist = getPlanetDist(sys, p) * zoom;
    return { p, x: centerX + Math.cos(p.angle) * dist, y: centerY + Math.sin(p.angle) * dist, au: p._resolvedAU || resolvePlanetAU(sys, p) };
  });

  positions.forEach(item => {
    drawPairLine(centerX, centerY, item.x, item.y, item.au, "rgba(251, 191, 36, 0.50)");
  });

  for (let i = 0; i < positions.length - 1; i++) {
    const a = positions[i], b = positions[i + 1];
    const gapAU = Math.abs((b.au || 0) - (a.au || 0));
    drawPairLine(a.x, a.y, b.x, b.y, gapAU, "rgba(56, 189, 248, 0.42)");
  }
  ctx.restore();
}

function update3DOrbitRuler() {
  if (!scene3D) return;
  if (!rulerGroup3D) {
    rulerGroup3D = new THREE.Group();
    rulerGroup3D.renderOrder = 4;
    scene3D.add(rulerGroup3D);
  }
  rulerGroup3D.visible = showOrbitRuler;
  if (!showOrbitRuler) {
    clearRulerLabels3D();
    return;
  }

  const sys = systemsData[currentSystemId];
  if (!sys || !planetMeshes3D.length) return;

  while (rulerGroup3D.children.length > 0) {
    const child = rulerGroup3D.children[0];
    rulerGroup3D.remove(child);
    child.geometry?.dispose();
    child.material?.dispose();
  }

  const starPts = [];
  const adjPts = [];
  const midTargets = [];

  planetMeshes3D.forEach((pm, idx) => {
    const pPos = pm.pivot.position;
    starPts.push(0, 0, 0, pPos.x, pPos.y, pPos.z);
    const au = pm.data._resolvedAU || resolvePlanetAU(sys, pm.data);
    midTargets.push({
      pos: new THREE.Vector3(pPos.x * 0.5, pPos.y * 0.5, pPos.z * 0.5),
      text: au < 0.1 ? `${au.toFixed(4)} AU` : `${au.toFixed(2)} AU`
    });

    if (idx < planetMeshes3D.length - 1) {
      const nextPos = planetMeshes3D[idx + 1].pivot.position;
      adjPts.push(pPos.x, pPos.y, pPos.z, nextPos.x, nextPos.y, nextPos.z);
    }
  });

  if (starPts.length > 0) {
    const g1 = new THREE.BufferGeometry();
    g1.setAttribute("position", new THREE.Float32BufferAttribute(starPts, 3));
    const l1 = new THREE.LineSegments(g1, new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55, depthWrite: false }));
    rulerGroup3D.add(l1);
  }
  if (adjPts.length > 0) {
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute("position", new THREE.Float32BufferAttribute(adjPts, 3));
    const l2 = new THREE.LineSegments(g2, new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, depthWrite: false }));
    rulerGroup3D.add(l2);
  }

  const labelsContainer = document.getElementById("labels-container-3d");
  if (labelsContainer && showLabels && camera3D) {
    while (rulerLabels3D.length > midTargets.length) {
      const popped = rulerLabels3D.pop();
      popped.el?.remove();
    }
    while (rulerLabels3D.length < midTargets.length) {
      const el = document.createElement("div");
      el.className = "planet-label-3d text-[10px] text-amber-200/95 bg-slate-950/75 px-1.5 py-0.5 rounded border border-amber-400/35";
      labelsContainer.appendChild(el);
      rulerLabels3D.push({ el });
    }
    const width = window.innerWidth, height = window.innerHeight;
    midTargets.forEach((m, i) => {
      const el = rulerLabels3D[i].el;
      const proj = m.pos.clone().project(camera3D);
      if (proj.z < 1) {
        el.textContent = m.text;
        el.style.display = "block";
        el.style.left = `${(proj.x * 0.5 + 0.5) * width}px`;
        el.style.top = `${(-proj.y * 0.5 + 0.5) * height}px`;
      } else {
        el.style.display = "none";
      }
    });
  } else {
    clearRulerLabels3D();
  }
}

function toggleGravityGrid() {
  showGravityGrid = !showGravityGrid;
  const btn = document.getElementById("btn-gravity-grid-toggle");
  if (btn) {
    btn.className = showGravityGrid
      ? "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-cyan-600/35 text-cyan-300 hover:bg-cyan-600/45 transition-all border border-cyan-400/70 shadow-[0_0_12px_rgba(34,211,238,0.28)] flex items-center gap-1.5 relative z-[62] pointer-events-auto cursor-pointer"
      : "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700 flex items-center gap-1.5 relative z-[62] pointer-events-auto cursor-pointer";
  }
  if (gravityGrid3D) {
    gravityGrid3D.visible = showGravityGrid;
    if (showGravityGrid) update3DGravityGrid();
  } else if (showGravityGrid && scene3D && systemsData[currentSystemId]) {
    build3DGravityGrid(systemsData[currentSystemId]);
  }
}

// --- 2D Warped Spacetime Grid Renderer (Stabilized on Zoom Out) ---
function draw2DGravityGrid(sys, centerX, centerY, starRadiusScreen) {
  if (!showGravityGrid || !sys) return;
  const w = canvas2D.width, h = canvas2D.height;
  const starSolarM = sys.star._parsedSolarM || parseStarSolarMass(sys);
  const starMaskR = Math.max(12, starRadiusScreen * 1.05);

  const starWellR = Math.max(54, Math.min(140, starRadiusScreen * 3.1));
  const starWellA = Math.min(0.42, 0.24 + Math.pow(Math.min(starSolarM, 8), 0.3) * 0.08);
  const sources = [{ x: centerX, y: centerY, A: starWellA, r2: starWellR * starWellR }];

  if (Array.isArray(sys.planets)) {
    for (let i = 0; i < sys.planets.length; i++) {
      const p = sys.planets[i];
      const distScreen = getPlanetDist(sys, p) * zoom2D;
      const sx = centerX + Math.cos(p.angle) * distScreen;
      const sy = centerY + Math.sin(p.angle) * distScreen;
      if (sx < -320 || sx > w + 320 || sy < -320 || sy > h + 320) continue;
      const earthM = Math.max(0.05, p._parsedEarthM || parsePlanetEarthMass(p) || Math.pow(p._parsedEarthR || 1, 2.2));
      const pSizeScreen = isRealisticScale
        ? Math.max(getPlanetRealRadius(p, sys) * zoom2D, 2.2)
        : Math.max(getPlanetSchematicSize(p) * zoom2D, 2.4);
      const pWellR = Math.max(20, Math.min(72, pSizeScreen * 3.5 + Math.pow(Math.min(earthM, 600), 0.25) * 4.5));
      const pWellA = Math.min(0.18, 0.06 + Math.pow(Math.min(earthM, 600), 0.22) * 0.035);
      sources.push({ x: sx, y: sy, A: pWellA, r2: pWellR * pWellR });
    }
  }

  const baseStep = Math.max(38, Math.min(68, 48 * Math.pow(Math.max(0.25, Math.min(2.5, zoom2D)), 0.22)));
  const gridStep = baseStep;

  const warpPoint = (gx, gy) => {
    let dxTotal = 0, dyTotal = 0;
    for (let s = 0; s < sources.length; s++) {
      const src = sources[s];
      const vx = src.x - gx, vy = src.y - gy;
      const d2 = vx * vx + vy * vy;
      const dist = Math.sqrt(d2);
      const starFade = s === 0 ? Math.min(1, Math.max(0, (dist - starMaskR * 0.9) / Math.max(1, starMaskR * 1.4))) : 1;
      const factor = ((src.A * src.r2) / (d2 + src.r2)) * starFade;
      dxTotal += vx * factor;
      dyTotal += vy * factor;
    }
    return [gx + dxTotal, gy + dyTotal];
  };

  const margin = gridStep * 2;
  const startX = centerX + Math.floor((-margin - centerX) / gridStep) * gridStep;
  const endX = w + margin;
  const startY = centerY + Math.floor((-margin - centerY) / gridStep) * gridStep;
  const endY = h + margin;
  const subStep = Math.max(8, gridStep / 7);

  ctx2D.save();
  ctx2D.lineWidth = 0.85;
  ctx2D.lineJoin = "round";
  ctx2D.lineCap = "round";
  ctx2D.strokeStyle = "rgba(125, 190, 255, 0.20)";

  for (let gx = startX; gx <= endX; gx += gridStep) {
    let penDown = false;
    ctx2D.beginPath();
    for (let gy = startY; gy <= endY; gy += subStep) {
      if (Math.hypot(gx - centerX, gy - centerY) < starMaskR) { penDown = false; continue; }
      const [wx, wy] = warpPoint(gx, gy);
      if (!penDown) { ctx2D.moveTo(wx, wy); penDown = true; } else ctx2D.lineTo(wx, wy);
    }
    ctx2D.stroke();
  }
  for (let gy = startY; gy <= endY; gy += gridStep) {
    let penDown = false;
    ctx2D.beginPath();
    for (let gx = startX; gx <= endX; gx += subStep) {
      if (Math.hypot(gx - centerX, gy - centerY) < starMaskR) { penDown = false; continue; }
      const [wx, wy] = warpPoint(gx, gy);
      if (!penDown) { ctx2D.moveTo(wx, wy); penDown = true; } else ctx2D.lineTo(wx, wy);
    }
    ctx2D.stroke();
  }
  ctx2D.restore();
}

// --- 3D Thin Wireframe Gravity Well Grid (Closer spacing, Deep Smooth Bowl, Luminous Under Star) ---
const GRAVITY_GRID_SEGMENTS = 200;
const GRAVITY_MAX_PLANETS = 24;

function getGravityGridExtent(sys) {
  let maxDist = 240;
  sys?.planets?.forEach(p => {
    const a = getPlanetSemiMajorAxis(sys, p);
    if (a > maxDist) maxDist = a;
  });
  if (isRealisticScale) {
    const starR = Math.max(0.5, getStarBaseRadius(sys));
    const camDist = camera3D && controls3D ? camera3D.position.distanceTo(controls3D.target) : maxDist;
    const zoomExtent = Math.max(starR * 12, camDist * 1.8);
    return Math.min(90000, Math.max(starR * 8, Math.min(maxDist * 1.18, zoomExtent)));
  }
  return Math.min(60000, Math.max(280, maxDist * 1.14));
}

function build3DGravityGrid(sys) {
  if (!scene3D) return;
  if (gravityGrid3D) {
    gravityGrid3D.geometry?.dispose();
    gravityGrid3D.material?.dispose();
    scene3D.remove(gravityGrid3D);
    gravityGrid3D = null;
  }

  const extent = getGravityGridExtent(sys);
  const segs = GRAVITY_GRID_SEGMENTS;
  const row = segs + 1;
  const coords = new Float32Array(row);
  for (let i = 0; i <= segs; i++) {
    const u = (i / segs) * 2.0 - 1.0;
    const sign = u < 0 ? -1 : 1;
    // Closer grid spacing across the system so cells feel tight and realistic
    const mag = Math.pow(Math.abs(u), isRealisticScale ? 0.92 : 0.82);
    coords[i] = sign * mag * extent;
  }

  const positions = [];
  for (let iz = 0; iz <= segs; iz++) {
    const z = coords[iz];
    for (let ix = 0; ix < segs; ix++) {
      positions.push(coords[ix], 0, z, coords[ix + 1], 0, z);
    }
  }
  for (let ix = 0; ix <= segs; ix++) {
    const x = coords[ix];
    for (let iz = 0; iz < segs; iz++) {
      positions.push(x, 0, coords[iz], x, 0, coords[iz + 1]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));

  const planetUniforms = [];
  for (let i = 0; i < GRAVITY_MAX_PLANETS; i++) {
    planetUniforms.push(new THREE.Vector4(0, 0, 0, 0));
  }

  const uniforms = {
    uExtent: { value: extent },
    uCamDist: { value: 400.0 },
    uBaseOffset: { value: 24.0 },
    uStarDepth1: { value: 52.0 },
    uStarInvS1Sq: { value: 1.0 / (210.0 * 210.0) },
    uStarDepth2: { value: 64.0 },
    uStarInvS2Sq: { value: 1.0 / (118.0 * 118.0) },
    uTotalStarD: { value: 116.0 },
    uStarRadius: { value: 15.4 },
    uPlanetCount: { value: 0 },
    uPlanets: { value: planetUniforms }
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>

      #define MAX_WELLS 24
      uniform float uBaseOffset;
      uniform float uStarDepth1;
      uniform float uStarInvS1Sq;
      uniform float uStarDepth2;
      uniform float uStarInvS2Sq;
      uniform float uTotalStarD;
      uniform float uStarRadius;
      uniform int uPlanetCount;
      uniform vec4 uPlanets[MAX_WELLS];

      varying float vWellDepthNorm;
      varying float vPlanetGlow;
      varying float vRadialDist;

      void main() {
        float x = position.x;
        float z = position.z;
        float r2 = x * x + z * z;
        float r = sqrt(r2);

        // Deeper smooth rounded bowl (no sharp spike at center)
        float bowlWide = -uStarDepth1 * exp(-r2 * uStarInvS1Sq * 0.58);
        float bowlSmooth = -uStarDepth2 * inversesqrt(1.0 + r2 * uStarInvS2Sq * 0.65);
        float y = -uBaseOffset + mix(bowlWide, bowlSmooth, 0.62);

        float pSum = 0.0;
        for (int i = 0; i < MAX_WELLS; i++) {
          if (i >= uPlanetCount) break;
          vec4 pw = uPlanets[i];
          float dx = x - pw.x;
          float dz = z - pw.y;
          float d2 = dx * dx + dz * dz;
          float pDrop = pw.z * exp(-d2 * pw.w * 0.62);
          y -= pDrop;
          pSum += pDrop;
        }

        float minFloorY = -uBaseOffset - uTotalStarD * 1.55;
        if (y < minFloorY) y = minFloorY;

        vRadialDist = r;
        vWellDepthNorm = clamp((-y - uBaseOffset) / max(0.001, uTotalStarD), 0.0, 1.35);
        vPlanetGlow = clamp(pSum / max(0.001, uTotalStarD * 0.4), 0.0, 1.0);

        vec4 mvPosition = modelViewMatrix * vec4(x, y, z, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>

      uniform float uExtent;
      uniform float uCamDist;
      uniform float uStarRadius;

      varying float vWellDepthNorm;
      varying float vPlanetGlow;
      varying float vRadialDist;

      void main() {
        float edgeFade = 1.0 - smoothstep(uExtent * 0.54, uExtent * 0.96, vRadialDist);
        // Strong luminous grid lines beneath the star so top-down 3D view is never pitch-black
        float underStarBoost = 1.0 - smoothstep(uStarRadius * 0.2, uStarRadius * 3.2, vRadialDist);
        float zoomAtten = clamp(uCamDist / max(0.001, uStarRadius * 2.5), 0.55, 1.0);
        float alpha = edgeFade * zoomAtten * (0.22 + 0.24 * clamp(vWellDepthNorm, 0.0, 1.0) + 0.18 * vPlanetGlow + 0.34 * underStarBoost);
        if (alpha <= 0.01) discard;

        vec3 col = mix(vec3(0.28, 0.64, 0.98), vec3(0.72, 0.94, 1.0), clamp(vWellDepthNorm * 0.55 + vPlanetGlow * 0.65 + underStarBoost * 0.65, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.68));
        #include <logdepthbuf_fragment>
      }
    `
  });

  gravityGrid3D = new THREE.LineSegments(geo, mat);
  gravityGrid3D.renderOrder = -2;
  gravityGrid3D.frustumCulled = false;
  gravityGrid3D.visible = showGravityGrid;
  gravityGrid3D.userData = { extent, planetUniforms };
  scene3D.add(gravityGrid3D);

  if (showGravityGrid) update3DGravityGrid();
}

function update3DGravityGrid() {
  if (!gravityGrid3D || !showGravityGrid || !gravityGrid3D.material?.uniforms) return;
  const sys = systemsData[currentSystemId];
  if (!sys) return;

  const u = gravityGrid3D.material.uniforms;
  const starR = Math.max(0.2, starMesh3D ? (starMesh3D.userData.baseRadius || 15) : 15);
  const starSolarM = Math.max(0.05, sys.star._parsedSolarM || parseStarSolarMass(sys));
  const massScale = Math.min(1.65, Math.pow(starSolarM, 0.28));
  const camDist = camera3D && controls3D ? camera3D.position.distanceTo(controls3D.target) : starR * 12;

  const nextExtent = getGravityGridExtent(sys);
  const curExtent = gravityGrid3D.userData?.extent || nextExtent;
  const gridScale = nextExtent / Math.max(0.001, curExtent);
  gravityGrid3D.scale.set(gridScale, 1.0, gridScale);
  u.uExtent.value = nextExtent;
  u.uCamDist.value = camDist;

  let baseOffset, d1, s1, d2, s2;
  if (isRealisticScale) {
    baseOffset = Math.max(starR * 1.4, camDist * 0.035);
    d1 = starR * 3.6 * massScale;
    s1 = Math.max(starR * 12.0, camDist * 0.65);
    d2 = starR * 4.2 * massScale;
    s2 = Math.max(starR * 4.8, camDist * 0.28);
  } else {
    baseOffset = Math.max(starR * 1.05, 22.0);
    d1 = 54.0 * massScale;
    s1 = Math.max(185.0, starR * 9.5);
    d2 = 66.0 * massScale;
    s2 = Math.max(88.0, starR * 4.5);
  }

  const starDepthTotal = Math.max(0.001, d1 + d2);
  u.uBaseOffset.value = baseOffset;
  u.uStarDepth1.value = d1;
  u.uStarInvS1Sq.value = 1.0 / (s1 * s1);
  u.uStarDepth2.value = d2;
  u.uStarInvS2Sq.value = 1.0 / (s2 * s2);
  u.uTotalStarD.value = starDepthTotal;
  u.uStarRadius.value = starR;

  const pUniforms = u.uPlanets.value;
  const count = Math.min(GRAVITY_MAX_PLANETS, planetMeshes3D.length);
  for (let i = 0; i < count; i++) {
    const pm = planetMeshes3D[i];
    const px = pm.pivot ? pm.pivot.position.x : pm.mesh.position.x;
    const pz = pm.pivot ? pm.pivot.position.z : pm.mesh.position.z;
    const pRadius = pm.currentWorldRadius || pm.baseSize || 3;
    const earthM = Math.max(0.05, pm.data._parsedEarthM || parsePlanetEarthMass(pm.data) || Math.pow(pm.data._parsedEarthR || 1, 2.2));
    const pDepth = isRealisticScale
      ? Math.max(pRadius * 2.8, Math.min(starDepthTotal * 0.42, pRadius * 2.4 + Math.pow(earthM, 0.24) * starR * 0.12))
      : Math.max(10.0, Math.min(32.0, 9.0 + Math.pow(earthM, 0.26) * 4.2));
    const pSigma = isRealisticScale
      ? Math.max(pRadius * 16.0, starR * 2.2)
      : Math.max(28.0, Math.min(62.0, pRadius * 6.0));
    pUniforms[i].set(px, pz, pDepth, 1.0 / (pSigma * pSigma));
  }
  u.uPlanetCount.value = count;
}

// --- UI Toggles (Unified Bottom Dock) ---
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
  syncToolbarStates();
}

function togglePlanetStrip(forceState) { toggleUnifiedBottomDock(forceState); }
function toggleSpeedBar(forceState) { toggleUnifiedBottomDock(forceState); }

function setPresetSpeed(mult) {
  const slider = document.getElementById("speed-slider");
  if (slider) slider.value = mult;
  updateSpeed(mult);
}

function syncSpeedPresetButtons() {
  document.querySelectorAll(".speed-preset-btn").forEach(btn => {
    const isActive = Math.abs(timeSpeed - parseFloat(btn.getAttribute("data-speed"))) < 0.01;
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
  const btnStars = document.getElementById("btn-bg-stars"), btnBlack = document.getElementById("btn-bg-black");
  if (btnStars && btnBlack) {
    btnStars.className = showStarfield ? "py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all flex items-center justify-center gap-1.5" : "py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all flex items-center justify-center gap-1.5";
    btnBlack.className = !showStarfield ? "py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all flex items-center justify-center gap-1.5" : "py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all flex items-center justify-center gap-1.5";
  }
  const bgColor = showStarfield ? "#010206" : "#000000";
  document.documentElement.style.backgroundColor = bgColor;
  document.body.style.backgroundColor = bgColor;
  if (renderer3D) renderer3D.setClearColor(showStarfield ? 0x010206 : 0x000000, 1);
  if (starGroup3D) starGroup3D.visible = showStarfield;
  if (galaxyGroup3D) galaxyGroup3D.visible = showStarfield;
}

function setRealisticLighting(enabled) {
  realisticLighting = !!enabled;
  const btnNormal = document.getElementById("btn-light-normal"), btnRealistic = document.getElementById("btn-light-realistic");
  if (btnNormal && btnRealistic) {
    btnNormal.className = !realisticLighting ? "py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all" : "py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all";
    btnRealistic.className = realisticLighting ? "py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all" : "py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all";
  }
  apply3DLightingSettings();
}

function apply3DLightingSettings() {
  if (!systemsData[currentSystemId]) return;
  if (ambientLight3D) ambientLight3D.intensity = realisticLighting ? 0.15 : 1.35;
  if (dirLight3D) dirLight3D.intensity = realisticLighting ? 0.0 : 0.65;
  if (starLight3D) { starLight3D.color.setHex(0xffffff); starLight3D.intensity = realisticLighting ? 2.4 : 1.5; }
  if (starGlowMesh3D) starGlowMesh3D.visible = false;
  planetMeshes3D.forEach(item => {
    if (item.mesh?.material) { item.mesh.material.roughness = realisticLighting ? 0.85 : 0.65; item.mesh.material.metalness = realisticLighting ? 0.03 : 0.05; item.mesh.material.needsUpdate = true; }
  });
}

function toggleSystemSidebar(forceState) {
  const sidebar = document.getElementById("system-sidebar"), toggleBtn = document.getElementById("btn-toggle-systems");
  if (!sidebar) return;
  isSystemSidebarOpen = forceState !== undefined ? !!forceState : sidebar.classList.contains("hidden");
  sidebar.classList.toggle("hidden", !isSystemSidebarOpen);
  sidebar.classList.toggle("flex", isSystemSidebarOpen);
  if (toggleBtn) {
    toggleBtn.className = isSystemSidebarOpen
      ? "px-2.5 py-1.5 rounded-lg bg-blue-600/50 hover:bg-blue-600/70 border border-blue-400/60 text-white text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 transition-all"
      : "px-2.5 py-1.5 rounded-lg bg-blue-600/30 hover:bg-blue-600/50 border border-blue-500/40 text-blue-300 text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 transition-all";
  }
}

// --- True Astronomical Scale & Keplerian Elliptical Orbit Helpers ---
function getActiveEccentricity(p) { return !p ? 0 : (isRealisticScale ? (p._realEccentricity ?? p._eccentricity ?? 0) : (p._schematicEccentricity ?? p._eccentricity ?? 0)); }
function getAuScale(sys) { return sys._safeRealAuScale || SAFE_AU_BASE_PX; }
function getStarBaseRadius(sys) { return !isRealisticScale ? (sys.star._safeSchematicRadius || Number(sys.star.radius) || 20) : (sys.star._parsedSolarR ?? parseStarSolarRadius(sys)) * SAFE_SOLAR_RADIUS_PX; }
function getPlanetSchematicSize(p) { return p._safeSchematicSize !== undefined ? p._safeSchematicSize : (Number(p.size) || 6); }
function getPlanetRealRadius(p, sys) {
  const rawR = (p._parsedEarthR ?? parsePlanetEarthRadius(p)) * SAFE_EARTH_RADIUS_PX;
  return sys ? Math.min(rawR, getStarBaseRadius(sys) * (p.hasRing ? 0.08 : 0.095)) : rawR;
}
function getPlanetSemiMajorAxis(sys, p) {
  const starR = getStarBaseRadius(sys), ringMult = p.hasRing ? 2.25 : 1.15, ecc = getActiveEccentricity(p);
  if (!isRealisticScale) return Math.max(p._safeSchematicDist ?? Number(p.dist), (starR + getPlanetSchematicSize(p) * ringMult + 14) / Math.max(0.15, 1 - ecc));
  return Math.max((p._resolvedAU || resolvePlanetAU(sys, p)) * getAuScale(sys), (starR + getPlanetRealRadius(p, sys) * ringMult + Math.max(4, starR * 0.12)) / Math.max(0.15, 1 - ecc));
}
function getEllipticalRadiusAtAngle(semiMajorA, ecc, omegaRad, theta) {
  if (!ecc || ecc <= 0.0001) return semiMajorA;
  return (semiMajorA * (1 - ecc * ecc)) / Math.max(0.05, 1 + ecc * Math.cos(theta - omegaRad));
}
function getPlanetDist(sys, p, angleOverride) { return getEllipticalRadiusAtAngle(getPlanetSemiMajorAxis(sys, p), getActiveEccentricity(p), p._omegaRad || 0, angleOverride !== undefined ? angleOverride : (p.angle || 0)); }
function getPlanetPosition3D(sys, p, angleOverride, targetVec) {
  const theta = angleOverride !== undefined ? angleOverride : (p.angle || 0), r = getPlanetDist(sys, p, theta), inc = p._incRad || 0;
  const x = Math.cos(theta) * r, y = Math.sin(theta - (p._omegaRad || 0)) * r * Math.sin(inc), z = Math.sin(theta) * r * Math.cos(inc);
  if (targetVec) { targetVec.set(x, y, z); return targetVec; }
  return new THREE.Vector3(x, y, z);
}
function getBeltParticleDist(sys, au) { return isRealisticScale ? au * getAuScale(sys) : auToSchematicDistance(sys, au); }
function getAsteroidInstanceScale3D(sys, pt) {
  const starR = starMesh3D ? (starMesh3D.userData.baseRadius || 15) : 15;
  return pt.size * (!isRealisticScale ? 0.68 : Math.max(0.0025, Math.min(0.022, starR * 0.008)));
}

function autoFitCameraForSystem() {
  const sys = systemsData[currentSystemId];
  if (!sys || !sys.planets?.length) return;
  panX = 0; panY = 0;
  if (!isRealisticScale) {
    zoom2D = 1;
    if (camera3D && controls3D) { camera3D.position.set(0, 450, 650); controls3D.target.set(0, 0, 0); controls3D.update(); }
    return;
  }
  const starR = getStarBaseRadius(sys), targetStarScreenR = 36;
  zoom2D = Math.max(0.02, Math.min(120.0, targetStarScreenR / Math.max(0.1, starR)));
  if (camera3D && controls3D) {
    const fitDist3D = Math.max(1.0, Math.min(90000, (starR * Math.max(200, window.innerHeight * 0.5)) / (targetStarScreenR * Math.tan((camera3D.fov * Math.PI) / 360))));
    camera3D.position.set(0, fitDist3D * 0.48, fitDist3D * 0.88); controls3D.target.set(0, 0, 0); controls3D.update();
  }
}

function getHZBounds(sys) {
  if (!isRealisticScale) return { min: sys._safeHzMin ?? sys.hzMin, max: sys._safeHzMax ?? sys.hzMax };
  const scale = getAuScale(sys);
  if (sys.hzMinAU !== undefined && sys.hzMaxAU !== undefined) return { min: sys.hzMinAU * scale, max: sys.hzMaxAU * scale };
  return { min: sys.hzMin * (scale / 135), max: sys.hzMax * (scale / 135) };
}

// --- Tracking Helpers ---
function isObjectTracked(obj) { return !!(trackedObject && obj && (trackedObject === obj || (trackedObject.id && obj.id && trackedObject.id === obj.id))); }

function updateOrbitHighlight3D() {
  orbitLines3D.forEach(line => {
    const isHighlighted = (trackedObject && trackedObject.id === line.userData.planetId) || (selectedObject && selectedObject.id === line.userData.planetId);
    line.material.color.setHex(isHighlighted ? 0x38bdf8 : (line.userData.habitable ? 0x4ade80 : 0x93c5fd));
    line.material.opacity = isHighlighted ? (showOrbits ? 0.96 : 0.8) : (showOrbits ? (line.userData.habitable ? 0.52 : 0.30) : 0);
  });
}

function zoomCameraToTrackedObject(obj) {
  if (!obj) return;
  const sys = systemsData[currentSystemId];
  if (!sys) return;
  const isStar = obj === sys.star, starBaseR = getStarBaseRadius(sys);
  const objRadius2D = isStar ? (isRealisticScale ? starBaseR : Math.min(24, Math.max(16, starBaseR))) : (isRealisticScale ? getPlanetRealRadius(obj, sys) : getPlanetSchematicSize(obj));
  const objRadius3D = isStar ? (isRealisticScale ? starBaseR : starBaseR * 0.7) : (isRealisticScale ? getPlanetRealRadius(obj, sys) : getPlanetSchematicSize(obj) * 0.48);
  const targetScreenRadius = isStar ? 46 : 28;
  if (objRadius2D > 0) zoom2D = Math.max(0.05, Math.min(2000.0, targetScreenRadius / objRadius2D));
  if (camera3D && controls3D) {
    const targetPos = isStar ? new THREE.Vector3(0, 0, 0) : getPlanetPosition3D(sys, obj, obj.angle);
    const clampedCamDist = Math.max(0.008, Math.min(90000, (Math.max(0.001, objRadius3D) * Math.max(240, window.innerHeight * 0.5)) / (targetScreenRadius * Math.tan((camera3D.fov * Math.PI) / 360))));
    const viewAngle = isStar ? 0 : (obj.angle + Math.PI * 0.5);
    lastTrackedPos3D.copy(targetPos); controls3D.target.copy(targetPos);
    camera3D.position.set(targetPos.x + Math.cos(viewAngle) * clampedCamDist * 0.94, targetPos.y + clampedCamDist * 0.34, targetPos.z + Math.sin(viewAngle) * clampedCamDist * 0.94);
    controls3D.update();
  }
}

function startTracking(obj) { if (!obj) return; trackedObject = obj; zoomCameraToTrackedObject(obj); updateTrackingUI(); }
function stopTracking() { trackedObject = null; updateTrackingUI(); }
function toggleTrackObject(event, obj) { if (event) event.stopPropagation(); if (isObjectTracked(obj)) stopTracking(); else startTracking(obj); }
function toggleTrackSelected() { if (selectedObject) toggleTrackObject(null, selectedObject); }

function updateTrackingUI() {
  const sys = systemsData[currentSystemId];
  const banner = document.getElementById("tracking-status-banner"), targetNameEl = document.getElementById("tracking-target-name");
  if (banner && targetNameEl) {
    if (trackedObject && sys) { banner.classList.remove("hidden"); targetNameEl.innerText = trackedObject === sys.star ? getDisplayStarName(sys) : getDisplayPlanetName(trackedObject); }
    else banner.classList.add("hidden");
  }
  const drawerBtn = document.getElementById("btn-track-drawer"), drawerBtnText = document.getElementById("btn-track-drawer-text");
  if (drawerBtn && drawerBtnText) {
    const active = !!(selectedObject && isObjectTracked(selectedObject));
    drawerBtn.className = active ? "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1 bg-emerald-600 border-emerald-400 text-white track-glow" : "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1 bg-slate-800 hover:bg-emerald-600/30 border-slate-700 text-slate-300 hover:text-emerald-300";
    drawerBtnText.innerText = active ? t("trackingBtn") : t("trackBtn");
  }
  updateOrbitHighlight3D();
  renderPlanetSelectorStrip();
}

// --- Initialization ---
function bootstrapEngine() {
  try { startPreloaderSequence(); } catch (e) { console.error(e); forceDismissPreloader(); }
  try { injectGravityGridButton(); } catch (e) { console.error(e); }
  try { injectOrbitRulerButton(); } catch (e) { console.error(e); }
  try { toggleSystemSidebar(isSystemSidebarOpen); } catch (e) { console.error(e); }
  try { syncToolbarStates(); } catch (e) { console.error(e); }
  try { init2D(); } catch (e) { console.error("init2D error:", e); }
  try { init3D(); } catch (e) { console.error("init3D error:", e); }
  try { setStarfieldMode(showStarfield); } catch (e) { console.error(e); }
  try { setRealisticLighting(realisticLighting); } catch (e) { console.error(e); }
  try { setLanguage(currentLang); } catch (e) { console.error(e); }
  try { selectSystem(systemsData["sol"] ? "sol" : Object.keys(systemsData)[0]); } catch (e) { console.error("selectSystem error:", e); }
  try { setupEventListeners(); } catch (e) { console.error(e); }

  lastFrameTime = performance.now();
  requestAnimationFrame(animate);
}

if (document.readyState === "loading") window.addEventListener("DOMContentLoaded", bootstrapEngine);
else bootstrapEngine();

function deleteCustomSystem(event, systemId) {
  event.stopPropagation();
  const sys = systemsData[systemId];
  if (!sys?.isCustom || !confirm(t("deleteConfirm"))) return;
  delete systemsData[systemId];
  const customOnly = {};
  Object.keys(systemsData).forEach(k => { if (systemsData[k].isCustom) customOnly[k] = systemsData[k]; });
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

  const makePill = (obj, type, labelText, colorHex, isHabitable) => {
    const isSelected = selectedObject && (type === "star" ? selectedObject === obj : selectedObject.id === obj.id);
    const isTracked = isObjectTracked(obj);
    const pill = document.createElement("div");
    pill.className = `px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 whitespace-nowrap transition-all border cursor-pointer ${
      isTracked ? "bg-emerald-950/80 border-emerald-400 text-emerald-200 font-semibold track-glow"
        : isSelected ? (type === "star" ? "bg-amber-500/30 border-amber-400 text-white font-semibold shadow-md" : "bg-blue-600/40 border-blue-400 text-white font-semibold shadow-md")
          : (type === "star" ? "bg-slate-900/70 border-slate-700/60 text-amber-300 hover:bg-slate-800 hover:text-white" : "bg-slate-900/70 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white")
    }`;
    pill.onclick = () => showInfoDrawer(obj, type);

    const dot = document.createElement("span");
    dot.className = "w-2.5 h-2.5 rounded-full flex-shrink-0";
    dot.style.backgroundColor = colorHex;
    if (type === "star") dot.style.boxShadow = `0 0 6px ${colorHex}`;

    const nameSpan = document.createElement("span");
    nameSpan.textContent = labelText;

    pill.appendChild(dot); pill.appendChild(nameSpan);
    if (isHabitable) {
      const leaf = document.createElement("i");
      leaf.className = "fa-solid fa-leaf text-[9px] text-emerald-400";
      leaf.title = "Habitable Zone";
      pill.appendChild(leaf);
    }

    const trackBtn = document.createElement("button");
    trackBtn.type = "button";
    trackBtn.className = `ml-1 w-5 h-5 rounded flex items-center justify-center transition-all ${isTracked ? "bg-emerald-500 text-slate-950" : "bg-slate-800/90 text-slate-400 hover:bg-emerald-600/40 hover:text-emerald-300"}`;
    trackBtn.innerHTML = `<i class="fa-solid fa-crosshairs text-[10px]"></i>`;
    trackBtn.onclick = (e) => toggleTrackObject(e, obj);
    pill.appendChild(trackBtn);
    strip.appendChild(pill);
  };

  makePill(sys.star, "star", getDisplayStarName(sys), sys.star.color, false);
  const divider = document.createElement("div");
  divider.className = "h-4 w-px bg-slate-700/70 mx-0.5 flex-shrink-0";
  strip.appendChild(divider);
  sys.planets.forEach(p => makePill(p, "planet", getDisplayPlanetName(p), p.color, p.habitable));
}

function resetAllViewCameras() {
  isDragging2D = false; isTouchPanning2D = false; isTouchPinching2D = false;
  autoFitCameraForSystem();
  updateScaleBar();
}

function selectSystem(systemId) {
  if (!systemsData[systemId]) systemId = Object.keys(systemsData)[0];
  currentSystemId = systemId; trackedObject = null;
  if (typeof renderSystemList === "function") renderSystemList();
  const sys = systemsData[systemId];
  if (!sys) return;
  calibrateSystemOrbits(sys);
  const feat = sys._featured;
  document.getElementById("header-featured-badge")?.classList.toggle("hidden", !feat);
  const subEl = document.getElementById("current-system-subtitle");
  if (subEl) {
    const yearStr = sys.discoveryYear ? ` (${sys.discoveryYear})` : "";
    subEl.innerText = systemId === "sol" ? `${t("ourSolarTag")} • 8 ${t("planetUnit")}` : feat ? `${getDisplaySystemName(sys)} • ${getFeaturedTag(feat)}${yearStr}` : `${getDisplaySystemName(sys)} • ${sys.type || ""}${yearStr}`;
  }
  sys.planets.forEach(p => { if (p.angle === undefined) p.angle = Math.random() * Math.PI * 2; });
  closeInfoDrawer();
  updateTrackingUI();
  build3DScene();
  resetAllViewCameras();
}

// --- 2D Starfield + Subtle Galaxies Background ---
function init2DStars() {
  stars2D = Array.from({ length: 260 }, (_, i) => ({
    x: Math.random() * 2000, y: Math.random() * 2000,
    radius: i % 15 === 0 ? (0.72 + Math.random() * 0.35) : (0.30 + Math.random() * 0.38),
    alpha: i % 15 === 0 ? (0.26 + Math.random() * 0.16) : (0.09 + Math.random() * 0.16),
    parallax: i % 15 === 0 ? 0.08 : 0.035,
    twinkleSpeed: 0.0014 + Math.random() * 0.0032,
    twinklePhase: Math.random() * Math.PI * 2,
    hue: i % 7 === 0 ? "186,230,253" : (i % 11 === 0 ? "253,230,138" : "255,255,255")
  }));

  galaxies2D = Array.from({ length: 9 }, (_, i) => ({
    x: Math.random() * 2000,
    y: Math.random() * 2000,
    rx: 65 + Math.random() * 110,
    ry: 18 + Math.random() * 38,
    angle: (Math.random() - 0.5) * Math.PI,
    alpha: 0.035 + Math.random() * 0.045,
    color: i % 3 === 0 ? "167,139,250" : (i % 2 === 0 ? "99,102,241" : "56,189,248")
  }));
}

function draw2DStarfield() {
  if (!showStarfield) return;
  const w = canvas2D.width, h = canvas2D.height, now = performance.now();
  const parallaxFactor = isRealisticScale ? 0.01 : 1.0;

  ctx2D.save();
  for (let i = 0; i < galaxies2D.length; i++) {
    const g = galaxies2D[i];
    const gx = (((g.x + panX * 0.02 * parallaxFactor) % (w + 260)) + (w + 260)) % (w + 260) - 130;
    const gy = (((g.y + panY * 0.02 * parallaxFactor) % (h + 260)) + (h + 260)) % (h + 260) - 130;
    ctx2D.save();
    ctx2D.translate(gx, gy);
    ctx2D.rotate(g.angle);
    const grad = ctx2D.createRadialGradient(0, 0, 2, 0, 0, g.rx);
    grad.addColorStop(0, `rgba(${g.color},${g.alpha})`);
    grad.addColorStop(0.55, `rgba(${g.color},${g.alpha * 0.35})`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx2D.scale(1, g.ry / g.rx);
    ctx2D.fillStyle = grad;
    ctx2D.beginPath();
    ctx2D.arc(0, 0, g.rx, 0, Math.PI * 2);
    ctx2D.fill();
    ctx2D.restore();
  }

  for (let i = 0; i < stars2D.length; i++) {
    const s = stars2D[i];
    const sx = (((s.x + panX * s.parallax * parallaxFactor) % w) + w) % w;
    const sy = (((s.y + panY * s.parallax * parallaxFactor) % h) + h) % h;
    const twinkle = 0.45 + 0.55 * Math.sin(now * s.twinkleSpeed + s.twinklePhase);
    ctx2D.beginPath(); ctx2D.arc(sx, sy, s.radius, 0, Math.PI * 2);
    ctx2D.fillStyle = `rgba(${s.hue}, ${Math.min(0.48, s.alpha * twinkle).toFixed(3)})`;
    ctx2D.fill();
  }
  ctx2D.restore();
}

function draw2DBeltsAndOort(sys, centerX, centerY) {
  const w = canvas2D.width, h = canvas2D.height, diag = Math.hypot(w, h) * 0.75, distToCenter = Math.hypot(centerX - w * 0.5, centerY - h * 0.5);
  if (Array.isArray(sys._belts)) {
    ctx2D.save();
    for (const belt of sys._belts) {
      for (let i = 0; i < belt.particles.length; i++) {
        const pt = belt.particles[i], rScreen = getBeltParticleDist(sys, pt.au) * zoom2D;
        if (rScreen < 6 || distToCenter - rScreen > diag || rScreen - distToCenter > diag) continue;
        const sx = centerX + Math.cos(pt.angle) * rScreen, sy = centerY + Math.sin(pt.angle) * rScreen;
        if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;
        ctx2D.globalAlpha = pt.alpha; ctx2D.fillStyle = pt.color || belt.color || "#9ca3af";
        if (pt.size < 1.15 || !pt.verts) ctx2D.fillRect(sx - pt.size * 0.5, sy - pt.size * 0.5, pt.size, pt.size);
        else {
          ctx2D.save(); ctx2D.translate(sx, sy); ctx2D.rotate(pt.rotAngle || 0); ctx2D.beginPath();
          for (let v = 0; v < pt.verts.length; v++) { const vx = pt.verts[v].cos * pt.size, vy = pt.verts[v].sin * pt.size; if (v === 0) ctx2D.moveTo(vx, vy); else ctx2D.lineTo(vx, vy); }
          ctx2D.closePath(); ctx2D.fill(); ctx2D.restore();
        }
      }
    }
    ctx2D.restore();
  }
  if (sys._oortCloud?.particles) {
    ctx2D.save(); ctx2D.fillStyle = "#bae6fd";
    for (const pt of sys._oortCloud.particles) {
      const rScreen = getBeltParticleDist(sys, pt.au) * zoom2D;
      if (rScreen < 25 || distToCenter - rScreen > diag || rScreen - distToCenter > diag) continue;
      const sx = centerX + Math.cos(pt.theta) * rScreen * Math.sin(pt.phi), sy = centerY + Math.sin(pt.theta) * rScreen * Math.sin(pt.phi);
      if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;
      ctx2D.globalAlpha = pt.alpha; ctx2D.beginPath(); ctx2D.arc(sx, sy, pt.size, 0, Math.PI * 2); ctx2D.fill();
    }
    ctx2D.restore();
  }
}

function draw2DCrispPlanetaryRings(sx, sy, sizeScreen, p) {
  if (!p.hasRing) return;
  const biome = analyzePlanetComposition(p).biome, isUranusLike = biome === "uranus" || biome === "ice_giant";
  const tilt = isUranusLike ? Math.PI * 0.44 : Math.PI / 4, aspect = isUranusLike ? 0.38 : 0.34, alphaMult = realisticLighting ? 0.62 : 0.92;
  const bands = isUranusLike
    ? [{ r: 1.55, w: 0.035, col: `rgba(186,230,253,${0.42 * alphaMult})` }, { r: 1.72, w: 0.04, col: `rgba(125,211,252,${0.52 * alphaMult})` }, { r: 1.92, w: 0.045, col: `rgba(165,243,252,${0.62 * alphaMult})` }, { r: 2.15, w: 0.065, col: `rgba(224,242,254,${0.85 * alphaMult})` }]
    : [{ r: 1.38, w: 0.055, col: `rgba(196,168,120,${0.32 * alphaMult})` }, { r: 1.50, w: 0.075, col: `rgba(232,200,142,${0.72 * alphaMult})` }, { r: 1.61, w: 0.085, col: `rgba(246,224,176,${0.88 * alphaMult})` }, { r: 1.72, w: 0.065, col: `rgba(224,188,128,${0.75 * alphaMult})` }, { r: 1.88, w: 0.075, col: `rgba(236,208,156,${0.74 * alphaMult})` }, { r: 1.99, w: 0.060, col: `rgba(218,186,134,${0.62 * alphaMult})` }, { r: 2.12, w: 0.030, col: `rgba(248,232,198,${0.78 * alphaMult})` }];
  ctx2D.save();
  for (const b of bands) {
    const rx = sizeScreen * b.r;
    if (rx < 1.2) continue;
    ctx2D.beginPath(); ctx2D.ellipse(sx, sy, rx, rx * aspect, tilt, 0, Math.PI * 2);
    ctx2D.strokeStyle = b.col; ctx2D.lineWidth = Math.max(0.65, sizeScreen * b.w); ctx2D.stroke();
  }
  ctx2D.restore();
}

function draw2DPlanetMoons(sx, sy, sizeScreen, p, rawRealRadiusScreen) {
  if (!Array.isArray(p._moons) || !p._moons.length) return;
  const planetEarthR = p._parsedEarthR || parsePlanetEarthRadius(p);
  for (const m of p._moons) {
    const orbitR = getMoonOrbitRadius(sizeScreen, planetEarthR, m, rawRealRadiusScreen);
    if (orbitR < 4.5) continue;
    const mx = sx + Math.cos(m.angle) * orbitR, my = sy + Math.sin(m.angle) * orbitR;
    const mRadius = Math.max(0.9, getMoonDisplayRadius(isRealisticScale && rawRealRadiusScreen !== undefined ? rawRealRadiusScreen : sizeScreen, planetEarthR, m));
    if (showOrbits && orbitR >= 7) {
      ctx2D.save(); ctx2D.beginPath(); ctx2D.arc(sx, sy, orbitR, 0, Math.PI * 2);
      ctx2D.strokeStyle = "rgba(203, 213, 225, 0.24)"; ctx2D.lineWidth = 0.7; ctx2D.setLineDash([2, 3]); ctx2D.stroke(); ctx2D.restore();
    }
    ctx2D.save(); ctx2D.beginPath(); ctx2D.arc(mx, my, mRadius, 0, Math.PI * 2); ctx2D.fillStyle = m.color || "#cbd5e1"; ctx2D.fill(); ctx2D.restore();
    if (showLabels && orbitR >= 22) {
      ctx2D.save(); ctx2D.fillStyle = "rgba(203, 213, 225, 0.78)"; ctx2D.font = "9px Sarabun, sans-serif"; ctx2D.textAlign = "center";
      ctx2D.fillText(m.name, mx, my + mRadius + 10); ctx2D.restore();
    }
  }
}

// --- 2D Engine ---
function init2D() {
  canvas2D = document.getElementById("solar2dCanvas");
  if (!canvas2D) return;
  ctx2D = canvas2D.getContext("2d");
  init2DStars(); resize2DCanvas();
  window.addEventListener("resize", resize2DCanvas);
  window.addEventListener("orientationchange", () => setTimeout(resize2DCanvas, 120));

  canvas2D.addEventListener("mousedown", e => { isDragging2D = true; dragMovedDist = 0; dragStartX = e.clientX - panX; dragStartY = e.clientY - panY; });
  window.addEventListener("mousemove", e => {
    if (!isDragging2D) return;
    const nx = e.clientX - dragStartX, ny = e.clientY - dragStartY;
    dragMovedDist += Math.hypot(nx - panX, ny - panY); panX = nx; panY = ny;
    if (trackedObject && dragMovedDist > 8) stopTracking();
  });
  window.addEventListener("mouseup", () => { isDragging2D = false; });
  canvas2D.addEventListener("wheel", e => { e.preventDefault(); zoom2D = Math.max(0.0001, Math.min(2000.0, zoom2D * (e.deltaY < 0 ? 1.15 : 0.87))); }, { passive: false });
  canvas2D.addEventListener("click", handle2DClick);

  canvas2D.addEventListener("touchstart", e => {
    e.preventDefault();
    if (e.touches.length === 1) { isTouchPanning2D = true; isTouchPinching2D = false; touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY; touchMovedDist = 0; }
    else if (e.touches.length === 2) {
      isTouchPanning2D = false; isTouchPinching2D = true; touchMovedDist = 999;
      const [t1, t2] = e.touches;
      lastPinchDist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      lastPinchCenterX = (t1.clientX + t2.clientX) / 2; lastPinchCenterY = (t1.clientY + t2.clientY) / 2;
    }
  }, { passive: false });

  canvas2D.addEventListener("touchmove", e => {
    e.preventDefault();
    if (e.touches.length === 1 && isTouchPanning2D) {
      const curX = e.touches[0].clientX, curY = e.touches[0].clientY;
      touchMovedDist += Math.hypot(curX - touchStartX, curY - touchStartY);
      panX += curX - touchStartX; panY += curY - touchStartY; touchStartX = curX; touchStartY = curY;
      if (trackedObject && touchMovedDist > 8) stopTracking();
    } else if (e.touches.length === 2) {
      const [t1, t2] = e.touches, dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const centerX = (t1.clientX + t2.clientX) / 2, centerY = (t1.clientY + t2.clientY) / 2;
      if (!isTouchPinching2D) { isTouchPinching2D = true; isTouchPanning2D = false; lastPinchDist = dist; lastPinchCenterX = centerX; lastPinchCenterY = centerY; return; }
      if (lastPinchDist > 0) {
        const newZoom = Math.max(0.0001, Math.min(2000.0, zoom2D * (dist / lastPinchDist)));
        const worldX = (lastPinchCenterX - (canvas2D.width / 2 + panX)) / zoom2D, worldY = (lastPinchCenterY - (canvas2D.height / 2 + panY)) / zoom2D;
        panX = centerX - canvas2D.width / 2 - worldX * newZoom; panY = centerY - canvas2D.height / 2 - worldY * newZoom; zoom2D = newZoom;
      }
      lastPinchDist = dist; lastPinchCenterX = centerX; lastPinchCenterY = centerY;
    }
  }, { passive: false });

  const endTouch2D = e => {
    if (e.touches.length === 0) {
      if (isTouchPanning2D && !isTouchPinching2D && touchMovedDist <= 8) select2DAtScreenPos(touchStartX, touchStartY);
      isTouchPanning2D = false; isTouchPinching2D = false; lastPinchDist = 0;
    } else if (e.touches.length === 1) { isTouchPinching2D = false; isTouchPanning2D = true; touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY; }
  };
  canvas2D.addEventListener("touchend", endTouch2D);
  canvas2D.addEventListener("touchcancel", endTouch2D);
}

function resize2DCanvas() {
  if (!canvas2D) return;
  canvas2D.width = Math.max(1, Math.floor(window.innerWidth || document.documentElement.clientWidth || 1024));
  canvas2D.height = Math.max(1, Math.floor(window.innerHeight || document.documentElement.clientHeight || 768));
}

function drawCrispScreenOrbit2D(centerX, centerY, screenRadius, strokeStyle, lineWidthPx) {
  const w = canvas2D.width, h = canvas2D.height, diag = Math.hypot(w, h) * 0.65, distToCenter = Math.hypot(centerX - w * 0.5, centerY - h * 0.5);
  if (screenRadius < 0.5 || distToCenter - screenRadius > diag || screenRadius - distToCenter > diag) return;
  ctx2D.save(); ctx2D.strokeStyle = strokeStyle; ctx2D.lineWidth = lineWidthPx;
  if (screenRadius < 2600) ctx2D.setLineDash([6, 5]);
  ctx2D.beginPath();
  if (screenRadius > 2200) {
    const baseAngle = Math.atan2(h * 0.5 - centerY, w * 0.5 - centerX), halfSpan = Math.min(Math.PI, diag / screenRadius + 0.08);
    const steps = 220;
    for (let i = 0; i <= steps; i++) { const a = baseAngle - halfSpan + halfSpan * 2 * (i / steps), px = centerX + Math.cos(a) * screenRadius, py = centerY + Math.sin(a) * screenRadius; if (i === 0) ctx2D.moveTo(px, py); else ctx2D.lineTo(px, py); }
  } else ctx2D.arc(centerX, centerY, screenRadius, 0, Math.PI * 2);
  ctx2D.stroke(); ctx2D.restore();
}

function drawEllipticalOrbit2D(centerX, centerY, semiMajorScreen, ecc, omegaRad, strokeStyle, lineWidthPx) {
  if (!ecc || ecc <= 0.0005) { drawCrispScreenOrbit2D(centerX, centerY, semiMajorScreen, strokeStyle, lineWidthPx); return; }
  const w = canvas2D.width, h = canvas2D.height, maxR = semiMajorScreen * (1 + ecc), minR = semiMajorScreen * (1 - ecc);
  const diag = Math.hypot(w, h) * 0.72, distToCenter = Math.hypot(centerX - w * 0.5, centerY - h * 0.5);
  if (maxR < 0.5 || distToCenter - maxR > diag || minR - distToCenter > diag) return;
  ctx2D.save(); ctx2D.strokeStyle = strokeStyle; ctx2D.lineWidth = lineWidthPx;
  if (maxR < 2600) ctx2D.setLineDash([6, 5]);
  ctx2D.beginPath();
  const steps = maxR > 1800 ? 520 : 260;
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2, r = getEllipticalRadiusAtAngle(semiMajorScreen, ecc, omegaRad, theta);
    const px = centerX + Math.cos(theta) * r, py = centerY + Math.sin(theta) * r;
    if (i === 0) ctx2D.moveTo(px, py); else ctx2D.lineTo(px, py);
  }
  ctx2D.closePath(); ctx2D.stroke(); ctx2D.restore();
}

function render2D() {
  if (viewMode !== "2d" || !canvas2D || !ctx2D) return;
  if (canvas2D.width <= 1 || canvas2D.height <= 1) resize2DCanvas();
  const sys = systemsData[currentSystemId];
  if (!sys) return;

  if (trackedObject) {
    if (trackedObject === sys.star) { panX = 0; panY = 0; }
    else { const dist = getPlanetDist(sys, trackedObject); panX = -Math.cos(trackedObject.angle) * dist * zoom2D; panY = -Math.sin(trackedObject.angle) * dist * zoom2D; }
  }

  ctx2D.fillStyle = showStarfield ? "#010206" : "#000000";
  ctx2D.fillRect(0, 0, canvas2D.width, canvas2D.height);
  draw2DStarfield();

  const centerX = canvas2D.width / 2 + panX, centerY = canvas2D.height / 2 + panY;
  const starBaseR = getStarBaseRadius(sys), starRadiusScreen = isRealisticScale ? starBaseR * zoom2D : Math.min(24, Math.max(16, starBaseR)) * zoom2D;

  draw2DGravityGrid(sys, centerX, centerY, starRadiusScreen);

  if (showHabitableZone) {
    const hz = getHZBounds(sys);
    if (hz.min && hz.max) {
      const rInner = hz.min * zoom2D, rOuter = hz.max * zoom2D, diag = Math.hypot(canvas2D.width, canvas2D.height) * 0.7, distToCenter = Math.hypot(centerX - canvas2D.width * 0.5, centerY - canvas2D.height * 0.5);
      if (rOuter > 1 && distToCenter - rOuter < diag && rInner - distToCenter < diag) {
        ctx2D.save(); ctx2D.beginPath(); ctx2D.arc(centerX, centerY, Math.max(0, rOuter), 0, Math.PI * 2);
        if (rInner > 0.5) ctx2D.arc(centerX, centerY, rInner, 0, Math.PI * 2, true);
        ctx2D.fillStyle = "rgba(16, 185, 129, 0.22)"; ctx2D.fill("evenodd");
        ctx2D.strokeStyle = "rgba(52, 211, 153, 0.58)"; ctx2D.lineWidth = 1.4; ctx2D.setLineDash([5, 5]);
        if (rInner > 0.5) { ctx2D.beginPath(); ctx2D.arc(centerX, centerY, rInner, 0, Math.PI * 2); ctx2D.stroke(); }
        ctx2D.beginPath(); ctx2D.arc(centerX, centerY, rOuter, 0, Math.PI * 2); ctx2D.stroke();
        if (showLabels && rOuter < 1400) {
          ctx2D.setLineDash([]); ctx2D.fillStyle = "rgba(110, 231, 183, 0.9)"; ctx2D.font = "11px Sarabun, sans-serif"; ctx2D.textAlign = "center";
          ctx2D.fillText(`Habitable Zone (${sys.hzMinAU || "?"}–${sys.hzMaxAU || "?"} AU)`, centerX, centerY - rOuter - 8);
        }
        ctx2D.restore();
      }
    }
  }

  draw2DBeltsAndOort(sys, centerX, centerY);

  sys.planets.forEach(p => {
    const semiMajorScreen = getPlanetSemiMajorAxis(sys, p) * zoom2D, ecc = getActiveEccentricity(p), omega = p._omegaRad || 0;
    const isHighlighted = (trackedObject && trackedObject.id === p.id) || (selectedObject && selectedObject.id === p.id);
    if (showOrbits || isHighlighted) drawEllipticalOrbit2D(centerX, centerY, semiMajorScreen, ecc, omega, isHighlighted ? "rgba(56, 189, 248, 0.9)" : (p.habitable ? "rgba(74, 222, 128, 0.45)" : "rgba(148, 163, 184, 0.25)"), isHighlighted ? 2.2 : 1);
  });

  draw2DOrbitRuler(ctx2D, sys, centerX, centerY, zoom2D, showLabels);

  if (starRadiusScreen > 0.4 && Math.hypot(centerX - canvas2D.width * 0.5, centerY - canvas2D.height * 0.5) - starRadiusScreen * 4.5 < Math.hypot(canvas2D.width, canvas2D.height)) {
    const glow = ctx2D.createRadialGradient(centerX, centerY, starRadiusScreen * 0.25, centerX, centerY, starRadiusScreen * 3.2);
    glow.addColorStop(0, colorToRgba(sys.star.color, 0.62)); glow.addColorStop(0.36, colorToRgba(sys.star.color, 0.22)); glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx2D.save(); ctx2D.beginPath(); ctx2D.arc(centerX, centerY, starRadiusScreen * 3.2, 0, Math.PI * 2); ctx2D.fillStyle = glow; ctx2D.fill(); ctx2D.restore();

    const starSprite = get2DStarPlasmaSprite(sys.star.color), drawR = Math.max(2, starRadiusScreen);
    ctx2D.save(); ctx2D.translate(centerX, centerY); ctx2D.rotate(performance.now() * 0.00018);
    ctx2D.drawImage(starSprite, -drawR, -drawR, drawR * 2, drawR * 2); ctx2D.restore();

    if (selectedObject === sys.star || isObjectTracked(sys.star)) {
      ctx2D.save(); ctx2D.beginPath(); ctx2D.arc(centerX, centerY, starRadiusScreen + 6, 0, Math.PI * 2);
      ctx2D.strokeStyle = isObjectTracked(sys.star) ? "#34d399" : "#fbbf24"; ctx2D.lineWidth = 2.5; ctx2D.stroke(); ctx2D.restore();
    }
    if (showLabels) {
      ctx2D.save(); ctx2D.fillStyle = sys._featured ? "#fde68a" : "#ffffff"; ctx2D.font = "bold 12px Sarabun, sans-serif"; ctx2D.textAlign = "center";
      const sName = getDisplayStarName(sys);
      ctx2D.fillText(sys._featured ? `★ ${sName}` : sName, centerX, centerY + starRadiusScreen + 16); ctx2D.restore();
    }
  }

  sys.planets.forEach(p => {
    const dist = getPlanetDist(sys, p) * zoom2D, px = centerX + Math.cos(p.angle) * dist, py = centerY + Math.sin(p.angle) * dist;
    if (px < -150 || px > canvas2D.width + 150 || py < -150 || py > canvas2D.height + 150) return;

    const rawRealRadiusScreen = getPlanetRealRadius(p, sys) * zoom2D;
    const sizeScreen = isRealisticScale ? Math.max(rawRealRadiusScreen, 2.2) : Math.max(getPlanetSchematicSize(p) * zoom2D, 2.4);

    if (p.hasRing && sizeScreen > 1.2) draw2DCrispPlanetaryRings(px, py, sizeScreen, p);
    draw2DPlanetMoons(px, py, sizeScreen, p, rawRealRadiusScreen);

    if (sizeScreen > 0.8) {
      const sprite = get2DPlanetSprite(p), comp = analyzePlanetComposition(p);
      ctx2D.save(); ctx2D.drawImage(sprite, px - sizeScreen, py - sizeScreen, sizeScreen * 2, sizeScreen * 2);
      if (realisticLighting) {
        const sunAngle = Math.atan2(centerY - py, centerX - px), lx = px + Math.cos(sunAngle) * sizeScreen * 0.45, ly = py + Math.sin(sunAngle) * sizeScreen * 0.45;
        const shadowGrad = ctx2D.createRadialGradient(lx, ly, sizeScreen * 0.12, px, py, sizeScreen * 1.15);
        shadowGrad.addColorStop(0, "rgba(0,0,0,0)"); shadowGrad.addColorStop(0.55, "rgba(2,6,18,0.22)"); shadowGrad.addColorStop(0.88, "rgba(1,3,10,0.84)"); shadowGrad.addColorStop(1, "rgba(0,0,0,0.96)");
        ctx2D.beginPath(); ctx2D.arc(px, py, sizeScreen, 0, Math.PI * 2); ctx2D.fillStyle = shadowGrad; ctx2D.fill();
      }
      if (comp.biome === "earth" || comp.biome === "ocean_world" || comp.biome === "temperate_rocky") {
        const atmo = ctx2D.createRadialGradient(px, py, sizeScreen * 0.72, px, py, sizeScreen * 1.26);
        atmo.addColorStop(0, "rgba(56,189,248,0)"); atmo.addColorStop(0.8, "rgba(56,189,248,0.24)"); atmo.addColorStop(1, "rgba(56,189,248,0)");
        ctx2D.beginPath(); ctx2D.arc(px, py, sizeScreen * 1.26, 0, Math.PI * 2); ctx2D.fillStyle = atmo; ctx2D.fill();
      }
      ctx2D.restore();
    } else {
      ctx2D.save(); ctx2D.beginPath(); ctx2D.arc(px, py, Math.max(2.0, sizeScreen), 0, Math.PI * 2); ctx2D.fillStyle = p.color; ctx2D.fill(); ctx2D.restore();
    }

    if ((selectedObject && selectedObject.id === p.id) || isObjectTracked(p)) {
      ctx2D.save(); ctx2D.beginPath(); ctx2D.arc(px, py, Math.max(6, sizeScreen + 5), 0, Math.PI * 2);
      ctx2D.strokeStyle = isObjectTracked(p) ? "#34d399" : "#ffffff"; ctx2D.lineWidth = 2; ctx2D.stroke(); ctx2D.restore();
    }
    if (showLabels) {
      ctx2D.save(); ctx2D.fillStyle = isObjectTracked(p) ? "#6ee7b7" : "#e2e8f0"; ctx2D.font = "11px Sarabun, sans-serif"; ctx2D.textAlign = "center";
      ctx2D.fillText(getDisplayPlanetName(p), px, py + Math.max(4, sizeScreen) + 13); ctx2D.restore();
    }
  });
}

function select2DAtScreenPos(clientX, clientY) {
  const sys = systemsData[currentSystemId];
  if (!sys || !canvas2D) return;
  const rect = canvas2D.getBoundingClientRect(), mx = clientX - rect.left, my = clientY - rect.top;
  const centerX = canvas2D.width / 2 + panX, centerY = canvas2D.height / 2 + panY;
  const starR = isRealisticScale ? getStarBaseRadius(sys) * zoom2D : Math.min(24, Math.max(16, getStarBaseRadius(sys))) * zoom2D;
  if (Math.hypot(mx - centerX, my - centerY) <= Math.max(18, starR + 10)) { showInfoDrawer(sys.star, "star"); return; }
  for (const p of sys.planets) {
    const dist = getPlanetDist(sys, p) * zoom2D, px = centerX + Math.cos(p.angle) * dist, py = centerY + Math.sin(p.angle) * dist;
    const pSize = isRealisticScale ? Math.max(getPlanetRealRadius(p, sys) * zoom2D, 2.2) : Math.max(getPlanetSchematicSize(p) * zoom2D, 2.4);
    if (Math.hypot(mx - px, my - py) <= Math.max(14, pSize + 8)) { showInfoDrawer(p, "planet"); return; }
  }
}

function handle2DClick(e) { if (dragMovedDist > 6) return; select2DAtScreenPos(e.clientX, e.clientY); }

// --- Soft Circular Star & Galaxy Sprite Textures for 3D Background ---
function create3DStarPointTexture() {
  const size = 32, canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 0, size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(220,235,255,0.65)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function create3DGalaxySpriteTexture(colorHex) {
  const size = 128, canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  ctx.rotate(0.45);
  ctx.scale(1.0, 0.36);
  const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, size * 0.48);
  grad.addColorStop(0, "rgba(255,255,255,0.55)");
  grad.addColorStop(0.35, colorHex || "rgba(125,211,252,0.22)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// --- 3D Engine ---
function init3D() {
  const container = document.getElementById("canvas-container-3d");
  if (!container || typeof THREE === "undefined") return;
  scene3D = new THREE.Scene();
  camera3D = new THREE.PerspectiveCamera(45, Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight), 0.005, 600000);
  camera3D.position.set(0, 450, 650);

  renderer3D = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
  renderer3D.setSize(window.innerWidth, window.innerHeight);
  renderer3D.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer3D.setClearColor(showStarfield ? 0x010206 : 0x000000, 1);
  renderer3D.toneMapping = THREE.ACESFilmicToneMapping; renderer3D.toneMappingExposure = 1.05;
  container.appendChild(renderer3D.domElement);

  controls3D = new THREE.OrbitControls(camera3D, renderer3D.domElement);
  controls3D.enableDamping = true; controls3D.dampingFactor = 0.05; controls3D.minDistance = 0.002; controls3D.maxDistance = 150000;
  controls3D.addEventListener("start", () => { if (trackedObject && controls3D.target.distanceTo(lastTrackedPos3D) > 0.5) stopTracking(); });

  ambientLight3D = new THREE.AmbientLight(0xffffff, 1.35); scene3D.add(ambientLight3D);
  dirLight3D = new THREE.DirectionalLight(0xffffff, 0.65); dirLight3D.position.set(200, 300, 200); scene3D.add(dirLight3D);
  starLight3D = new THREE.PointLight(0xffffff, 1.5, 0, 0); starLight3D.position.set(0, 0, 0); scene3D.add(starLight3D);

  // Subtle twinkling 3D starfield dome
  const starGeo = new THREE.BufferGeometry(), starPos = [], starColors = [];
  const domeRadius = 3800;
  for (let i = 0; i < 2200; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * 2.0 * Math.PI;
    const phi = Math.acos(2.0 * v - 1.0);
    const r = domeRadius * (0.95 + Math.random() * 0.1);
    starPos.push(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta)
    );
    const c = new THREE.Color(i % 9 === 0 ? 0x93c5fd : (i % 15 === 0 ? 0xfde68a : 0xe2e8f0));
    starColors.push(c.r, c.g, c.b);
  }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  starGeo.setAttribute("color", new THREE.Float32BufferAttribute(starColors, 3));
  starGroup3D = new THREE.Points(starGeo, new THREE.PointsMaterial({
    map: create3DStarPointTexture(),
    vertexColors: true,
    size: 1.25,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.30,
    depthWrite: false
  }));
  starGroup3D.frustumCulled = false;
  starGroup3D.renderOrder = -10;
  starGroup3D.visible = showStarfield;
  scene3D.add(starGroup3D);

  // Distant subtle galaxies mixed into 3D background
  galaxyGroup3D = new THREE.Group();
  galaxyGroup3D.renderOrder = -11;
  const gTexA = create3DGalaxySpriteTexture("rgba(129,140,248,0.22)");
  const gTexB = create3DGalaxySpriteTexture("rgba(56,189,248,0.18)");
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.SpriteMaterial({
      map: i % 2 === 0 ? gTexA : gTexB,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const sp = new THREE.Sprite(mat);
    const u = Math.random(), v = Math.random();
    const th = u * Math.PI * 2, ph = Math.acos(2 * v - 1), rad = 3400;
    sp.position.set(rad * Math.sin(ph) * Math.cos(th), rad * Math.cos(ph), rad * Math.sin(ph) * Math.sin(th));
    const sc = 440 + Math.random() * 540;
    sp.scale.set(sc, sc * 0.55, 1);
    galaxyGroup3D.add(sp);
  }
  galaxyGroup3D.visible = showStarfield;
  scene3D.add(galaxyGroup3D);

  raycaster3D = new THREE.Raycaster(); mouse3D = new THREE.Vector2();
  renderer3D.domElement.addEventListener("click", handle3DClick);
  window.addEventListener("resize", () => {
    if (!renderer3D || !camera3D) return;
    camera3D.aspect = Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight);
    camera3D.updateProjectionMatrix(); renderer3D.setSize(window.innerWidth, window.innerHeight);
  });
}

function build3DOrbitGeometry(sys, p, segCount) {
  const orbitPts = [];
  for (let i = 0; i < segCount; i++) {
    const theta = (i / segCount) * Math.PI * 2;
    orbitPts.push(getPlanetPosition3D(sys, p, theta));
  }
  return new THREE.BufferGeometry().setFromPoints(orbitPts);
}

function build3DScene() {
  if (!scene3D) return;
  if (starMesh3D) scene3D.remove(starMesh3D);
  if (starGlowMesh3D) scene3D.remove(starGlowMesh3D);
  if (starCoronaMesh3D) { starCoronaMesh3D.geometry?.dispose(); starCoronaMesh3D.material?.dispose(); scene3D.remove(starCoronaMesh3D); starCoronaMesh3D = null; }
  if (starLoopsGroup3D) {
    solarBundleSlots.forEach(s => { if (s.mesh) { s.mesh.geometry?.dispose(); s.mesh.material?.dispose(); } });
    solarEvents.forEach(e => { if (e.obj) { e.obj.geometry?.dispose(); e.mat?.dispose(); } });
    scene3D.remove(starLoopsGroup3D); starLoopsGroup3D = null;
  }
  if (starCmeGroup3D) { scene3D.remove(starCmeGroup3D); starCmeGroup3D = null; }
  planetMeshes3D.forEach(item => scene3D.remove(item.pivot)); planetMeshes3D = [];
  orbitLines3D.forEach(line => { line.geometry?.dispose(); line.material?.dispose(); scene3D.remove(line); }); orbitLines3D = [];
  beltPoints3D.forEach(obj => scene3D.remove(obj)); beltPoints3D = [];
  if (oortPoints3D) { scene3D.remove(oortPoints3D); oortPoints3D = null; }
  if (hzMesh3D) { scene3D.remove(hzMesh3D); hzMesh3D = null; }
  if (gravityGrid3D) { gravityGrid3D.geometry?.dispose(); gravityGrid3D.material?.dispose(); scene3D.remove(gravityGrid3D); gravityGrid3D = null; }
  clearRulerLabels3D();

  const labelsContainer = document.getElementById("labels-container-3d");
  if (labelsContainer) labelsContainer.innerHTML = "";
  planetLabels3D = [];

  const sys = systemsData[currentSystemId];
  if (!sys) return;

  const starRadius3D = getStarBaseRadius(sys), isSolSys = sys.id === "sol";

  const solarShader = createSolarSurfaceMaterial3D(sys.star.color, isSolSys);
  starSurfaceUniforms3D = solarShader.uniforms;
  starMesh3D = new THREE.Mesh(new THREE.SphereGeometry(starRadius3D, 96, 96), solarShader.material);
  starMesh3D.userData = { type: "star", data: sys.star, baseRadius: starRadius3D, colorHex: sys.star.color, isSol: isSolSys };
  starMesh3D.renderOrder = 1;
  scene3D.add(starMesh3D);

  starCoronaMesh3D = createSolarCoronaMesh3D(starRadius3D, sys.star.color, isSolSys);
  scene3D.add(starCoronaMesh3D);

  starLoopsGroup3D = new THREE.Group(); scene3D.add(starLoopsGroup3D);
  starCmeGroup3D = new THREE.Group(); scene3D.add(starCmeGroup3D);
  initSolarBundlePool(starRadius3D, sys.star.color);

  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(sys.star.color), transparent: true, opacity: 0.14, side: THREE.BackSide });
  starGlowMesh3D = new THREE.Mesh(new THREE.SphereGeometry(starRadius3D * 1.35, 32, 32), glowMat);
  starGlowMesh3D.visible = false; scene3D.add(starGlowMesh3D);

  if (labelsContainer) {
    starLabel3D = document.createElement("div");
    starLabel3D.className = `star-label-3d ${sys._featured ? "text-amber-200 font-bold" : ""}`;
    const sName = getDisplayStarName(sys);
    starLabel3D.textContent = sys._featured ? `★ ${sName}` : sName;
    labelsContainer.appendChild(starLabel3D);
  }

  const hz = getHZBounds(sys);
  if (hz.min && hz.max) {
    const hzGeo = new THREE.RingGeometry(hz.min, hz.max, 128); hzGeo.rotateX(-Math.PI / 2);
    hzMesh3D = new THREE.Mesh(hzGeo, new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide, transparent: true, opacity: 0.16, depthWrite: false }));
    hzMesh3D.visible = showHabitableZone; scene3D.add(hzMesh3D);
  }

  build3DGravityGrid(sys);

  if (Array.isArray(sys._belts)) {
    const astGeo = new THREE.DodecahedronGeometry(1, 0), posAttr = astGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i), vy = posAttr.getY(i), vz = posAttr.getZ(i);
      const jitter = 0.78 + 0.36 * hashPlanetSeed(`ast_v_${i}`);
      posAttr.setXYZ(i, vx * jitter, vy * jitter, vz * jitter);
    }
    astGeo.computeVertexNormals();

    sys._belts.forEach(belt => {
      const count = belt.particles.length, isIce = Boolean(belt.isKuiper);
      const inst = new THREE.InstancedMesh(astGeo, new THREE.MeshStandardMaterial({ map: get3DAsteroidTexture(isIce), color: isIce ? 0xdbeafe : 0xd6cfc7, roughness: isIce ? 0.65 : 0.90, metalness: 0.06 }), count);
      const dummy = new THREE.Object3D(), colTmp = new THREE.Color();
      belt.particles.forEach((pt, idx) => {
        const r = getBeltParticleDist(sys, pt.au), sc = getAsteroidInstanceScale3D(sys, pt);
        dummy.position.set(Math.cos(pt.angle) * r, pt.inclinationY * r * 0.22, Math.sin(pt.angle) * r);
        dummy.rotation.set(pt.rotAngle, pt.rotAngle * 0.7, pt.rotAngle * 0.4);
        dummy.scale.set(sc * pt.scaleX, sc * pt.scaleY, sc * pt.scaleZ);
        dummy.updateMatrix(); inst.setMatrixAt(idx, dummy.matrix);
        colTmp.set(pt.color || belt.color || "#9ca3af"); inst.setColorAt(idx, colTmp);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.userData = { belt }; scene3D.add(inst); beltPoints3D.push(inst);
    });
  }

  if (sys._oortCloud?.particles) {
    const ocGeo = new THREE.BufferGeometry(), ocPos = [];
    sys._oortCloud.particles.forEach(pt => { const r = getBeltParticleDist(sys, pt.au); ocPos.push(pt.nx * r, pt.ny * r, pt.nz * r); });
    ocGeo.setAttribute("position", new THREE.Float32BufferAttribute(ocPos, 3));
    oortPoints3D = new THREE.Points(ocGeo, new THREE.PointsMaterial({ color: 0xbae6fd, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.32 }));
    scene3D.add(oortPoints3D);
  }

  sys.planets.forEach(p => {
    const pivot = new THREE.Group(), baseSize = isRealisticScale ? getPlanetRealRadius(p, sys) : getPlanetSchematicSize(p) * 0.48;
    const comp = analyzePlanetComposition(p), planetTex = get3DPlanetTexture(p);

    const mesh = new THREE.Mesh(new THREE.SphereGeometry(baseSize, 48, 48), new THREE.MeshStandardMaterial({ map: planetTex, roughness: realisticLighting ? 0.85 : 0.65, metalness: realisticLighting ? 0.03 : 0.05 }));
    mesh.userData = { type: "planet", data: p }; pivot.add(mesh);

    let cloudMesh = null;
    if (comp.biome === "earth" || comp.biome === "ocean_world") {
      cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(baseSize * 1.018, 36, 36), new THREE.MeshStandardMaterial({ map: get3DEarthCloudTexture(), transparent: true, opacity: comp.biome === "earth" ? 0.65 : 0.35, depthWrite: false }));
      pivot.add(cloudMesh);
    }

    let atmoMesh = null;
    if (comp.biome === "earth" || comp.biome === "ocean_world" || comp.biome === "temperate_rocky" || comp.biome === "ice_giant" || comp.biome === "neptune" || comp.biome === "uranus") {
      const atmoColor = comp.biome === "uranus" ? 0x99f6e4 : (comp.biome === "neptune" || comp.biome === "ice_giant" ? 0x60a5fa : 0x38bdf8);
      atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(baseSize * 1.055, 32, 32), new THREE.MeshBasicMaterial({ color: atmoColor, transparent: true, opacity: 0.14, side: THREE.BackSide, depthWrite: false }));
      pivot.add(atmoMesh);
    }

    let ringMesh = null;
    if (p.hasRing) {
      const ringGeo = new THREE.RingGeometry(baseSize * 1.28, baseSize * 2.22, 96), pos = ringGeo.attributes.position, v3 = new THREE.Vector3(), uv = ringGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) { v3.fromBufferAttribute(pos, i); uv.setXY(i, (v3.length() - baseSize * 1.28) / (baseSize * 0.94), 0.5); }
      ringMesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: get3DPlanetaryRingTexture(p), side: THREE.DoubleSide, transparent: true, opacity: realisticLighting ? 0.72 : 0.92, depthWrite: false }));
      ringMesh.rotation.x = comp.biome === "uranus" ? Math.PI * 0.12 : Math.PI / 2.6;
      ringMesh.rotation.y = comp.biome === "uranus" ? Math.PI * 0.42 : 0.18;
      pivot.add(ringMesh);
    }

    const moonEntries = [], planetEarthR = p._parsedEarthR || parsePlanetEarthRadius(p);
    if (Array.isArray(p._moons) && p._moons.length > 0) {
      p._moons.forEach(m => {
        const mRadius = Math.max(baseSize * 0.04, getMoonDisplayRadius(baseSize, planetEarthR, m));
        const mOrbitR = getMoonOrbitRadius(baseSize, planetEarthR, m);
        const mPivot = new THREE.Group(); mPivot.rotation.z = m.inc || 0;
        const mMesh = new THREE.Mesh(new THREE.SphereGeometry(mRadius, 16, 16), new THREE.MeshStandardMaterial({ color: new THREE.Color(m.color || "#cbd5e1"), roughness: 0.85, metalness: 0.04 }));
        mMesh.position.set(Math.cos(m.angle) * mOrbitR, 0, Math.sin(m.angle) * mOrbitR);
        mPivot.add(mMesh);

        const mPts = [];
        for (let s = 0; s <= 48; s++) { const a = (s / 48) * Math.PI * 2; mPts.push(new THREE.Vector3(Math.cos(a) * mOrbitR, 0, Math.sin(a) * mOrbitR)); }
        const mOrbitLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(mPts), new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.24, depthWrite: false }));
        mPivot.add(mOrbitLine); pivot.add(mPivot);
        moonEntries.push({ data: m, pivot: mPivot, mesh: mMesh, orbitLine: mOrbitLine, baseSize: mRadius, orbitRadius: mOrbitR });
      });
    }

    getPlanetPosition3D(sys, p, p.angle, pivot.position);
    scene3D.add(pivot);
    planetMeshes3D.push({ data: p, pivot, mesh, ringMesh, cloudMesh, atmoMesh, moonEntries, baseSize, currentWorldRadius: baseSize });

    const orbitLine = new THREE.LineLoop(build3DOrbitGeometry(sys, p, getActiveEccentricity(p) > 0.05 ? 240 : 128), new THREE.LineBasicMaterial({ color: p.habitable ? 0x4ade80 : 0x93c5fd, transparent: true, opacity: showOrbits ? (p.habitable ? 0.52 : 0.30) : 0, depthWrite: false }));
    orbitLine.userData = { planetId: p.id, habitable: p.habitable, lastEcc: getActiveEccentricity(p), lastScaleMode: isRealisticScale };
    scene3D.add(orbitLine); orbitLines3D.push(orbitLine);

    if (labelsContainer) {
      const lbl = document.createElement("div"); lbl.className = "planet-label-3d"; lbl.textContent = getDisplayPlanetName(p);
      labelsContainer.appendChild(lbl); planetLabels3D.push({ data: p, el: lbl });
    }
  });

  apply3DLightingSettings();
  updateOrbitHighlight3D();
  update3DOrbitRuler();
}

function update3DScene(dt) {
  if (!scene3D || !camera3D || !renderer3D) return;
  const sys = systemsData[currentSystemId];
  if (!sys) return;

  const starBaseR = getStarBaseRadius(sys), isSolSys = sys.id === "sol";

  if (starMesh3D) {
    const targetStarR = starBaseR;
    if (Math.abs((starMesh3D.userData.baseRadius || 0) - targetStarR) > 0.0001) {
      starMesh3D.geometry.dispose(); starMesh3D.geometry = new THREE.SphereGeometry(targetStarR, 96, 96);
      starMesh3D.userData.baseRadius = targetStarR;
      if (starCoronaMesh3D) { starCoronaMesh3D.geometry?.dispose(); starCoronaMesh3D.material?.dispose(); scene3D.remove(starCoronaMesh3D); starCoronaMesh3D = createSolarCoronaMesh3D(targetStarR, sys.star.color, isSolSys); scene3D.add(starCoronaMesh3D); }
      if (starLoopsGroup3D) { solarBundleSlots.forEach(s => { if (s.mesh) { starLoopsGroup3D.remove(s.mesh); s.mesh.geometry?.dispose(); s.mesh.material?.dispose(); } }); initSolarBundlePool(targetStarR, sys.star.color); }
    }
    const simDt = isPlaying ? dt * Math.min(timeSpeed, 4.0) : 0;
    if (starSurfaceUniforms3D) starSurfaceUniforms3D.t.value += simDt * 0.45;
    starMesh3D.rotation.y += simDt * 0.05;
    if (starCoronaMesh3D) {
      const camDistToSun = camera3D.position.length();
      const camFade = Math.max(0.0, Math.min(1.0, (camDistToSun - targetStarR * 1.15) / Math.max(0.001, targetStarR * 1.8)));
      starCoronaMesh3D.material.uniforms.t.value += simDt * 0.45;
      starCoronaMesh3D.material.uniforms.uCamFade.value = camFade;
      starCoronaMesh3D.visible = camFade > 0.02;
    }
    if (starLoopsGroup3D) starLoopsGroup3D.children.forEach(obj => { if (obj.material?.uniforms?.t) obj.material.uniforms.t.value += simDt * 0.45; });
    if (isPlaying) stepSolarActivity(simDt, targetStarR, sys.star.color);
  }

  if (starGroup3D && isPlaying) starGroup3D.rotation.y += dt * 0.0012 * Math.min(timeSpeed, 5);
  if (galaxyGroup3D && isPlaying) galaxyGroup3D.rotation.y += dt * 0.0006 * Math.min(timeSpeed, 5);

  if (hzMesh3D) {
    hzMesh3D.visible = showHabitableZone;
    const hz = getHZBounds(sys);
    if (hz.min && hz.max && Math.abs((hzMesh3D.userData.lastMin || 0) - hz.min) > 0.01) {
      hzMesh3D.geometry.dispose(); hzMesh3D.geometry = new THREE.RingGeometry(hz.min, hz.max, 128); hzMesh3D.geometry.rotateX(-Math.PI / 2);
      hzMesh3D.userData.lastMin = hz.min;
    }
  }

  if (beltPoints3D.length > 0 && sys._belts) {
    const dummy = new THREE.Object3D();
    beltPoints3D.forEach((inst, bIdx) => {
      const belt = sys._belts[bIdx];
      if (!belt) return;
      inst.visible = !isRealisticScale || (camera3D.position.length() < 9000);
      if (!inst.visible) return;
      belt.particles.forEach((pt, idx) => {
        const r = getBeltParticleDist(sys, pt.au), sc = getAsteroidInstanceScale3D(sys, pt);
        dummy.position.set(Math.cos(pt.angle) * r, pt.inclinationY * r * 0.22, Math.sin(pt.angle) * r);
        dummy.rotation.set(pt.rotAngle, pt.rotAngle * 0.7, pt.rotAngle * 0.4);
        dummy.scale.set(sc * pt.scaleX, sc * pt.scaleY, sc * pt.scaleZ);
        dummy.updateMatrix(); inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
    });
  }

  if (oortPoints3D && sys._oortCloud) {
    oortPoints3D.visible = !isRealisticScale || (camera3D.position.length() > 800 && camera3D.position.length() < 45000);
    if (oortPoints3D.visible) {
      const posAttr = oortPoints3D.geometry.attributes.position;
      sys._oortCloud.particles.forEach((pt, idx) => { const r = getBeltParticleDist(sys, pt.au); posAttr.setXYZ(idx, pt.nx * r, pt.ny * r, pt.nz * r); });
      posAttr.needsUpdate = true;
    }
  }

  planetMeshes3D.forEach((item, idx) => {
    const p = item.data, targetBaseSize = isRealisticScale ? getPlanetRealRadius(p, sys) : getPlanetSchematicSize(p) * 0.48;
    if (Math.abs(item.baseSize - targetBaseSize) > 0.0001) {
      const sc = targetBaseSize / Math.max(0.0001, item.baseSize);
      item.mesh.scale.multiplyScalar(sc);
      if (item.cloudMesh) item.cloudMesh.scale.multiplyScalar(sc);
      if (item.atmoMesh) item.atmoMesh.scale.multiplyScalar(sc);
      if (item.ringMesh) item.ringMesh.scale.multiplyScalar(sc);
      item.baseSize = targetBaseSize;
    }
    item.currentWorldRadius = targetBaseSize;

    getPlanetPosition3D(sys, p, p.angle, item.pivot.position);
    item.mesh.rotation.y += isPlaying ? dt * 0.5 * Math.min(timeSpeed, 10) : 0;
    if (item.cloudMesh && isPlaying) item.cloudMesh.rotation.y += dt * 0.68 * Math.min(timeSpeed, 10);

    if (item.moonEntries?.length > 0) {
      const planetEarthR = p._parsedEarthR || parsePlanetEarthRadius(p);
      item.moonEntries.forEach(mItem => {
        const mOrbitR = getMoonOrbitRadius(targetBaseSize, planetEarthR, mItem.data);
        mItem.mesh.position.set(Math.cos(mItem.data.angle) * mOrbitR, 0, Math.sin(mItem.data.angle) * mOrbitR);
        if (Math.abs((mItem.orbitRadius || 0) - mOrbitR) > 0.0001) {
          const mPts = [];
          for (let s = 0; s <= 48; s++) { const a = (s / 48) * Math.PI * 2; mPts.push(new THREE.Vector3(Math.cos(a) * mOrbitR, 0, Math.sin(a) * mOrbitR)); }
          mItem.orbitLine.geometry.dispose(); mItem.orbitLine.geometry = new THREE.BufferGeometry().setFromPoints(mPts);
          mItem.orbitRadius = mOrbitR;
        }
      });
    }

    const line = orbitLines3D[idx], ecc = getActiveEccentricity(p);
    if (line && (line.userData.lastScaleMode !== isRealisticScale || Math.abs((line.userData.lastEcc || 0) - ecc) > 0.0001)) {
      line.geometry.dispose(); line.geometry = build3DOrbitGeometry(sys, p, ecc > 0.05 ? 240 : 128);
      line.userData.lastScaleMode = isRealisticScale; line.userData.lastEcc = ecc;
    }
  });

  // Smooth adaptive near plane so close-up inspection of planets and stars never clips
  if (controls3D) {
    const camDist = camera3D.position.distanceTo(controls3D.target);
    const desiredNear = Math.max(0.0005, Math.min(2.0, camDist * 0.0025));
    if (Math.abs(camera3D.near - desiredNear) / Math.max(0.0005, desiredNear) > 0.25) {
      camera3D.near = desiredNear;
      camera3D.updateProjectionMatrix();
    }
  }

  if (trackedObject && controls3D) {
    const currentTargetPos = trackedObject === sys.star ? new THREE.Vector3(0, 0, 0) : getPlanetPosition3D(sys, trackedObject, trackedObject.angle);
    const delta = currentTargetPos.clone().sub(lastTrackedPos3D);
    controls3D.target.add(delta); camera3D.position.add(delta); lastTrackedPos3D.copy(currentTargetPos);
  }

  update3DGravityGrid();
  if (controls3D) controls3D.update();
  update3DOrbitRuler();

  const width = window.innerWidth, height = window.innerHeight;
  if (starLabel3D) {
    if (!showLabels) starLabel3D.style.display = "none";
    else { const proj = new THREE.Vector3(0, starBaseR + (isRealisticScale ? 0.2 : 6), 0).project(camera3D); if (proj.z < 1) { starLabel3D.style.display = "block"; starLabel3D.style.left = `${(proj.x * 0.5 + 0.5) * width}px`; starLabel3D.style.top = `${(-proj.y * 0.5 + 0.5) * height}px`; } else starLabel3D.style.display = "none"; }
  }
  planetLabels3D.forEach((item, idx) => {
    if (!showLabels) { item.el.style.display = "none"; return; }
    const pm = planetMeshes3D[idx]; if (!pm) return;
    const proj = pm.pivot.position.clone(); proj.y += pm.currentWorldRadius + (isRealisticScale ? 0.05 : 4); proj.project(camera3D);
    if (proj.z < 1) { item.el.style.display = "block"; item.el.style.left = `${(proj.x * 0.5 + 0.5) * width}px`; item.el.style.top = `${(-proj.y * 0.5 + 0.5) * height}px`; } else item.el.style.display = "none";
  });

  renderer3D.render(scene3D, camera3D);
}

function handle3DClick(e) {
  if (!camera3D || !scene3D) return;
  const rect = renderer3D.domElement.getBoundingClientRect();
  mouse3D.x = ((e.clientX - rect.left) / rect.width) * 2 - 1; mouse3D.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster3D.setFromCamera(mouse3D, camera3D);
  const targets = [starMesh3D, ...planetMeshes3D.map(p => p.mesh)].filter(Boolean);
  const hits = raycaster3D.intersectObjects(targets, false);
  if (hits.length > 0) { const hitObj = hits[0].object.userData; if (hitObj?.type && hitObj?.data) showInfoDrawer(hitObj.data, hitObj.type); }
}

// --- Info Drawer ---
function showInfoDrawer(item, type) {
  selectedObject = item;
  const drawer = document.getElementById("info-drawer"), sys = systemsData[currentSystemId];
  if (!drawer || !sys) return;
  drawer.classList.remove("translate-x-full");
  document.getElementById("info-type-badge").innerText = type === "star" ? t("starBadge") : t("planetBadge");
  document.getElementById("info-name").innerText = type === "star" ? getDisplayStarName(sys) : getDisplayPlanetName(item);
  document.getElementById("info-desc").innerText = getDisplayDesc(item, sys);
  document.getElementById("info-mass").innerText = item.mass || "-";
  document.getElementById("info-radius").innerText = type === "star" ? (item.displayRadius || `${(item.realRadiusSolar || 1).toFixed(2)} R☉`) : (item.radius || `${(item.realRadiusEarth || 1).toFixed(2)} R⊕`);
  document.getElementById("info-period").innerText = type === "star" ? "-" : (item.periodDays ? `${item.periodDays} ${t("daysUnit")}` : "-");
  document.getElementById("info-temp").innerText = item.temp || "-";
  document.getElementById("info-distance").innerText = getDisplayDistance(item, type, sys);
  document.getElementById("info-rotation").innerText = getDisplayRotation(item, type, sys);
  document.getElementById("info-funfact").innerText = getDisplayFunFact(item, sys);

  const habBadge = document.getElementById("info-habitable-badge");
  if (type === "planet" && item.habitable) { habBadge.classList.remove("hidden"); habBadge.innerHTML = `<i class="fa-solid fa-leaf mr-1"></i>${t("habitableBadge")}`; }
  else habBadge.classList.add("hidden");

  const featBox = document.getElementById("info-featured-box"), featText = document.getElementById("info-featured-text");
  if (sys._featured && featBox && featText) { featBox.classList.remove("hidden"); featText.innerText = getFeaturedNote(sys._featured); }
  else if (featBox) featBox.classList.add("hidden");

  updateTrackingUI();
}

function closeInfoDrawer() { selectedObject = null; document.getElementById("info-drawer")?.classList.add("translate-x-full"); updateOrbitHighlight3D(); renderPlanetSelectorStrip(); }

// --- View Mode & Controls ---
function switchViewMode(mode) {
  viewMode = mode;
  const canvas2dEl = document.getElementById("solar2dCanvas"), container3dEl = document.getElementById("canvas-container-3d"), labels3dEl = document.getElementById("labels-container-3d");
  const btn2d = document.getElementById("btn-view-2d"), btn3d = document.getElementById("btn-view-3d");
  if (mode === "2d") {
    canvas2dEl?.classList.remove("hidden"); container3dEl?.classList.add("hidden"); labels3dEl?.classList.add("hidden");
    clearRulerLabels3D();
    btn2d.className = "px-2.5 md:px-3 py-1 rounded-lg font-semibold text-xs bg-blue-600 text-white shadow transition-all";
    btn3d.className = "px-2.5 md:px-3 py-1 rounded-lg font-semibold text-xs text-slate-400 hover:text-white transition-all";
  } else {
    canvas2dEl?.classList.add("hidden"); container3dEl?.classList.remove("hidden"); labels3dEl?.classList.remove("hidden");
    btn3d.className = "px-2.5 md:px-3 py-1 rounded-lg font-semibold text-xs bg-blue-600 text-white shadow transition-all";
    btn2d.className = "px-2.5 md:px-3 py-1 rounded-lg font-semibold text-xs text-slate-400 hover:text-white transition-all";
    if (renderer3D && camera3D) { renderer3D.setSize(window.innerWidth, window.innerHeight); camera3D.aspect = Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight); camera3D.updateProjectionMatrix(); }
    if (trackedObject) zoomCameraToTrackedObject(trackedObject);
    if (showOrbitRuler) update3DOrbitRuler();
  }
  updateScaleBar();
}

function togglePlayPause() { isPlaying = !isPlaying; syncToolbarStates(); }
function updateSpeed(val) { timeSpeed = parseFloat(val); syncToolbarStates(); }
function toggleScaleMode() { isRealisticScale = !isRealisticScale; syncToolbarStates(); if (trackedObject) zoomCameraToTrackedObject(trackedObject); else resetAllViewCameras(); updateScaleBar(); }
function toggleOrbits() { showOrbits = !showOrbits; syncToolbarStates(); updateOrbitHighlight3D(); }
function toggleLabels() { showLabels = !showLabels; syncToolbarStates(); if (!showLabels) clearRulerLabels3D(); }
function toggleHabitableZone() { showHabitableZone = !showHabitableZone; syncToolbarStates(); if (hzMesh3D) hzMesh3D.visible = showHabitableZone; }

function resetCamera() {
  stopTracking(); resetAllViewCameras();
  if (viewMode === "3d" && camera3D && controls3D) {
    const sys = systemsData[currentSystemId];
    if (!isRealisticScale) { camera3D.position.set(0, 450, 650); controls3D.target.set(0, 0, 0); }
    else if (sys) { const starR = getStarBaseRadius(sys), fitDist = Math.max(1.0, Math.min(90000, (starR * Math.max(200, window.innerHeight * 0.5)) / (36 * Math.tan((camera3D.fov * Math.PI) / 360)))); camera3D.position.set(0, fitDist * 0.48, fitDist * 0.88); controls3D.target.set(0, 0, 0); }
    controls3D.update();
  }
  updateScaleBar();
}

// --- Add Custom System Modal ---
function openAddSystemModal() { document.getElementById("add-system-modal")?.classList.remove("hidden"); const container = document.getElementById("modal-planets-container"); if (container && container.children.length === 0) { addPlanetRowToModal("ดาวเคราะห์หิน 1", 0.7, 6, 120, "#38bdf8", true); addPlanetRowToModal("ดาวเคราะห์แก๊ส 2", 1.8, 11, 360, "#f59e0b", false); } }
function closeAddSystemModal() { document.getElementById("add-system-modal")?.classList.add("hidden"); }
function addPlanetRowToModal(name = "", distAU = 1.0, size = 7, period = 300, color = "#38bdf8", habitable = false) {
  const container = document.getElementById("modal-planets-container");
  if (!container) return;
  const row = document.createElement("div");
  row.className = "planet-row grid grid-cols-12 gap-2 items-center bg-slate-950/70 p-2.5 rounded-lg border border-slate-800";
  row.innerHTML = `<input type="text" placeholder="ชื่อดาว" value="${name}" class="p-name col-span-3 bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-white"><input type="number" step="0.05" min="0.05" placeholder="AU" value="${distAU}" class="p-dist col-span-2 bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-white"><input type="number" step="1" min="2" max="25" placeholder="ขนาด" value="${size}" class="p-size col-span-2 bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-white"><input type="color" value="${color}" class="p-color col-span-1 h-8 w-full bg-transparent border-0 cursor-pointer"><label class="col-span-3 flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer"><input type="checkbox" class="p-hab accent-emerald-500" ${habitable ? "checked" : ""}> HZ</label><button type="button" onclick="this.parentElement.remove()" class="col-span-1 text-rose-400 hover:text-rose-300 text-xs"><i class="fa-solid fa-trash"></i></button>`;
  container.appendChild(row);
}

function handleAddSystemSubmit(e) {
  e.preventDefault();
  const sysName = document.getElementById("modal-sys-name").value.trim(), year = document.getElementById("modal-sys-year").value.trim() || "2026";
  const starName = document.getElementById("modal-star-name").value.trim() || `${sysName} A`, starColor = document.getElementById("modal-star-color").value || "#fbbf24";
  const rows = document.querySelectorAll("#modal-planets-container .planet-row"), planets = [];
  rows.forEach((row, idx) => {
    const pName = row.querySelector(".p-name").value.trim() || `${sysName} ${String.fromCharCode(98 + idx)}`, au = Math.max(0.05, parseFloat(row.querySelector(".p-dist").value) || (0.5 + idx * 0.8));
    const size = Math.max(2, Math.min(25, parseFloat(row.querySelector(".p-size").value) || 7)), color = row.querySelector(".p-color").value || "#38bdf8", hab = row.querySelector(".p-hab").checked;
    planets.push({ id: `custom_p_${Date.now()}_${idx}`, name: pName, realDistAU: au, realRadiusEarth: Number((size / 4.5).toFixed(2)), dist: Math.round(65 + idx * 45), size, periodDays: Math.round(365 * Math.pow(au, 1.5)), color, habitable: hab, angle: Math.random() * Math.PI * 2, desc: `ดาวเคราะห์ในระบบ ${sysName} ที่สร้างขึ้นเอง`, mass: `${(size / 5).toFixed(1)} M⊕`, radius: `${(size / 4.5).toFixed(2)} R⊕`, temp: hab ? "285 K" : "420 K", funFact: "ระบบดาวจำลองจากผู้ใช้" });
  });
  if (planets.length === 0) return;
  const newId = `custom_${Date.now()}`, newSys = { id: newId, name: sysName, discoveryYear: year, type: "Custom System", isCustom: true, hzMin: 90, hzMax: 170, hzMinAU: 0.85, hzMaxAU: 1.65, star: { name: starName, radius: 20, realRadiusSolar: 1.0, color: starColor, mass: "1.0 M☉", temp: "5,600 K", desc: `ดาวฤกษ์ศูนย์กลางของระบบ ${sysName}` }, planets };
  calibrateSystemOrbits(newSys); newSys._featured = getFeaturedMeta(newSys);
  systemsData[newId] = newSys;
  const customOnly = {}; Object.keys(systemsData).forEach(k => { if (systemsData[k].isCustom) customOnly[k] = systemsData[k]; });
  localStorage.setItem("custom_stellar_systems", JSON.stringify(customOnly));
  closeAddSystemModal(); if (typeof renderPrefixFilterChips === "function") renderPrefixFilterChips(); selectSystem(newId);
}

// --- Event Listeners ---
function setupEventListeners() {
  document.getElementById("system-search-input")?.addEventListener("input", e => { systemSearchQuery = e.target.value.trim().toLowerCase(); if (typeof renderSystemList === "function") renderSystemList(); });
  document.getElementById("add-system-form")?.addEventListener("submit", handleAddSystemSubmit);
  document.addEventListener("click", e => {
    const panel = document.getElementById("settings-panel"), btn = document.getElementById("btn-settings-toggle");
    if (isSettingsOpen && panel && btn && !panel.contains(e.target) && !btn.contains(e.target)) toggleSettingsPanel(false);
  });
  window.addEventListener("keydown", e => {
    if (e.code === "Space" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); togglePlayPause(); }
    if (e.key === "Escape") { closeInfoDrawer(); closeAddSystemModal(); toggleSettingsPanel(false); }
  });
}

// --- Main Loop ---
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, Math.max(0.001, (now - lastFrameTime) / 1000)); lastFrameTime = now;
  const sys = systemsData[currentSystemId];
  if (sys && isPlaying) {
    const deltaAngle = dt * timeSpeed * 0.35;
    sys.planets.forEach(p => {
      p.angle = (p.angle || 0) + getPlanetAngularSpeed(sys, p) * dt * timeSpeed * 2.4;
      if (Array.isArray(p._moons)) p._moons.forEach(m => { m.angle = (m.angle || 0) + deltaAngle * (m.speedMult || 1.0) * 0.14; });
    });
    if (Array.isArray(sys._belts)) sys._belts.forEach(belt => belt.particles.forEach(pt => { pt.angle += dt * timeSpeed * (belt.speed || 0.02) * (pt.speedMult || 1); pt.rotAngle = (pt.rotAngle || 0) + dt * timeSpeed * (pt.rotSpeed || 0.4); }));
  }
  if (viewMode === "2d") render2D(); else update3DScene(dt);
  updateScaleBar();
}
```[cite: 66]

### `index.html` (คงโครงสร้างและการผูกไฟล์ไว้เหมือนเดิม)

```html
<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Habitable Zone Explorer — NASA Exoplanet Archive</title>

  <!-- Tailwind CSS -->
  <script src="https://cdn.tailwindcss.com"></script>

  <!-- FontAwesome -->
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" />

  <!-- Google Fonts (Sarabun + Space Grotesk) -->
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@300;400;500;600;700&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet" />

  <!-- Three.js & OrbitControls -->
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>

  <!-- Custom Styles -->
  <link rel="stylesheet" href="style.css?v=2026_104" />
</head>
<body class="bg-[#010206] text-slate-100 overflow-hidden select-none">

  <!-- Full-Screen Preloader Overlay -->
  <div id="hz-preloader" class="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#020617] transition-opacity duration-500">
    <div class="relative flex items-center justify-center w-28 h-28 mb-6">
      <div class="absolute inset-0 rounded-full border-2 border-emerald-500/20 animate-ping"></div>
      <div class="absolute inset-2 rounded-full border-t-2 border-b-2 border-emerald-400 animate-spin"></div>
      <div class="absolute inset-5 rounded-full border-r-2 border-blue-400 animate-[spin_1.6s_linear_reverse_infinite]"></div>
      <div class="w-10 h-10 rounded-full bg-gradient-to-br from-amber-300 via-orange-500 to-rose-600 shadow-[0_0_25px_rgba(251,191,36,0.8)] flex items-center justify-center">
        <i class="fa-solid fa-earth-americas text-slate-950 text-sm"></i>
      </div>
    </div>

    <h2 class="text-xl md:text-2xl font-bold tracking-wide text-white mb-1">
      Habitable Zone <span class="text-emerald-400">Explorer</span>
    </h2>
    <p id="loader-status-text" class="text-xs md:text-sm text-slate-400 mb-4 font-mono">
      กำลังเตรียมความพร้อมระบบ...
    </p>

    <div class="w-64 md:w-80 h-2 bg-slate-800/90 rounded-full overflow-hidden border border-slate-700/80 shadow-inner">
      <div id="loader-progress-bar" class="h-full w-0 bg-gradient-to-r from-blue-500 via-emerald-400 to-amber-300 transition-all duration-150 rounded-full"></div>
    </div>
    <div class="flex items-center justify-between w-64 md:w-80 mt-2 text-[11px] text-slate-500 font-mono">
      <span id="loader-sub-detail">NASA Exoplanet Archive</span>
      <span id="loader-percent-text">0%</span>
    </div>
  </div>

  <!-- Top Control Bar -->
  <header id="top-header" class="fixed top-0 left-0 right-0 z-40 h-14 bg-slate-950/80 backdrop-blur-md border-b border-slate-800/80 px-3 md:px-4 flex items-center justify-between gap-2">
    <!-- Left: Brand + Toggle Systems -->
    <div class="flex items-center gap-2 md:gap-3 min-w-0">
      <button id="btn-toggle-systems" onclick="toggleSystemSidebar()" class="px-2.5 py-1.5 rounded-lg bg-blue-600/30 hover:bg-blue-600/50 border border-blue-500/40 text-blue-300 text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 transition-all">
        <i class="fa-solid fa-bars-staggered"></i>
        <span id="btn-toggle-systems-text" class="hidden sm:inline">ระบบดาว</span>
      </button>

      <div class="flex items-center gap-2 min-w-0">
        <div class="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-400/20 to-blue-500/20 border border-emerald-400/40 flex items-center justify-center flex-shrink-0">
          <i class="fa-solid fa-orbit text-emerald-400 text-xs"></i>
        </div>
        <div class="min-w-0 leading-tight">
          <div class="flex items-center gap-1.5">
            <span class="text-xs md:text-sm font-bold text-white truncate">HZ Explorer</span>
            <span id="header-featured-badge" class="hidden px-1.5 py-0.5 text-[9px] font-bold rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">
              <i class="fa-solid fa-star mr-0.5"></i><span id="header-featured-badge-text">Featured</span>
            </span>
          </div>
          <p id="current-system-subtitle" class="text-[10px] md:text-[11px] text-slate-400 truncate">Solar System</p>
        </div>
      </div>
    </div>

    <!-- Center/Right Controls -->
    <div class="flex items-center gap-1.5 md:gap-2 flex-shrink-0">
      <!-- 2D / 3D Switch -->
      <div class="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-800">
        <button id="btn-view-2d" onclick="switchViewMode('2d')" class="px-2.5 md:px-3 py-1 rounded-lg font-semibold text-xs bg-blue-600 text-white shadow transition-all">2D</button>
        <button id="btn-view-3d" onclick="switchViewMode('3d')" class="px-2.5 md:px-3 py-1 rounded-lg font-semibold text-xs text-slate-400 hover:text-white transition-all">3D</button>
      </div>

      <!-- Habitable Zone Toggle -->
      <button id="btn-hz-toggle" onclick="toggleHabitableZone()" class="px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-lg bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-400 transition-all border border-emerald-600/50 flex items-center gap-1.5">
        <i class="fa-solid fa-leaf text-[10px]"></i>
        <span>HZ <span id="hz-status-text">OFF</span></span>
      </button>

      <!-- Scale Toggle -->
      <button id="btn-scale-toggle" onclick="toggleScaleMode()" class="px-2.5 md:px-3 py-1 text-[11px] md:text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700 flex items-center gap-1.5">
        <i class="fa-solid fa-ruler-combined text-[10px]"></i>
        <span id="scale-mode-text">ผังจำลอง</span>
      </button>

      <!-- Orbits Toggle -->
      <button id="btn-orbit-toggle" onclick="toggleOrbits()" title="วงโคจร" class="p-1.5 md:p-2 text-xs rounded-lg bg-blue-600/25 text-blue-300 hover:bg-blue-600/35 transition-all border border-blue-400/60">
        <i class="fa-solid fa-circle-notch"></i>
      </button>

      <!-- Labels Toggle -->
      <button id="btn-label-toggle" onclick="toggleLabels()" title="ป้ายชื่อ" class="p-1.5 md:p-2 text-xs rounded-lg bg-blue-600/25 text-blue-300 hover:bg-blue-600/35 transition-all border border-blue-400/60">
        <i class="fa-solid fa-tag"></i>
      </button>

      <!-- Reset Camera -->
      <button onclick="resetCamera()" title="รีเซ็ตมุมกล้อง" class="p-1.5 md:p-2 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700">
        <i class="fa-solid fa-rotate-left"></i>
      </button>

      <!-- Settings Toggle -->
      <button id="btn-settings-toggle" onclick="toggleSettingsPanel()" class="px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-all border border-slate-700 flex items-center gap-1.5">
        <i class="fa-solid fa-sliders"></i>
        <span id="settings-btn-label" class="hidden md:inline">ตั้งค่า</span>
      </button>
    </div>
  </header>

  <!-- Settings Popover -->
  <div id="settings-panel" class="hidden fixed top-16 right-3 z-50 w-72 bg-slate-950/95 backdrop-blur-xl border border-slate-700/90 rounded-2xl shadow-2xl p-4 space-y-4">
    <div class="flex items-center justify-between border-b border-slate-800 pb-2.5">
      <h3 id="settings-modal-title" class="text-sm font-bold text-white flex items-center gap-2">
        <i class="fa-solid fa-sliders text-blue-400"></i> ตั้งค่าการแสดงผล
      </h3>
      <button onclick="toggleSettingsPanel(false)" class="text-slate-400 hover:text-white text-xs">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>

    <!-- Language -->
    <div class="space-y-1.5">
      <label id="settings-lang-label" class="text-xs font-semibold text-slate-300 block">ภาษา / Language</label>
      <div class="grid grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
        <button id="btn-lang-th" onclick="setLanguage('th')" class="py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all flex items-center justify-center gap-1.5">ไทย</button>
        <button id="btn-lang-en" onclick="setLanguage('en')" class="py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all flex items-center justify-center gap-1.5">English</button>
      </div>
    </div>

    <!-- Background -->
    <div class="space-y-1.5">
      <label id="settings-bg-label" class="text-xs font-semibold text-slate-300 block">ฉากหลังอวกาศ</label>
      <div class="grid grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
        <button id="btn-bg-stars" onclick="setStarfieldMode(true)" class="py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all flex items-center justify-center gap-1.5">
          <i class="fa-solid fa-sparkles"></i><span id="settings-bg-stars-text">ดาวพื้นหลัง</span>
        </button>
        <button id="btn-bg-black" onclick="setStarfieldMode(false)" class="py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all flex items-center justify-center gap-1.5">
          <i class="fa-solid fa-circle"></i><span id="settings-bg-black-text">จอดำสนิท</span>
        </button>
      </div>
    </div>

    <!-- Lighting -->
    <div class="space-y-1.5">
      <label id="settings-light-label" class="text-xs font-semibold text-slate-300 block">แสงและเงา 3D</label>
      <p id="settings-light-desc" class="text-[11px] text-slate-400">เลือกระดับความสว่างของพื้นผิวดาว</p>
      <div class="grid grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
        <button id="btn-light-normal" onclick="setRealisticLighting(false)" class="py-1.5 px-2 rounded-lg font-semibold text-[11px] bg-blue-600 text-white shadow transition-all">ปกติ</button>
        <button id="btn-light-realistic" onclick="setRealisticLighting(true)" class="py-1.5 px-2 rounded-lg font-semibold text-[11px] text-slate-400 hover:text-white transition-all">สมจริง</button>
      </div>
    </div>
  </div>

  <!-- Left Sidebar: Systems List -->
  <aside id="system-sidebar" class="fixed top-14 left-0 bottom-0 z-30 w-72 md:w-80 bg-slate-950/90 backdrop-blur-xl border-r border-slate-800/80 flex flex-col transition-transform duration-300">
    <div class="p-3 border-b border-slate-800/80 space-y-2.5">
      <div class="flex items-center justify-between">
        <h2 id="sidebar-title-text" class="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <i class="fa-solid fa-planet-ringed text-blue-400"></i> ระบบดาวเคราะห์
        </h2>
        <button onclick="openAddSystemModal()" class="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold flex items-center gap-1 transition-all">
          <i class="fa-solid fa-plus"></i><span id="btn-add-system-text">เพิ่มระบบ</span>
        </button>
      </div>

      <div class="relative">
        <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-xs"></i>
        <input id="system-search-input" type="text" placeholder="ค้นหาชื่อระบบ..." class="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500" />
      </div>

      <div class="space-y-1">
        <span id="filter-label-text" class="text-[10px] text-slate-400">ตัวกรองด่วน:</span>
        <div id="prefix-filter-chips" class="flex flex-wrap gap-1"></div>
      </div>
    </div>

    <div id="system-list" class="flex-1 overflow-y-auto p-2.5 space-y-1.5 custom-scrollbar"></div>
  </aside>

  <!-- Main Viewport -->
  <main class="fixed inset-0 top-14 z-10 overflow-hidden">
    <canvas id="solar2dCanvas" class="w-full h-full block cursor-grab active:cursor-grabbing"></canvas>
    <div id="canvas-container-3d" class="hidden w-full h-full relative"></div>
    <div id="labels-container-3d" class="hidden pointer-events-none fixed inset-0 top-14 z-20 overflow-hidden"></div>

    <!-- Vertical AU Scale Bar (Realistic Scale Mode) -->
    <div id="au-scale-bar" class="hidden pointer-events-none fixed left-4 md:left-[21rem] bottom-32 z-20 flex items-end gap-1.5 font-mono text-[10px]">
      <div id="au-scale-ticks" class="relative w-3 border-r-2 border-cyan-400/80"></div>
      <div id="au-scale-labels" class="relative h-full"></div>
    </div>

    <!-- Tracking Banner -->
    <div id="tracking-status-banner" class="hidden fixed top-16 left-1/2 -translate-x-1/2 z-30 bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-lg flex items-center gap-2 backdrop-blur-md">
      <i class="fa-solid fa-crosshairs animate-pulse text-emerald-400"></i>
      <span id="tracking-prefix-text">กำลังติดตาม:</span>
      <span id="tracking-target-name" class="text-white font-bold">-</span>
      <button onclick="stopTracking()" class="ml-1 px-2 py-0.5 rounded-full bg-emerald-800/80 hover:bg-emerald-700 text-[10px] text-white">
        <span id="tracking-cancel-text">ยกเลิก</span>
      </button>
    </div>

    <!-- Mini Dock Re-open Buttons -->
    <div class="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2">
      <button id="btn-open-planet-strip" onclick="toggleUnifiedBottomDock(true)" class="hidden px-3.5 py-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 shadow-lg flex items-center gap-2 backdrop-blur-md">
        <i class="fa-solid fa-chevron-up text-blue-400"></i>
        <span id="mini-planet-strip-label">แถบดาว & ความเร็ว</span>
        <span id="mini-speed-label" class="font-mono text-emerald-400">1.0x</span>
      </button>
      <button id="btn-open-speed-bar" class="hidden"></button>
    </div>

    <!-- Unified Bottom Dock -->
    <div id="bottom-dock" class="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[95vw] max-w-4xl flex flex-col gap-1.5 pointer-events-none">
      <!-- Planet Selector Strip -->
      <div id="planet-selector-strip" class="pointer-events-auto bg-slate-950/85 backdrop-blur-xl border border-slate-800/90 rounded-2xl px-2.5 py-2 flex items-center gap-1.5 overflow-x-auto custom-scrollbar shadow-2xl">
        <div id="planet-selector-list" class="flex items-center gap-1.5"></div>
      </div>

      <!-- Speed & Playback Controls Bar -->
      <div id="speed-controls-bar" class="pointer-events-auto bg-slate-950/85 backdrop-blur-xl border border-slate-800/90 rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-2xl">
        <div class="flex items-center gap-2">
          <button onclick="togglePlayPause()" class="w-8 h-8 rounded-lg bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shadow transition-all">
            <i id="icon-play-pause" class="fa-solid fa-pause text-xs"></i>
          </button>
          <span id="speed-label" class="font-mono text-xs font-bold text-emerald-400 w-12">1.0x</span>
          <input id="speed-slider" type="range" min="0" max="20" step="0.5" value="1" oninput="updateSpeed(this.value)" class="w-24 sm:w-36 accent-blue-500 cursor-pointer" />
        </div>

        <div class="flex items-center gap-1">
          <button data-speed="0.5" onclick="setPresetSpeed(0.5)" class="speed-preset-btn px-2 py-0.5 md:px-2.5 md:py-1 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-white transition-all">0.5x</button>
          <button data-speed="1" onclick="setPresetSpeed(1)" class="speed-preset-btn px-2 py-0.5 md:px-2.5 md:py-1 rounded-lg text-[11px] font-semibold bg-blue-600 text-white shadow transition-all">1x</button>
          <button data-speed="5" onclick="setPresetSpeed(5)" class="speed-preset-btn px-2 py-0.5 md:px-2.5 md:py-1 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-white transition-all">5x</button>
          <button data-speed="15" onclick="setPresetSpeed(15)" class="speed-preset-btn px-2 py-0.5 md:px-2.5 md:py-1 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-white transition-all">15x</button>
          <button onclick="toggleUnifiedBottomDock(false)" title="ย่อแถบควบคุม" class="ml-1 w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white flex items-center justify-center text-xs">
            <i class="fa-solid fa-chevron-down"></i>
          </button>
        </div>
      </div>
    </div>
  </main>

  <!-- Right Info Drawer -->
  <aside id="info-drawer" class="fixed top-14 right-0 bottom-0 z-40 w-80 sm:w-96 bg-slate-950/95 backdrop-blur-xl border-l border-slate-800/90 p-4 overflow-y-auto custom-scrollbar transform translate-x-full transition-transform duration-300 shadow-2xl space-y-4">
    <div class="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
      <div>
        <span id="info-type-badge" class="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-400/30 mb-1">ดาวเคราะห์</span>
        <h3 id="info-name" class="text-lg font-bold text-white leading-tight">-</h3>
        <span id="info-habitable-badge" class="hidden inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"></span>
      </div>
      <div class="flex items-center gap-1.5">
        <button id="btn-track-drawer" onclick="toggleTrackSelected()" class="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1 bg-slate-800 hover:bg-emerald-600/30 border-slate-700 text-slate-300 hover:text-emerald-300">
          <i class="fa-solid fa-crosshairs"></i>
          <span id="btn-track-drawer-text">ติดตาม</span>
        </button>
        <button onclick="closeInfoDrawer()" class="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white flex items-center justify-center">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    </div>

    <p id="info-desc" class="text-xs text-slate-300 leading-relaxed">-</p>

    <div id="info-featured-box" class="hidden p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 space-y-1">
      <div id="info-featured-title" class="text-[11px] font-bold text-amber-300">ระบบดาวเด่น</div>
      <p id="info-featured-text" class="text-xs text-amber-100/90 leading-relaxed"></p>
    </div>

    <div class="grid grid-cols-2 gap-2 text-xs">
      <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5">
        <div id="info-mass-label" class="text-[10px] text-slate-400">มวล</div>
        <div id="info-mass" class="font-semibold text-white mt-0.5">-</div>
      </div>
      <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5">
        <div id="info-radius-label" class="text-[10px] text-slate-400">รัศมี</div>
        <div id="info-radius" class="font-semibold text-white mt-0.5">-</div>
      </div>
      <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5">
        <div id="info-period-label" class="text-[10px] text-slate-400">คาบโคจร</div>
        <div id="info-period" class="font-semibold text-white mt-0.5">-</div>
      </div>
      <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5">
        <div id="info-temp-label" class="text-[10px] text-slate-400">อุณหภูมิ</div>
        <div id="info-temp" class="font-semibold text-white mt-0.5">-</div>
      </div>
      <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 col-span-2">
        <div id="info-distance-label" class="text-[10px] text-slate-400">ระยะห่างจากดาวฤกษ์</div>
        <div id="info-distance" class="font-semibold text-cyan-300 mt-0.5">-</div>
      </div>
      <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 col-span-2">
        <div id="info-rotation-label" class="text-[10px] text-slate-400">การหมุนรอบตัวเอง</div>
        <div id="info-rotation" class="font-semibold text-white mt-0.5">-</div>
      </div>
    </div>

    <div class="bg-slate-900/60 border border-slate-800 rounded-xl p-3 space-y-1">
      <div id="info-funfact-label" class="text-[11px] font-bold text-blue-300">เกร็ดน่ารู้</div>
      <p id="info-funfact" class="text-xs text-slate-300 leading-relaxed">-</p>
    </div>
  </aside>

  <!-- Add Custom System Modal -->
  <div id="add-system-modal" class="hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="w-full max-w-2xl bg-slate-950 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
      <div class="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
        <h3 id="modal-add-title" class="text-sm font-bold text-white">สร้างระบบดาวเคราะห์ใหม่</h3>
        <button onclick="closeAddSystemModal()" class="text-slate-400 hover:text-white"><i class="fa-solid fa-xmark"></i></button>
      </div>

      <form id="add-system-form" class="p-5 overflow-y-auto space-y-4 custom-scrollbar">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label id="modal-sys-name-label" class="text-xs text-slate-300 block mb-1">ชื่อระบบดาว</label>
            <input id="modal-sys-name" type="text" required placeholder="เช่น Kepler-HZ" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white" />
          </div>
          <div>
            <label id="modal-sys-year-label" class="text-xs text-slate-300 block mb-1">ปีที่ค้นพบ</label>
            <input id="modal-sys-year" type="text" value="2026" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white" />
          </div>
        </div>

        <div class="space-y-2 border-t border-slate-800 pt-3">
          <div id="modal-star-section-title" class="text-xs font-bold text-amber-300">ข้อมูลดาวฤกษ์</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label id="modal-star-name-label" class="text-xs text-slate-300 block mb-1">ชื่อดาวฤกษ์</label>
              <input id="modal-star-name" type="text" placeholder="เช่น Sun-X" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white" />
            </div>
            <div>
              <label id="modal-star-color-label" class="text-xs text-slate-300 block mb-1">สีดาวฤกษ์</label>
              <input id="modal-star-color" type="color" value="#fbbf24" class="w-full h-9 bg-slate-900 border border-slate-700 rounded-lg px-1 cursor-pointer" />
            </div>
          </div>
        </div>

        <div class="space-y-2 border-t border-slate-800 pt-3">
          <div class="flex items-center justify-between">
            <span id="modal-planets-section-title" class="text-xs font-bold text-blue-300">รายชื่อดาวเคราะห์</span>
            <button type="button" onclick="addPlanetRowToModal()" class="px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-blue-300 text-xs">
              <i class="fa-solid fa-plus mr-1"></i><span id="modal-btn-add-planet">เพิ่มดาวเคราะห์</span>
            </button>
          </div>
          <div id="modal-planets-container" class="space-y-2"></div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
          <button type="button" onclick="closeAddSystemModal()" class="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300">
            <span id="modal-btn-cancel">ยกเลิก</span>
          </button>
          <button type="submit" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white">
            <span id="modal-btn-submit">บันทึกระบบ</span>
          </button>
        </div>
      </form>
    </div>
  </div>

  <!-- Data & Engine Modules -->
  <script src="data_catalog.js?v=2026_104"></script>
  <script src="nasa_data.js?v=2026_104"></script>
  <script src="ruler_system.js?v=2026_104"></script>
  <script src="engine.js?v=2026_104"></script>
</body>
</html>
```[cite: 67]
