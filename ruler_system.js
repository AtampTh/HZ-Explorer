// ============================================================================
// MODULE 2: ORBITAL AU DISTANCE RULER (ruler_system.js)
// ============================================================================

let showOrbitRuler = false;
let rulerGroup3D = null;
let rulerLabels3D = [];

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
  update3DRulerLabels();
  if (typeof viewMode !== "undefined" && viewMode === "2d" && typeof render2D === "function") {
    render2D();
  }
}

function formatRulerAuText(au) {
  if (au === undefined || au === null || isNaN(au)) return "";
  if (au < 0.05) return `${au.toFixed(3)} AU`;
  if (au < 10) return `${au.toFixed(2)} AU`;
  return `${au.toFixed(1)} AU`;
}

// 2D Dashed Ruler Renderer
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

  ctx2D.beginPath();
  ctx2D.setLineDash([6, 5]);
  ctx2D.strokeStyle = "rgba(251, 113, 133, 0.85)";
  ctx2D.lineWidth = 1.8;
  ctx2D.moveTo(centerX, centerY + Math.min(starRadiusScreen, maxRScreen * 0.5));
  ctx2D.lineTo(centerX, centerY + maxRScreen + 14);
  ctx2D.stroke();
  ctx2D.setLineDash([]);

  let lastLabelY = -99999;
  ticks.forEach((tk, idx) => {
    if (tk.rScreen < 6) return;
    if (tk.y < -40 || tk.y > canvas2D.height + 40 || centerX < -120 || centerX > canvas2D.width + 120) return;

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

    if (tk.y - lastLabelY < 16 && idx !== ticks.length - 1) return;
    lastLabelY = tk.y;

    const text = tk.label;
    ctx2D.font = "600 10px Kanit, monospace";
    const textW = ctx2D.measureText(text).width;
    const boxW = textW + 10;
    const boxH = 16;
    const boxX = centerX + 10;
    const boxY = tk.y - boxH * 0.5;

    ctx2D.fillStyle = "rgba(15, 23, 42, 0.88)";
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

// 3D Dashed Ruler Builder
function build3DOrbitRuler(sys) {
  if (!scene3D) return;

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
      rulerContainer.className = "pointer-events-none fixed inset-0 overflow-hidden z-20 hidden";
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
  const starR = starMesh3D ? (starMesh3D.userData.baseRadius || 15) : 15;

  sorted.forEach(p => {
    const pos3D = getPlanetPosition3D(sys, p, rulerAngle);
    if (pos3D.length() > maxPos3D.length()) {
      maxPos3D.copy(pos3D);
    }

    const dotRadius = isRealisticScale
      ? Math.max(starR * 0.08, pos3D.length() * 0.008)
      : Math.max(1.8, Math.min(5.5, pos3D.length() * 0.014));
    const dotGeo = new THREE.SphereGeometry(dotRadius, 12, 12);
    const dotMat = new THREE.MeshBasicMaterial({
      color: p.habitable ? 0x4ade80 : 0xfb7185,
      depthTest: true
    });
    const dotMesh = new THREE.Mesh(dotGeo, dotMat);
    dotMesh.position.copy(pos3D);
    dotMesh.renderOrder = 6;
    rulerGroup3D.add(dotMesh);

    if (rulerContainer) {
      const tag = document.createElement("div");
      tag.className = `absolute -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-semibold font-mono border backdrop-blur-xs whitespace-nowrap shadow ${
        p.habitable
          ? "bg-slate-950/90 border-emerald-500/70 text-emerald-300"
          : "bg-slate-950/90 border-rose-500/65 text-rose-200"
      }`;
      tag.textContent = formatRulerAuText(p._resolvedAU || 0);
      rulerContainer.appendChild(tag);
      rulerLabels3D.push({ el: tag, pos3D: pos3D.clone() });
    }
  });

  const startPos = new THREE.Vector3(0, 0, Math.min(starR * 0.8, maxPos3D.length() * 0.35));
  const endPos = maxPos3D.clone().multiplyScalar(1.04);
  const linePts = [startPos, endPos];
  const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  const totalLen = Math.max(1, startPos.distanceTo(endPos));
  const dashSize = Math.max(2, totalLen * 0.025);
  const lineMat = new THREE.LineDashedMaterial({
    color: 0xfb7185,
    dashSize: dashSize,
    gapSize: dashSize * 0.65,
    transparent: true,
    opacity: 0.9,
    depthWrite: false
  });
  const dashedLine = new THREE.Line(lineGeo, lineMat);
  dashedLine.computeLineDistances();
  dashedLine.renderOrder = 5;
  rulerGroup3D.add(dashedLine);

  scene3D.add(rulerGroup3D);
}

function update3DRulerLabels() {
  const container = document.getElementById("ruler-labels-container-3d");
  if (!container) return;

  if (!showOrbitRuler || viewMode !== "3d" || !camera3D) {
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
    if (projVec.z < -1 || projVec.z > 1 || projVec.x < -1.05 || projVec.x > 1.05 || projVec.y < -1.05 || projVec.y > 1.05) {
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
