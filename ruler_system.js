// ============================================================================
// MODULE 2: ORBITAL AU DISTANCE RULER (ruler_system.js)
// ============================================================================

let showOrbitRuler = false;
let rulerGroup3D = null;
let rulerLabels3D = [];

function getRulerButtonClasses(active) {
  return active
    ? "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-rose-600/35 text-rose-200 hover:bg-rose-600/45 transition-all border border-rose-400/70 shadow-[0_0_12px_rgba(251,113,133,0.28)] flex items-center gap-1.5 relative z-[62] pointer-events-auto cursor-pointer"
    : "px-2 md:px-2.5 py-1.5 md:py-2 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700 flex items-center gap-1.5 relative z-[62] pointer-events-auto cursor-pointer";
}

function injectOrbitRulerButton() {
  if (document.getElementById("btn-ruler-toggle")) return;
  const anchorBtn = document.getElementById("btn-gravity-grid-toggle") || document.getElementById("btn-orbit-toggle");
  if (!anchorBtn || !anchorBtn.parentElement) return;

  const rulerBtn = document.createElement("button");
  rulerBtn.id = "btn-ruler-toggle";
  rulerBtn.type = "button";
  rulerBtn.title = currentLang === "en" ? "Toggle Orbital AU Distance Ruler" : "เปิด/ปิด ไม้บรรทัดวัดระยะ AU ของดาว";
  rulerBtn.className = getRulerButtonClasses(showOrbitRuler);
  const label = currentLang === "en" ? "Orbit Ruler" : "ไม้บรรทัดวงโคจร";
  rulerBtn.innerHTML = `<i class="fa-solid fa-ruler text-xs"></i><span id="orbit-ruler-btn-label" class="hidden sm:inline">${label}</span>`;
  rulerBtn.addEventListener("click", toggleOrbitRuler);

  anchorBtn.insertAdjacentElement("afterend", rulerBtn);
}

function toggleOrbitRuler() {
  showOrbitRuler = !showOrbitRuler;
  window.showOrbitRuler = showOrbitRuler;

  const btn = document.getElementById("btn-ruler-toggle");
  if (btn) btn.className = getRulerButtonClasses(showOrbitRuler);

  if (rulerGroup3D) rulerGroup3D.visible = showOrbitRuler;
  const labelsContainer = document.getElementById("ruler-labels-container-3d");
  if (labelsContainer) {
    labelsContainer.classList.toggle("hidden", !showOrbitRuler || viewMode !== "3d");
  }
  if (showOrbitRuler && viewMode === "3d" && typeof systemsData !== "undefined" && systemsData[currentSystemId]) {
    build3DOrbitRuler(systemsData[currentSystemId]);
    update3DRulerLabels();
  }
}

function formatRulerAuText(au) {
  if (au === undefined || au === null || isNaN(au) || au <= 0) return "";
  if (au < 0.05) return `${au.toFixed(3)} AU`;
  if (au < 10) return `${au.toFixed(2)} AU`;
  return `${au.toFixed(1)} AU`;
}

// 2D Dashed Ruler Renderer (works in both Schematic & Realistic Scale)
function draw2DOrbitRuler(sys, centerX, centerY, starRadiusScreen) {
  if (!showOrbitRuler || !ctx2D || !canvas2D || !sys || !Array.isArray(sys.planets) || sys.planets.length === 0) return;

  const sorted = [...sys.planets]
    .map(p => ({ p, au: p._resolvedAU || resolvePlanetAU(sys, p) || 0 }))
    .sort((a, b) => a.au - b.au);

  const rulerAngle = Math.PI * 0.5; // Straight downward (6 o'clock)
  const ticks = sorted.map(({ p, au }) => {
    const rWorld = getPlanetDist(sys, p, rulerAngle);
    const rScreen = rWorld * zoom2D;
    return {
      planet: p,
      rScreen,
      au,
      label: `${getDisplayPlanetName(p)} • ${formatRulerAuText(au)}`,
      y: centerY + rScreen
    };
  });

  const maxRScreen = ticks[ticks.length - 1].rScreen;
  if (maxRScreen < 4) return;

  ctx2D.save();

  ctx2D.beginPath();
  ctx2D.setLineDash([6, 5]);
  ctx2D.strokeStyle = "rgba(251, 113, 133, 0.88)";
  ctx2D.lineWidth = 1.8;
  ctx2D.moveTo(centerX, centerY + Math.min(starRadiusScreen, maxRScreen * 0.5));
  ctx2D.lineTo(centerX, centerY + maxRScreen + 16);
  ctx2D.stroke();
  ctx2D.setLineDash([]);

  let lastLabelY = -99999;
  ticks.forEach((tk, idx) => {
    if (tk.rScreen < 6) return;
    if (tk.y < -40 || tk.y > canvas2D.height + 40 || centerX < -180 || centerX > canvas2D.width + 180) return;

    ctx2D.beginPath();
    ctx2D.strokeStyle = tk.planet.habitable ? "#4ade80" : "#fb7185";
    ctx2D.lineWidth = 2;
    ctx2D.moveTo(centerX - 7, tk.y);
    ctx2D.lineTo(centerX + 7, tk.y);
    ctx2D.stroke();

    ctx2D.beginPath();
    ctx2D.arc(centerX, tk.y, 3, 0, Math.PI * 2);
    ctx2D.fillStyle = tk.planet.habitable ? "#4ade80" : "#fda4af";
    ctx2D.fill();

    if (tk.y - lastLabelY < 18 && idx !== ticks.length - 1) return;
    lastLabelY = tk.y;

    const text = tk.label;
    ctx2D.font = "600 10px Sarabun, sans-serif";
    const textW = ctx2D.measureText(text).width;
    const boxW = textW + 12;
    const boxH = 17;
    const boxX = centerX + 11;
    const boxY = tk.y - boxH * 0.5;

    ctx2D.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx2D.strokeStyle = tk.planet.habitable ? "rgba(74, 222, 128, 0.7)" : "rgba(251, 113, 133, 0.6)";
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
    ctx2D.fillText(text, boxX + 6, tk.y + 0.5);
  });

  ctx2D.restore();
}

// 3D Dashed Ruler Builder (works in both Schematic & Realistic Scale)
function build3DOrbitRuler(sys) {
  if (typeof scene3D === "undefined" || !scene3D || typeof THREE === "undefined") return;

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

  const sorted = [...sys.planets]
    .map(p => ({ p, au: p._resolvedAU || resolvePlanetAU(sys, p) || 0 }))
    .sort((a, b) => a.au - b.au);

  const rulerAngle = Math.PI * 0.5;
  rulerGroup3D = new THREE.Group();
  rulerGroup3D.visible = showOrbitRuler;

  let maxPos3D = new THREE.Vector3(0, 0, 0);

  sorted.forEach(({ p, au }) => {
    const pos3D = getPlanetPosition3D(sys, p, rulerAngle);
    if (pos3D.length() > maxPos3D.length()) {
      maxPos3D.copy(pos3D);
    }

    const dotR = isRealisticScale
      ? Math.max(0.015, getStarBaseRadius(sys) * 0.04)
      : Math.max(1.2, pos3D.length() * 0.009);

    const dotGeo = new THREE.SphereGeometry(dotR, 12, 12);
    const dotMat = new THREE.MeshBasicMaterial({
      color: p.habitable ? 0x4ade80 : 0xfb7185
    });
    const dotMesh = new THREE.Mesh(dotGeo, dotMat);
    dotMesh.position.copy(pos3D);
    rulerGroup3D.add(dotMesh);

    if (rulerContainer) {
      const tag = document.createElement("div");
      tag.className = `absolute -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-semibold font-mono border whitespace-nowrap ${
        p.habitable
          ? "bg-slate-950/85 border-emerald-500/60 text-emerald-300"
          : "bg-slate-950/85 border-rose-500/55 text-rose-200"
      }`;
      tag.textContent = `${getDisplayPlanetName(p)} • ${formatRulerAuText(au)}`;
      rulerContainer.appendChild(tag);
      rulerLabels3D.push({ el: tag, pos3D: pos3D.clone() });
    }
  });

  const maxLen = Math.max(0.1, maxPos3D.length());
  const linePts = [new THREE.Vector3(0, 0, 0), maxPos3D.clone().multiplyScalar(1.04)];
  const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  const dashSize = Math.max(0.05, maxLen * 0.025);
  const lineMat = new THREE.LineDashedMaterial({
    color: 0xfb7185,
    dashSize,
    gapSize: dashSize * 0.65,
    transparent: true,
    opacity: 0.88
  });
  const dashedLine = new THREE.Line(lineGeo, lineMat);
  dashedLine.computeLineDistances();
  rulerGroup3D.add(dashedLine);

  scene3D.add(rulerGroup3D);
}

function update3DRulerLabels() {
  const container = document.getElementById("ruler-labels-container-3d");
  if (!container) return;

  if (!showOrbitRuler || viewMode !== "3d" || typeof camera3D === "undefined" || !camera3D) {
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

    if (Math.abs(sy - lastScreenY) < 18 && idx !== rulerLabels3D.length - 1) {
      item.el.style.display = "none";
      return;
    }
    lastScreenY = sy;

    item.el.style.display = "block";
    item.el.style.left = `${sx}px`;
    item.el.style.top = `${sy}px`;
  });
}
