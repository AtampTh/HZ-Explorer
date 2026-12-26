// ============================================================================
// SURFACE VIEW MODE — First-person planetary surface explorer
// ============================================================================
(function () {
  "use strict";

  let surfaceActive = false;
  let surfaceRenderer = null;
  let surfaceScene = null;
  let surfaceCamera = null;
  let surfaceControls = null;
  let surfaceCanvas = null;
  let surfaceAnimId = null;
  let currentPlanet = null;
  let currentSys = null;
  let lookYaw = 0;
  let lookPitch = 0.15;
  let isDragging = false;
  let lastPointer = { x: 0, y: 0 };

  // ── Biome → surface + sky profile ──────────────────────────────────────────
  function getSurfaceProfile(planet, sys) {
    const comp = typeof analyzePlanetComposition === "function"
      ? analyzePlanetComposition(planet)
      : { biome: "rocky" };

    const biome = comp.biome || "rocky";
    const au = planet._resolvedAU || (typeof resolvePlanetAU === "function" ? resolvePlanetAU(sys, planet) : 1);
    const starTemp = parseStarTemp(sys?.star?.temp);
    const starColor = sys?.star?.color || "#ffaa00";
    const starRadiusSolar = sys?.star?.realRadiusSolar || 1.0;

    // Apparent angular radius of star (radians)
    const AU_KM = 149597870.7;
    const R_SUN_KM = 695700;
    const distKm = Math.max(0.01, au) * AU_KM;
    const starRadiusKm = starRadiusSolar * R_SUN_KM;
    const angularRadius = Math.atan(starRadiusKm / distKm); // radians
    const angularDiameterDeg = angularRadius * 2 * (180 / Math.PI);

    const profiles = {
      earth:         { ground: "#3a5a3a", ground2: "#5a4a32", sky: "#4a90d9", skyHorizon: "#87ceeb", atmosphere: "N2/O2", hasClouds: true,  solid: true  },
      temperate_rocky:{ ground: "#5a6a4a", ground2: "#6b5b3a", sky: "#6aa0d8", skyHorizon: "#a0c8e8", atmosphere: "thin",   hasClouds: true,  solid: true  },
      ocean_world:   { ground: "#1a4a6a", ground2: "#0a2a4a", sky: "#3a78c8", skyHorizon: "#70a0e0", atmosphere: "H2O",    hasClouds: true,  solid: true  },
      arid_terran:   { ground: "#a07040", ground2: "#c09050", sky: "#c8a070", skyHorizon: "#e0c090", atmosphere: "dust",   hasClouds: false, solid: true  },
      tundra_world:  { ground: "#d0e0e8", ground2: "#a0c0d0", sky: "#b0c8d8", skyHorizon: "#d0e0f0", atmosphere: "thin",   hasClouds: false, solid: true  },
      mars:          { ground: "#a05030", ground2: "#c07040", sky: "#d08060", skyHorizon: "#e0a080", atmosphere: "CO2 thin", hasClouds: false, solid: true },
      venus:         { ground: "#c08040", ground2: "#a06030", sky: "#e0a040", skyHorizon: "#f0c060", atmosphere: "CO2 thick", hasClouds: true, solid: true },
      cratered:      { ground: "#6a6a6a", ground2: "#4a4a4a", sky: "#000008", skyHorizon: "#000010", atmosphere: "none",   hasClouds: false, solid: true  },
      rocky:         { ground: "#6a5a4a", ground2: "#5a4a3a", sky: "#4a6a8a", skyHorizon: "#7a9ab8", atmosphere: "thin",   hasClouds: false, solid: true  },
      ice_world:     { ground: "#e8f0f8", ground2: "#c0d8e8", sky: "#a0c0e0", skyHorizon: "#d0e8f8", atmosphere: "thin",   hasClouds: false, solid: true  },
      lava:          { ground: "#c03010", ground2: "#ff5020", sky: "#ff6020", skyHorizon: "#ff8040", atmosphere: "hot",    hasClouds: false, solid: true  },
      jupiter:       { ground: "#c09050", ground2: "#e0b070", sky: "#d0a060", skyHorizon: "#e0c080", atmosphere: "H/He",   hasClouds: true,  solid: false },
      gas_giant:     { ground: "#b08040", ground2: "#d0a060", sky: "#c09050", skyHorizon: "#e0b070", atmosphere: "H/He",   hasClouds: true,  solid: false },
      saturn:        { ground: "#d0b070", ground2: "#e0c080", sky: "#e0c890", skyHorizon: "#f0d8a0", atmosphere: "H/He",   hasClouds: true,  solid: false },
      uranus:        { ground: "#70c0e0", ground2: "#90d0f0", sky: "#60b0d0", skyHorizon: "#a0d8f0", atmosphere: "H/He/CH4", hasClouds: true, solid: false },
      neptune:       { ground: "#3050a0", ground2: "#4060b0", sky: "#2040a0", skyHorizon: "#5080d0", atmosphere: "H/He/CH4", hasClouds: true, solid: false },
      ice_giant:     { ground: "#4080b0", ground2: "#60a0d0", sky: "#3080b0", skyHorizon: "#70b0e0", atmosphere: "H/He/CH4", hasClouds: true, solid: false }
    };

    const base = profiles[biome] || profiles.rocky;

    // Tint sky with star color influence (hotter star → bluer, cooler → redder)
    let sky = base.sky;
    if (starTemp > 6500) sky = blendHex(sky, "#a0c8ff", 0.25);
    else if (starTemp < 3800) sky = blendHex(sky, "#ff7040", 0.3);
    else if (starTemp < 4500) sky = blendHex(sky, "#ffb060", 0.2);

    return {
      ...base,
      sky,
      starColor,
      starTemp,
      angularDiameterDeg,
      angularRadius,
      au,
      biome,
      isGas: !base.solid
    };
  }

  function parseStarTemp(tempStr) {
    if (!tempStr) return 5800;
    const m = String(tempStr).replace(/,/g, "").match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 5800;
  }

  function blendHex(a, b, t) {
    const pa = hexToRgb(a), pb = hexToRgb(b);
    const r = Math.round(pa.r + (pb.r - pa.r) * t);
    const g = Math.round(pa.g + (pb.g - pa.g) * t);
    const bl = Math.round(pa.b + (pb.b - pa.b) * t);
    return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.replace("#", ""), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  // ── Inject button into planet drawer (before subtype box) ──────────────────
  function injectSurfaceButton() {
    let btn = document.getElementById("btn-surface-view");
    if (btn) return btn;

    // Prefer placing before the subtype box if it exists
    const subtypeBox = document.getElementById("info-subtype-box");
    const nameEl = document.getElementById("info-name");
    const container = subtypeBox?.parentElement || nameEl?.parentElement?.parentElement;
    if (!container) return null;

    btn = document.createElement("button");
    btn.id = "btn-surface-view";
    btn.type = "button";
    btn.className = "mt-2 mb-1 w-full px-3 py-2 rounded-lg text-xs font-semibold border transition-all flex items-center justify-center gap-2 bg-emerald-600/40 hover:bg-emerald-600/60 border-emerald-400/70 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.4)]";
    btn.innerHTML = `<i class="fa-solid fa-person-hiking"></i> <span>มุมมองจากดาว</span>`;
    btn.title = "มุมมอง first-person จากพื้นผิวดาว";

    if (subtypeBox) {
      container.insertBefore(btn, subtypeBox);
    } else if (nameEl && nameEl.parentElement) {
      nameEl.parentElement.insertAdjacentElement("afterend", btn);
    } else {
      container.prepend(btn);
    }

    btn.addEventListener("click", () => {
      if (typeof selectedObject !== "undefined" && selectedObject && typeof currentSystemId !== "undefined") {
        const sys = systemsData?.[currentSystemId];
        if (sys && selectedObject !== sys.star) {
          enterSurfaceView(selectedObject, sys);
        }
      }
    });

    return btn;
  }

  // Re-inject / show-hide whenever drawer opens
  const _origShow = window.showInfoDrawer;
  if (typeof _origShow === "function") {
    window.showInfoDrawer = function (item, type) {
      _origShow(item, type);
      setTimeout(() => {
        const btn = injectSurfaceButton();
        if (btn) {
          const isPlanet = type === "planet" || type === "moon" || (item && item !== systemsData?.[currentSystemId]?.star);
          btn.style.display = isPlanet ? "" : "none";
        }
      }, 60);
    };
  }

  // ── Enter / Exit ───────────────────────────────────────────────────────────
  function enterSurfaceView(planet, sys) {
    if (surfaceActive) exitSurfaceView();
    currentPlanet = planet;
    currentSys = sys;
    surfaceActive = true;

    const profile = getSurfaceProfile(planet, sys);

    // Create overlay canvas
    surfaceCanvas = document.createElement("canvas");
    surfaceCanvas.id = "surface-view-canvas";
    surfaceCanvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:80;background:#000;touch-action:none;";
    document.body.appendChild(surfaceCanvas);

    // Exit button
    const exitBtn = document.createElement("button");
    exitBtn.id = "btn-exit-surface";
    exitBtn.innerHTML = `<i class="fa-solid fa-arrow-left"></i> กลับสู่ระบบดาว`;
    exitBtn.className = "fixed top-4 left-4 z-[85] px-4 py-2 rounded-xl bg-slate-900/90 border border-slate-600 text-white text-sm font-semibold flex items-center gap-2 hover:bg-slate-800 transition-all";
    exitBtn.onclick = exitSurfaceView;
    document.body.appendChild(exitBtn);

    // Info overlay
    const info = document.createElement("div");
    info.id = "surface-info-overlay";
    info.className = "fixed top-4 right-4 z-[85] glass-panel px-4 py-3 rounded-xl text-xs text-slate-200 max-w-xs pointer-events-none";
    info.innerHTML = `
      <div class="font-bold text-white text-sm mb-1">${typeof getDisplayPlanetName === "function" ? getDisplayPlanetName(planet) : planet.name}</div>
      <div class="text-[11px] text-cyan-300">${profile.biome} • ${profile.atmosphere}</div>
      <div class="text-[11px] text-slate-400 mt-1">ดาวฤกษ์ขนาดปรากฏ ≈ ${profile.angularDiameterDeg.toFixed(2)}°</div>
      <div class="text-[10px] text-slate-500 mt-1">ลากเมาส์ / สัมผัสเพื่อมองรอบ</div>
    `;
    document.body.appendChild(info);

    initSurfaceScene(profile);
    startSurfaceLoop();
    bindLookControls();
  }

  function exitSurfaceView() {
    surfaceActive = false;
    if (surfaceAnimId) cancelAnimationFrame(surfaceAnimId);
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
    surfaceControls = null;
    lookYaw = 0;
    lookPitch = 0.15;
  }

  function initSurfaceScene(profile) {
    const w = window.innerWidth;
    const h = window.innerHeight;

    surfaceRenderer = new THREE.WebGLRenderer({ canvas: surfaceCanvas, antialias: true, alpha: false });
    surfaceRenderer.setSize(w, h);
    surfaceRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    surfaceRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    surfaceRenderer.toneMappingExposure = 1.1;

    surfaceScene = new THREE.Scene();
    surfaceScene.fog = new THREE.FogExp2(new THREE.Color(profile.skyHorizon), profile.isGas ? 0.008 : 0.012);

    surfaceCamera = new THREE.PerspectiveCamera(68, w / h, 0.1, 2000);
    surfaceCamera.position.set(0, 2.2, 0);

    // Ground
    const groundGeo = new THREE.PlaneGeometry(800, 800, 80, 80);
    const groundMat = new THREE.MeshStandardMaterial({
      color: profile.ground,
      roughness: 0.85,
      metalness: 0.05,
      flatShading: false
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    surfaceScene.add(ground);

    // Subtle terrain variation
    const pos = ground.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const n = Math.sin(x * 0.08) * Math.cos(z * 0.06) * 1.8 + Math.sin(x * 0.25 + z * 0.2) * 0.6;
      pos.setY(i, n);
    }
    ground.geometry.computeVertexNormals();

    // Sky dome
    const skyGeo = new THREE.SphereGeometry(900, 32, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: new THREE.Color(profile.sky) },
        uHorizon: { value: new THREE.Color(profile.skyHorizon) },
        uBottom: { value: new THREE.Color(profile.isGas ? profile.sky : "#1a1a2e") }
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
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = h > 0.0
            ? mix(uHorizon, uTop, pow(h, 0.6))
            : mix(uHorizon, uBottom, pow(-h, 0.5));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    surfaceScene.add(new THREE.Mesh(skyGeo, skyMat));

    // Star (realistic angular size)
    const starDist = 400;
    const starRadius = Math.max(0.8, starDist * Math.tan(profile.angularRadius));
    const starGeo = new THREE.SphereGeometry(starRadius, 32, 24);
    const starMat = new THREE.MeshBasicMaterial({
      color: profile.starColor,
      toneMapped: false
    });
    const star = new THREE.Mesh(starGeo, starMat);
    star.position.set(0, 80, -starDist);
    star.userData.isStar = true;
    surfaceScene.add(star);

    // Star glow sprite
    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = glowCanvas.height = 128;
    const gctx = glowCanvas.getContext("2d");
    const grd = gctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,255,220,0.9)");
    grd.addColorStop(0.3, "rgba(255,200,100,0.4)");
    grd.addColorStop(1, "rgba(255,180,60,0)");
    gctx.fillStyle = grd;
    gctx.fillRect(0, 0, 128, 128);
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    const glowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(starRadius * 6, starRadius * 6, 1);
    glow.position.copy(star.position);
    surfaceScene.add(glow);

    // Directional light from star
    const sunLight = new THREE.DirectionalLight(profile.starColor, profile.isGas ? 1.4 : 1.8);
    sunLight.position.copy(star.position);
    surfaceScene.add(sunLight);

    const amb = new THREE.AmbientLight(0x404060, profile.atmosphere === "none" ? 0.05 : 0.25);
    surfaceScene.add(amb);

    // Simple clouds for some biomes
    if (profile.hasClouds && !profile.isGas) {
      for (let i = 0; i < 18; i++) {
        const cGeo = new THREE.SphereGeometry(8 + Math.random() * 14, 8, 6);
        const cMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.35 + Math.random() * 0.25,
          roughness: 1
        });
        const cloud = new THREE.Mesh(cGeo, cMat);
        cloud.position.set(
          (Math.random() - 0.5) * 300,
          28 + Math.random() * 40,
          (Math.random() - 0.5) * 300
        );
        cloud.scale.y = 0.4;
        surfaceScene.add(cloud);
      }
    }

    // Gas giant cloud bands
    if (profile.isGas) {
      for (let i = 0; i < 6; i++) {
        const band = new THREE.Mesh(
          new THREE.PlaneGeometry(600, 18 + Math.random() * 20),
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(profile.ground).offsetHSL(0, 0, (Math.random() - 0.5) * 0.15),
            transparent: true,
            opacity: 0.5
          })
        );
        band.rotation.x = -Math.PI / 2;
        band.position.y = 8 + i * 6;
        band.position.z = -40 - i * 30;
        surfaceScene.add(band);
      }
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
    };
    const onMove = (e) => {
      if (!isDragging) return;
      const p = e.touches ? e.touches[0] : e;
      const dx = p.clientX - lastPointer.x;
      const dy = p.clientY - lastPointer.y;
      lookYaw -= dx * 0.004;
      lookPitch = Math.max(-0.9, Math.min(1.2, lookPitch - dy * 0.003));
      lastPointer.x = p.clientX;
      lastPointer.y = p.clientY;
    };
    const onUp = () => { isDragging = false; };

    el.addEventListener("mousedown", onDown);
    el.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    el.addEventListener("touchstart", onDown, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onUp);
  }

  function startSurfaceLoop() {
    function loop() {
      if (!surfaceActive || !surfaceRenderer) return;
      surfaceAnimId = requestAnimationFrame(loop);

      // Apply look
      const cy = Math.cos(lookYaw);
      const sy = Math.sin(lookYaw);
      const cp = Math.cos(lookPitch);
      const sp = Math.sin(lookPitch);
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

  // Auto-inject on load
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(injectSurfaceButton, 800));
  } else {
    setTimeout(injectSurfaceButton, 800);
  }

  // Expose for debugging
  window.enterSurfaceView = enterSurfaceView;
  window.exitSurfaceView = exitSurfaceView;
})();
