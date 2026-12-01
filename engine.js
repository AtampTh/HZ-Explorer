// --- Localization Helpers ---
let currentLang = localStorage.getItem("hz_explorer_lang") === "en" ? "en" : "th";

function t(key) {
  return (I18N[currentLang] && I18N[currentLang][key]) || I18N.th[key] || key;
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
  const ecc = item._eccentricity || 0;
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

function getPlanetClassificationInfo(item, type) {
  const isEn = currentLang === "en";
  if (type === "star") {
    const starSpec = item.type || item.st_spectype || (isEn ? "Main Sequence Star" : "ดาวฤกษ์ในแถบลำดับหลัก");
    return {
      label: isEn ? "Stellar Classification" : "ชนิดของดาวฤกษ์ (Stellar Type)",
      title: starSpec,
      sub: isEn ? "Host star radiative & spectral class" : "ประเภทสเปกตรัมและคุณสมบัติของดาวฤกษ์ศูนย์กลาง",
      icon: "fa-sun",
      badgeClass: "bg-amber-950/45 border-amber-500/40 text-amber-300",
      iconClass: "text-amber-400"
    };
  }

  const comp = analyzePlanetComposition(item);
  const earthR = item._parsedEarthR || parsePlanetEarthRadius(item);
  const isSuperEarthSize = earthR >= 1.25 && earthR < 1.85;
  const isSubEarthSize = earthR < 0.85;
  const T = Math.round(comp.tempK || 280);

  if (comp.biome === "jupiter" || comp.biome === "saturn" || comp.biome === "gas_giant") {
    let classDetailTh = "เมฆไอน้ำ (Class II)";
    let classDetailEn = "Water Vapor Clouds (Class II)";
    if (T < 150) {
      classDetailTh = "เมฆแอมโมเนีย (Class I)";
      classDetailEn = "Ammonia Clouds (Class I)";
    } else if (T >= 350 && T < 900) {
      classDetailTh = "บรรยากาศไร้เมฆ/มีเทน (Class III)";
      classDetailEn = "Cloudless / Methane (Class III)";
    } else if (T >= 900 && T < 1400) {
      classDetailTh = "เมฆโลหะอัลคาไล (Class IV)";
      classDetailEn = "Alkali Metal Clouds (Class IV)";
    } else if (T >= 1400) {
      classDetailTh = "ดาวพฤหัสร้อน เมฆซิลิเกต/เหล็ก (Hot Jupiter • Class V)";
      classDetailEn = "Hot Jupiter • Silicate/Iron Clouds (Class V)";
    }

    return {
      label: isEn ? "Planet Classification" : "ลักษณะดาวเคราะห์ (Planet Type)",
      title: isEn ? "Gas Giant (Jovian)" : "ดาวเคราะห์แก๊สยักษ์ (Gas Giant)",
      sub: isEn ? `H/He Envelope • ${classDetailEn}` : `องค์ประกอบหลักไฮโดรเจน-ฮีเลียม • ${classDetailTh}`,
      icon: "fa-hurricane",
      badgeClass: "bg-orange-950/45 border-orange-500/40 text-orange-200",
      iconClass: "text-orange-400"
    };
  }

  if (comp.biome === "uranus" || comp.biome === "neptune" || comp.biome === "ice_giant") {
    const isMiniNep = earthR < 3.8;
    return {
      label: isEn ? "Planet Classification" : "ลักษณะดาวเคราะห์ (Planet Type)",
      title: isEn
        ? (isMiniNep ? "Mini-Neptune / Sub-Neptune" : "Ice Giant (Neptunian)")
        : (isMiniNep ? "มินิเนปจูน / ซับเนปจูน (Mini-Neptune)" : "ดาวน้ำแข็งยักษ์ (Ice Giant)"),
      sub: isEn
        ? "Thick volatile mantle (H₂O, CH₄, NH₃) & H/He envelope"
        : "ชั้นบรรยากาศแก๊สหนาแน่นปนน้ำ มีเทน และแอมโมเนีย",
      icon: "fa-wind",
      badgeClass: "bg-cyan-950/45 border-cyan-500/40 text-cyan-200",
      iconClass: "text-cyan-400"
    };
  }

  if (comp.biome === "ocean_world") {
    return {
      label: isEn ? "Planet Classification" : "ลักษณะดาวเคราะห์ (Planet Type)",
      title: isEn
        ? (isSuperEarthSize ? "Super-Earth • Ocean World" : "Ocean / Water World")
        : (isSuperEarthSize ? "ซุปเปอร์เอิร์ธ • ดาวมหาสมุทร (Ocean World)" : "ดาวเคราะห์มหาสมุทร (Ocean World)"),
      sub: isEn
        ? "Rocky core covered by a deep global liquid water ocean"
        : "แกนหินปกคลุมด้วยมหาสมุทรน้ำเหลวลึกทั่วทั้งดวง",
      icon: "fa-water",
      badgeClass: "bg-blue-950/50 border-blue-500/45 text-blue-200",
      iconClass: "text-blue-400"
    };
  }

  if (comp.biome === "earth" || comp.biome === "temperate_rocky") {
    const isExactEarth = comp.biome === "earth";
    return {
      label: isEn ? "Planet Classification" : "ลักษณะดาวเคราะห์ (Planet Type)",
      title: isEn
        ? (isExactEarth ? "Terrestrial World (Earth)" : (isSuperEarthSize ? "Temperate Super-Earth (Rocky)" : "Temperate Terrestrial (Rocky)"))
        : (isExactEarth ? "ดาวเคราะห์หินเขตอบอุ่น (โลก)" : (isSuperEarthSize ? "ซุปเปอร์เอิร์ธเขตอบอุ่น (Super-Earth)" : "ดาวเคราะห์หินเขตอบอุ่น (Terrestrial)")),
      sub: isEn
        ? "Silicate-iron rocky crust with surface liquid water & continents"
        : "เปลือกหินซิลิเกต-เหล็ก มีทวีปและน้ำเหลวบนพื้นผิว",
      icon: "fa-earth-asia",
      badgeClass: "bg-emerald-950/45 border-emerald-500/45 text-emerald-200",
      iconClass: "text-emerald-400"
    };
  }

  if (comp.biome === "arid_terran" || comp.biome === "mars") {
    return {
      label: isEn ? "Planet Classification" : "ลักษณะดาวเคราะห์ (Planet Type)",
      title: isEn
        ? (isSuperEarthSize ? "Arid Super-Earth (Rocky)" : "Arid / Desert Rocky World")
        : (isSuperEarthSize ? "ซุปเปอร์เอิร์ธแห้งแล้ง (Arid Super-Earth)" : "ดาวเคราะห์หินแห้งแล้ง (Arid / Desert Rocky)"),
      sub: isEn
        ? "Iron-rich rocky desert terrain with thin atmosphere"
        : "พื้นผิวหินและทะเลทรายอุดมแร่เหล็ก บรรยากาศเบาบาง",
      icon: "fa-mountain-sun",
      badgeClass: "bg-amber-950/45 border-amber-500/40 text-amber-200",
      iconClass: "text-amber-400"
    };
  }

  if (comp.biome === "tundra_world" || comp.biome === "ice_world") {
    return {
      label: isEn ? "Planet Classification" : "ลักษณะดาวเคราะห์ (Planet Type)",
      title: isEn
        ? (isSuperEarthSize ? "Frozen Super-Earth (Ice/Rocky)" : "Frozen / Icy Terrestrial World")
        : (isSuperEarthSize ? "ซุปเปอร์เอิร์ธเยือกแข็ง (Frozen Super-Earth)" : "ดาวเคราะห์หินน้ำแข็งเยือกแข็ง (Ice/Rocky)"),
      sub: isEn
        ? "Silicate-ice crust dominated by glaciers and frozen volatiles"
        : "พื้นผิวหินปกคลุมด้วยธารน้ำแข็งหนาแน่นจากอุณหภูมิต่ำ",
      icon: "fa-snowflake",
      badgeClass: "bg-sky-950/45 border-sky-500/40 text-sky-200",
      iconClass: "text-sky-300"
    };
  }

  if (comp.biome === "lava") {
    return {
      label: isEn ? "Planet Classification" : "ลักษณะดาวเคราะห์ (Planet Type)",
      title: isEn
        ? (isSuperEarthSize ? "Lava Super-Earth (Ultra-Hot Rocky)" : "Lava / Molten Rocky World")
        : (isSuperEarthSize ? "ซุปเปอร์เอิร์ธลาวา (Lava Super-Earth)" : "ดาวเคราะห์หินหลอมเหลว / ดาวลาวา (Lava World)"),
      sub: isEn
        ? "Extreme irradiation melting silicate crust into magma oceans"
        : "ได้รับความร้อนสูงจัดจนเปลือกหินหลอมละลายเป็นทะเลแมกมา",
      icon: "fa-fire-flame-curved",
      badgeClass: "bg-rose-950/50 border-rose-500/45 text-rose-200",
      iconClass: "text-rose-400"
    };
  }

  if (comp.biome === "venus") {
    return {
      label: isEn ? "Planet Classification" : "ลักษณะดาวเคราะห์ (Planet Type)",
      title: isEn
        ? (isSuperEarthSize ? "Hot Greenhouse Super-Earth" : "Hot Greenhouse Rocky World")
        : (isSuperEarthSize ? "ซุปเปอร์เอิร์ธเรือนกระจกร้อนจัด" : "ดาวเคราะห์หินเรือนกระจกร้อนจัด (Greenhouse Rocky)"),
      sub: isEn
        ? "Dense heat-trapping atmosphere over scorching rocky terrain"
        : "พื้นผิวหินร้อนระอุภายใต้ชั้นบรรยากาศหนาแน่น",
      icon: "fa-smog",
      badgeClass: "bg-yellow-950/45 border-yellow-600/40 text-yellow-200",
      iconClass: "text-yellow-400"
    };
  }

  if (comp.biome === "cratered") {
    return {
      label: isEn ? "Planet Classification" : "ลักษณะดาวเคราะห์ (Planet Type)",
      title: isEn
        ? (isSuperEarthSize ? "Barren Cratered Super-Earth" : (isSubEarthSize ? "Barren Sub-Earth (Mercury-like)" : "Barren Cratered Rocky World"))
        : (isSuperEarthSize ? "ซุปเปอร์เอิร์ธหินแห้งแล้ง (Barren Super-Earth)" : (isSubEarthSize ? "ดาวเคราะห์หินขนาดเล็กไร้บรรยากาศ (Sub-Earth)" : "ดาวเคราะห์หินแห้งแล้งมีหลุมอุกกาบาต")),
      sub: isEn
        ? "Airless silicate-iron rocky surface exposed to stellar radiation"
        : "พื้นผิวหินแห้งแล้งไร้ชั้นบรรยากาศและแหล่งน้ำ (คล้ายดาวพุธ)",
      icon: "fa-circle-dot",
      badgeClass: "bg-stone-800/80 border-stone-600/50 text-stone-200",
      iconClass: "text-stone-300"
    };
  }

  return {
    label: isEn ? "Planet Classification" : "ลักษณะดาวเคราะห์ (Planet Type)",
    title: isEn
      ? (isSuperEarthSize ? "Super-Earth (Rocky World)" : (isSubEarthSize ? "Sub-Earth Rocky World" : "Terrestrial / Rocky Planet"))
      : (isSuperEarthSize ? "ซุปเปอร์เอิร์ธ (Super-Earth • ดาวเคราะห์หิน)" : (isSubEarthSize ? "ดาวเคราะห์หินขนาดเล็ก (Sub-Earth)" : "ดาวเคราะห์หิน (Rocky / Terrestrial)")),
    sub: isEn
      ? "Solid silicate-rock and iron-core planetary body"
      : "ดาวเคราะห์พื้นแข็งมีองค์ประกอบหลักเป็นหินซิลิเกตและแกนเหล็ก",
    icon: "fa-circle-dot",
    badgeClass: "bg-slate-800/80 border-slate-600/50 text-slate-200",
    iconClass: "text-slate-300"
  };
}

function getFeaturedMeta(sys) {
  if (!sys || !sys.name || sys.id === "sol") return null;
  const cleanName = sys.name.trim();
  for (const item of FAMOUS_SYSTEMS_META) {
    if (item.key === sys.id || item.match.test(cleanName)) {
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
  setTxt("filter-label-text", t("filterLabel"));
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
  setTxt("mini-planet-strip-label", t("miniPlanetStrip"));
  setTxt("mini-speed-prefix", t("miniSpeedPrefix"));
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

  const searchInput = document.getElementById("system-search-input");
  if (searchInput) searchInput.placeholder = t("searchPlaceholder");

  const sys = systemsData[currentSystemId];
  if (sys) {
    const feat = sys._featured;
    const subtitleEl = document.getElementById("current-system-subtitle");
    if (subtitleEl) {
      subtitleEl.innerText = currentSystemId === "sol"
        ? `${t("ourSolarTag")} • 8 ${t("planetUnit")}`
        : feat
          ? `${getDisplaySystemName(sys)} • ${getFeaturedTag(feat)} (${sys.discoveryYear})`
          : `${getDisplaySystemName(sys)} • ${sys.type} (${sys.discoveryYear})`;
    }
  }

  renderPrefixFilterChips();
  renderSystemList();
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

  const totalSystemCount = Object.keys(systemsData).length;
  const featuredCount = Object.values(systemsData).filter(s => s._featured).length;
  const totalDurationMs = 3500;
  const startTime = performance.now();

  const stages = currentLang === "en" ? [
    { maxPct: 20, label: "assets & textures", detail: "Computing planetary composition & spectral textures..." },
    { maxPct: 45, label: "NASA exoplanet archive", detail: `Filtering Habitable Zone systems (${totalSystemCount} systems)...` },
    { maxPct: 70, label: "Iconic Systems Bookmark", detail: `Bookmarking ${featuredCount} iconic systems...` },
    { maxPct: 90, label: "Habitable Zone (HZ)", detail: "Calculating elliptical Keplerian orbits & HZ..." },
    { maxPct: 100, label: "Ready", detail: `Launching HZ Explorer (${totalSystemCount} systems)...` }
  ] : [
    { maxPct: 20, label: "assets & textures", detail: "กำลังคำนวณองค์ประกอบทางเคมีและพื้นผิวดาวเคราะห์..." },
    { maxPct: 45, label: "NASA exoplanet archive", detail: `กำลังคัดกรองระบบดาวที่มีดาวเคราะห์ใน HZ (${totalSystemCount} ระบบ)...` },
    { maxPct: 70, label: "Iconic Systems Bookmark", detail: `กำลังปักหมุดระบบดาวเด่น (${featuredCount} ระบบ)...` },
    { maxPct: 90, label: "Habitable Zone (HZ)", detail: "กำลังคำนวณวงโคจรวงรีเคปเลอร์และโซนเอื้อต่อสิ่งมีชีวิต..." },
    { maxPct: 100, label: "ระบบทั้งหมดเสร็จสมบูรณ์", detail: `พร้อมเข้าสู่ HZ Explorer (${totalSystemCount} ระบบดาว)...` }
  ];

  function updateLoader(now) {
    const elapsed = now - startTime;
    const rawProgress = Math.min(1, elapsed / totalDurationMs);
    const easedProgress = rawProgress < 0.5
      ? 2 * rawProgress * rawProgress
      : 1 - Math.pow(-2 * rawProgress + 2, 2) / 2;

    const pct = Math.min(100, Math.floor(easedProgress * 100));
    progressBar.style.width = `${pct}%`;
    percentText.textContent = `${pct}%`;

    const currentStage = stages.find(s => pct <= s.maxPct) || stages[stages.length - 1];
    statusText.textContent = currentStage.label;
    subDetail.textContent = currentStage.detail;

    if (rawProgress < 1) {
      requestAnimationFrame(updateLoader);
    } else {
      percentText.textContent = "100%";
      progressBar.style.width = "100%";
      setTimeout(() => {
        preloader.style.opacity = "0";
        preloader.style.visibility = "hidden";
        preloader.style.pointerEvents = "none";
        setTimeout(() => {
          preloader.style.display = "none";
        }, 680);
      }, 200);
    }
  }

  requestAnimationFrame(updateLoader);
}

// --- Merge NASA Data + Default Solar System + Custom Systems ---
const colabSystems = window.NASA_COLAB_SYSTEMS || {};
let systemsData = Object.keys(colabSystems).length > 0
  ? { sol: defaultSystemsData.sol, ...colabSystems }
  : { ...defaultSystemsData };

const savedCustomSystems = localStorage.getItem("custom_stellar_systems");
if (savedCustomSystems) {
  try {
    const parsed = JSON.parse(savedCustomSystems);
    systemsData = { ...systemsData, ...parsed };
  } catch(e) { console.error("Error loading saved systems", e); }
}

// --- NASA Elliptical Orbits Lookup (from orbits_data.js) ---
const NASA_ORBITS_MAP = (() => {
  const raw = window.NASA_ORBITS_DATA || {};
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

  const candidates = [
    p.id,
    p.nameEn,
    p.name
  ].filter(Boolean).map(s => String(s).trim().toLowerCase());

  let match = null;
  for (const cand of candidates) {
    if (NASA_ORBITS_MAP[cand]) {
      match = NASA_ORBITS_MAP[cand];
      break;
    }
    const compact = cand.replace(/\s+/g, "");
    if (NASA_ORBITS_MAP[compact]) {
      match = NASA_ORBITS_MAP[compact];
      break;
    }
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
        return parseFloat((val / SOLAR_TO_EARTH_RADII).toFixed(4));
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
      if (eVal > 1.0 && eVal < 50000) {
        return parseFloat((eVal / SOLAR_TO_EARTH_RADII).toFixed(4));
      }
    }

    const solarMatch = str.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:R☉|R_?Sun|Solar\s*Radii|R_?☉)/i);
    if (solarMatch) {
      const v = parseFloat(solarMatch[1]);
      if (v > 0.02 && v < 500) {
        if (isCoolRedDwarf && v > 2.5) {
          return parseFloat((v / SOLAR_TO_EARTH_RADII).toFixed(4));
        }
        return v;
      }
    }
  }

  const massCandidates = [s.st_mass, s.mass];
  for (const mCand of massCandidates) {
    if (!mCand) continue;
    const str = String(mCand);
    const mVal = extractNumberFromField(str, false);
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
      if (/M_?J|Mjup|Jupiter/i.test(str) || mCand === p.pl_bmassj) {
        earthMass *= 317.8;
      }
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
    belts: [
      { id: "tau_ceti_debris", name: "Massive Debris Disk", minAU: 10.0, maxAU: 45.0, count: 90, color: "#a8a29e", speed: 0.012 }
    ],
    oortCloud: { minAU: 1800, maxAU: 35000, count: 130 }
  },
  {
    match: /^fomalhaut/i,
    probability: 98,
    belts: [
      { id: "fomalhaut_ring", name: "Fomalhaut Debris Ring", minAU: 133.0, maxAU: 158.0, count: 110, color: "#cbd5e1", speed: 0.005 }
    ],
    oortCloud: { minAU: 3000, maxAU: 45000, count: 140 }
  },
  {
    match: /^beta\s*pic/i,
    probability: 98,
    belts: [
      { id: "betapic_belt", name: "Planetesimal Debris Belt", minAU: 20.0, maxAU: 85.0, count: 110, color: "#cbd5e1", speed: 0.01 }
    ],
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
    belts: [
      { id: "hd69830_belt", name: "Warm Silicate Asteroid Belt", minAU: 0.9, maxAU: 1.3, count: 70, color: "#d6d3d1", speed: 0.08 }
    ],
    oortCloud: null
  },
  {
    match: /^hd\s*107146/i,
    probability: 95,
    belts: [
      { id: "hd107146_belt", name: "Broad Debris Ring", minAU: 30.0, maxAU: 150.0, count: 100, color: "#94a3b8", speed: 0.006 }
    ],
    oortCloud: null
  },
  {
    match: /^55\s*cnc/i,
    probability: 68,
    belts: [
      { id: "55cnc_gap_belt", name: "Outer Kuiper-Analog Belt", minAU: 12.0, maxAU: 32.0, count: 70, color: "#94a3b8", speed: 0.014 }
    ],
    oortCloud: { minAU: 2000, maxAU: 40000, count: 120 }
  },
  {
    match: /^hd\s*40307/i,
    probability: 65,
    belts: [
      { id: "hd40307_outer", name: "Outer Planetesimal Belt", minAU: 1.5, maxAU: 3.2, count: 60, color: "#9ca3af", speed: 0.05 }
    ],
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
        {
          id: "sol_main_belt",
          name: "Main Asteroid Belt",
          minAU: 2.15,
          maxAU: 3.25,
          count: 85,
          color: "#a8a29e",
          speed: 0.055,
          isKuiper: false
        },
        {
          id: "sol_kuiper_belt",
          name: "Kuiper Belt",
          minAU: 30.5,
          maxAU: 48.0,
          count: 115,
          color: "#93c5fd",
          speed: 0.008,
          isKuiper: true
        }
      ],
      oortCloud: {
        minAU: 2000,
        maxAU: 50000,
        count: 220
      }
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
          belts: [
            {
              id: `${sys.id}_snowline_belt`,
              name: "Snow-Line Asteroid Belt",
              minAU: beltMin,
              maxAU: beltMax,
              count: 65,
              color: "#9ca3af",
              speed: 0.035,
              isKuiper: false
            }
          ],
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

  const minAU = Math.max(0.001, sorted[0]._resolvedAU);
  const maxAU = Math.max(minAU * 1.0001, sorted[sorted.length - 1]._resolvedAU);
  const minSafe = sorted[0]._safeSchematicDist || (starR + 30);
  const maxSafe = sorted[sorted.length - 1]._safeSchematicDist || (minSafe + 150);

  if (sorted.length === 1 || maxAU <= minAU * 1.01) {
    return Math.max(starR + 12, minSafe * (targetAU / minAU));
  }

  const logMin = Math.log10(minAU);
  const logMax = Math.log10(maxAU);
  const logT = Math.log10(Math.max(0.0005, targetAU));

  if (logT <= logMax) {
    const t = (logT - logMin) / (logMax - logMin);
    return Math.max(starR + 10, minSafe + t * (maxSafe - minSafe));
  } else {
    const slope = (maxSafe - minSafe) / Math.max(0.25, logMax - logMin);
    return maxSafe + (logT - logMax) * Math.min(slope, 130);
  }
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

      const frac = Math.pow(s2, 0.92);
      const au = b.minAU + frac * (b.maxAU - b.minAU);
      particles.push({
        angle: s1 * Math.PI * 2,
        au: au,
        size: 0.65 + s3 * 1.15,
        alpha: 0.28 + s3 * 0.34,
        inclinationY: (s4 - 0.5) * (b.isKuiper ? 0.08 : 0.045),
        speedMult: 0.85 + s1 * 0.3
      });
    }
    sys._belts.push({
      ...b,
      particles
    });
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
        theta,
        phi,
        au,
        nx: Math.sin(phi) * Math.cos(theta),
        ny: Math.cos(phi),
        nz: Math.sin(phi) * Math.sin(theta),
        size: 0.7 + sSeed * 1.0,
        alpha: 0.18 + sSeed * 0.25
      });
    }
    sys._oortCloud = {
      ...oc,
      particles
    };
  }
}

function calibrateSystemOrbits(sys) {
  if (!sys || !sys.star || !Array.isArray(sys.planets) || sys.planets.length === 0) return;

  sys.star._parsedSolarR = parseStarSolarRadius(sys);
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
    if (p.realRadiusEarth === undefined || isNaN(parseFloat(p.realRadiusEarth))) {
      p.realRadiusEarth = p._parsedEarthR;
    }
    if (!p.radius || p.radius === "-") {
      p.radius = `${p._parsedEarthR.toFixed(2)} R⊕`;
    }

    const orbElem = resolvePlanetOrbitalElements(p);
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

  const rawStarR = Number(sys.star.radius) || 20;
  const schematicStarR = isCoolStar ? 22 : Math.max(16, Math.min(24, rawStarR));
  sys.star._safeSchematicRadius = schematicStarR;

  const sorted = [...sys.planets].sort((a, b) => (a._resolvedAU || 0) - (b._resolvedAU || 0));

  const minAU = Math.max(0.001, sorted[0]._resolvedAU);
  const maxAU = Math.max(minAU * 1.0001, sorted[sorted.length - 1]._resolvedAU);
  const minSafeSchematicDist = schematicStarR + 28;
  const maxTargetSchematicDist = Math.max(minSafeSchematicDist + 45, Math.min(340, minSafeSchematicDist + sorted.length * 48));

  let prevOuterEdge = schematicStarR + 12;

  sorted.forEach((p, idx) => {
    const origSize = p._computedSchematicSize || Number(p.size) || 6;
    const ecc = p._eccentricity || 0;

    let candidateSemiMajor;
    if (sorted.length === 1) {
      candidateSemiMajor = Math.max(Number(p.dist) || 95, minSafeSchematicDist + 20);
    } else if (maxAU > minAU * 1.01) {
      const t = (Math.log10(p._resolvedAU) - Math.log10(minAU)) / (Math.log10(maxAU) - Math.log10(minAU));
      candidateSemiMajor = minSafeSchematicDist + t * (maxTargetSchematicDist - minSafeSchematicDist);
    } else {
      candidateSemiMajor = minSafeSchematicDist + idx * 36;
    }

    const ringMultiplier = p.hasRing ? 1.85 : 1.05;
    let safeSize = Math.min(origSize, isCoolStar ? 5.2 : 10.5);
    const maxAllowedSize = (candidateSemiMajor * (1 - ecc) - schematicStarR - 10) / ringMultiplier;
    if (maxAllowedSize < safeSize) {
      safeSize = Math.max(2.4, maxAllowedSize);
    }

    const absoluteMinPeriapsis = schematicStarR + (safeSize * ringMultiplier) + 12;
    const minSemiMajorFromStar = absoluteMinPeriapsis / Math.max(0.15, 1 - ecc);
    if (candidateSemiMajor < minSemiMajorFromStar) {
      candidateSemiMajor = minSemiMajorFromStar;
    }

    const minStepFromPrev = prevOuterEdge + (safeSize * ringMultiplier) + 15;
    if (candidateSemiMajor < minStepFromPrev) {
      candidateSemiMajor = minStepFromPrev;
    }

    p._safeSchematicDist = candidateSemiMajor;
    p._safeSchematicSize = safeSize;
    prevOuterEdge = candidateSemiMajor * (1 + ecc * 0.45) + (safeSize * ringMultiplier);
  });

  if (sys.hzMinAU !== undefined && sys.hzMaxAU !== undefined && sorted.length > 0) {
    const hzMinAU = parseFloat(sys.hzMinAU);
    const hzMaxAU = parseFloat(sys.hzMaxAU);
    if (!isNaN(hzMinAU) && !isNaN(hzMaxAU) && hzMaxAU > hzMinAU) {
      const auToSchematicPx = (targetAU) => {
        if (sorted.length === 1 || maxAU <= minAU * 1.01) {
          return sorted[0]._safeSchematicDist * (targetAU / minAU);
        }
        const t = (Math.log10(Math.max(0.0005, targetAU)) - Math.log10(minAU)) / (Math.log10(maxAU) - Math.log10(minAU));
        return sorted[0]._safeSchematicDist + t * (sorted[sorted.length - 1]._safeSchematicDist - sorted[0]._safeSchematicDist);
      };
      sys._safeHzMin = Math.max(schematicStarR + 6, auToSchematicPx(hzMinAU));
      sys._safeHzMax = Math.max(sys._safeHzMin + 14, auToSchematicPx(hzMaxAU));
    }
  } else if (sys.hzMin !== undefined && sys.hzMax !== undefined) {
    sys._safeHzMin = Math.max(schematicStarR + 8, Number(sys.hzMin));
    sys._safeHzMax = Math.max(sys._safeHzMin + 16, Number(sys.hzMax));
  }

  sys._safeRealAuScale = REAL_AU_BASE_PX;
  populateSparseBeltParticles(sys);
}

const filteredSystemsData = {};
Object.entries(systemsData).forEach(([id, sys]) => {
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
});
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
let viewMode = "2d";
let isPlaying = true;
let timeSpeed = 1.0;
let isRealisticScale = false;
let showOrbits = true;
let showLabels = true;
let showHabitableZone = false;
let showOrbitRuler = false; // NEW: Orbital AU Distance Ruler Toggle
let selectedObject = null;
let trackedObject = null;
let lastFrameTime = performance.now();

// --- Advanced Multi-Filter State ---
const advancedFilters = {
  featuredOnly: false,
  earthLikeHZ: false,      // ดาวคล้ายโลก / ดาวหินใน HZ (R <= 1.85 R⊕)
  multiPlanetHZ: false,    // มีดาวใน HZ ตั้งแต่ 2 ดวงขึ้นไป
  highEccentricity: false, // มีดาววงโคจรรี (e >= 0.1)
  hasDebrisBelt: false,    // มีแถบดาวเคราะห์น้อย / แถบฝุ่น
  spectralClasses: new Set(), // ["G", "K", "M", "F", "A"]
  prefixes: new Set()         // ["HD", "Kepler", "TOI", ...]
};
let isAdvancedFilterOpen = false;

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

// 2D Touch Gestures State
let isTouchPanning2D = false;
let isTouchPinching2D = false;
let touchStartX = 0, touchStartY = 0;
let touchMovedDist = 0;
let lastPinchDist = 0;
let lastPinchCenterX = 0, lastPinchCenterY = 0;

// 3D State
let scene3D, camera3D, renderer3D, controls3D;
let ambientLight3D = null, dirLight3D = null, starLight3D = null, starGlowMesh3D = null;
let starGroup3D = null;
let starMesh3D, starSurfaceUniforms3D = null, planetMeshes3D = [], orbitLines3D = [], hzMesh3D = null, trackRing3D = null;
let beltPoints3D = [], oortPoints3D = null;
let rulerGroup3D = null, rulerLabels3D = []; // NEW: 3D Orbital Ruler Group & HTML Tags
let starLabel3D = null, planetLabels3D = [];
let raycaster3D, mouse3D;
let lastTrackedPos3D = new THREE.Vector3();
const planetTextureCache3D = new Map();
let earthCloudTexture3D = null;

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

function getGasGiantSpectralPalette(tempK, seed) {
  const T = tempK || 220;
  if (T < 150) {
    return {
      primary: new THREE.Color(seed > 0.5 ? 0xd8b480 : 0xc89662),
      secondary: new THREE.Color(0xf4e6cf),
      deep: new THREE.Color(0x7c4d2b),
      accent: new THREE.Color(0xb85a38)
    };
  }
  if (T < 350) {
    return {
      primary: new THREE.Color(0xcfdce6),
      secondary: new THREE.Color(0xf4f8fc),
      deep: new THREE.Color(0x8ba2b8),
      accent: new THREE.Color(0xd9cdb8)
    };
  }
  if (T < 900) {
    return {
      primary: new THREE.Color(0x2d68b8),
      secondary: new THREE.Color(0x639ce0),
      deep: new THREE.Color(0x16366b),
      accent: new THREE.Color(0x4b82c8)
    };
  }
  if (T < 1400) {
    return {
      primary: new THREE.Color(0x4a3f4d),
      secondary: new THREE.Color(0x786470),
      deep: new THREE.Color(0x231d26),
      accent: new THREE.Color(0x9e5b3c)
    };
  }
  return {
    primary: new THREE.Color(0x8e8682),
    secondary: new THREE.Color(0xd6cfc9),
    deep: new THREE.Color(0x3a2824),
    accent: new THREE.Color(0xe85d24)
  };
}

function getIceGiantSpectralPalette(tempK, seed) {
  const T = tempK || 120;
  if (T < 90) {
    return {
      primary: new THREE.Color(0x7ad1db),
      secondary: new THREE.Color(0xb8eef2),
      deep: new THREE.Color(0x489ca8),
      accent: new THREE.Color(0xdcf8fa)
    };
  }
  if (T < 260) {
    return {
      primary: new THREE.Color(seed > 0.45 ? 0x3b7dd8 : 0x3a9db8),
      secondary: new THREE.Color(0x8ac4f2),
      deep: new THREE.Color(0x1d438a),
      accent: new THREE.Color(0xd2ecff)
    };
  }
  return {
    primary: new THREE.Color(0x5b7694),
    secondary: new THREE.Color(0x9eb2c4),
    deep: new THREE.Color(0x314359),
    accent: new THREE.Color(0xc4b093)
  };
}

function analyzePlanetComposition(p) {
  const idLower = String(p.id || "").toLowerCase();
  const nameLower = `${p.name || ""} ${p.nameEn || ""}`.toLowerCase();
  const textAll = `${p.desc || ""} ${p.descEn || ""} ${p.funFact || ""} ${p.funFactEn || ""}`.toLowerCase();

  if (idLower === "earth" || /\bearth\b|โลก/.test(nameLower)) {
    return { biome: "earth", tempK: 288, densityGcm3: 5.51, waterRatio: 0.71 };
  }
  if (idLower === "mercury" || /\bmercury\b|ดาวพุธ/.test(nameLower)) {
    return { biome: "cratered", tempK: 440, densityGcm3: 5.43, waterRatio: 0 };
  }
  if (idLower === "venus" || /\bvenus\b|ดาวศุกร์/.test(nameLower)) {
    return { biome: "venus", tempK: 737, densityGcm3: 5.24, waterRatio: 0 };
  }
  if (idLower === "mars" || /\bmars\b|ดาวอังคาร/.test(nameLower)) {
    return { biome: "mars", tempK: 210, densityGcm3: 3.93, waterRatio: 0.02 };
  }
  if (idLower === "jupiter" || /\bjupiter\b|ดาวพฤหัสบดี/.test(nameLower)) {
    return { biome: "jupiter", tempK: 165, densityGcm3: 1.33, waterRatio: 0 };
  }
  if (idLower === "saturn" || /\bsaturn\b|ดาวเสาร์/.test(nameLower)) {
    return { biome: "saturn", tempK: 134, densityGcm3: 0.69, waterRatio: 0 };
  }
  if (idLower === "uranus" || /\buranus\b|ดาวยูเรนัส/.test(nameLower)) {
    return { biome: "uranus", tempK: 76, densityGcm3: 1.27, waterRatio: 0 };
  }
  if (idLower === "neptune" || /\bneptune\b|ดาวเนปจูน/.test(nameLower)) {
    return { biome: "neptune", tempK: 72, densityGcm3: 1.64, waterRatio: 0 };
  }

  const earthR = p._parsedEarthR || parsePlanetEarthRadius(p);
  const earthM = p._parsedEarthM || parsePlanetEarthMass(p);
  const tempK = extractNumberFromField(p.temp, false) || (p.habitable ? 265 : 320);

  let densityGcm3 = null;
  if (earthM && earthR > 0) {
    densityGcm3 = (earthM / Math.pow(earthR, 3)) * 5.51;
  }

  const isExplicitGas = /gas\s*giant|jovian|jupiter-like|ดาวแก๊สยักษ์|ดาวพฤหัสร้อน/.test(textAll);
  const isExplicitIceGiant = /neptune-like|mini-neptune|sub-neptune|ice\s*giant|ดาวเนปจูน/.test(textAll);
  const isExplicitOcean = /ocean\s*world|water\s*world|hycean|ดาวมหาสมุทร/.test(textAll);

  if (isExplicitGas || earthR >= 6.0 || (earthM && earthM >= 55 && earthR >= 4.2)) {
    return { biome: "gas_giant", tempK, densityGcm3: densityGcm3 || 1.1, waterRatio: 0 };
  }

  if (isExplicitIceGiant || earthR >= 1.75 || (densityGcm3 !== null && densityGcm3 < 2.8 && earthR >= 1.55)) {
    return { biome: "ice_giant", tempK, densityGcm3: densityGcm3 || 1.9, waterRatio: 0.3 };
  }

  if (tempK >= 850) {
    return { biome: "lava", tempK, densityGcm3: densityGcm3 || 5.2, waterRatio: 0 };
  }
  if (tempK <= 190) {
    return { biome: "ice_world", tempK, densityGcm3: densityGcm3 || 3.4, waterRatio: 0.8 };
  }

  if (p.habitable) {
    if (isExplicitOcean || (densityGcm3 !== null && densityGcm3 >= 2.8 && densityGcm3 < 4.3)) {
      return { biome: "ocean_world", tempK, densityGcm3: densityGcm3 || 3.7, waterRatio: 0.92 };
    }
    if (tempK >= 315 || (densityGcm3 !== null && densityGcm3 > 6.2)) {
      return { biome: "arid_terran", tempK, densityGcm3: densityGcm3 || 6.4, waterRatio: 0.14 };
    }
    if (tempK >= 200 && tempK < 245) {
      return { biome: "tundra_world", tempK, densityGcm3: densityGcm3 || 4.8, waterRatio: 0.45 };
    }
    const waterFrac = densityGcm3 ? Math.max(0.22, Math.min(0.75, (6.2 - densityGcm3) / 2.2)) : 0.48;
    return { biome: "temperate_rocky", tempK, densityGcm3: densityGcm3 || 5.3, waterRatio: waterFrac };
  }

  if (tempK > 450) {
    return { biome: "venus", tempK, densityGcm3: densityGcm3 || 5.1, waterRatio: 0 };
  }
  if (tempK >= 250 || earthR < 0.9) {
    return { biome: "cratered", tempK, densityGcm3: densityGcm3 || 5.0, waterRatio: 0 };
  }
  return { biome: "rocky", tempK, densityGcm3: densityGcm3 || 5.0, waterRatio: 0 };
}

function sample3DSphereNoise(x, y, z, seedOffset) {
  const s = seedOffset * 13.7;
  const n1 = Math.sin(x * 2.4 + s + Math.cos(y * 2.1 - z * 1.9 + s) * 1.6)
           * Math.cos(y * 2.3 - s + Math.sin(z * 2.5 + x * 1.7) * 1.6);
  const n2 = Math.sin(x * 5.3 - z * 4.8 + s * 1.7 + Math.cos(y * 5.6) * 1.3)
           * Math.cos(y * 5.1 + x * 4.7 - s);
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

    if (polarCap) {
      r = 0.94; g = 0.97; b = 1.00;
    } else if (continentVal > 0.0) {
      const elev = Math.min(1, continentVal * 2.2);
      const moisture = Math.cos(ny * 3.8 + detail * 1.5);
      if (elev > 0.72) {
        r = 0.54 + elev * 0.24; g = 0.50 + elev * 0.22; b = 0.45 + elev * 0.20;
      } else if (moisture < -0.25 && lat < 0.52) {
        r = 0.78; g = 0.65; b = 0.38;
      } else {
        r = 0.16 + elev * 0.18;
        g = 0.46 + elev * 0.18;
        b = 0.18 + elev * 0.10;
      }
    } else {
      const depth = Math.max(0, Math.min(1, -continentVal * 2.4));
      r = 0.04 + (1 - depth) * 0.12;
      g = 0.23 + (1 - depth) * 0.35;
      b = 0.56 + (1 - depth) * 0.35;
    }

    const cloudN = sample3DSphereNoise(nx * 1.7 + 1.2, ny * 2.8, nz * 1.7 - 0.8, seed + 9.2);
    if (cloudN > 0.28) {
      const cAlpha = Math.min(0.65, (cloudN - 0.28) * 1.45);
      r = r * (1 - cAlpha) + 0.97 * cAlpha;
      g = g * (1 - cAlpha) + 0.98 * cAlpha;
      b = b * (1 - cAlpha) + 1.00 * cAlpha;
    }
  } else if (biome === "ocean_world") {
    const islandVal = n + detail * 0.35 - 0.48;
    const polarIce = lat + n * 0.05 > 0.88;
    if (polarIce) {
      r = 0.88; g = 0.94; b = 0.99;
    } else if (islandVal > 0.0) {
      r = 0.24; g = 0.36; b = 0.28;
    } else {
      const depth = Math.min(1, -islandVal * 1.4);
      r = 0.03 + (1 - depth) * 0.10;
      g = 0.18 + (1 - depth) * 0.32;
      b = 0.48 + (1 - depth) * 0.36;
    }
    const cloudN = sample3DSphereNoise(nx * 1.5, ny * 3.4, nz * 1.5, seed + 5.5);
    if (cloudN > 0.18) {
      const cAlpha = Math.min(0.55, (cloudN - 0.18) * 1.2);
      r = r * (1 - cAlpha) + 0.94 * cAlpha;
      g = g * (1 - cAlpha) + 0.97 * cAlpha;
      b = b * (1 - cAlpha) + 1.00 * cAlpha;
    }
  } else if (biome === "temperate_rocky") {
    const seaThreshold = (comp.waterRatio - 0.5) * 0.7;
    const landVal = n + detail * 0.35 - seaThreshold;
    const polarIce = lat + n * 0.06 > 0.82;

    if (polarIce) {
      r = 0.90; g = 0.94; b = 0.98;
    } else if (landVal > 0.0) {
      const elev = Math.min(1, landVal * 2.0);
      const tintShift = (seed - 0.5) * 0.18;
      r = Math.min(1, Math.max(0.15, 0.44 + elev * 0.22 + tintShift));
      g = Math.min(1, Math.max(0.15, 0.42 + elev * 0.16 - tintShift * 0.4));
      b = Math.min(1, Math.max(0.12, 0.28 + elev * 0.12));
    } else {
      const depth = Math.min(1, -landVal * 2.2);
      r = 0.06 + (1 - depth) * 0.10;
      g = 0.24 + (1 - depth) * 0.26;
      b = 0.46 + (1 - depth) * 0.30;
    }
  } else if (biome === "arid_terran") {
    const basinVal = n + detail * 0.35 + 0.34;
    if (basinVal < 0.0) {
      r = 0.09; g = 0.30; b = 0.48;
    } else {
      const strata = Math.sin(ny * 14.0 + detail * 2.5) * 0.08;
      const shade = 0.78 + n * 0.25 + strata;
      r = Math.min(1, 0.76 * shade);
      g = Math.min(1, 0.52 * shade);
      b = Math.min(1, 0.31 * shade);
    }
  } else if (biome === "tundra_world") {
    const iceCover = lat * 0.85 + n * 0.35 + detail * 0.2;
    if (iceCover > 0.42) {
      r = 0.84; g = 0.90; b = 0.96;
    } else if (n < -0.15) {
      r = 0.08; g = 0.22; b = 0.38;
    } else {
      r = 0.34 + detail * 0.1;
      g = 0.38 + detail * 0.1;
      b = 0.42 + detail * 0.1;
    }
  } else if (biome === "mars") {
    const darkBasalt = n + detail * 0.4 < -0.12;
    const polarIce = lat + n * 0.05 > 0.88;
    if (polarIce) {
      r = 0.92; g = 0.93; b = 0.95;
    } else if (darkBasalt) {
      r = 0.45; g = 0.20; b = 0.13;
    } else {
      const shade = 0.85 + detail * 0.25;
      r = Math.min(1, 0.82 * shade);
      g = Math.min(1, 0.36 * shade);
      b = Math.min(1, 0.20 * shade);
    }
  } else if (biome === "venus") {
    const swirl = Math.sin(ny * 9.0 + n * 3.2) * 0.5 + 0.5;
    r = 0.86 + swirl * 0.10;
    g = 0.68 + swirl * 0.14;
    b = 0.34 + swirl * 0.12;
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
    if (biome === "jupiter") {
      pal = {
        primary: new THREE.Color(0xc89b6e),
        secondary: new THREE.Color(0xf3e5d0),
        deep: new THREE.Color(0x8a4b2a),
        accent: new THREE.Color(0xd65336)
      };
    } else if (biome === "saturn") {
      pal = {
        primary: new THREE.Color(0xdcc38e),
        secondary: new THREE.Color(0xf6ebd2),
        deep: new THREE.Color(0x9e8456),
        accent: new THREE.Color(0xc7aa73)
      };
    } else {
      pal = getGasGiantSpectralPalette(comp.tempK, seed);
    }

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

    if (biome === "jupiter") {
      const spotDist = Math.hypot((nx - 0.55) * 1.3, (ny + 0.36) * 2.4, (nz - 0.75) * 1.3);
      if (spotDist < 0.24) {
        const spotFade = 1 - spotDist / 0.24;
        r = r * (1 - spotFade) + pal.accent.r * spotFade;
        g = g * (1 - spotFade) + pal.accent.g * spotFade;
        b = b * (1 - spotFade) + pal.accent.b * spotFade;
      }
    } else if (biome === "gas_giant" && comp.tempK >= 1400) {
      const glowBand = Math.max(0, band) * Math.max(0, detail);
      r = Math.min(1, r + pal.accent.r * glowBand * 0.65);
      g = Math.min(1, g + pal.accent.g * glowBand * 0.45);
      b = Math.min(1, b + pal.accent.b * glowBand * 0.2);
    }
  } else if (biome === "uranus" || biome === "neptune" || biome === "ice_giant") {
    let pal;
    if (biome === "uranus") {
      pal = {
        primary: new THREE.Color(0x7fd4de),
        secondary: new THREE.Color(0xb8f0f5),
        deep: new THREE.Color(0x4ea3b0),
        accent: new THREE.Color(0xdcf9fc)
      };
    } else if (biome === "neptune") {
      pal = {
        primary: new THREE.Color(0x3668d4),
        secondary: new THREE.Color(0x6398f2),
        deep: new THREE.Color(0x1e3f9e),
        accent: new THREE.Color(0xcfe4ff)
      };
    } else {
      pal = getIceGiantSpectralPalette(comp.tempK, seed);
    }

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

  const width = 512;
  const height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const baseCol = new THREE.Color(colorKey);
  const seed = hashPlanetSeed(p.id || p.name || colorKey);

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const phi = v * Math.PI;
    const ny = Math.cos(phi);
    const sinPhi = Math.sin(phi);

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const theta = u * Math.PI * 2;
      const nx = -sinPhi * Math.cos(theta);
      const nz = sinPhi * Math.sin(theta);

      const [r, g, b] = computePlanetSurfaceRGB(comp, nx, ny, nz, baseCol, seed);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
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
  const width = 512;
  const height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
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
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = alpha;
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
  off.width = size;
  off.height = size;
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
      if (r2 > 0.975) {
        alpha = Math.max(0, Math.min(255, Math.round(((1.015 - r2) / 0.04) * 255)));
      }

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

// --- 2D Procedural Solar Plasma Sphere Generator ---
function get2DStarPlasmaSprite(colorHex) {
  const key = (colorHex || "#ffaa00").toLowerCase();
  if (starTextureCache2D.has(key)) return starTextureCache2D.get(key);

  const size = 256;
  const off = document.createElement("canvas");
  off.width = size;
  off.height = size;
  const octx = off.getContext("2d");
  const img = octx.createImageData(size, size);
  const data = img.data;

  const baseCol = new THREE.Color(key);
  const deepCol = baseCol.clone().multiplyScalar(0.32);
  deepCol.r = Math.min(1, deepCol.r * 1.35);
  const brightCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.78);

  const half = size * 0.5;
  const maxR = half - 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / maxR;
      const dy = (y - half) / maxR;
      const r2 = dx * dx + dy * dy;
      const idx = (y * size + x) * 4;

      if (r2 > 1.0) {
        data[idx + 3] = 0;
        continue;
      }

      const dz = Math.sqrt(Math.max(0, 1.0 - r2));
      const sx = dx * 7.5;
      const sy = dy * 7.5;
      const sz = dz * 7.5;

      const n1 = Math.sin(sx * 1.7 + Math.cos(sy * 1.9 + sz * 1.3) * 1.8) * Math.cos(sy * 1.6 + Math.sin(sz * 2.1 + sx * 1.2) * 1.8);
      const n2 = Math.sin(sx * 3.8 + sz * 3.4 + Math.cos(sy * 4.1) * 1.5) * Math.cos(sy * 3.7 - sx * 3.2);
      const n3 = Math.sin(sx * 8.2 + sy * 7.9 + sz * 8.5);
      const ridge = 1.0 - Math.abs(n1 * 0.6 + n2 * 0.4);
      const gran = Math.max(0, Math.min(1, Math.pow(ridge, 1.55) * 0.85 + n3 * 0.14 + 0.15));

      const flare = Math.max(0, (gran - 0.78) / 0.22);
      const limb = Math.pow(dz, 0.46);

      let r = deepCol.r + (baseCol.r - deepCol.r) * gran;
      let g = deepCol.g + (baseCol.g - deepCol.g) * gran;
      let b = deepCol.b + (baseCol.b - deepCol.b) * gran;

      r = r + (brightCol.r - r) * (flare * flare * 0.92);
      g = g + (brightCol.g - g) * (flare * flare * 0.92);
      b = b + (brightCol.b - b) * (flare * flare * 0.92);

      r *= (0.42 + 0.68 * limb);
      g *= (0.36 + 0.72 * limb);
      b *= (0.32 + 0.74 * limb);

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

// --- 3D 360-Degree Seamless Solar Plasma Material ---
function createSolarSurfaceMaterial3D(starColorHex) {
  const baseCol = new THREE.Color(starColorHex || "#ffaa00");
  const deepCol = baseCol.clone().multiplyScalar(0.28);
  deepCol.r = Math.min(1.0, deepCol.r * 1.45);
  const brightCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.82);

  const uniforms = {
    uTime: { value: 0 },
    uBaseColor: { value: baseCol },
    uDeepColor: { value: deepCol },
    uBrightColor: { value: brightCol }
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms,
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
          freq *= 2.12;
          amp *= 0.48;
        }
        return sum;
      }

      void main() {
        vec3 p = vObjPos * 5.2;
        float flow = uTime * 0.14;

        float nMain = plasmaFbm(p + vec3(flow, -flow * 0.7, flow * 0.4));
        float nFine = snoise(vObjPos * 18.5 - vec3(flow * 1.4));
        float heat = clamp(nMain * 1.05 + nFine * 0.14, 0.0, 1.35);

        float activeFlare = smoothstep(0.84, 1.18, heat);

        vec3 col = mix(uDeepColor, uBaseColor, smoothstep(0.22, 0.85, heat));
        col = mix(col, uBrightColor, activeFlare * 0.92);

        float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
        float limb = pow(ndotv, 0.42);
        col *= (0.44 + 0.66 * limb);

        float rim = pow(1.0 - ndotv, 3.2);
        col += uBaseColor * rim * 0.42;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  return { material: mat, uniforms: uniforms };
}

// --- UI Toggles ---
function togglePlanetStrip(forceState) {
  const strip = document.getElementById("planet-selector-strip");
  const miniBtn = document.getElementById("btn-open-planet-strip");
  if (!strip || !miniBtn) return;

  isPlanetStripOpen = forceState !== undefined ? forceState : !isPlanetStripOpen;
  strip.classList.toggle("hidden", !isPlanetStripOpen);
  miniBtn.classList.toggle("hidden", isPlanetStripOpen);
}

function toggleSpeedBar(forceState) {
  const bar = document.getElementById("speed-controls-bar");
  const miniBtn = document.getElementById("btn-open-speed-bar");
  if (!bar || !miniBtn) return;

  isSpeedBarOpen = forceState !== undefined ? forceState : !isSpeedBarOpen;
  bar.classList.toggle("hidden", !isSpeedBarOpen);
  miniBtn.classList.toggle("hidden", isSpeedBarOpen);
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

  isSettingsOpen = forceState !== undefined ? forceState : !isSettingsOpen;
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

  if (ambientLight3D) ambientLight3D.intensity = realisticLighting ? 0.04 : 0.9;
  if (dirLight3D) dirLight3D.intensity = realisticLighting ? 0.0 : 0.5;
  if (starLight3D) {
    starLight3D.color.setHex(0xffffff);
    starLight3D.intensity = realisticLighting ? 2.4 : 1.5;
  }
  if (starGlowMesh3D) starGlowMesh3D.visible = true;
  planetMeshes3D.forEach(item => {
    if (item.mesh && item.mesh.material) {
      item.mesh.material.roughness = realisticLighting ? 0.85 : 0.55;
      item.mesh.material.metalness = realisticLighting ? 0.03 : 0.08;
      item.mesh.material.needsUpdate = true;
    }
  });
}

function toggleSystemSidebar(forceState) {
  const sidebar = document.getElementById("system-sidebar");
  const toggleBtn = document.getElementById("btn-toggle-systems");
  if (!sidebar) return;

  isSystemSidebarOpen = forceState !== undefined ? forceState : !isSystemSidebarOpen;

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

// --- Orbital AU Distance Ruler Button Injector & Toggle ---
function injectOrbitRulerButton() {
  if (document.getElementById("btn-ruler-toggle")) return;
  const orbitBtn = document.getElementById("btn-orbit-toggle");
  if (!orbitBtn || !orbitBtn.parentElement) return;

  const rulerBtn = document.createElement("button");
  rulerBtn.id = "btn-ruler-toggle";
  rulerBtn.type = "button";
  rulerBtn.title = currentLang === "en" ? "Toggle Orbital AU Distance Ruler" : "เปิด/ปิด เส้นประวัดระยะ AU ตามแนววงโคจร";
  rulerBtn.className = "p-1.5 md:p-2 text-xs rounded-lg bg-slate-800 text-slate-400 hover:bg-slate-700 transition-all border border-slate-700";
  rulerBtn.innerHTML = `<i class="fa-solid fa-ruler-vertical"></i>`;
  rulerBtn.onclick = toggleOrbitRuler;

  orbitBtn.insertAdjacentElement("afterend", rulerBtn);
}

function toggleOrbitRuler() {
  showOrbitRuler = !showOrbitRuler;
  const btn = document.getElementById("btn-ruler-toggle");
  if (btn) {
    btn.className = showOrbitRuler
      ? "p-1.5 md:p-2 text-xs rounded-lg bg-rose-600/30 text-rose-300 hover:bg-rose-600/40 transition-all border border-rose-500/60 glow-effect"
      : "p-1.5 md:p-2 text-xs rounded-lg bg-slate-800 text-slate-400 hover:bg-slate-700 transition-all border border-slate-700";
  }
  if (rulerGroup3D) rulerGroup3D.visible = showOrbitRuler;
  const labelsContainer = document.getElementById("ruler-labels-container-3d");
  if (labelsContainer) labelsContainer.classList.toggle("hidden", !showOrbitRuler || viewMode !== "3d");
}

function formatRulerAuText(au) {
  if (au === undefined || au === null || isNaN(au)) return "";
  if (au < 0.05) return `${au.toFixed(3)} AU`;
  if (au < 10) return `${au.toFixed(2)} AU`;
  return `${au.toFixed(1)} AU`;
}

// --- True Astronomical Scale & Keplerian Elliptical Orbit Helpers ---
function getAuScale(sys) {
  return sys._safeRealAuScale || REAL_AU_BASE_PX;
}

function getStarBaseRadius(sys) {
  if (!isRealisticScale) {
    return sys.star._safeSchematicRadius || Number(sys.star.radius) || 20;
  }
  const solarR = sys.star._parsedSolarR !== undefined ? sys.star._parsedSolarR : parseStarSolarRadius(sys);
  return solarR * REAL_SOLAR_RADIUS_PX;
}

function getPlanetSchematicSize(p) {
  return p._safeSchematicSize !== undefined ? p._safeSchematicSize : (Number(p.size) || 6);
}

function getPlanetRealRadius(p, sys) {
  const earthR = p._parsedEarthR !== undefined ? p._parsedEarthR : parsePlanetEarthRadius(p);
  const rawR = earthR * REAL_EARTH_RADIUS_PX;
  if (sys) {
    const starR = getStarBaseRadius(sys);
    const maxRatio = p.hasRing ? 0.08 : 0.095;
    return Math.min(rawR, starR * maxRatio);
  }
  return rawR;
}

function getPlanetSemiMajorAxis(sys, p) {
  const starR = getStarBaseRadius(sys);
  const ringMult = p.hasRing ? 2.1 : 1.15;
  const ecc = p._eccentricity || 0;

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
  return getEllipticalRadiusAtAngle(a, p._eccentricity || 0, p._omegaRad || 0, theta);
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
    let targetPos;
    if (isStar) {
      targetPos = new THREE.Vector3(0, 0, 0);
    } else {
      targetPos = getPlanetPosition3D(sys, obj, obj.angle);
    }

    const vFovRad = (camera3D.fov * Math.PI) / 180;
    const halfScreenH = Math.max(240, window.innerHeight * 0.5);
    const idealCamDist = (Math.max(0.01, objRadius3D) * halfScreenH) / (targetScreenRadius * Math.tan(vFovRad / 2));
    const clampedCamDist = Math.max(0.08, Math.min(90000, idealCamDist));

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
  if (trackRing3D) trackRing3D.visible = false;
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
  if (trackedObject && sys) {
    banner.classList.remove("hidden");
    const isStar = trackedObject === sys.star;
    targetNameEl.innerText = isStar ? getDisplayStarName(sys) : getDisplayPlanetName(trackedObject);
  } else {
    banner.classList.add("hidden");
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

  renderPlanetSelectorStrip();
}

// --- Initialization ---
window.addEventListener("DOMContentLoaded", () => {
  startPreloaderSequence();
  injectOrbitRulerButton();
  toggleSystemSidebar(isSystemSidebarOpen);
  syncSpeedPresetButtons();
  init2D();
  init3D();
  setStarfieldMode(showStarfield);
  setLanguage(currentLang);
  selectSystem("sol");
  setupEventListeners();
  lastFrameTime = performance.now();
  requestAnimationFrame(animate);
});

// --- Advanced Multi-Filter Modal & Helpers ---
function extractSystemPrefix(name) {
  if (!name) return "";
  const clean = name.trim();
  const m = clean.match(/^(HAT-P|HATS|TRAPPIST|OGLE|MOA|KELT|CoRoT|WASP|Kepler|KIC|KOI|TOI|TIC|HD|HIP|HR|GJ|Gl|LHS|LP|Wolf|Ross|BD|CD|CPD|K2)(?=[\s\-+0-9])/i);
  if (m) {
    const raw = m[1];
    const upperMap = {
      "hd": "HD", "toi": "TOI", "hip": "HIP", "gj": "GJ", "gl": "Gl",
      "kic": "KIC", "koi": "KOI", "tic": "TIC", "k2": "K2", "wasp": "WASP",
      "hat-p": "HAT-P", "hats": "HATS", "trappist": "TRAPPIST", "lhs": "LHS",
      "bd": "BD", "cd": "CD", "hr": "HR", "kepler": "Kepler", "corot": "CoRoT"
    };
    return upperMap[raw.toLowerCase()] || raw;
  }
  return "";
}

function getActiveFilterCount() {
  let count = 0;
  if (advancedFilters.featuredOnly) count++;
  if (advancedFilters.earthLikeHZ) count++;
  if (advancedFilters.multiPlanetHZ) count++;
  if (advancedFilters.highEccentricity) count++;
  if (advancedFilters.hasDebrisBelt) count++;
  count += advancedFilters.spectralClasses.size;
  count += advancedFilters.prefixes.size;
  return count;
}

function systemMatchesAdvancedFilters(sys) {
  if (advancedFilters.featuredOnly && !sys._featured) return false;

  if (advancedFilters.earthLikeHZ) {
    const hasEarthLike = (sys.planets || []).some(p => {
      const r = p._parsedEarthR || parsePlanetEarthRadius(p);
      return p.habitable && r <= 1.85;
    });
    if (!hasEarthLike) return false;
  }

  if (advancedFilters.multiPlanetHZ) {
    const hzCount = (sys.planets || []).filter(p => p.habitable).length;
    if (hzCount < 2) return false;
  }

  if (advancedFilters.highEccentricity) {
    const hasHighEcc = (sys.planets || []).some(p => (p._eccentricity || 0) >= 0.1);
    if (!hasHighEcc) return false;
  }

  if (advancedFilters.hasDebrisBelt) {
    const hasBelt = (Array.isArray(sys._belts) && sys._belts.length > 0) || Boolean(sys._oortCloud);
    if (!hasBelt) return false;
  }

  if (advancedFilters.spectralClasses.size > 0) {
    const sp = getStarSpectralClass(sys);
    if (!advancedFilters.spectralClasses.has(sp)) return false;
  }

  if (advancedFilters.prefixes.size > 0) {
    const pfx = extractSystemPrefix(sys.name);
    if (!pfx || !advancedFilters.prefixes.has(pfx)) return false;
  }

  return true;
}

function resetAllAdvancedFilters() {
  advancedFilters.featuredOnly = false;
  advancedFilters.earthLikeHZ = false;
  advancedFilters.multiPlanetHZ = false;
  advancedFilters.highEccentricity = false;
  advancedFilters.hasDebrisBelt = false;
  advancedFilters.spectralClasses.clear();
  advancedFilters.prefixes.clear();
  renderPrefixFilterChips();
  renderAdvancedFilterModalBody();
  renderSystemList();
}

function ensureAdvancedFilterModal() {
  let modal = document.getElementById("advanced-filter-modal");
  if (modal) return modal;

  modal = document.createElement("div");
  modal.id = "advanced-filter-modal";
  modal.className = "fixed inset-0 z-50 hidden flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm";
  modal.onclick = (e) => {
    if (e.target === modal) toggleAdvancedFilterModal(false);
  };

  modal.innerHTML = `
    <div class="w-full max-w-md bg-slate-900/95 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
      <div class="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
        <div class="flex items-center gap-2">
          <i class="fa-solid fa-sliders text-blue-400 text-sm"></i>
          <h3 id="adv-filter-modal-title" class="text-sm font-semibold text-white">ตัวกรองระบบดาวขั้นสูง (Advanced Filter)</h3>
        </div>
        <button type="button" onclick="toggleAdvancedFilterModal(false)" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition-all">
          <i class="fa-solid fa-xmark text-xs"></i>
        </button>
      </div>
      <div id="adv-filter-modal-body" class="p-4 overflow-y-auto space-y-4 text-xs"></div>
      <div class="px-4 py-3 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between gap-2">
        <button type="button" onclick="resetAllAdvancedFilters()" id="adv-filter-reset-btn" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-medium transition-all">
          ล้างตัวกรองทั้งหมด
        </button>
        <button type="button" onclick="toggleAdvancedFilterModal(false)" id="adv-filter-apply-btn" class="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow transition-all">
          ดูผลลัพธ์
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  return modal;
}

function toggleAdvancedFilterModal(forceState) {
  const modal = ensureAdvancedFilterModal();
  isAdvancedFilterOpen = forceState !== undefined ? forceState : !isAdvancedFilterOpen;
  if (isAdvancedFilterOpen) {
    renderAdvancedFilterModalBody();
    modal.classList.remove("hidden");
  } else {
    modal.classList.add("hidden");
  }
}

function toggleAdvBoolFilter(key) {
  advancedFilters[key] = !advancedFilters[key];
  renderPrefixFilterChips();
  renderAdvancedFilterModalBody();
  renderSystemList();
}

function toggleAdvSpectralFilter(sp) {
  if (advancedFilters.spectralClasses.has(sp)) {
    advancedFilters.spectralClasses.delete(sp);
  } else {
    advancedFilters.spectralClasses.add(sp);
  }
  renderPrefixFilterChips();
  renderAdvancedFilterModalBody();
  renderSystemList();
}

function toggleAdvPrefixFilter(pfx) {
  if (advancedFilters.prefixes.has(pfx)) {
    advancedFilters.prefixes.delete(pfx);
  } else {
    advancedFilters.prefixes.add(pfx);
  }
  renderPrefixFilterChips();
  renderAdvancedFilterModalBody();
  renderSystemList();
}

function renderAdvancedFilterModalBody() {
  const body = document.getElementById("adv-filter-modal-body");
  if (!body) return;

  const isEn = currentLang === "en";
  const titleEl = document.getElementById("adv-filter-modal-title");
  const resetBtn = document.getElementById("adv-filter-reset-btn");
  const applyBtn = document.getElementById("adv-filter-apply-btn");
  if (titleEl) titleEl.textContent = isEn ? "Advanced System Filter (Multi-Select)" : "ตัวกรองระบบดาวขั้นสูง (เลือกผสมได้หลายข้อ)";
  if (resetBtn) resetBtn.textContent = isEn ? "Reset All" : "ล้างตัวกรองทั้งหมด";

  const allKeys = Object.keys(systemsData);
  const matchingCount = allKeys.filter(k => systemMatchesAdvancedFilters(systemsData[k])).length;
  if (applyBtn) {
    applyBtn.textContent = isEn ? `Show ${matchingCount} Systems` : `ดูผลลัพธ์ (${matchingCount} ระบบ)`;
  }

  const featureItems = [
    {
      key: "earthLikeHZ",
      icon: "fa-earth-americas",
      color: "emerald",
      label: isEn ? "Earth-like / Rocky Planet in HZ (≤ 1.85 R⊕)" : "มีดาวคล้ายโลก / ดาวหินใน HZ (≤ 1.85 R⊕)"
    },
    {
      key: "featuredOnly",
      icon: "fa-star",
      color: "amber",
      label: isEn ? "Featured / Iconic Systems" : "ระบบดาวเด่นน่าสนใจ (Featured)"
    },
    {
      key: "multiPlanetHZ",
      icon: "fa-layer-group",
      color: "cyan",
      label: isEn ? "Multiple Planets in HZ (≥ 2)" : "มีดาวเคราะห์ในโซน HZ หลายดวง (≥ 2 ดวง)"
    },
    {
      key: "highEccentricity",
      icon: "fa-circle-notch",
      color: "purple",
      label: isEn ? "High Elliptical Orbit (e ≥ 0.10)" : "วงโคจรวงรีชัดเจน (Eccentricity ≥ 0.10)"
    },
    {
      key: "hasDebrisBelt",
      icon: "fa-ring",
      color: "sky",
      label: isEn ? "Has Asteroid / Debris Belt" : "มีแถบดาวเคราะห์น้อย / วงแหวนฝุ่น"
    }
  ];

  const spectralItems = [
    { code: "G", label: isEn ? "G-Type (Sun-like)" : "ดาวฤกษ์ G-Type (คล้ายดวงอาทิตย์)" },
    { code: "K", label: isEn ? "K-Type (Orange Dwarf)" : "ดาวฤกษ์ K-Type (ดาวแคระส้ม)" },
    { code: "M", label: isEn ? "M-Dwarf (Red Dwarf)" : "ดาวฤกษ์ M-Dwarf (ดาวแคระแดง)" },
    { code: "F", label: isEn ? "F-Type (Yellow-White)" : "ดาวฤกษ์ F-Type (ขาวอมเหลือง)" },
    { code: "A", label: isEn ? "A-Type (White Star)" : "ดาวฤกษ์ A-Type (ดาวฤกษ์สีขาว)" }
  ];

  const prefixCounts = {};
  allKeys.forEach(k => {
    const pfx = extractSystemPrefix(systemsData[k].name);
    if (pfx && !/^\d+$/.test(pfx)) {
      prefixCounts[pfx] = (prefixCounts[pfx] || 0) + 1;
    }
  });
  const sortedPrefixes = Object.entries(prefixCounts)
    .filter(([, cnt]) => cnt >= 2)
    .sort((a, b) => b[1] - a[1]);

  let html = `
    <div>
      <div class="text-[11px] font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
        <i class="fa-solid fa-sparkles text-amber-400 text-[10px]"></i>
        <span>${isEn ? "Planetary & System Traits" : "คุณสมบัติของระบบดาวเคราะห์"}</span>
      </div>
      <div class="grid grid-cols-1 gap-1.5">
        ${featureItems.map(item => {
          const active = advancedFilters[item.key];
          return `
            <button type="button" onclick="toggleAdvBoolFilter('${item.key}')"
              class="w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between transition-all ${
                active
                  ? "bg-blue-600/25 border-blue-400 text-white font-semibold"
                  : "bg-slate-950/70 border-slate-800 text-slate-300 hover:bg-slate-800/60"
              }">
              <span class="flex items-center gap-2">
                <i class="fa-solid ${item.icon} text-${item.color}-400 w-4 text-center"></i>
                <span>${item.label}</span>
              </span>
              <span class="w-4 h-4 rounded flex items-center justify-center border ${
                active ? "bg-blue-500 border-blue-300 text-white" : "border-slate-600 bg-slate-900"
              }">
                ${active ? '<i class="fa-solid fa-check text-[9px]"></i>' : ''}
              </span>
            </button>
          `;
        }).join("")}
      </div>
    </div>

    <div>
      <div class="text-[11px] font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
        <i class="fa-solid fa-sun text-orange-400 text-[10px]"></i>
        <span>${isEn ? "Host Star Spectral Type" : "ชนิดของดาวฤกษ์ศูนย์กลาง (Spectral Type)"}</span>
      </div>
      <div class="flex flex-wrap gap-1.5">
        ${spectralItems.map(sp => {
          const active = advancedFilters.spectralClasses.has(sp.code);
          return `
            <button type="button" onclick="toggleAdvSpectralFilter('${sp.code}')"
              class="px-2.5 py-1.5 rounded-lg border text-[11px] transition-all flex items-center gap-1.5 ${
                active
                  ? "bg-amber-500/25 border-amber-400 text-amber-200 font-semibold"
                  : "bg-slate-950/70 border-slate-800 text-slate-300 hover:bg-slate-800"
              }">
              <span>${sp.label}</span>
              ${active ? '<i class="fa-solid fa-check text-[9px] text-amber-300"></i>' : ''}
            </button>
          `;
        }).join("")}
      </div>
    </div>

    <div>
      <div class="text-[11px] font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
        <i class="fa-solid fa-tag text-cyan-400 text-[10px]"></i>
        <span>${isEn ? "Catalog Name Prefix (Multi-Select)" : "คำขึ้นต้นชื่อระบบดาว (เลือกได้หลายรายการ)"}</span>
      </div>
      <div class="flex flex-wrap gap-1.5">
        ${sortedPrefixes.map(([pfx, cnt]) => {
          const active = advancedFilters.prefixes.has(pfx);
          return `
            <button type="button" onclick="toggleAdvPrefixFilter('${pfx}')"
              class="px-2.5 py-1 rounded-lg border text-[11px] transition-all ${
                active
                  ? "bg-blue-600 border-blue-400 text-white font-semibold shadow-sm"
                  : "bg-slate-950/70 border-slate-800 text-slate-300 hover:bg-slate-800"
              }">
              ${pfx} <span class="opacity-70">(${cnt})</span>
            </button>
          `;
        }).join("")}
      </div>
    </div>
  `;

  body.innerHTML = html;
}

function renderPrefixFilterChips() {
  const container = document.getElementById("prefix-filter-chips");
  if (!container) return;

  const isEn = currentLang === "en";
  const activeCount = getActiveFilterCount();

  container.innerHTML = "";

  // Main Advanced Filter Trigger Button
  const advBtn = document.createElement("button");
  advBtn.type = "button";
  advBtn.className = activeCount > 0
    ? "w-full py-1.5 px-2.5 rounded-lg text-[11px] font-semibold bg-blue-600/35 hover:bg-blue-600/45 text-white border border-blue-400/70 flex items-center justify-between transition-all shadow-sm"
    : "w-full py-1.5 px-2.5 rounded-lg text-[11px] font-medium bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-slate-700/80 flex items-center justify-between transition-all";
  advBtn.innerHTML = `
    <span class="flex items-center gap-1.5">
      <i class="fa-solid fa-sliders text-blue-400 text-[10px]"></i>
      <span>${isEn ? "Advanced Filters" : "ตัวกรองขั้นสูง (Advanced)"}</span>
    </span>
    <span class="flex items-center gap-1.5">
      ${activeCount > 0
        ? `<span class="px-1.5 py-0.2 rounded-full bg-blue-500 text-white text-[10px] font-bold">${activeCount}</span>`
        : `<span class="text-[10px] text-slate-400">${isEn ? "All" : "ทั้งหมด"}</span>`
      }
      <i class="fa-solid fa-chevron-right text-[9px] text-slate-400"></i>
    </span>
  `;
  advBtn.onclick = () => toggleAdvancedFilterModal(true);
  container.appendChild(advBtn);

  // Quick Reset Pill if any advanced filter is active
  if (activeCount > 0) {
    const resetPill = document.createElement("button");
    resetPill.type = "button";
    resetPill.className = "px-2 py-1 rounded-lg text-[10px] font-medium bg-rose-950/60 hover:bg-rose-800/70 text-rose-300 border border-rose-500/40 whitespace-nowrap flex-shrink-0 transition-all";
    resetPill.innerHTML = `<i class="fa-solid fa-rotate-left mr-1"></i>${isEn ? "Reset" : "ล้าง"}`;
    resetPill.onclick = resetAllAdvancedFilters;
    container.appendChild(resetPill);
  }

  const hint = document.getElementById("prefix-active-hint");
  if (hint) {
    if (activeCount > 0) {
      const tags = [];
      if (advancedFilters.earthLikeHZ) tags.push(isEn ? "Earth-like HZ" : "คล้ายโลกใน HZ");
      if (advancedFilters.featuredOnly) tags.push(isEn ? "Featured" : "ระบบเด่น");
      if (advancedFilters.multiPlanetHZ) tags.push(isEn ? "Multi-HZ" : "หลายดวงใน HZ");
      if (advancedFilters.highEccentricity) tags.push("e ≥ 0.1");
      if (advancedFilters.hasDebrisBelt) tags.push(isEn ? "Debris Belt" : "มีแถบหิน/ฝุ่น");
      advancedFilters.spectralClasses.forEach(sp => tags.push(`${sp}-Type`));
      advancedFilters.prefixes.forEach(pfx => tags.push(pfx));
      hint.textContent = tags.join(" • ");
      hint.classList.remove("hidden");
    } else {
      hint.classList.add("hidden");
    }
  }
}

// --- System Search & List Management ---
function handleSystemSearch(val) {
  systemSearchQuery = (val || "").trim();
  const clearBtn = document.getElementById("btn-clear-search");
  if (clearBtn) {
    clearBtn.classList.toggle("hidden", systemSearchQuery.length === 0 && getActiveFilterCount() === 0);
  }
  renderSystemList();
}

function clearSystemSearch() {
  const input = document.getElementById("system-search-input");
  if (input) {
    input.value = "";
    input.focus();
  }
  resetAllAdvancedFilters();
  handleSystemSearch("");
}

function renderSystemList() {
  const container = document.getElementById("system-list");
  if (!container) return;
  container.innerHTML = "";
  
  const allKeys = Object.keys(systemsData);
  const q = systemSearchQuery.toLowerCase();
  const activeFilterCount = getActiveFilterCount();

  const filteredKeys = allKeys.filter(key => {
    const sys = systemsData[key];
    if (!systemMatchesAdvancedFilters(sys)) return false;

    if (q) {
      const sysNameLower = (sys.name || "").toLowerCase();
      const starNameLower = (sys.star?.name || "").toLowerCase();
      const matchSystem = sysNameLower.includes(q);
      const matchStar = starNameLower.includes(q);
      const matchType = (sys.type || "").toLowerCase().includes(q);
      const matchTag = (sys._featured?.tagTh || "").toLowerCase().includes(q) || (sys._featured?.tagEn || "").toLowerCase().includes(q);
      const matchPlanet = (sys.planets || []).some(p => (p.name || "").toLowerCase().includes(q) || (p.nameEn || "").toLowerCase().includes(q));
      return matchSystem || matchStar || matchType || matchTag || matchPlanet;
    }

    return true;
  });

  filteredKeys.sort((a, b) => {
    if (a === "sol") return -1;
    if (b === "sol") return 1;
    const fa = systemsData[a]._featured;
    const fb = systemsData[b]._featured;
    if (fa && fb) return fa.rank - fb.rank;
    if (fa) return -1;
    if (fb) return 1;
    return 0;
  });

  const isFiltering = Boolean(q || activeFilterCount > 0);
  const countBadge = document.getElementById("system-count-badge");
  if (countBadge) countBadge.innerText = isFiltering ? `${filteredKeys.length}/${allKeys.length} ${t("systemUnit")}` : `${allKeys.length} ${t("systemUnit")}`;

  const toggleBtnText = document.getElementById("btn-toggle-systems-text");
  if (toggleBtnText) toggleBtnText.innerText = `${t("systemsBtn")} (${allKeys.length})`;

  if (filteredKeys.length === 0) {
    const emptyState = document.createElement("div");
    emptyState.className = "text-center py-8 px-3 text-slate-400 text-xs space-y-2";
    emptyState.innerHTML = `
      <i class="fa-solid fa-telescope text-2xl text-slate-600 block"></i>
      <div>${t("emptySearch")}</div>
      <button type="button" onclick="clearSystemSearch()" class="mt-1 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] border border-slate-700 transition-all">
        ${t("clearFilterBtn")}
      </button>
    `;
    container.appendChild(emptyState);
    return;
  }

  filteredKeys.forEach(key => {
    const sys = systemsData[key];
    const isSelected = key === currentSystemId;
    const isSol = key === "sol";
    const feat = sys._featured;

    let cardStyleClass;
    if (isSol) {
      cardStyleClass = isSelected
        ? "bg-purple-600/35 border-purple-400 text-white font-semibold solar-glow"
        : "bg-purple-950/35 border-purple-500/45 text-purple-100 hover:bg-purple-900/45 hover:border-purple-400/70";
    } else if (isSelected) {
      cardStyleClass = "bg-blue-600/30 border-blue-500/60 text-white font-semibold glow-effect";
    } else if (feat) {
      cardStyleClass = "bg-amber-950/20 border-amber-500/35 text-slate-200 hover:bg-amber-900/25 hover:border-amber-400/60";
    } else {
      cardStyleClass = "bg-slate-900/40 border-slate-800/60 text-slate-400 hover:bg-slate-800/50 hover:text-slate-200";
    }

    const row = document.createElement("div");
    row.className = `w-full p-2.5 rounded-xl transition-all flex items-center justify-between border cursor-pointer ${cardStyleClass}`;
    row.onclick = () => {
      selectSystem(key);
      if (window.innerWidth < 768) toggleSystemSidebar(false);
    };
    
    const subText = isSol
      ? `${t("ourSolarTag")} • ${sys.planets.length} ${t("planetUnit")}`
      : feat
        ? `${getFeaturedTag(feat)} • ${sys.planets.length} ${t("planetShortUnit")}`
        : `${sys.planets.length} ${t("planetUnit")} • ${sys.discoveryYear}`;

    row.innerHTML = `
      <div class="flex items-center gap-2.5 min-w-0 flex-1">
        <div class="w-3 h-3 rounded-full flex-shrink-0" style="background-color: ${sys.star.color}; box-shadow: 0 0 6px ${sys.star.color}"></div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <span class="text-xs truncate">${getDisplaySystemName(sys)}</span>
            ${isSol ? `<span class="px-1.5 py-0.2 rounded bg-purple-500/25 border border-purple-400/50 text-purple-200 text-[9px] font-semibold flex-shrink-0"><i class="fa-solid fa-earth-americas text-[8px] mr-0.5"></i>${t("solarTagShort")}</span>` : ''}
            ${feat ? `<span class="px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[9px] font-semibold flex-shrink-0"><i class="fa-solid fa-star text-[8px] mr-0.5"></i>${t("featuredTagShort")}</span>` : ''}
          </div>
          <div class="text-[10px] ${feat ? 'text-amber-200/75' : (isSol ? 'text-purple-200/80' : 'opacity-60')} truncate">
            ${subText}
          </div>
        </div>
      </div>
      ${sys.isCustom ? `
        <div class="flex items-center gap-1 flex-shrink-0 ml-1">
          <span class="text-[9px] bg-emerald-950 text-emerald-400 border border-emerald-800 px-1.5 py-0.5 rounded">Custom</span>
          <button type="button" onclick="deleteCustomSystem(event, '${key}')" class="w-5 h-5 rounded bg-rose-950/70 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-800/70 flex items-center justify-center transition-all">
            <i class="fa-solid fa-trash-can text-[9px]"></i>
          </button>
        </div>
      ` : ''}
    `;
    container.appendChild(row);
  });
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

  renderPrefixFilterChips();
  if (currentSystemId === systemId) selectSystem("sol");
  else renderSystemList();
}

function renderPlanetSelectorStrip() {
  const strip = document.getElementById("planet-selector-list");
  if (!strip) return;
  strip.innerHTML = "";

  const sys = systemsData[currentSystemId];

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
  currentSystemId = systemId;
  trackedObject = null;
  renderSystemList();
  
  const sys = systemsData[systemId];
  calibrateSystemOrbits(sys);
  const feat = sys._featured;

  const featBadge = document.getElementById("header-featured-badge");
  if (featBadge) featBadge.classList.toggle("hidden", !feat);

  document.getElementById("current-system-subtitle").innerText = systemId === "sol"
    ? `${t("ourSolarTag")} • 8 ${t("planetUnit")}`
    : feat
      ? `${getDisplaySystemName(sys)} • ${getFeaturedTag(feat)} (${sys.discoveryYear})`
      : `${getDisplaySystemName(sys)} • ${sys.type} (${sys.discoveryYear})`;
  
  sys.planets.forEach(p => { if (p.angle === undefined) p.angle = Math.random() * Math.PI * 2; });

  closeInfoDrawer();
  updateTrackingUI();
  build3DScene();
  resetAllViewCameras();
}

// --- 2D Starfield Background Generator ---
function init2DStars() {
  stars2D = [];
  const count = 240;
  for (let i = 0; i < count; i++) {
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

// --- 2D Sparse Asteroid Belts & Oort Cloud Renderer ---
function draw2DBeltsAndOort(sys, centerX, centerY) {
  const w = canvas2D.width;
  const h = canvas2D.height;
  const diag = Math.hypot(w, h) * 0.75;
  const distToCenter = Math.hypot(centerX - w * 0.5, centerY - h * 0.5);

  if (Array.isArray(sys._belts) && sys._belts.length > 0) {
    ctx2D.save();
    for (const belt of sys._belts) {
      ctx2D.fillStyle = belt.color || "#9ca3af";
      for (let i = 0; i < belt.particles.length; i++) {
        const pt = belt.particles[i];
        const rWorld = getBeltParticleDist(sys, pt.au);
        const rScreen = rWorld * zoom2D;

        if (rScreen < 6 || distToCenter - rScreen > diag || rScreen - distToCenter > diag) continue;

        const sx = centerX + Math.cos(pt.angle) * rScreen;
        const sy = centerY + Math.sin(pt.angle) * rScreen;
        if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;

        ctx2D.globalAlpha = pt.alpha;
        ctx2D.beginPath();
        ctx2D.arc(sx, sy, pt.size, 0, Math.PI * 2);
        ctx2D.fill();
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
      const rWorld = getBeltParticleDist(sys, pt.au);
      const rScreen = rWorld * zoom2D;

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

// --- 2D Engine ---
function init2D() {
  canvas2D = document.getElementById("solar2dCanvas");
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
  const rect = canvas2D.getBoundingClientRect();
  canvas2D.width = Math.max(1, Math.floor(rect.width));
  canvas2D.height = Math.max(1, Math.floor(rect.height));
}

function drawCrispScreenOrbit2D(centerX, centerY, screenRadius, strokeStyle, lineWidthPx) {
  const w = canvas2D.width;
  const h = canvas2D.height;
  const screenCenterX = w * 0.5;
  const screenCenterY = h * 0.5;
  const diag = Math.hypot(w, h) * 0.65;
  const distToCenter = Math.hypot(centerX - screenCenterX, centerY - screenCenterY);

  if (screenRadius < 0.5) return;
  if (distToCenter - screenRadius > diag) return;
  if (screenRadius - distToCenter > diag) return;

  ctx2D.save();
  ctx2D.strokeStyle = strokeStyle;
  ctx2D.lineWidth = lineWidthPx;
  ctx2D.setLineDash([6, 5]);
  ctx2D.beginPath();

  if (screenRadius > 2200) {
    const baseAngle = Math.atan2(screenCenterY - centerY, screenCenterX - centerX);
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
  const maxR = (semiMajorScreen * (1 + ecc));
  const minR = (semiMajorScreen * (1 - ecc));
  const diag = Math.hypot(w, h) * 0.72;
  const distToCenter = Math.hypot(centerX - w * 0.5, centerY - h * 0.5);

  if (maxR < 0.5) return;
  if (distToCenter - maxR > diag) return;
  if (minR - distToCenter > diag) return;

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

// --- 2D Orbital AU Distance Ruler (Dashed Ray Downward from Host Star Across Every Orbit) ---
function draw2DOrbitRuler(sys, centerX, centerY, starRadiusScreen) {
  if (!showOrbitRuler || !sys || !Array.isArray(sys.planets) || sys.planets.length === 0) return;

  const sorted = [...sys.planets].sort((a, b) => (a._resolvedAU || 0) - (b._resolvedAU || 0));
  const rulerAngle = Math.PI * 0.5; // Straight downward (6 o'clock)

  const ticks = sorted.map(p => {
    const rWorld = getPlanetDist(sys, p, rulerAngle);
    const rScreen = rWorld * zoom2D;
    const au = p._resolvedAU || 0;
    return {
      planet: p,
      rScreen,
      au,
      label: formatRulerAuText(au),
      y: centerY + rScreen
    };
  });

  const maxRScreen = ticks[ticks.length - 1].rScreen;
  if (maxRScreen < 4) return;

  ctx2D.save();

  // Dashed radial ruler line from star center down past outermost orbit
  ctx2D.beginPath();
  ctx2D.setLineDash([6, 5]);
  ctx2D.strokeStyle = "rgba(251, 113, 133, 0.85)";
  ctx2D.lineWidth = 1.8;
  ctx2D.moveTo(centerX, centerY + Math.min(starRadiusScreen, maxRScreen * 0.5));
  ctx2D.lineTo(centerX, centerY + maxRScreen + 14);
  ctx2D.stroke();
  ctx2D.setLineDash([]);

  // Tick marks & AU badges at every orbit intersection
  let lastLabelY = -99999;
  ticks.forEach((tk, idx) => {
    if (tk.rScreen < 6) return;
    if (tk.y < -40 || tk.y > canvas2D.height + 40 || centerX < -120 || centerX > canvas2D.width + 120) return;

    // Horizontal tick & dot on the orbit line
    ctx2D.beginPath();
    ctx2D.strokeStyle = tk.planet.habitable ? "#4ade80" : "#fb7185";
    ctx2D.lineWidth = 2;
    ctx2D.moveTo(centerX - 6, tk.y);
    ctx2D.lineTo(centerX + 6, tk.y);
    ctx2D.stroke();

    ctx2D.beginPath();
    ctx2D.arc(centerX, tk.y, 2.8, 0, Math.PI * 2);
    ctx2D.fillStyle = tk.planet.habitable ? "#4ade80" : "#fda4af";
    ctx2D.fill();

    // Prevent label overlap when zoomed far out
    if (tk.y - lastLabelY < 16 && idx !== ticks.length - 1) return;
    lastLabelY = tk.y;

    const text = tk.label;
    ctx2D.font = "600 10px Kanit, monospace";
    const textW = ctx2D.measureText(text).width;
    const boxW = textW + 10;
    const boxH = 16;
    const boxX = centerX + 10;
    const boxY = tk.y - boxH * 0.5;

    ctx2D.fillStyle = "rgba(15, 23, 42, 0.86)";
    ctx2D.strokeStyle = tk.planet.habitable ? "rgba(74, 222, 128, 0.65)" : "rgba(251, 113, 133, 0.55)";
    ctx2D.lineWidth = 1;
    ctx2D.beginPath();
    if (ctx2D.roundRect) {
      ctx2D.roundRect(boxX, boxY, boxW, boxH, 4);
    } else {
      ctx2D.rect(boxX, boxY, boxW, boxH);
    }
    ctx2D.fill();
    ctx2D.stroke();

    ctx2D.fillStyle = tk.planet.habitable ? "#86efac" : "#fecdd3";
    ctx2D.textAlign = "left";
    ctx2D.textBaseline = "middle";
    ctx2D.fillText(text, boxX + 5, tk.y + 0.5);
  });

  ctx2D.restore();
}

function drawGreenTrackingHighlightScreen2D(sx, sy, screenRadius) {
  const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.006);

  ctx2D.save();
  ctx2D.beginPath();
  ctx2D.arc(sx, sy, screenRadius + 6, 0, Math.PI * 2);
  ctx2D.strokeStyle = "#22c55e";
  ctx2D.lineWidth = 2.6;
  ctx2D.shadowColor = "#22c55e";
  ctx2D.shadowBlur = 18;
  ctx2D.stroke();
  ctx2D.shadowBlur = 0;

  ctx2D.beginPath();
  ctx2D.arc(sx, sy, screenRadius + 11 + pulse * 3, 0, Math.PI * 2);
  ctx2D.strokeStyle = `rgba(74, 222, 128, ${0.4 + pulse * 0.35})`;
  ctx2D.lineWidth = 1.4;
  ctx2D.setLineDash([5, 4]);
  ctx2D.stroke();
  ctx2D.restore();
}

function render2D() {
  if (viewMode !== "2d") return;

  if (canvas2D.width !== canvas2D.clientWidth || canvas2D.height !== canvas2D.clientHeight) {
    resize2DCanvas();
  }

  const sys = systemsData[currentSystemId];

  if (trackedObject) {
    if (trackedObject === sys.star) {
      panX = 0;
      panY = 0;
    } else {
      const dist = getPlanetDist(sys, trackedObject);
      const tx = Math.cos(trackedObject.angle) * dist;
      const ty = Math.sin(trackedObject.angle) * dist;
      panX = -tx * zoom2D;
      panY = -ty * zoom2D;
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

  // Draw Habitable Zone Glow Layer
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

  // Draw Sparse Asteroid/Debris Belts & Oort Cloud
  draw2DBeltsAndOort(sys, centerX, centerY);

  // Draw Elliptical Orbit Lines
  if (showOrbits) {
    const zoomBoost = zoom2D < 1 ? Math.min(0.45, (1 - zoom2D) * 0.48) : 0;
    sys.planets.forEach(p => {
      const aWorld = getPlanetSemiMajorAxis(sys, p);
      const aScreen = aWorld * zoom2D;
      const isTracked = isObjectTracked(p);
      const baseAlpha = isTracked ? 0.75 : (p.habitable ? 0.45 : 0.25);
      const finalAlpha = Math.min(0.9, baseAlpha + zoomBoost);
      const strokeCol = isTracked
        ? `rgba(34, 197, 94, ${finalAlpha})`
        : p.habitable
          ? `rgba(74, 222, 128, ${finalAlpha})`
          : `rgba(148, 197, 255, ${finalAlpha})`;
      const lineW = isTracked ? 2.1 : (p.habitable ? 1.8 : 1.3);
      drawEllipticalOrbit2D(centerX, centerY, aScreen, p._eccentricity || 0, p._omegaRad || 0, strokeCol, lineW);
    });
  }

  // Draw Orbital AU Distance Ruler (Dashed Line + AU Labels)
  draw2DOrbitRuler(sys, centerX, centerY, starRadiusScreen);

  // Draw Host Star with Circular Plasma Texture
  if (starRadiusScreen > 0.3 && Math.hypot(centerX - canvas2D.width * 0.5, centerY - canvas2D.height * 0.5) - starRadiusScreen < Math.hypot(canvas2D.width, canvas2D.height)) {
    ctx2D.save();
    if (realisticLighting) {
      const coronaR = starRadiusScreen * 3.8;
      const coronaGrad = ctx2D.createRadialGradient(centerX, centerY, starRadiusScreen * 0.85, centerX, centerY, coronaR);
      coronaGrad.addColorStop(0, colorToRgba(sys.star.color, 0.42));
      coronaGrad.addColorStop(0.45, colorToRgba(sys.star.color, 0.14));
      coronaGrad.addColorStop(1, colorToRgba(sys.star.color, 0));
      ctx2D.beginPath();
      ctx2D.arc(centerX, centerY, coronaR, 0, Math.PI * 2);
      ctx2D.fillStyle = coronaGrad;
      ctx2D.fill();
    }

    ctx2D.shadowColor = sys.star.color;
    ctx2D.shadowBlur = realisticLighting ? 38 : (isRealisticScale ? 22 : 30);

    const plasmaSprite = get2DStarPlasmaSprite(sys.star.color);
    ctx2D.drawImage(
      plasmaSprite,
      centerX - starRadiusScreen,
      centerY - starRadiusScreen,
      starRadiusScreen * 2,
      starRadiusScreen * 2
    );
    ctx2D.restore();
  }

  if (isObjectTracked(sys.star)) {
    drawGreenTrackingHighlightScreen2D(centerX, centerY, starRadiusScreen);
  }

  if (showLabels) {
    ctx2D.save();
    ctx2D.fillStyle = isObjectTracked(sys.star) ? "#4ade80" : (sys._featured ? "#fcd34d" : "#ffffff");
    ctx2D.font = `${(isObjectTracked(sys.star) || sys._featured) ? 'bold ' : ''}12px Kanit`;
    ctx2D.textAlign = "center";
    const starDisplay = getDisplayStarName(sys);
    const starLabelText = sys._featured ? `★ ${starDisplay}` : starDisplay;
    ctx2D.fillText(starLabelText, centerX, centerY + starRadiusScreen + 16);
    ctx2D.restore();
  }

  // Draw Planets along Elliptical Paths
  sys.planets.forEach(p => {
    const distWorld = getPlanetDist(sys, p);
    const distScreen = distWorld * zoom2D;
    const sx = centerX + Math.cos(p.angle) * distScreen;
    const sy = centerY + Math.sin(p.angle) * distScreen;

    const realRadiusScreen = getPlanetRealRadius(p, sys) * zoom2D;
    const sizeScreen = isRealisticScale
      ? Math.max(realRadiusScreen, 2.2)
      : Math.max(getPlanetSchematicSize(p) * zoom2D, 2.4);

    if (sx + sizeScreen * 2 < -60 || sx - sizeScreen * 2 > canvas2D.width + 60 || sy + sizeScreen * 2 < -60 || sy - sizeScreen * 2 > canvas2D.height + 60) {
      return;
    }

    const isTracked = isObjectTracked(p);
    const comp = analyzePlanetComposition(p);
    const glowColor = isTracked
      ? "#22c55e"
      : (comp.biome === "earth" || comp.biome === "ocean_world")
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
      ctx2D.shadowBlur = isTracked ? 16 : (p.habitable ? 9 : 5);
      ctx2D.fill();
      ctx2D.shadowBlur = 0;
    }

    ctx2D.beginPath();
    ctx2D.arc(sx, sy, sizeScreen, 0, Math.PI * 2);
    ctx2D.clip();

    const planetSprite = get2DPlanetSprite(p);
    const pad = sizeScreen * 0.025;
    ctx2D.drawImage(
      planetSprite,
      sx - sizeScreen - pad,
      sy - sizeScreen - pad,
      (sizeScreen + pad) * 2,
      (sizeScreen + pad) * 2
    );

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

    if (p.hasRing) {
      ctx2D.save();
      ctx2D.beginPath();
      ctx2D.ellipse(sx, sy, sizeScreen * 1.8, sizeScreen * 0.6, Math.PI / 4, 0, Math.PI * 2);
      ctx2D.strokeStyle = realisticLighting
        ? "rgba(230, 194, 128, 0.42)"
        : "rgba(230, 194, 128, 0.65)";
      ctx2D.lineWidth = Math.max(sizeScreen * 0.16, 0.8);
      ctx2D.stroke();
      ctx2D.restore();
    }

    if (isTracked) {
      drawGreenTrackingHighlightScreen2D(sx, sy, sizeScreen);
    } else if (selectedObject && selectedObject.id === p.id) {
      ctx2D.save();
      ctx2D.beginPath();
      ctx2D.arc(sx, sy, sizeScreen + 5, 0, Math.PI * 2);
      ctx2D.strokeStyle = "#60a5fa";
      ctx2D.lineWidth = 2;
      ctx2D.stroke();
      ctx2D.restore();
    }

    if (showLabels) {
      ctx2D.save();
      ctx2D.fillStyle = isTracked ? "#4ade80" : (p.habitable ? "#86efac" : "#cbd5e1");
      ctx2D.font = `${isTracked ? 'bold ' : ''}11px Kanit`;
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

// --- 3D Engine ---
function createSmoothStarGlowMesh(starRadius, starColorHex) {
  const glowRadius = starRadius * 3.8;
  const geo = new THREE.PlaneGeometry(glowRadius * 2, glowRadius * 2);
  const col = new THREE.Color(starColorHex);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: col }
    },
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
      varying vec2 vUv;
      void main() {
        vec2 centered = (vUv - vec2(0.5)) * 2.0;
        float dist = length(centered);
        if (dist >= 1.0) discard;

        float t = clamp((dist - 0.24) / 0.76, 0.0, 1.0);
        float falloff = pow(1.0 - t, 2.6);
        float alpha = falloff * 0.46;

        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    depthTest: true
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -1;
  return mesh;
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

    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: pointSize,
      sizeAttenuation: false,
      transparent: true,
      opacity: opacity,
      depthWrite: false
    });

    return new THREE.Points(geo, mat);
  };

  starGroup3D.add(createStarLayer(950, 1.4, 0.65));
  starGroup3D.add(createStarLayer(260, 2.2, 0.90));
  starGroup3D.visible = showStarfield;
  scene3D.add(starGroup3D);
}

function init3D() {
  const container = document.getElementById("canvas-container-3d");
  scene3D = new THREE.Scene();

  camera3D = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.001, 320000);
  camera3D.position.set(0, 450, 650);

  renderer3D = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer3D.setClearColor(showStarfield ? 0x010206 : 0x000000, 1);
  renderer3D.setSize(window.innerWidth, window.innerHeight);
  renderer3D.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer3D.domElement.style.touchAction = "none";
  container.appendChild(renderer3D.domElement);

  controls3D = new THREE.OrbitControls(camera3D, renderer3D.domElement);
  controls3D.enableDamping = true;
  controls3D.dampingFactor = 0.05;
  controls3D.minDistance = 0.002;
  controls3D.maxDistance = 180000;
  controls3D.enableRotate = true;
  controls3D.enableZoom = true;
  controls3D.enablePan = true;
  controls3D.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_PAN
  };
  controls3D.saveState();

  init3DStars();

  ambientLight3D = new THREE.AmbientLight(0xffffff, 0.9);
  scene3D.add(ambientLight3D);

  dirLight3D = new THREE.DirectionalLight(0xffffff, 0.5);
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
    } else {
      touch3DMoved = true;
    }
  }, { passive: true });

  renderer3D.domElement.addEventListener("touchmove", e => {
    if (e.touches.length === 1) {
      const dist = Math.hypot(e.touches[0].clientX - touch3DStartX, e.touches[0].clientY - touch3DStartY);
      if (dist > 10) touch3DMoved = true;
    } else {
      touch3DMoved = true;
    }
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
  camera3D.aspect = window.innerWidth / window.innerHeight;
  camera3D.updateProjectionMatrix();
  renderer3D.setSize(window.innerWidth, window.innerHeight);
}

const ORBIT_SEGMENTS_3D = 2048;
function syncCameraRelativeOrbitLines3D() {
  if (!camera3D || orbitLines3D.length === 0) return;
  const cx = camera3D.position.x;
  const cy = camera3D.position.y;
  const cz = camera3D.position.z;

  for (let idx = 0; idx < orbitLines3D.length; idx++) {
    const line = orbitLines3D[idx];
    const semiMajor = line.userData.semiMajor;
    const ecc = line.userData.eccentricity || 0;
    const omega = line.userData.omegaRad || 0;
    const inc = line.userData.incRad || 0;
    const cosInc = Math.cos(inc);
    const sinInc = Math.sin(inc);

    const posAttr = line.geometry.getAttribute("position");
    const arr = posAttr.array;

    line.position.set(cx, cy, cz);

    for (let i = 0; i <= ORBIT_SEGMENTS_3D; i++) {
      const theta = (i / ORBIT_SEGMENTS_3D) * Math.PI * 2;
      const r = getEllipticalRadiusAtAngle(semiMajor, ecc, omega, theta);
      const j = i * 3;
      const wx = Math.cos(theta) * r;
      const wy = Math.sin(theta - omega) * r * sinInc;
      const wz = Math.sin(theta) * r * cosInc;

      arr[j] = wx - cx;
      arr[j + 1] = wy - cy;
      arr[j + 2] = wz - cz;
    }
    posAttr.needsUpdate = true;
    line.geometry.computeBoundingSphere();
  }
}

function build3DBeltsAndOort(sys) {
  beltPoints3D.forEach(bp => {
    if (bp.points.geometry) bp.points.geometry.dispose();
    if (bp.points.material) bp.points.material.dispose();
    scene3D.remove(bp.points);
  });
  beltPoints3D = [];

  if (oortPoints3D) {
    if (oortPoints3D.geometry) oortPoints3D.geometry.dispose();
    if (oortPoints3D.material) oortPoints3D.material.dispose();
    scene3D.remove(oortPoints3D);
    oortPoints3D = null;
  }

  if (Array.isArray(sys._belts)) {
    sys._belts.forEach(belt => {
      const count = belt.particles.length;
      if (count === 0) return;

      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(count * 3);

      for (let i = 0; i < count; i++) {
        const pt = belt.particles[i];
        const r = getBeltParticleDist(sys, pt.au);
        positions[i * 3] = Math.cos(pt.angle) * r;
        positions[i * 3 + 1] = pt.inclinationY * r;
        positions[i * 3 + 2] = Math.sin(pt.angle) * r;
      }

      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        color: new THREE.Color(belt.color || "#9ca3af"),
        size: belt.isKuiper ? 2.1 : 1.9,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.55,
        depthWrite: false
      });

      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      scene3D.add(points);
      beltPoints3D.push({ belt, points });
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
      const mat = new THREE.PointsMaterial({
        color: 0xbae6fd,
        size: 1.8,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.35,
        depthWrite: false
      });

      oortPoints3D = new THREE.Points(geo, mat);
      oortPoints3D.frustumCulled = false;
      scene3D.add(oortPoints3D);
    }
  }
}

// --- 3D Orbital AU Distance Ruler Builder ---
function build3DOrbitRuler(sys) {
  if (rulerGroup3D) {
    rulerGroup3D.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    scene3D.remove(rulerGroup3D);
    rulerGroup3D = null;
  }
  rulerLabels3D = [];

  let rulerContainer = document.getElementById("ruler-labels-container-3d");
  if (!rulerContainer) {
    const mainLabels = document.getElementById("labels-container-3d");
    if (mainLabels && mainLabels.parentElement) {
      rulerContainer = document.createElement("div");
      rulerContainer.id = "ruler-labels-container-3d";
      rulerContainer.className = "pointer-events-none fixed inset-0 overflow-hidden z-10 hidden";
      mainLabels.parentElement.appendChild(rulerContainer);
    }
  }
  if (rulerContainer) {
    rulerContainer.innerHTML = "";
    rulerContainer.classList.toggle("hidden", !showOrbitRuler || viewMode !== "3d");
  }

  if (!sys || !Array.isArray(sys.planets) || sys.planets.length === 0) return;

  const sorted = [...sys.planets].sort((a, b) => (a._resolvedAU || 0) - (b._resolvedAU || 0));
  const rulerAngle = Math.PI * 0.5;

  rulerGroup3D = new THREE.Group();
  rulerGroup3D.visible = showOrbitRuler;

  let maxPos3D = new THREE.Vector3(0, 0, 0);

  sorted.forEach(p => {
    const pos3D = getPlanetPosition3D(sys, p, rulerAngle);
    if (pos3D.length() > maxPos3D.length()) {
      maxPos3D.copy(pos3D);
    }

    // Small glowing marker sphere at each orbit intersection
    const dotGeo = new THREE.SphereGeometry(Math.max(0.8, pos3D.length() * 0.008), 12, 12);
    const dotMat = new THREE.MeshBasicMaterial({
      color: p.habitable ? 0x4ade80 : 0xfb7185
    });
    const dotMesh = new THREE.Mesh(dotGeo, dotMat);
    dotMesh.position.copy(pos3D);
    rulerGroup3D.add(dotMesh);

    if (rulerContainer) {
      const tag = document.createElement("div");
      tag.className = `absolute -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-semibold font-mono border backdrop-blur-xs whitespace-nowrap ${
        p.habitable
          ? "bg-slate-950/85 border-emerald-500/60 text-emerald-300"
          : "bg-slate-950/85 border-rose-500/55 text-rose-200"
      }`;
      tag.textContent = formatRulerAuText(p._resolvedAU || 0);
      rulerContainer.appendChild(tag);
      rulerLabels3D.push({ el: tag, pos3D: pos3D.clone() });
    }
  });

  // Dashed line from star center (0,0,0) to outermost orbit
  const linePts = [new THREE.Vector3(0, 0, 0), maxPos3D.clone().multiplyScalar(1.04)];
  const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  const dashSize = Math.max(2, maxPos3D.length() * 0.025);
  const lineMat = new THREE.LineDashedMaterial({
    color: 0xfb7185,
    dashSize: dashSize,
    gapSize: dashSize * 0.65,
    transparent: true,
    opacity: 0.85
  });
  const dashedLine = new THREE.Line(lineGeo, lineMat);
  dashedLine.computeLineDistances();
  rulerGroup3D.add(dashedLine);

  scene3D.add(rulerGroup3D);
}

function update3DRulerLabels() {
  const container = document.getElementById("ruler-labels-container-3d");
  if (!container) return;

  if (!showOrbitRuler || viewMode !== "3d") {
    container.classList.add("hidden");
    return;
  }
  container.classList.remove("hidden");

  const width = window.innerWidth;
  const height = window.innerHeight;
  const projVec = new THREE.Vector3();
  let lastScreenY = -99999;

  rulerLabels3D.forEach((item, idx) => {
    projVec.copy(item.pos3D).project(camera3D);
    if (projVec.z > 1) {
      item.el.style.display = "none";
      return;
    }

    const sx = (projVec.x * 0.5 + 0.5) * width + 10;
    const sy = (-projVec.y * 0.5 + 0.5) * height;

    if (Math.abs(sy - lastScreenY) < 16 && idx !== rulerLabels3D.length - 1) {
      item.el.style.display = "none";
      return;
    }
    lastScreenY = sy;

    item.el.style.display = "block";
    item.el.style.left = `${sx}px`;
    item.el.style.top = `${sy}px`;
  });
}

function build3DScene() {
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
  if (trackRing3D) {
    if (trackRing3D.geometry) trackRing3D.geometry.dispose();
    if (trackRing3D.material) trackRing3D.material.dispose();
    scene3D.remove(trackRing3D);
  }
  if (starGlowMesh3D) {
    if (starGlowMesh3D.geometry) starGlowMesh3D.geometry.dispose();
    if (starGlowMesh3D.material) starGlowMesh3D.material.dispose();
  }
  planetMeshes3D.forEach(p => {
    if (p.cloudMesh) {
      if (p.cloudMesh.geometry) p.cloudMesh.geometry.dispose();
      if (p.cloudMesh.material) p.cloudMesh.material.dispose();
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
  trackRing3D = null;
  starLight3D = null;
  starGlowMesh3D = null;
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
  starMesh3D.userData = { data: sys.star, type: "star", baseRadius: starR };
  scene3D.add(starMesh3D);

  starGlowMesh3D = createSmoothStarGlowMesh(starR, sys.star.color);
  starGlowMesh3D.visible = true;
  starMesh3D.add(starGlowMesh3D);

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

  const trackGeo = new THREE.RingGeometry(1.35, 1.75, 48);
  const trackMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false
  });
  trackRing3D = new THREE.Mesh(trackGeo, trackMat);
  trackRing3D.rotation.x = Math.PI / 2;
  trackRing3D.visible = false;
  scene3D.add(trackRing3D);

  const hz = getHZBounds(sys);
  if (hz.min && hz.max) {
    const hzGeo = new THREE.RingGeometry(hz.min, hz.max, 128);
    const hzMat = new THREE.MeshBasicMaterial({
      color: 0x2ecc71,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: showHabitableZone ? 0.25 : 0,
      depthWrite: false
    });
    hzMesh3D = new THREE.Mesh(hzGeo, hzMat);
    hzMesh3D.rotation.x = Math.PI / 2;
    scene3D.add(hzMesh3D);
  }

  build3DBeltsAndOort(sys);
  build3DOrbitRuler(sys);

  sys.planets.forEach(p => {
    const semiMajor = getPlanetSemiMajorAxis(sys, p);
    const ecc = p._eccentricity || 0;
    const omega = p._omegaRad || 0;
    const inc = p._incRad || 0;
    const periapsisDist = semiMajor * (1 - ecc);

    let size = isRealisticScale ? getPlanetRealRadius(p, sys) : getPlanetSchematicSize(p) * 0.48;

    if (!isRealisticScale) {
      const ringMult = p.hasRing ? 2.2 : 1.15;
      const ratioCap = isCoolStar ? 0.16 : 0.36;
      const maxByStarRatio = (starR * ratioCap) / (p.hasRing ? 1.35 : 1.0);
      const maxByOrbit = (periapsisDist - starR - 2.0) / ringMult;
      const cap = Math.min(maxByStarRatio, Math.max(0.5, maxByOrbit));
      if (size > cap) {
        size = Math.max(0.4, cap);
      }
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
    const orbitMat = new THREE.LineBasicMaterial({ 
      color: p.habitable ? 0x4ade80 : 0x93c5fd, 
      transparent: true, 
      opacity: showOrbits ? 0.45 : 0 
    });
    const orbitLine = new THREE.Line(orbitGeo, orbitMat);
    orbitLine.frustumCulled = false;
    orbitLine.userData = {
      habitable: p.habitable,
      planetId: p.id,
      semiMajor: semiMajor,
      eccentricity: ecc,
      omegaRad: omega,
      incRad: inc
    };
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
      roughness: realisticLighting ? 0.85 : 0.55, 
      metalness: realisticLighting ? 0.03 : 0.08 
    });
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    planetMesh.userData = { data: p, type: "planet" };

    if (comp.biome === "earth") planetMesh.rotation.z = THREE.MathUtils.degToRad(23.4);
    else if (comp.biome === "mars" || comp.biome === "saturn") planetMesh.rotation.z = THREE.MathUtils.degToRad(25.2);
    else if (comp.biome === "uranus") planetMesh.rotation.z = THREE.MathUtils.degToRad(82.0);

    let cloudMesh = null;
    if (comp.biome === "earth" || comp.biome === "ocean_world" || comp.biome === "temperate_rocky") {
      const cloudGeo = new THREE.SphereGeometry(size * 1.018, 36, 36);
      const cloudMat = new THREE.MeshStandardMaterial({
        map: get3DEarthCloudTexture(),
        transparent: true,
        opacity: comp.biome === "earth" ? 0.72 : 0.52,
        depthWrite: false,
        roughness: 0.9
      });
      cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
      planetMesh.add(cloudMesh);
    }

    if (p.hasRing) {
      const ringGeo = new THREE.RingGeometry(size * 1.4, size * 2.2, 48);
      const ringMat = new THREE.MeshBasicMaterial({ 
        color: 0xe6c280, 
        side: THREE.DoubleSide, 
        transparent: true, 
        opacity: 0.72 
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2.2;
      planetMesh.add(ringMesh);
    }

    scene3D.add(planetMesh);
    planetMeshes3D.push({ mesh: planetMesh, cloudMesh: cloudMesh, data: p, baseSize: size, semiMajor: semiMajor });

    if (labelsContainer) {
      const pLabel = document.createElement("div");
      pLabel.className = "label-3d-tag text-[11px]";
      pLabel.textContent = getDisplayPlanetName(p);
      labelsContainer.appendChild(pLabel);
      planetLabels3D.push({ el: pLabel, mesh: planetMesh, data: p, baseSize: size });
    }
  });

  syncCameraRelativeOrbitLines3D();
  apply3DLightingSettings();
}

function update3DPlanets(dt) {
  const sys = systemsData[currentSystemId];
  const camDist = camera3D.position.distanceTo(controls3D.target);
  const zoomScaleBoost = isRealisticScale ? 1 : (camDist > 900 ? Math.min(6, camDist / 900) : 1);
  const starR = starMesh3D ? (starMesh3D.userData.baseRadius || 15) : 15;

  if (starMesh3D) {
    starMesh3D.rotation.y += 0.08 * dt;
  }
  if (starSurfaceUniforms3D && isPlaying) {
    starSurfaceUniforms3D.uTime.value += dt * Math.min(2.5, Math.max(0.5, timeSpeed * 0.4));
  }

  for (let bIdx = 0; bIdx < beltPoints3D.length; bIdx++) {
    const { belt, points } = beltPoints3D[bIdx];
    const posAttr = points.geometry.getAttribute("position");
    const arr = posAttr.array;
    for (let i = 0; i < belt.particles.length; i++) {
      const pt = belt.particles[i];
      const r = getBeltParticleDist(sys, pt.au);
      const j = i * 3;
      arr[j] = Math.cos(pt.angle) * r;
      arr[j + 1] = pt.inclinationY * r;
      arr[j + 2] = Math.sin(pt.angle) * r;
    }
    posAttr.needsUpdate = true;
  }

  let trackedMesh3D = null;
  let trackedRadius3D = 1;

  planetMeshes3D.forEach(item => {
    const p = item.data;
    getPlanetPosition3D(sys, p, p.angle, item.mesh.position);
    const currentDist = item.mesh.position.length();

    if (isPlaying) {
      item.mesh.rotation.y += 0.35 * dt;
      if (item.cloudMesh) item.cloudMesh.rotation.y += 0.14 * dt;
    }

    const ringMult = p.hasRing ? 2.1 : 1.05;
    const maxScale = Math.max(1, (currentDist - starR - 1.5) / (item.baseSize * ringMult));
    const appliedScale = isRealisticScale ? 1 : Math.min(zoomScaleBoost, maxScale);

    item.mesh.scale.setScalar(appliedScale);
    item.currentWorldRadius = item.baseSize * appliedScale;

    if (isObjectTracked(p)) {
      trackedMesh3D = item.mesh;
      trackedRadius3D = item.currentWorldRadius;
    }
  });

  if (trackedObject && isObjectTracked(sys.star)) {
    trackedMesh3D = starMesh3D;
    trackedRadius3D = starR;
  }

  if (trackedObject && trackedMesh3D) {
    const currentPos = trackedMesh3D.position;
    const delta = new THREE.Vector3().subVectors(currentPos, lastTrackedPos3D);
    camera3D.position.add(delta);
    controls3D.target.copy(currentPos);
    lastTrackedPos3D.copy(currentPos);

    if (trackRing3D) {
      trackRing3D.visible = true;
      trackRing3D.position.copy(currentPos);
      const pulse = 1 + 0.08 * Math.sin(performance.now() * 0.006);
      trackRing3D.scale.setScalar(Math.max(trackedRadius3D, 0.05) * pulse);
    }
  } else if (trackRing3D) {
    trackRing3D.visible = false;
  }

  if (showOrbits) {
    const distFactor = Math.max(0, Math.min(1, (camDist - 500) / 2500));
    orbitLines3D.forEach(l => {
      const isTrackedOrbit = trackedObject && trackedObject.id && l.userData.planetId === trackedObject.id;
      if (isTrackedOrbit) {
        l.material.color.setHex(0x22c55e);
        l.material.opacity = 0.95;
      } else {
        l.material.color.setHex(l.userData.habitable ? 0x4ade80 : 0x93c5fd);
        const baseOp = l.userData.habitable ? 0.5 : 0.35;
        l.material.opacity = Math.min(0.95, baseOp + distFactor * 0.55);
      }
    });
  }
}

function update3DLabels() {
  const labelsContainer = document.getElementById("labels-container-3d");
  if (!labelsContainer) return;

  if (!showLabels || viewMode !== "3d") {
    labelsContainer.classList.add("hidden");
    return;
  }
  labelsContainer.classList.remove("hidden");

  const sys = systemsData[currentSystemId];
  const width = window.innerWidth;
  const height = window.innerHeight;
  const cameraUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera3D.quaternion);
  const projVec = new THREE.Vector3();

  function positionTag(el, worldPos, worldRadius, isTracked, isStar, isHabitable) {
    if (!el) return;
    projVec.copy(worldPos).addScaledVector(cameraUp, -worldRadius);
    projVec.project(camera3D);

    if (projVec.z > 1) {
      el.style.display = "none";
      return;
    }

    const screenX = (projVec.x * 0.5 + 0.5) * width;
    const screenY = (-projVec.y * 0.5 + 0.5) * height + 10;

    el.style.display = "block";
    el.style.left = `${screenX}px`;
    el.style.top = `${screenY}px`;

    if (isTracked) {
      el.style.color = "#4ade80";
      el.style.fontWeight = "600";
    } else {
      el.style.color = isStar ? (sys._featured ? "#fcd34d" : "#ffffff") : (isHabitable ? "#86efac" : "#cbd5e1");
      el.style.fontWeight = (isStar && sys._featured) ? "600" : "400";
    }
  }

  if (starMesh3D && starLabel3D) {
    const starR = starMesh3D.userData.baseRadius || 15;
    positionTag(starLabel3D, starMesh3D.position, starR, isObjectTracked(sys.star), true, false);
  }

  planetLabels3D.forEach((item, idx) => {
    const pMeshInfo = planetMeshes3D[idx];
    const worldR = pMeshInfo && pMeshInfo.currentWorldRadius ? pMeshInfo.currentWorldRadius : item.baseSize;
    positionTag(item.el, item.mesh.position, worldR, isObjectTracked(item.data), false, item.data.habitable);
  });
}

function select3DAtScreenPos(clientX, clientY) {
  if (viewMode !== "3d") return;
  mouse3D.x = (clientX / window.innerWidth) * 2 - 1;
  mouse3D.y = -(clientY / window.innerHeight) * 2 + 1;

  raycaster3D.setFromCamera(mouse3D, camera3D);
  const intersects = raycaster3D.intersectObjects(scene3D.children, true);

  for (let i = 0; i < intersects.length; i++) {
    let target = intersects[i].object;
    while (target && (!target.userData || !target.userData.data)) {
      target = target.parent;
    }
    if (target && target.userData && target.userData.data) {
      showInfoDrawer(target.userData.data, target.userData.type);
      return;
    }
  }
}

function handle3DClick(e) {
  select3DAtScreenPos(e.clientX, e.clientY);
}

// --- Animation Loop with Kepler's 2nd Law ---
function animate(now) {
  requestAnimationFrame(animate);

  if (!now) now = performance.now();
  const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
  lastFrameTime = now;

  if (isPlaying) {
    const sys = systemsData[currentSystemId];
    sys.planets.forEach(p => {
      const meanAngularVel = getPlanetAngularSpeed(sys, p);
      const ecc = p._eccentricity || 0;
      if (ecc > 0.0005) {
        const omega = p._omegaRad || 0;
        const rRatio = (1 - ecc * ecc) / Math.max(0.1, 1 + ecc * Math.cos(p.angle - omega));
        const keplerSpeedFactor = Math.min(4.5, Math.max(0.2, Math.sqrt(1 - ecc * ecc) / (rRatio * rRatio)));
        p.angle += meanAngularVel * keplerSpeedFactor * timeSpeed * dt;
      } else {
        p.angle += meanAngularVel * timeSpeed * dt;
      }
    });

    if (Array.isArray(sys._belts)) {
      sys._belts.forEach(belt => {
        for (let i = 0; i < belt.particles.length; i++) {
          const pt = belt.particles[i];
          pt.angle += belt.speed * pt.speedMult * timeSpeed * dt;
        }
      });
    }
  }

  if (viewMode === "2d") {
    render2D();
  } else {
    update3DPlanets(dt);
    controls3D.update();
    camera3D.updateMatrixWorld();
    syncCameraRelativeOrbitLines3D();
    update3DLabels();
    update3DRulerLabels();
    updateScaleBar();
    renderer3D.render(scene3D, camera3D);
  }
}

// --- UI Actions & Controls ---
function switchViewMode(mode) {
  viewMode = mode;
  const btn2d = document.getElementById("btn-mode-2d");
  const btn3d = document.getElementById("btn-mode-3d");
  const container2d = document.getElementById("canvas-container-2d");
  const container3d = document.getElementById("canvas-container-3d");

  if (mode === "2d") {
    btn2d.className = "px-2.5 md:px-3 py-1 md:py-1.5 text-[11px] md:text-xs font-semibold rounded-md bg-blue-600 text-white transition-all shadow-md";
    btn3d.className = "px-2.5 md:px-3 py-1 md:py-1.5 text-[11px] md:text-xs font-semibold rounded-md text-slate-400 hover:text-white transition-all";
    container2d.classList.remove("hidden");
    container3d.classList.add("hidden");
    resize2DCanvas();
    if (trackedObject) zoomCameraToTrackedObject(trackedObject);
  } else {
    btn3d.className = "px-2.5 md:px-3 py-1 md:py-1.5 text-[11px] md:text-xs font-semibold rounded-md bg-blue-600 text-white transition-all shadow-md";
    btn2d.className = "px-2.5 md:px-3 py-1 md:py-1.5 text-[11px] md:text-xs font-semibold rounded-md text-slate-400 hover:text-white transition-all";
    container3d.classList.remove("hidden");
    container2d.classList.add("hidden");
    on3DResize();
    if (trackedObject) zoomCameraToTrackedObject(trackedObject);
  }
  updateScaleBar();
}

function toggleHabitableZone() {
  showHabitableZone = !showHabitableZone;
  const btnText = document.getElementById("hz-status-text");
  const btn = document.getElementById("btn-hz-toggle");

  btnText.innerText = showHabitableZone ? "ON" : "OFF";
  btn.className = showHabitableZone
    ? "px-2.5 md:px-3 py-1 md:py-1.5 text-[11px] md:text-xs font-semibold rounded-lg bg-emerald-600 text-white transition-all border border-emerald-400 glow-effect flex items-center gap-1.5"
    : "px-2.5 md:px-3 py-1 md:py-1.5 text-[11px] md:text-xs font-semibold rounded-lg bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-400 transition-all border border-emerald-600/50 flex items-center gap-1.5";

  if (hzMesh3D) hzMesh3D.material.opacity = showHabitableZone ? 0.25 : 0;
}

function togglePlayPause() {
  isPlaying = !isPlaying;
  const icon = document.getElementById("icon-play-pause");
  icon.className = isPlaying ? "fa-solid fa-pause text-xs md:text-sm" : "fa-solid fa-play ml-0.5 text-xs md:text-sm";
}

function updateSpeed(val) {
  timeSpeed = parseFloat(val);
  const formatted = `${timeSpeed.toFixed(1)}x`;
  document.getElementById("speed-label").innerText = formatted;
  const miniLabel = document.getElementById("mini-speed-label");
  if (miniLabel) miniLabel.innerText = formatted;
  syncSpeedPresetButtons();
}

function toggleScaleMode() {
  isRealisticScale = !isRealisticScale;
  document.getElementById("scale-mode-text").innerText = isRealisticScale ? "Realistic" : "Schematic";
  build3DScene();
  if (trackedObject) {
    zoomCameraToTrackedObject(trackedObject);
  } else {
    autoFitCameraForSystem();
  }
  updateScaleBar();
}

function toggleOrbits() {
  showOrbits = !showOrbits;
  const btn = document.getElementById("btn-orbit-toggle");
  if (btn) {
    btn.className = showOrbits
      ? "p-1.5 md:p-2 text-xs rounded-lg bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 transition-all border border-blue-500/30"
      : "p-1.5 md:p-2 text-xs rounded-lg bg-slate-800 text-slate-400 hover:bg-slate-700 transition-all border border-slate-700";
  }
  orbitLines3D.forEach(l => l.material.opacity = showOrbits ? 0.45 : 0);
}

function toggleLabels() {
  showLabels = !showLabels;
  const btn = document.getElementById("btn-label-toggle");
  if (btn) {
    btn.className = showLabels
      ? "p-1.5 md:p-2 text-xs rounded-lg bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 transition-all border border-blue-500/30"
      : "p-1.5 md:p-2 text-xs rounded-lg bg-slate-800 text-slate-400 hover:bg-slate-700 transition-all border border-slate-700";
  }
  const labelsContainer = document.getElementById("labels-container-3d");
  if (labelsContainer) labelsContainer.classList.toggle("hidden", !showLabels || viewMode !== "3d");
}

function resetCamera() {
  stopTracking();
  resetAllViewCameras();
}

// --- Ensure Planet Classification Box Exists Below Description & Above Mass ---
function ensurePlanetClassificationBox() {
  let box = document.getElementById("info-planet-class-box");
  if (box) return box;

  const descEl = document.getElementById("info-desc");
  const massEl = document.getElementById("info-mass");
  if (!descEl || !massEl) return null;

  const massCard = massEl.closest("div");
  const statsGrid = massCard ? massCard.parentElement : null;
  if (!statsGrid || !statsGrid.parentElement) return null;

  box = document.createElement("div");
  box.id = "info-planet-class-box";
  box.className = "p-2.5 rounded-xl border flex items-center gap-3 bg-slate-900/70 border-slate-700/70 transition-all";
  box.innerHTML = `
    <div class="w-8 h-8 rounded-lg bg-slate-950/60 border border-white/10 flex items-center justify-center flex-shrink-0">
      <i id="info-planet-class-icon" class="fa-solid fa-earth-asia text-sm text-blue-400"></i>
    </div>
    <div class="min-w-0 flex-1">
      <div id="info-planet-class-label" class="text-[10px] uppercase tracking-wider opacity-75">ลักษณะดาวเคราะห์ (Planet Type)</div>
      <div id="info-planet-class-title" class="text-xs font-semibold truncate">-</div>
      <div id="info-planet-class-sub" class="text-[10px] opacity-80 leading-snug mt-0.5">-</div>
    </div>
  `;

  statsGrid.parentElement.insertBefore(box, statsGrid);
  return box;
}

// --- Info Drawer ---
function showInfoDrawer(item, type) {
  selectedObject = item;
  updateTrackingUI();
  if (window.innerWidth < 768) toggleSystemSidebar(false);
  toggleSettingsPanel(false);
  const drawer = document.getElementById("planet-drawer");
  const sys = systemsData[currentSystemId];
  
  document.getElementById("info-type").innerText = type === "star" ? t("typeStar") : t("typePlanet");
  document.getElementById("info-name").innerText = type === "star" ? getDisplayStarName(sys) : getDisplayPlanetName(item);
  document.getElementById("info-desc").innerText = getDisplayDesc(item, sys);

  const classBox = ensurePlanetClassificationBox();
  if (classBox) {
    const info = getPlanetClassificationInfo(item, type);
    classBox.className = `p-2.5 rounded-xl border flex items-center gap-3 transition-all ${info.badgeClass}`;
    const iconEl = document.getElementById("info-planet-class-icon");
    const labelEl = document.getElementById("info-planet-class-label");
    const titleEl = document.getElementById("info-planet-class-title");
    const subEl = document.getElementById("info-planet-class-sub");
    if (iconEl) iconEl.className = `fa-solid ${info.icon} text-sm ${info.iconClass}`;
    if (labelEl) labelEl.textContent = info.label;
    if (titleEl) titleEl.textContent = info.title;
    if (subEl) subEl.textContent = info.sub;
  }

  document.getElementById("info-mass").innerText = item.mass || "-";
  document.getElementById("info-radius").innerText = type === "star"
    ? (item.displayRadius || `${(item._parsedSolarR || 1).toFixed(2)} R☉`)
    : (item.radius || `${(item._parsedEarthR || 1).toFixed(2)} R⊕`);
  document.getElementById("info-period").innerText = item.period || "-";
  document.getElementById("info-temp").innerText = item.temp || "-";
  document.getElementById("info-distance").innerText = getDisplayDistance(item, type, sys);
  document.getElementById("info-rotation").innerText = getDisplayRotation(item, type, sys);
  document.getElementById("info-funfact").innerText = getDisplayFunFact(item, sys);
  document.getElementById("info-color-badge").style.backgroundColor = item.color || "#fff";

  const featBox = document.getElementById("info-featured-box");
  if (featBox) {
    if (sys._featured) {
      featBox.classList.remove("hidden");
      document.getElementById("info-featured-tag").innerText = getFeaturedTag(sys._featured);
      document.getElementById("info-featured-note").innerText = getFeaturedNote(sys._featured);
    } else {
      featBox.classList.add("hidden");
    }
  }

  const hzBadge = document.getElementById("info-hz-badge");
  if (type === "planet" && item.habitable) {
    hzBadge.innerHTML = `<i class="fa-solid fa-leaf mr-1"></i> ${t("hzInside")}`;
    hzBadge.className = "mt-3 inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-emerald-950/90 text-emerald-400 border border-emerald-500/40";
    hzBadge.classList.remove("hidden");
  } else if (type === "planet") {
    hzBadge.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-1"></i> ${t("hzOutside")}`;
    hzBadge.className = "mt-3 inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-rose-950/80 text-rose-400 border border-rose-500/30";
    hzBadge.classList.remove("hidden");
  } else {
    hzBadge.classList.add("hidden");
  }

  drawer.classList.remove("translate-x-[120%]");
}

function closeInfoDrawer() {
  selectedObject = null;
  updateTrackingUI();
  document.getElementById("planet-drawer").classList.add("translate-x-[120%]");
}

// --- Custom System Modal Logic ---
let tempPlanets = [];

function openAddSystemModal() {
  document.getElementById("add-system-modal").classList.remove("hidden");
  tempPlanets = [
    { name: "Planet b", distAU: 0.4, radiusEarth: 1.2, periodDays: 90, color: "#38bdf8", habitable: false },
    { name: "Planet c", distAU: 1.0, radiusEarth: 1.1, periodDays: 365, color: "#4ade80", habitable: true }
  ];
  renderModalPlanetInputs();
}

function closeAddSystemModal() {
  document.getElementById("add-system-modal").classList.add("hidden");
}

function addPlanetInputRow() {
  const idx = tempPlanets.length + 1;
  const lastAU = tempPlanets.length > 0 ? tempPlanets[tempPlanets.length - 1].distAU : 0.5;
  tempPlanets.push({
    name: `Planet ${String.fromCharCode(97 + idx)}`,
    distAU: parseFloat((lastAU * 1.6).toFixed(2)),
    radiusEarth: 1.5,
    periodDays: Math.round(365 * Math.pow(lastAU * 1.6, 1.5)),
    color: "#a78bfa",
    habitable: false
  });
  renderModalPlanetInputs();
}

function removePlanetInputRow(index) {
  tempPlanets.splice(index, 1);
  renderModalPlanetInputs();
}

function renderModalPlanetInputs() {
  const container = document.getElementById("modal-planets-list");
  container.innerHTML = "";
  const isEn = currentLang === "en";

  tempPlanets.forEach((p, idx) => {
    const row = document.createElement("div");
    row.className = "p-2.5 bg-slate-900/80 rounded-xl border border-slate-700/60 space-y-2 text-xs";
    row.innerHTML = `
      <div class="grid grid-cols-12 gap-2 items-center">
        <div class="col-span-5">
          <label class="block text-[9px] text-slate-400 mb-0.5">${isEn ? "Planet Name" : "ชื่อดาวเคราะห์"}</label>
          <input type="text" value="${p.name}" onchange="tempPlanets[${idx}].name = this.value" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white" placeholder="Name">
        </div>
        <div class="col-span-3">
          <label class="block text-[9px] text-slate-400 mb-0.5">${isEn ? "Distance (AU)" : "ระยะ (AU)"}</label>
          <input type="number" step="0.01" min="0.01" value="${p.distAU}" onchange="tempPlanets[${idx}].distAU = parseFloat(this.value) || 0.5" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white">
        </div>
        <div class="col-span-2">
          <label class="block text-[9px] text-slate-400 mb-0.5">${isEn ? "Radius (R⊕)" : "รัศมี (R⊕)"}</label>
          <input type="number" step="0.1" min="0.1" value="${p.radiusEarth}" onchange="tempPlanets[${idx}].radiusEarth = parseFloat(this.value) || 1.0" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white">
        </div>
        <div class="col-span-2 flex items-end justify-end gap-1 pt-3">
          <input type="color" value="${p.color}" onchange="tempPlanets[${idx}].color = this.value" class="w-6 h-6 bg-transparent border-0 cursor-pointer">
          <button type="button" onclick="removePlanetInputRow(${idx})" class="text-rose-400 hover:text-rose-300 px-1"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
      <div class="flex items-center justify-between pt-1 border-t border-slate-800/80">
        <div class="flex items-center gap-2">
          <span class="text-[10px] text-slate-400">${isEn ? "Orbit Period (Days):" : "คาบโคจร (วัน):"}</span>
          <input type="number" step="1" min="1" value="${p.periodDays}" onchange="tempPlanets[${idx}].periodDays = parseFloat(this.value) || 365" class="w-20 bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-white text-[11px]">
        </div>
        <label class="flex items-center gap-1.5 text-emerald-400 cursor-pointer text-[11px]">
          <input type="checkbox" ${p.habitable ? 'checked' : ''} onchange="tempPlanets[${idx}].habitable = this.checked" class="accent-emerald-500">
          <span>Habitable Zone</span>
        </label>
      </div>
    `;
    container.appendChild(row);
  });
}

function setupEventListeners() {
  document.getElementById("add-system-form").addEventListener("submit", e => {
    e.preventDefault();
    const sysName = document.getElementById("new-sys-name").value;
    const sysYear = document.getElementById("new-sys-year").value || "2026";
    const starName = document.getElementById("new-star-name").value;
    const starColor = document.getElementById("new-star-color").value;
    const newId = "custom_" + Date.now();

    const hzPlanets = tempPlanets.filter(p => p.habitable);
    let hzMinAU = 0.85, hzMaxAU = 1.45;
    if (hzPlanets.length > 0) {
      const minP = Math.min(...hzPlanets.map(p => p.distAU));
      const maxP = Math.max(...hzPlanets.map(p => p.distAU));
      hzMinAU = parseFloat((minP * 0.82).toFixed(3));
      hzMaxAU = parseFloat((maxP * 1.22).toFixed(3));
    }

    const formattedPlanets = tempPlanets.map((p, i) => ({
      id: `${newId}_p${i}`,
      name: p.name,
      dist: 60 + i * 45,
      realDistAU: p.distAU,
      size: Math.max(4, Math.min(11, 4 + p.radiusEarth * 1.5)),
      realRadiusEarth: p.radiusEarth,
      color: p.color,
      periodDays: p.periodDays || Math.round(365 * Math.pow(p.distAU, 1.5)),
      habitable: p.habitable,
      angle: Math.random() * Math.PI * 2,
      mass: `~${Math.pow(p.radiusEarth, 2.1).toFixed(1)} M⊕`,
      radius: `${p.radiusEarth.toFixed(2)} R⊕`,
      period: `${p.periodDays} ${currentLang === "en" ? "days" : "วัน"}`,
      temp: p.habitable ? "285 K" : (p.distAU < hzMinAU ? "520 K" : "140 K"),
      desc: currentLang === "en" ? `Custom planet orbiting at ${p.distAU} AU.` : `ดาวเคราะห์ที่กำหนดเอง โคจรที่ระยะ ${p.distAU} AU`,
      funFact: currentLang === "en" ? "Created by user in HZ Explorer." : "สร้างขึ้นโดยผู้ใช้งานในระบบจำลอง"
    }));

    const newSystem = {
      id: newId,
      name: sysName,
      discoveryYear: sysYear,
      type: "Custom System",
      isCustom: true,
      hzMinAU: hzMinAU,
      hzMaxAU: hzMaxAU,
      star: {
        name: starName,
        radius: 22,
        realRadiusSolar: 1.0,
        color: starColor,
        mass: "1.0 M☉",
        displayRadius: "1.00 R☉",
        period: "-",
        temp: "5,500 K",
        desc: currentLang === "en" ? "Custom host star created by user." : "ดาวฤกษ์ศูนย์กลางที่สร้างโดยผู้ใช้งาน",
        funFact: "-"
      },
      planets: formattedPlanets
    };

    calibrateSystemOrbits(newSystem);
    systemsData[newId] = newSystem;
    
    const customOnly = {};
    Object.keys(systemsData).forEach(k => {
      if (systemsData[k].isCustom) customOnly[k] = systemsData[k];
    });
    localStorage.setItem("custom_stellar_systems", JSON.stringify(customOnly));

    closeAddSystemModal();
    renderPrefixFilterChips();
    selectSystem(newId);
  });
}
