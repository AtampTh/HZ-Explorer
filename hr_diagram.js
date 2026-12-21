// ============================================================================
// MODULE: HERTZSPRUNG-RUSSELL (HR) DIAGRAM - ACCURATE STELLAR MAPPING (hr_diagram.js)
// ============================================================================

/**
 * 1. พื้นที่ใส่ข้อมูลเพิ่มเติมจาก NASA Exoplanet Archive (Optional Override)
 */
window.NASA_HR_EXTRA_DATA = {
  "sol": { teff: 5778, radiusSolar: 1.0, lumLog: 0.0, bv: 0.65, specType: "G2V" },
  "trappist-1": { teff: 2566, radiusSolar: 0.1192, lumLog: -3.26, bv: 2.12, specType: "M8V" },
  "proxima cen": { teff: 3042, radiusSolar: 0.1542, lumLog: -2.76, bv: 1.82, specType: "M5.5V" },
  "kepler-186": { teff: 3755, radiusSolar: 0.523, lumLog: -1.31, bv: 1.42, specType: "M1V" },
  "k2-18": { teff: 3457, radiusSolar: 0.4445, lumLog: -1.59, bv: 1.54, specType: "M2.5V" },
  "tau ceti": { teff: 5344, radiusSolar: 0.793, lumLog: -0.28, bv: 0.72, specType: "G8.5V" },
  "epsilon eri": { teff: 5084, radiusSolar: 0.735, lumLog: -0.47, bv: 0.88, specType: "K2V" }
};

let isHRPanelOpen = false;
let isHRPanelExpanded = false;
let lastRenderedSystemId = null;
let cachedStellarCatalog = null;

/**
 * แปลง Spectral Type (เช่น "K1 IV", "G2V", "M2.5V", "K0 III") เป็นอุณหภูมิและชั้นความส่องสว่าง
 */
function parseSpectralClassification(specRaw) {
  const clean = String(specRaw || "").trim();
  // จับตัวอักษร O B A F G K M + ตัวเลขย่อย 0-9.9 + เลขโรมัน I, II, III, IV, V
  const match = clean.match(/\b([OBAFGKM])\s*([0-9](?:\.[0-9])?)?\s*(Ia\+|Ia|Ib|II|III|IV|V)?\b/i);
  if (!match) return null;

  const letter = match[1].toUpperCase();
  const sub = match[2] !== undefined ? parseFloat(match[2]) : 5.0;
  const lumClass = (match[3] || "V").toUpperCase();

  // ตารางอุณหภูมิมาตรฐานตามสเปกตรัม (0 -> 9)
  const tempRanges = {
    "O": [40000, 30000],
    "B": [29000, 10500],
    "A": [9800,  7500],
    "F": [7300,  6050],
    "G": [5950,  5250],
    "K": [5150,  3850],
    "M": [3750,  2450]
  };
  const [tHigh, tLow] = tempRanges[letter] || [5800, 5200];
  const teff = tHigh - (sub / 10) * (tHigh - tLow);

  // กำลังส่องสว่างมาตรฐานบน Main Sequence (Class V) ตามอุณหภูมิ
  let msLogL = 4.6 * Math.log10(teff / 5778);
  if (teff < 4200) {
    msLogL = -0.65 + 6.2 * Math.log10(teff / 4200);
  }

  // ปรับค่า log(L/L☉) ตาม Luminosity Class (I, II, III, IV, V)
  let logL = msLogL;
  let stageLabel = "Main Sequence (แถบลำดับหลัก)";
  if (lumClass.startsWith("I") && lumClass !== "IV" && lumClass !== "III" && lumClass !== "II") {
    logL = Math.max(4.2, msLogL + 4.3); // Supergiant (Ia / Ib)
    stageLabel = "Supergiant (ดาวยักษ์ใหญ่)";
  } else if (lumClass === "II") {
    logL = Math.max(2.8, msLogL + 3.0); // Bright Giant
    stageLabel = "Bright Giant (ดาวยักษ์สว่าง)";
  } else if (lumClass === "III") {
    logL = Math.max(1.55, msLogL + 2.1); // Red Giant (เช่น K0 III ≈ 50-100 L☉)
    stageLabel = "Red Giant (ดาวยักษ์แดง)";
  } else if (lumClass === "IV") {
    logL = Math.max(0.75, msLogL + 1.25); // Subgiant (เช่น K1 IV, K0 IV ≈ 8-20 L☉)
    stageLabel = "Subgiant (ดาวยักษ์ย่อย • กำลังเลี้ยวขึ้นกิ่ง Giants)";
  }

  // คำนวณรัศมีจาก L และ Teff: R/R☉ = sqrt(L/L☉) / (T/5778)^2
  const lumSolar = Math.pow(10, logL);
  const radiusSolar = Math.sqrt(lumSolar) / Math.pow(teff / 5778, 2);

  return {
    code: `${letter}${match[2] || ""}${lumClass}`,
    letter,
    lumClass,
    teff,
    logL,
    lumSolar,
    radiusSolar,
    stageLabel
  };
}

/**
 * 2. สูตรคำนวณฟิสิกส์ดาราศาสตร์ (Astrophysical Formulas) - ตรวจสอบข้อมูลจริงจากทุกฟิลด์
 */
function calculateStarHRMetrics(sys) {
  if (!sys || !sys.star) return null;

  const s = sys.star;
  const key = String(sys.name || sys.id || "").trim().toLowerCase();
  const extra = window.NASA_HR_EXTRA_DATA[key] || window.NASA_HR_EXTRA_DATA[String(sys.id || "").toLowerCase()] || {};

  // ค้นหาสตริงประเภทสเปกตรัมจากทุกตำแหน่งที่เป็นไปได้ (เช่น "HD 1605 • K1 IV (NASA)")
  const rawSpecText = [
    extra.specType,
    s.st_spectype,
    s.spectralType,
    s.spectral,
    s.type,
    sys.type,
    sys.subtitle,
    sys.description
  ].filter(Boolean).join(" ");

  const parsedSpec = parseSpectralClassification(rawSpecText);

  // 1) อุณหภูมิยังผล (Teff - Kelvin)
  let teff = Number(extra.teff || s.st_teff || s.teff || s.temperature);
  if (!teff || isNaN(teff) || teff < 1500) {
    const tempStr = String(s.temp || s.temperatureText || "");
    const tempMatch = tempStr.replace(/,/g, "").match(/([0-9]+(?:\.[0-9]+)?)/);
    if (tempMatch) teff = parseFloat(tempMatch[1]);
  }
  if ((!teff || isNaN(teff) || teff < 1500) && parsedSpec) {
    teff = parsedSpec.teff;
  }
  teff = Math.max(2200, Math.min(38000, teff || 5500));

  // 2) รัศมีดาวฤกษ์ (R / R☉)
  let radiusSolar = Number(
    extra.radiusSolar ||
    s.st_rad ||
    s.radiusSolar ||
    s._parsedSolarR ||
    s.realRadiusSolar
  );
  // ถ้า s.radius เป็นตัวเลขสมเหตุสมผล (0.005 ถึง 1500 R☉) ให้ใช้ได้ แต่ถ้าเป็นหน่วย km (> 5000) ให้แปลงเป็น R☉
  if ((!radiusSolar || isNaN(radiusSolar) || radiusSolar <= 0) && s.radius !== undefined) {
    const rNum = parseFloat(String(s.radius).replace(/,/g, ""));
    if (!isNaN(rNum) && rNum > 0) {
      radiusSolar = rNum > 5000 ? (rNum / 695700) : rNum;
    }
  }
  if ((!radiusSolar || isNaN(radiusSolar) || radiusSolar <= 0) && parsedSpec) {
    radiusSolar = parsedSpec.radiusSolar;
  }
  if (!radiusSolar || isNaN(radiusSolar) || radiusSolar <= 0) {
    radiusSolar = 1.0;
  }

  // 3) มวลดาวฤกษ์ (M / M☉)
  let massSolar = Number(s.st_mass || s.massSolar || s._parsedSolarM || s.mass);
  if (!massSolar || isNaN(massSolar) || massSolar <= 0 || massSolar > 300) {
    massSolar = Math.pow(radiusSolar, 0.85);
  }

  // 4) กำลังส่องสว่าง (Luminosity: L / L☉)
  let lumSolar = null;
  let lumSourceNote = "";

  if (extra.lumLog !== undefined && !isNaN(Number(extra.lumLog))) {
    lumSolar = Math.pow(10, Number(extra.lumLog));
    lumSourceNote = `NASA Archive: 10^(${Number(extra.lumLog).toFixed(2)})`;
  } else if (s.st_lum !== undefined && s.st_lum !== null && s.st_lum !== "" && !isNaN(Number(s.st_lum))) {
    lumSolar = Math.pow(10, Number(s.st_lum));
    lumSourceNote = `NASA st_lum: 10^(${Number(s.st_lum).toFixed(2)})`;
  } else if (s.luminositySolar !== undefined && !isNaN(Number(s.luminositySolar)) && Number(s.luminositySolar) > 0) {
    lumSolar = Number(s.luminositySolar);
    lumSourceNote = `Catalog L/L☉`;
  } else if (parsedSpec && (extra.radiusSolar === undefined && s.st_rad === undefined && s.radiusSolar === undefined)) {
    // กรณีไม่มีค่า st_rad/st_lum ดิบในข้อมูล ให้ใช้ค่ามาตรฐานของ Spectral Class (เช่น K1 IV, K0 IV)
    lumSolar = parsedSpec.lumSolar;
    radiusSolar = parsedSpec.radiusSolar;
    lumSourceNote = `(${radiusSolar.toFixed(2)})² × (${Math.round(teff)}/5778)⁴`;
  } else {
    lumSolar = Math.pow(radiusSolar, 2) * Math.pow(teff / 5778, 4);
    lumSourceNote = `(${radiusSolar.toFixed(3)})² × (${Math.round(teff)}/5778)⁴`;
  }

  lumSolar = Math.max(1e-4, Math.min(1e6, lumSolar));
  const logLum = Math.log10(lumSolar);

  // โชติมาตรสัมบูรณ์ (Absolute Bolometric Magnitude)
  const mBol = 4.74 - 2.5 * logLum;

  // ดัชนีสี B-V
  let bv = extra.bv;
  if (bv === undefined || isNaN(Number(bv))) {
    const tNorm = teff / 4600;
    bv = Math.max(-0.35, Math.min(2.2, 0.92 * ((1 / tNorm) - 0.72)));
  }

  // อายุขัยโดยประมาณ
  const estLifetimeGyr = (10 * massSolar) / Math.max(0.0001, lumSolar);

  // ประเภทสเปกตรัมสำหรับแสดงผล
  let specClass = extra.specType || (parsedSpec ? parsedSpec.code : "") || s.type || "";
  if (!specClass || specClass === "Custom System") {
    if (teff >= 30000) specClass = "O-Type";
    else if (teff >= 10000) specClass = "B-Type";
    else if (teff >= 7500) specClass = "A-Type";
    else if (teff >= 6000) specClass = "F-Type";
    else if (teff >= 5200) specClass = "G-Type";
    else if (teff >= 3700) specClass = "K-Type";
    else specClass = "M-Type";
  }

  // วิเคราะห์ตำแหน่งวิวัฒนาการให้สอดคล้องกับตำแหน่งบนกราฟ
  const expectedMSLogL = 4 * Math.log10(teff / 5778);
  let evolutionStage = parsedSpec ? parsedSpec.stageLabel : "Main Sequence (แถบลำดับหลัก)";
  if (logLum > expectedMSLogL + 2.6) {
    evolutionStage = "Supergiant (ดาวยักษ์ใหญ่)";
  } else if (logLum > expectedMSLogL + 1.45) {
    evolutionStage = "Red Giant (ดาวยักษ์แดง)";
  } else if (logLum > expectedMSLogL + 0.65) {
    evolutionStage = "Subgiant (ดาวยักษ์ย่อย • กำลังเลี้ยวขึ้นกิ่ง Giants)";
  } else if (logLum < expectedMSLogL - 1.7) {
    evolutionStage = "White Dwarf (ดาวแคระขาว)";
  } else {
    evolutionStage = "Main Sequence (แถบลำดับหลัก)";
  }

  return {
    starName: typeof getDisplayStarName === "function" ? getDisplayStarName(sys) : s.name,
    systemName: typeof getDisplaySystemName === "function" ? getDisplaySystemName(sys) : sys.name,
    color: getBlackbodyHex(teff),
    teff,
    radiusSolar,
    massSolar,
    lumSolar,
    logLum,
    mBol,
    bv: Number(bv).toFixed(2),
    specClass,
    evolutionStage,
    estLifetimeGyr,
    lumSourceNote
  };
}

function getBlackbodyHex(teff) {
  if (teff >= 25000) return "#38bdf8";
  if (teff >= 11000) return "#7dd3fc";
  if (teff >= 7800)  return "#f8fafc";
  if (teff >= 6200)  return "#fef08a";
  if (teff >= 5200)  return "#facc15";
  if (teff >= 3800)  return "#fb923c";
  return "#f87171";
}

/**
 * แปลงอุณหภูมิ (Teff) เป็นตำแหน่งแกน X แบบกราฟ UCSD
 */
function teffToUCSDNormalizedX(teff) {
  const anchors = [
    { t: 38000, x: 0.00 },
    { t: 25000, x: 0.14 },
    { t: 10000, x: 0.30 },
    { t: 7500,  x: 0.43 },
    { t: 6000,  x: 0.57 },
    { t: 4500,  x: 0.72 },
    { t: 3000,  x: 0.87 },
    { t: 2200,  x: 1.00 }
  ];

  const clampedT = Math.max(2200, Math.min(38000, teff));
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (clampedT <= a.t && clampedT >= b.t) {
      const ratio = (Math.log10(a.t) - Math.log10(clampedT)) / (Math.log10(a.t) - Math.log10(b.t));
      return a.x + ratio * (b.x - a.x);
    }
  }
  return 0.5;
}

/**
 * สร้างชุดข้อมูลจุดดาวอิงตามภาพ UCSD (โปร่ง สะอาดตา เห็นแนวเลี้ยววิวัฒนาการชัดเจน)
 */
function getSolarNeighborhoodCatalog() {
  if (cachedStellarCatalog) return cachedStellarCatalog;

  let seed = 104729;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const randNorm = () => (rand() + rand() + rand() - 1.5) * 0.88;

  const msSpine = [
    { x: 0.01, l: 5.85 },
    { x: 0.08, l: 4.55 },
    { x: 0.16, l: 3.35 },
    { x: 0.24, l: 2.25 },
    { x: 0.34, l: 1.35 },
    { x: 0.46, l: 0.65 },
    { x: 0.58, l: 0.00 },
    { x: 0.70, l: -0.75 },
    { x: 0.82, l: -1.85 },
    { x: 0.92, l: -3.05 },
    { x: 0.98, l: -3.85 }
  ];

  const interpSpine = (spine, xVal) => {
    for (let i = 0; i < spine.length - 1; i++) {
      if (xVal >= spine[i].x && xVal <= spine[i + 1].x) {
        const t = (xVal - spine[i].x) / (spine[i + 1].x - spine[i].x);
        return spine[i].l + t * (spine[i + 1].l - spine[i].l);
      }
    }
    return spine[spine.length - 1].l;
  };

  const xNormToApproxTeff = (x) => {
    if (x < 0.14) return 25000 + (0.14 - x) * 90000;
    if (x < 0.30) return 10000 + ((0.30 - x) / 0.16) * 15000;
    if (x < 0.57) return 6000 + ((0.57 - x) / 0.27) * 4000;
    if (x < 0.87) return 3000 + ((0.87 - x) / 0.30) * 3000;
    return 2400 + ((1.0 - x) / 0.13) * 600;
  };

  const stars = [];

  // 1. Main Sequence (460 จุด)
  for (let i = 0; i < 460; i++) {
    const u = Math.pow(rand(), 0.62);
    const xNorm = 0.01 + u * 0.97;
    const baseLogL = interpSpine(msSpine, xNorm);

    const bandWidth = (0.15 + 0.22 * Math.sin(xNorm * Math.PI * 0.85));
    const logL = Math.max(-3.95, Math.min(5.95, baseLogL + bandWidth * randNorm()));
    const approxT = xNormToApproxTeff(xNorm);

    stars.push({
      xNorm,
      logL,
      color: getBlackbodyHex(approxT),
      size: 1.45
    });
  }

  // 2. กิ่งวิวัฒนาการ Subgiant -> Giants (145 จุด)
  const giantSpine = [
    { x: 0.48, l: 0.72 },
    { x: 0.55, l: 1.05 },
    { x: 0.64, l: 1.35 },
    { x: 0.74, l: 1.72 },
    { x: 0.84, l: 2.15 },
    { x: 0.91, l: 2.42 }
  ];

  for (let i = 0; i < 145; i++) {
    const u = Math.pow(rand(), 0.74);
    const xNorm = 0.48 + u * 0.44;
    const baseLogL = interpSpine(giantSpine, xNorm);
    const spread = 0.17 + 0.13 * u;
    const logL = baseLogL + spread * randNorm();
    const approxT = xNormToApproxTeff(xNorm);

    stars.push({
      xNorm,
      logL,
      color: getBlackbodyHex(approxT),
      size: 1.5
    });
  }

  // 3. Supergiants (32 จุด)
  for (let i = 0; i < 32; i++) {
    const xNorm = 0.14 + rand() * 0.82;
    const logL = 3.55 + Math.pow(rand(), 0.85) * 2.25;
    const approxT = xNormToApproxTeff(xNorm);

    stars.push({
      xNorm,
      logL,
      color: getBlackbodyHex(approxT),
      size: 1.6
    });
  }

  // 4. White Dwarfs (24 จุด)
  for (let i = 0; i < 24; i++) {
    const u = rand();
    const xNorm = 0.10 + u * 0.52;
    const baseLogL = -1.45 - u * 2.15;
    const logL = Math.max(-3.90, baseLogL + 0.32 * randNorm());

    stars.push({
      xNorm,
      logL,
      color: "#bae6fd",
      size: 1.5
    });
  }

  cachedStellarCatalog = stars;
  return stars;
}

/**
 * 3. สร้างปุ่มเปิด/ปิด HR Diagram บนแถบด้านบน
 */
function injectHRDiagramButton() {
  if (document.getElementById("btn-hr-diagram-toggle")) return;

  const anchorBtn =
    document.getElementById("btn-orbit-ruler-toggle") ||
    document.getElementById("btn-gravity-grid-toggle") ||
    document.getElementById("btn-orbit-toggle");

  if (!anchorBtn || !anchorBtn.parentElement) return;

  const btn = document.createElement("button");
  btn.id = "btn-hr-diagram-toggle";
  btn.type = "button";
  btn.title = "Toggle HR Diagram Panel";
  btn.className = "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-slate-800 hover:bg-amber-600/30 text-amber-300 transition-all border border-slate-700 hover:border-amber-400/60 flex items-center gap-1.5";
  btn.innerHTML = `<i class="fa-solid fa-chart-scatter text-xs"></i><span id="hr-diagram-btn-label" class="hidden sm:inline">HR Diagram</span>`;
  btn.addEventListener("click", toggleHRDiagramPanel);

  anchorBtn.insertAdjacentElement("afterend", btn);
}

/**
 * 4. สร้างกรอบแผงด้านขวาพร้อมปุ่มขยาย/ย่อไดอะแกรม
 */
function ensureHRPanelDOM() {
  if (document.getElementById("hr-diagram-sidepanel")) return;

  const panel = document.createElement("aside");
  panel.id = "hr-diagram-sidepanel";
  panel.className = "fixed top-14 md:top-16 right-3 md:right-5 bottom-14 md:bottom-16 z-30 hidden w-[360px] sm:w-[440px] max-w-[94vw] bg-slate-950/95 backdrop-blur-md border border-slate-700/90 rounded-2xl shadow-[0_12px_40px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden select-none transition-all duration-200";

  panel.innerHTML = `
    <!-- Header Bar -->
    <div class="px-3.5 py-2 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between shrink-0 gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <span id="hr-star-dot" class="w-2.5 h-2.5 rounded-full shrink-0"></span>
        <div class="truncate">
          <div class="text-xs font-bold text-white truncate" id="hr-panel-title">Hertzsprung-Russell Diagram</div>
          <div class="text-[10px] text-slate-400 truncate" id="hr-panel-subtitle">Stellar Classification</div>
        </div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button type="button" id="btn-expand-hr-panel" title="ขยาย / ย่อไดอะแกรม" class="px-2 h-7 rounded-lg bg-slate-800 hover:bg-blue-600/30 text-slate-300 hover:text-blue-200 border border-slate-700/80 flex items-center gap-1 text-[10px] transition-colors">
          <i id="hr-expand-icon" class="fa-solid fa-up-right-and-down-left-from-center text-[10px]"></i>
          <span id="hr-expand-label">ขยาย</span>
        </button>
        <button type="button" id="btn-close-hr-panel" title="ปิดหน้าต่าง" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-600/30 text-slate-400 hover:text-rose-300 flex items-center justify-center transition-colors">
          <i class="fa-solid fa-xmark text-xs"></i>
        </button>
      </div>
    </div>

    <!-- Body Container -->
    <div id="hr-panel-body" class="flex-1 min-h-0 flex flex-col overflow-hidden">
      <!-- Upper Inner Box: Academic HR Diagram -->
      <div id="hr-canvas-wrapper" class="p-2.5 pb-1.5 bg-slate-950 shrink-0">
        <div id="hr-canvas-frame" class="w-full aspect-[680/540] bg-[#060913] rounded-xl border border-slate-700/90 overflow-hidden shadow-inner">
          <canvas id="hr-diagram-canvas" width="680" height="540" class="w-full h-full block"></canvas>
        </div>
      </div>

      <!-- Lower Section: สูตรคำนวณและรายละเอียดทางดาราศาสตร์ -->
      <div id="hr-details-wrapper" class="flex-1 min-h-0 overflow-y-auto px-3 pb-3 pt-1 space-y-2 text-[11px]">
        <!-- แถบค่าพารามิเตอร์หลัก 4 ช่อง -->
        <div class="grid grid-cols-4 gap-1.5 text-center">
          <div class="bg-slate-900/90 border border-slate-800 rounded-lg py-1.5 px-1">
            <div class="text-[9px] text-slate-400">Temp (T<sub>eff</sub>)</div>
            <div id="hr-val-teff" class="font-bold text-white mt-0.5">-</div>
          </div>
          <div class="bg-slate-900/90 border border-slate-800 rounded-lg py-1.5 px-1">
            <div class="text-[9px] text-slate-400">Lum (L/L<sub>☉</sub>)</div>
            <div id="hr-val-lum" class="font-bold text-amber-300 mt-0.5">-</div>
          </div>
          <div class="bg-slate-900/90 border border-slate-800 rounded-lg py-1.5 px-1">
            <div class="text-[9px] text-slate-400">Radius (R<sub>☉</sub>)</div>
            <div id="hr-val-rad" class="font-bold text-slate-200 mt-0.5">-</div>
          </div>
          <div class="bg-slate-900/90 border border-slate-800 rounded-lg py-1.5 px-1">
            <div class="text-[9px] text-slate-400">Spectral</div>
            <div id="hr-val-spec" class="font-bold text-cyan-300 truncate mt-0.5">-</div>
          </div>
        </div>

        <!-- กล่องสูตรคำนวณฟิสิกส์ดาราศาสตร์ -->
        <div class="bg-slate-900/80 border border-blue-500/30 rounded-xl p-2.5 space-y-1.5">
          <div class="flex items-center justify-between text-[10px] font-semibold text-blue-300">
            <span><i class="fa-solid fa-square-root-variable mr-1"></i>สูตรคำนวณทางดาราศาสตร์ (Astrophysics Formulas)</span>
            <span id="hr-val-logl" class="font-mono text-amber-300">log L: -</span>
          </div>

          <div class="space-y-1 font-mono text-[10px] text-slate-300 bg-black/50 p-2 rounded-lg border border-slate-800/80">
            <div class="flex justify-between gap-2">
              <span class="text-slate-400">1. Stefan-Boltzmann:</span>
              <span class="text-emerald-300">L/L☉ = (R/R☉)² × (T/5778)⁴</span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-slate-400">   แทนค่า:</span>
              <span id="hr-calc-lum-step" class="text-white truncate">-</span>
            </div>
            <div class="flex justify-between gap-2 pt-0.5 border-t border-slate-800/70">
              <span class="text-slate-400">2. Abs. Magnitude:</span>
              <span id="hr-calc-mag-step" class="text-cyan-200">Mbol = 4.74 - 2.5 log(L) = -</span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-slate-400">3. Color Index (B-V):</span>
              <span id="hr-calc-bv-step" class="text-amber-200">-</span>
            </div>
          </div>
        </div>

        <!-- กล่องรายละเอียดและสถานะวิวัฒนาการของดาว -->
        <div class="bg-slate-900/70 border border-slate-800 rounded-xl p-2.5 space-y-1 text-[10.5px]">
          <div class="flex items-center justify-between">
            <span class="text-slate-400">สถานะวิวัฒนาการ:</span>
            <span id="hr-val-stage" class="font-semibold text-emerald-300">-</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-slate-400">อายุขัยบน Main Sequence:</span>
            <span id="hr-val-lifetime" class="font-semibold text-slate-200">-</span>
          </div>
          <div id="hr-val-summary" class="text-[10px] text-slate-400 pt-1 border-t border-slate-800/80 leading-relaxed">
            -
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(panel);
  document.getElementById("btn-close-hr-panel").addEventListener("click", closeHRDiagramPanel);
  document.getElementById("btn-expand-hr-panel").addEventListener("click", toggleHRPanelExpand);
}

/**
 * ฟังก์ชันสลับโหมดขยาย / ย่อไดอะแกรม
 */
function toggleHRPanelExpand() {
  isHRPanelExpanded = !isHRPanelExpanded;
  const panel = document.getElementById("hr-diagram-sidepanel");
  const body = document.getElementById("hr-panel-body");
  const canvasWrap = document.getElementById("hr-canvas-wrapper");
  const canvasFrame = document.getElementById("hr-canvas-frame");
  const detailsWrap = document.getElementById("hr-details-wrapper");
  const icon = document.getElementById("hr-expand-icon");
  const label = document.getElementById("hr-expand-label");

  if (!panel) return;

  if (isHRPanelExpanded) {
    panel.className = "fixed top-14 md:top-16 right-3 md:right-5 bottom-12 md:bottom-14 z-40 w-[94vw] lg:w-[880px] max-w-[95vw] bg-slate-950/98 backdrop-blur-lg border border-blue-500/50 rounded-2xl shadow-[0_18px_55px_rgba(0,0,0,0.92)] flex flex-col overflow-hidden select-none transition-all duration-200";
    body.className = "flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden";
    canvasWrap.className = "p-3 bg-slate-950 flex-1 min-h-[340px] flex items-center justify-center";
    canvasFrame.className = "w-full h-full max-h-full aspect-[680/540] bg-[#060913] rounded-xl border border-slate-700/90 overflow-hidden shadow-inner";
    detailsWrap.className = "w-full lg:w-[330px] shrink-0 overflow-y-auto p-3 lg:pl-0 space-y-2.5 text-[11px]";
    if (icon) icon.className = "fa-solid fa-down-left-and-up-right-to-center text-[10px]";
    if (label) label.textContent = "ย่อขนาด";
  } else {
    panel.className = "fixed top-14 md:top-16 right-3 md:right-5 bottom-14 md:bottom-16 z-30 w-[360px] sm:w-[440px] max-w-[94vw] bg-slate-950/95 backdrop-blur-md border border-slate-700/90 rounded-2xl shadow-[0_12px_40px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden select-none transition-all duration-200";
    body.className = "flex-1 min-h-0 flex flex-col overflow-hidden";
    canvasWrap.className = "p-2.5 pb-1.5 bg-slate-950 shrink-0";
    canvasFrame.className = "w-full aspect-[680/540] bg-[#060913] rounded-xl border border-slate-700/90 overflow-hidden shadow-inner";
    detailsWrap.className = "flex-1 min-h-0 overflow-y-auto px-3 pb-3 pt-1 space-y-2 text-[11px]";
    if (icon) icon.className = "fa-solid fa-up-right-and-down-left-from-center text-[10px]";
    if (label) label.textContent = "ขยาย";
  }

  updateHRPanelContent(true);
}

function toggleHRDiagramPanel() {
  if (isHRPanelOpen) closeHRDiagramPanel();
  else openHRDiagramPanel();
}

function openHRDiagramPanel() {
  ensureHRPanelDOM();
  const panel = document.getElementById("hr-diagram-sidepanel");
  const btn = document.getElementById("btn-hr-diagram-toggle");
  if (panel) panel.classList.remove("hidden");
  if (btn) {
    btn.classList.add("bg-amber-500/25", "border-amber-400", "text-amber-200");
  }
  isHRPanelOpen = true;
  lastRenderedSystemId = null;
  updateHRPanelContent(true);
}

function closeHRDiagramPanel() {
  const panel = document.getElementById("hr-diagram-sidepanel");
  const btn = document.getElementById("btn-hr-diagram-toggle");
  if (panel) panel.classList.add("hidden");
  if (btn) {
    btn.classList.remove("bg-amber-500/25", "border-amber-400", "text-amber-200");
  }
  isHRPanelOpen = false;
}

/**
 * อัปเดตข้อมูลและวาดกราฟใหม่เมื่อผู้ใช้เปลี่ยนระบบดาว
 */
function updateHRPanelContent(force = false) {
  if (!isHRPanelOpen) return;
  if (typeof systemsData === "undefined" || typeof currentSystemId === "undefined") return;
  if (!force && lastRenderedSystemId === currentSystemId) return;

  const sys = systemsData[currentSystemId];
  if (!sys) return;

  lastRenderedSystemId = currentSystemId;
  const m = calculateStarHRMetrics(sys);
  if (!m) return;

  document.getElementById("hr-panel-title").textContent = `${m.starName} (${m.systemName})`;
  document.getElementById("hr-panel-subtitle").textContent = `Hertzsprung-Russell Diagram • NASA Archive Data`;

  const dot = document.getElementById("hr-star-dot");
  dot.style.backgroundColor = m.color;
  dot.style.boxShadow = `0 0 8px ${m.color}`;

  const lumFormatted = m.lumSolar < 0.01 ? m.lumSolar.toExponential(2) : m.lumSolar.toFixed(3);
  document.getElementById("hr-val-teff").textContent = `${Math.round(m.teff).toLocaleString()} K`;
  document.getElementById("hr-val-lum").textContent = `${lumFormatted} L☉`;
  document.getElementById("hr-val-rad").textContent = `${m.radiusSolar.toFixed(3)} R☉`;
  document.getElementById("hr-val-spec").textContent = m.specClass;
  document.getElementById("hr-val-logl").textContent = `log₁₀(L/L☉) = ${m.logLum.toFixed(2)}`;

  document.getElementById("hr-calc-lum-step").textContent = `${m.lumSourceNote} = ${lumFormatted} L☉`;
  document.getElementById("hr-calc-mag-step").textContent = `4.74 - 2.5×(${m.logLum.toFixed(2)}) = ${m.mBol.toFixed(2)} mag`;
  document.getElementById("hr-calc-bv-step").textContent = `B-V = ${m.bv} (T_eff = ${Math.round(m.teff).toLocaleString()} K)`;

  document.getElementById("hr-val-stage").textContent = m.evolutionStage;
  const lifeText = m.estLifetimeGyr >= 100
    ? `~${Math.round(m.estLifetimeGyr).toLocaleString()} พันล้านปี (Gyr)`
    : `${m.estLifetimeGyr.toFixed(2)} พันล้านปี (Gyr)`;
  document.getElementById("hr-val-lifetime").textContent = lifeText;

  const tempRatio = (m.teff / 5778).toFixed(2);
  document.getElementById("hr-val-summary").textContent =
    `ดาวฤกษ์ ${m.starName} จัดอยู่ในกลุ่มสเปกตรัม ${m.specClass} มีอุณหภูมิผิว ${tempRatio} เท่าของดวงอาทิตย์ และกำลังส่องสว่าง ${lumFormatted} เท่าของดวงอาทิตย์`;

  drawAcademicHRDiagram(m);
}

/**
 * ฟังก์ชันช่วยวาดตัวเลขยกกำลังบน Canvas (เช่น 10⁶ L☉, 10⁻⁴ L☉)
 */
function drawPowerOfTenLabel(ctx, exponentStr, rightX, centerY) {
  ctx.save();
  ctx.fillStyle = "#f1f5f9";
  ctx.textBaseline = "alphabetic";

  const unitText = " L☉";
  ctx.font = "bold 12px Georgia, 'Times New Roman', serif";
  const unitW = ctx.measureText(unitText).width;

  ctx.font = "bold 9.5px Georgia, 'Times New Roman', serif";
  const expW = ctx.measureText(exponentStr).width;

  ctx.font = "bold 12.5px Georgia, 'Times New Roman', serif";
  const baseText = "10";
  const baseW = ctx.measureText(baseText).width;

  const startX = rightX - (baseW + expW + unitW);

  ctx.textAlign = "left";
  ctx.fillText(baseText, startX, centerY + 4);

  ctx.font = "bold 9.5px Georgia, 'Times New Roman', serif";
  ctx.fillText(exponentStr, startX + baseW + 0.5, centerY - 2);

  ctx.font = "bold 12px Georgia, 'Times New Roman', serif";
  ctx.fillText(unitText, startX + baseW + expW + 0.5, centerY + 4);

  ctx.restore();
}

/**
 * 5. วาดกราฟ HR Diagram
 */
function drawAcademicHRDiagram(metrics) {
  const canvas = document.getElementById("hr-diagram-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;

  const pad = { top: 34, right: 20, bottom: 68, left: 78 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  ctx.fillStyle = "#060913";
  ctx.fillRect(0, 0, W, H);

  const minLogL = -4.0;
  const maxLogL = 6.0;

  const mapXFromNorm = (xNorm) => pad.left + Math.max(0, Math.min(1, xNorm)) * plotW;
  const mapXFromTeff = (teff) => mapXFromNorm(teffToUCSDNormalizedX(teff));
  const mapY = (logL) => {
    const cl = Math.max(minLogL, Math.min(maxLogL, logL));
    return pad.top + ((maxLogL - cl) / (maxLogL - minLogL)) * plotH;
  };

  // --- A. หัวข้อด้านบนสุด ---
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 14px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  ctx.fillText("Hertzsprung-Russell Diagram for Stars in the Solar Neighborhood", pad.left + plotW / 2, 22);

  // --- B. พื้นที่กรอบกราฟหลัก ---
  ctx.fillStyle = "#090e1c";
  ctx.fillRect(pad.left, pad.top, plotW, plotH);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
  ctx.lineWidth = 1;
  [-4, -2, 0, 2, 4, 6].forEach(p => {
    const y = mapY(p);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();
  });
  [25000, 10000, 6000, 3000].forEach(t => {
    const x = mapXFromTeff(t);
    ctx.beginPath();
    ctx.moveTo(x, pad.top);
    ctx.lineTo(x, pad.top + plotH);
    ctx.stroke();
  });

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.left, pad.top, plotW, plotH);
  ctx.clip();

  // --- C. วาดจุดกระจายประชากรดาว ---
  const catalog = getSolarNeighborhoodCatalog();
  catalog.forEach(st => {
    const sx = mapXFromNorm(st.xNorm);
    const sy = mapY(st.logL);
    ctx.fillStyle = st.color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(sx, sy, st.size, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1.0;

  // --- D. ป้ายชื่อโซนประชากรดาว ---
  ctx.font = "bold 14px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(6, 9, 19, 0.95)";
  ctx.shadowBlur = 6;

  ctx.fillStyle = "#e2e8f0";
  ctx.fillText("Supergiants", mapXFromNorm(0.73), mapY(4.45));

  ctx.fillStyle = "#fdba74";
  ctx.fillText("Giants", mapXFromNorm(0.77), mapY(1.05));

  ctx.fillStyle = "#fef08a";
  ctx.fillText("Main sequence", mapXFromNorm(0.41), mapY(-0.55));

  ctx.fillStyle = "#bae6fd";
  ctx.fillText("White dwarfs", mapXFromNorm(0.24), mapY(-3.35));

  ctx.shadowBlur = 0;

  // --- E. วางดาวฤกษ์เป้าหมาย (Target Star) ในตำแหน่งที่ควรจะเป็น ---
  const tx = mapXFromTeff(metrics.teff);
  const ty = mapY(metrics.logLum);

  const glow = ctx.createRadialGradient(tx, ty, 2, tx, ty, 28);
  glow.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  glow.addColorStop(0.4, metrics.color);
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(tx, ty, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(tx, ty, 14, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(tx - 20, ty); ctx.lineTo(tx - 10, ty);
  ctx.moveTo(tx + 10, ty); ctx.lineTo(tx + 20, ty);
  ctx.moveTo(tx, ty - 20); ctx.lineTo(tx, ty - 10);
  ctx.moveTo(tx, ty + 10); ctx.lineTo(tx, ty + 20);
  ctx.stroke();

  ctx.fillStyle = metrics.color;
  ctx.beginPath();
  ctx.arc(tx, ty, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();

  const labelText = `★ ${metrics.starName}`;
  ctx.font = "bold 13px Arial, sans-serif";
  const textW = ctx.measureText(labelText).width;
  const placeLeft = tx > pad.left + plotW * 0.56;
  const boxX = placeLeft ? (tx - 20 - textW - 10) : (tx + 20);
  const boxY = ty - 11;

  ctx.fillStyle = "rgba(6, 9, 19, 0.88)";
  ctx.strokeStyle = "rgba(56, 189, 248, 0.75)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, textW + 10, 22, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.fillText(labelText, boxX + 5, ty + 4);

  ctx.restore();

  // --- F. กรอบเส้นทึบและขีดสเกลแกน Y แบบเลขยกกำลัง (10^6 L☉ ถึง 10^-4 L☉) ---
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1.6;
  ctx.strokeRect(pad.left, pad.top, plotW, plotH);

  const yTicks = [
    { logL: 6,  exp: "6" },
    { logL: 4,  exp: "4" },
    { logL: 2,  exp: "2" },
    { logL: 0,  exp: "0" },
    { logL: -2, exp: "-2" },
    { logL: -4, exp: "-4" }
  ];

  yTicks.forEach(tick => {
    const y = mapY(tick.logL);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + 8, y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pad.left + plotW - 8, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();

    drawPowerOfTenLabel(ctx, tick.exp, pad.left - 8, y);
  });

  ctx.save();
  ctx.translate(15, pad.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.font = "bold 13px Georgia, 'Times New Roman', serif";
  ctx.fillStyle = "#f8fafc";
  ctx.fillText("Luminosity", 0, 0);
  ctx.restore();

  // --- G. แกน X ด้านล่าง: ตัวอักษร O B A F G K M ---
  const spectralLabels = [
    { cls: "O", xNorm: 0.07, color: "#60a5fa" },
    { cls: "B", xNorm: 0.22, color: "#93c5fd" },
    { cls: "A", xNorm: 0.36, color: "#f8fafc" },
    { cls: "F", xNorm: 0.50, color: "#fef08a" },
    { cls: "G", xNorm: 0.64, color: "#facc15" },
    { cls: "K", xNorm: 0.79, color: "#fb923c" },
    { cls: "M", xNorm: 0.93, color: "#f87171" }
  ];

  ctx.font = "italic bold 14px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  spectralLabels.forEach(sp => {
    const x = mapXFromNorm(sp.xNorm);
    ctx.fillStyle = sp.color;
    ctx.fillText(sp.cls, x, pad.top + plotH + 19);
  });

  const tempTicks = [
    { val: 25000, label: "25,000" },
    { val: 10000, label: "10,000" },
    { val: 6000,  label: "6000" },
    { val: 3000,  label: "3000" }
  ];

  ctx.fillStyle = "#f1f5f9";
  ctx.font = "bold 12px Georgia, 'Times New Roman', serif";
  tempTicks.forEach(tt => {
    const x = mapXFromTeff(tt.val);
    ctx.beginPath();
    ctx.moveTo(x, pad.top + plotH);
    ctx.lineTo(x, pad.top + plotH - 6);
    ctx.stroke();

    ctx.fillText(tt.label, x, pad.top + plotH + 38);
  });

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 13px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  ctx.fillText("⟵  Temperature (K)", pad.left + plotW / 2, H - 8);
}

// เริ่มทำงานและคอยอัปเดตเมื่อเปลี่ยนระบบดาว
function initHRDiagramModule() {
  injectHRDiagramButton();
  setInterval(() => {
    if (isHRPanelOpen) updateHRPanelContent(false);
  }, 300);
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", () => setTimeout(initHRDiagramModule, 150));
} else {
  setTimeout(initHRDiagramModule, 150);
}