// ============================================================================
// MODULE 1: ADVANCED MULTI-FILTER & SYSTEM LIST (filter_system.js)
// ============================================================================

const advancedFilters = {
  featuredOnly: false,
  earthLikeHZ: false,      // ดาวคล้ายโลก / ดาวหินใน HZ (R <= 1.85 R⊕)
  multiPlanetHZ: false,    // มีดาวใน HZ ตั้งแต่ 2 ดวงขึ้นไป
  highEccentricity: false, // มีดาววงโคจรรี (e >= 0.1)
  hasDebrisBelt: false,    // มีแถบดาวเคราะห์น้อย / แถบฝุ่น
  spectralClasses: new Set(),
  prefixes: new Set()
};
let isAdvancedFilterOpen = false;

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

function getSystemHZStatus(sys) {
  if (!sys || !Array.isArray(sys.planets)) return { hasPermanent: false, hasPartial: false };
  const hzMin = parseFloat(sys.hzMinAU ?? sys.hzInner ?? sys.star?.hzInner ?? 0);
  const hzMax = parseFloat(sys.hzMaxAU ?? sys.hzOuter ?? sys.star?.hzOuter ?? 0);
  if (!hzMin || !hzMax || hzMax <= hzMin) return { hasPermanent: false, hasPartial: false };

  let hasPermanent = false;
  let hasPartial = false;

  sys.planets.forEach(p => {
    const a = parseFloat(p._resolvedAU || p.realDistAU || (typeof resolvePlanetAU === "function" ? resolvePlanetAU(sys, p) : 0));
    const e = parseFloat(p._realEccentricity ?? p._eccentricity ?? p.eccentricity ?? 0);
    if (!a || a <= 0) return;

    const perihelion = a * (1 - e);
    const aphelion = a * (1 + e);

    const isAlwaysInside = perihelion >= hzMin && aphelion <= hzMax;
    const isPartiallyInside = !isAlwaysInside && (aphelion >= hzMin && perihelion <= hzMax);

    if (isAlwaysInside || (p.habitable && e < 0.05 && a >= hzMin && a <= hzMax)) {
      p._hzStatus = "permanent";
      hasPermanent = true;
    } else if (isPartiallyInside || p.habitable) {
      p._hzStatus = "partial";
      hasPartial = true;
    } else {
      p._hzStatus = "none";
    }
  });

  return { hasPermanent, hasPartial };
}

// จำแนกชนิดสเปกตรัมของดาวแม่: ใช้ชนิดจากข้อมูลก่อน ถ้าไม่มีจึงประมาณจากอุณหภูมิ
function getStarSpectralClass(sys) {
  const types = [sys?.star?.type, sys?.type];
  for (const t of types) {
    const m = String(t || "").match(/^\s*(?:sd|d)?([OBAFGKM])(?=\d|[\s\-.\/]|$)/);
    if (m) return m[1] === "O" ? "B" : m[1];
  }
  const temp = parseFloat(String(sys?.star?.temp || "").replace(/[,~\s]/g, ""));
  if (!(temp > 0)) return null;
  if (temp >= 10000) return "B";
  if (temp >= 7500) return "A";
  if (temp >= 6000) return "F";
  if (temp >= 5200) return "G";
  if (temp >= 3700) return "K";
  return "M";
}

function systemMatchesAdvancedFilters(sys) {
  if (!sys) return false;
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
    { key: "earthLikeHZ", icon: "fa-earth-americas", color: "emerald", label: isEn ? "Earth-like / Rocky Planet in HZ (≤ 1.85 R⊕)" : "มีดาวคล้ายโลก / ดาวหินใน HZ (≤ 1.85 R⊕)" },
    { key: "featuredOnly", icon: "fa-star", color: "amber", label: isEn ? "Featured / Iconic Systems" : "ระบบดาวเด่นน่าสนใจ (Featured)" },
    { key: "multiPlanetHZ", icon: "fa-layer-group", color: "cyan", label: isEn ? "Multiple Planets in HZ (≥ 2)" : "มีดาวเคราะห์ในโซน HZ หลายดวง (≥ 2 ดวง)" },
    { key: "highEccentricity", icon: "fa-circle-notch", color: "purple", label: isEn ? "High Elliptical Orbit (e ≥ 0.10)" : "วงโคจรวงรีชัดเจน (Eccentricity ≥ 0.10)" },
    { key: "hasDebrisBelt", icon: "fa-ring", color: "sky", label: isEn ? "Has Asteroid / Debris Belt" : "มีแถบดาวเคราะห์น้อย / วงแหวนฝุ่น" }
  ];

  const spectralItems = [
    { code: "G", label: isEn ? "G-Type (Sun-like)" : "ดาวฤกษ์ G-Type (คล้ายดวงอาทิตย์)" },
    { code: "K", label: isEn ? "K-Type (Orange Dwarf)" : "ดาวฤกษ์ K-Type (ดาวแคระส้ม)" },
    { code: "M", label: isEn ? "M-Dwarf (Red Dwarf)" : "ดาวฤกษ์ M-Dwarf (ดาวแคระแดง)" },
    { code: "F", label: isEn ? "F-Type (Yellow-White)" : "ดาวฤกษ์ F-Type (ขาวอมเหลือง)" },
    { code: "A", label: isEn ? "A-Type (White Star)" : "ดาวฤกษ์ A-Type (ดาวฤกษ์สีขาว)" },
    { code: "B", label: isEn ? "O/B-Type (Hot Star / sdB)" : "ดาวฤกษ์ O/B-Type (ดาวร้อนจัด / sdB)" }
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

  body.innerHTML = `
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
                active ? "bg-blue-600/25 border-blue-400 text-white font-semibold" : "bg-slate-950/70 border-slate-800 text-slate-300 hover:bg-slate-800/60"
              }">
              <span class="flex items-center gap-2">
                <i class="fa-solid ${item.icon} text-${item.color}-400 w-4 text-center"></i>
                <span>${item.label}</span>
              </span>
              <span class="w-4 h-4 rounded flex items-center justify-center border ${active ? "bg-blue-500 border-blue-300 text-white" : "border-slate-600 bg-slate-900"}">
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
                active ? "bg-amber-500/25 border-amber-400 text-amber-200 font-semibold" : "bg-slate-950/70 border-slate-800 text-slate-300 hover:bg-slate-800"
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
                active ? "bg-blue-600 border-blue-400 text-white font-semibold shadow-sm" : "bg-slate-950/70 border-slate-800 text-slate-300 hover:bg-slate-800"
              }">
              ${pfx} <span class="opacity-70">(${cnt})</span>
            </button>
          `;
        }).join("")}
      </div>
    </div>
  `;
}

function renderPrefixFilterChips() {
  const container = document.getElementById("prefix-filter-chips");
  if (!container) return;

  const isEn = currentLang === "en";
  const activeCount = getActiveFilterCount();
  container.innerHTML = "";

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
    const hzStatus = getSystemHZStatus(sys);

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

    const metaInfo = sys.discoveryYear || sys.distance || sys.star?.desc || "";
    const subText = isSol
      ? `${t("ourSolarTag")} • ${sys.planets.length} ${t("planetUnit")}`
      : feat
        ? `${getFeaturedTag(feat)} • ${sys.planets.length} ${t("planetShortUnit")}`
        : `${sys.planets.length} ${t("planetUnit")}${metaInfo ? ` • ${metaInfo}` : ""}`;

    const hzTagHtml = hzStatus.hasPermanent
      ? `<span class="px-1.5 py-0.2 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[9px] font-semibold flex-shrink-0">${currentLang === "en" ? "Always in HZ" : "อยู่ใน HZ ตลอด"}</span>`
      : hzStatus.hasPartial
        ? `<span class="px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[9px] font-semibold flex-shrink-0">${currentLang === "en" ? "Partial HZ" : "บางช่วง"}</span>`
        : "";

    row.innerHTML = `
      <div class="flex items-center gap-2.5 min-w-0 flex-1">
        <div class="w-3 h-3 rounded-full flex-shrink-0" style="background-color: ${sys.star.color}; box-shadow: 0 0 6px ${sys.star.color}"></div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-xs truncate">${getDisplaySystemName(sys)}</span>
            ${isSol ? `<span class="px-1.5 py-0.2 rounded bg-purple-500/25 border border-purple-400/50 text-purple-200 text-[9px] font-semibold flex-shrink-0"><i class="fa-solid fa-earth-americas text-[8px] mr-0.5"></i>${t("solarTagShort")}</span>` : ''}
            ${feat ? `<span class="px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[9px] font-semibold flex-shrink-0"><i class="fa-solid fa-star text-[8px] mr-0.5"></i>${t("featuredTagShort")}</span>` : ''}
            ${hzTagHtml}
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
